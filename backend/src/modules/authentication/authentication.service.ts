import { prisma } from "../../app/config/database.js";

import { ApiError } from "../../shared/errors/ApiError.js";

import {
    Prisma,
    type User,
} from "../../generated/prisma/client.js";

import {
    hashPassword,
    verifyPassword,
} from "../../shared/security/password.js";

import {
    encryptEmailPayload,
} from "../../shared/security/encryption.js";

import {
    emailRepository,
} from "../../infrastructure/email/email.repository.js";

import {
    outboxRepository,
} from "../../infrastructure/outbox/outbox.repository.js";

import {
    auditService,
} from "../../infrastructure/audit/audit.service.js";

import type {
    AuditContext,
} from "../../infrastructure/audit/audit.types.js";

import {
    authenticationRepository,
} from "./authentication.repository.js";

import {
    createOtpChallenge,
    storeOtpChallenge,
    verifyAndConsumeOtp,
} from "./authentication.helper.js";

import type {
    RegisterDto,
    VerifyEmailDto,
    ResendOtpDto,
} from "./dto/register.dto.js";

import { logger } from "../../app/config/logger.js";

import type {
    RegistrationResult,
    VerifyEmailResult,
    OtpVerificationResult,
} from "./authentication.types.js";


const log = logger.child({
    module: "authentication.service",
});




const AUTH_ACTION_LABELS = {
    REGISTER: "Registration",
    EMAIL_VERIFICATION: "Email verification",
    OTP_RESEND: "OTP resend",
} as const;


async function recordAuthFailure(
    action: "REGISTER" | "EMAIL_VERIFICATION" | "OTP_RESEND",
    context: AuditContext,
    targetId: string | undefined,
    reason: string,
    error: unknown
): Promise<void> {

    await auditService.recordBestEffort({
        ...context,
        ...(targetId !== undefined && { targetId }),
        action,
        status: "FAILURE",
        reason,
    });


    const logContext = {
        action,
        userId: targetId,
        requestId: context.requestId,
        reason,
        errorName: error instanceof Error
            ? error.name
            : "UnknownError",
    };


    const operation = AUTH_ACTION_LABELS[action];

    if (
        error instanceof ApiError &&
        error.statusCode < 500
    ) {

        log.warn(
            logContext,
            `${operation} rejected: ${reason}`
        );

    } else {

        log.error(
            logContext,
            `${operation} failed: ${reason}`
        );
    }
}








async function queueVerificationEmail(
    user: Pick<User, "id" | "name" | "email">,
    tx: Prisma.TransactionClient
): Promise<boolean> {

    const purpose = "EMAIL_VERIFICATION";

    const { otp, challenge } = createOtpChallenge(
        user.id,
        purpose
    );

    let stored: boolean;

    try {

        stored = await storeOtpChallenge(
            user.id,
            purpose,
            challenge
        );

    } catch (error) {

        log.error(
            {
                userId: user.id,
                errorName: error instanceof Error
                    ? error.name
                    : "UnknownError",
            },
            "OTP challenge storage failed"
        );

        throw new ApiError(
            503,
            "Verification service temporarily unavailable"
        );
    }

    if (!stored) {
        return false;
    }

    const aad = JSON.stringify([
        user.id,
        purpose,
        challenge.challengeId,
    ]);

    const encryptedPayload = encryptEmailPayload(
        JSON.stringify({
            name: user.name,
            otp,
        }),
        aad
    );

    const delivery = await emailRepository.create(
        {
            userId: user.id,
            recipient: user.email,
            type: purpose,
            challengeId: challenge.challengeId,
            encryptedPayload,
            expiresAt: new Date(challenge.expiresAt),
        },
        tx
    );

    await outboxRepository.create(
        {
            type: "EMAIL_REQUESTED",
            payload: {
                emailId: delivery.id,
            },
        },
        tx
    );

    return true;
}











async function register(
    input: RegisterDto,
    context: AuditContext
): Promise<RegistrationResult> {

    const email = input.email.trim().toLowerCase();

    let targetId: string | undefined;

    let failureReason = "REGISTRATION_FAILED";


    try {

        const result = await prisma.$transaction(async (tx) => {

            // 1. FIND AND LOCK EXISTING USER

            const existingUser =
                await authenticationRepository.findByEmailForUpdate(
                    email,
                    tx
                );


            // 2. HANDLE EXISTING USER

            if (existingUser) {

                targetId = existingUser.id;


                // Already verified

                if (existingUser.emailVerifiedAt) {

                    failureReason = "EMAIL_ALREADY_REGISTERED";

                    throw new ApiError(
                        409,
                        "An account with this email already exists"
                    );
                }


                // Validate registration password

                const passwordMatches = await verifyPassword(
                    input.password,
                    existingUser.passwordHash
                );

                if (!passwordMatches) {

                    failureReason = "PASSWORD_MISMATCH";

                    throw new ApiError(
                        401,
                        "Invalid credentials"
                    );
                }


                // Account status check

                if (existingUser.status !== "ACTIVE") {

                    failureReason = "ACCOUNT_NOT_ACTIVE";

                    throw new ApiError(
                        403,
                        "User account is not active"
                    );
                }


                // Request another verification OTP

                const queued = await queueVerificationEmail(
                    existingUser,
                    tx
                );

                if (!queued) {

                    failureReason = "OTP_COOLDOWN_ACTIVE";

                    throw new ApiError(
                        429,
                        "Please wait before requesting another OTP"
                    );
                }


                // Record successful resend

                await auditService.record(
                    {
                        ...context,
                        actorId: existingUser.id,
                        targetId: existingUser.id,
                        action: "OTP_RESEND",
                        status: "SUCCESS",
                    },
                    tx
                );

                return {
                    userId: existingUser.id,
                    outcome: "OTP_RESENT" as const,
                };
            }


            // 3. CREATE NEW USER

            const passwordHash = await hashPassword(
                input.password
            );

            const user =
                await authenticationRepository.createUser(
                    {
                        name: input.name,
                        email,
                        passwordHash,
                    },
                    tx
                );


            // 4. QUEUE VERIFICATION EMAIL

            const queued = await queueVerificationEmail(
                user,
                tx
            );

            if (!queued) {

                failureReason = "OTP_INITIALIZATION_FAILED";

                throw new ApiError(
                    503,
                    "Unable to initialize email verification"
                );
            }


            // 5. RECORD REGISTRATION AUDIT

            await auditService.record(
                {
                    ...context,
                    actorId: user.id,
                    targetId: user.id,
                    action: "REGISTER",
                    status: "SUCCESS",
                },
                tx
            );


            return {
                userId: user.id,
                outcome: "CREATED" as const,
            };
        });


        // 6. LOG SUCCESS AFTER TRANSACTION COMMIT

        log.info(
            {
                userId: result.userId,
                requestId: context.requestId,
                outcome: result.outcome,
            },
            result.outcome === "CREATED"
                ? "User registered successfully"
                : "Verification email request persisted"
        );


        return result.outcome;


    } catch (error) {

        await recordAuthFailure(
            "REGISTER",
            context,
            targetId,
            failureReason,
            error
        );

        throw error;
    }
}












async function verifyEmail(
    input: VerifyEmailDto,
    context: AuditContext
): Promise<VerifyEmailResult> {

    let targetId: string | undefined;

    let failureReason = "EMAIL_VERIFICATION_FAILED";


    try {

        const result = await prisma.$transaction(async (tx) => {

            // 1. FIND AND LOCK USER

            const user =
                await authenticationRepository.findByEmailForUpdate(
                    input.email.trim().toLowerCase(),
                    tx
                );


            if (!user) {

                failureReason = "USER_NOT_FOUND";

                throw new ApiError(
                    401,
                    "Invalid credentials"
                );
            }

            targetId = user.id;


            // 2. VALIDATE PASSWORD

            const passwordMatches = await verifyPassword(
                input.password,
                user.passwordHash
            );

            if (!passwordMatches) {

                failureReason = "PASSWORD_MISMATCH";

                throw new ApiError(
                    401,
                    "Invalid credentials"
                );
            }


            // 3. VALIDATE ACCOUNT STATUS

            if (user.status !== "ACTIVE") {

                failureReason = "ACCOUNT_NOT_ACTIVE";

                throw new ApiError(
                    403,
                    "User account is not active"
                );
            }


            // 4. ALREADY VERIFIED

            if (user.emailVerifiedAt) {

                return "ALREADY_VERIFIED" as const;
            }


            // 5. VERIFY AND CONSUME OTP

            let otpResult: OtpVerificationResult;

            try {

                otpResult = await verifyAndConsumeOtp(
                    user.id,
                    "EMAIL_VERIFICATION",
                    input.otp
                );

            } catch {

                failureReason = "OTP_VERIFICATION_UNAVAILABLE";

                throw new ApiError(
                    503,
                    "Verification service temporarily unavailable"
                );
            }


            switch (otpResult) {

                case "VERIFIED":
                    break;


                case "INVALID":

                    failureReason = "INVALID_OTP";

                    throw new ApiError(
                        400,
                        "Invalid OTP"
                    );


                case "EXPIRED":

                    failureReason = "OTP_EXPIRED";

                    throw new ApiError(
                        400,
                        "OTP expired or no longer available. Request a new OTP."
                    );


                case "REPLACED":

                    failureReason = "OTP_REPLACED";

                    throw new ApiError(
                        400,
                        "OTP has been replaced. Use the latest OTP."
                    );


                case "ATTEMPTS_EXCEEDED":

                    failureReason = "OTP_ATTEMPTS_EXCEEDED";

                    throw new ApiError(
                        429,
                        "Maximum OTP attempts exceeded. Request a new OTP."
                    );


                default:

                    failureReason = "UNEXPECTED_OTP_RESULT";

                    throw new Error(
                        "Unexpected OTP verification result"
                    );
            }


            // 6. MARK EMAIL AS VERIFIED

            const updated =
                await authenticationRepository.markEmailVerified(
                    user.id,
                    tx
                );

            if (updated.count !== 1) {

                failureReason = "VERIFICATION_UPDATE_FAILED";

                throw new Error(
                    "Failed to update email verification status"
                );
            }


            // 7. RECORD SUCCESS AUDIT

            await auditService.record(
                {
                    ...context,
                    actorId: user.id,
                    targetId: user.id,
                    action: "EMAIL_VERIFICATION",
                    status: "SUCCESS",
                },
                tx
            );


            return "VERIFIED" as const;
        });


        // 8. APPLICATION LOG AFTER COMMIT

        log.info(
            {
                userId: targetId,
                requestId: context.requestId,
                outcome: result,
            },
            result === "VERIFIED"
                ? "Email verified successfully"
                : "Email already verified"
        );


        return result;


    } catch (error) {

        await recordAuthFailure(
            "EMAIL_VERIFICATION",
            context,
            targetId,
            failureReason,
            error
        );

        throw error;
    }
}











async function resendOtp(
    input: ResendOtpDto,
    context: AuditContext
): Promise<void> {

    let targetId: string | undefined;

    let failureReason = "OTP_RESEND_FAILED";


    try {

        await prisma.$transaction(async (tx) => {

            // 1. FIND AND LOCK USER

            const user =
                await authenticationRepository.findByEmailForUpdate(
                    input.email.trim().toLowerCase(),
                    tx
                );


            if (!user) {

                failureReason = "USER_NOT_FOUND";

                throw new ApiError(
                    401,
                    "Invalid credentials"
                );
            }

            targetId = user.id;


            // 2. VALIDATE PASSWORD

            const passwordMatches = await verifyPassword(
                input.password,
                user.passwordHash
            );

            if (!passwordMatches) {

                failureReason = "PASSWORD_MISMATCH";

                throw new ApiError(
                    401,
                    "Invalid credentials"
                );
            }


            // 3. VALIDATE ACCOUNT STATUS

            if (user.status !== "ACTIVE") {

                failureReason = "ACCOUNT_NOT_ACTIVE";

                throw new ApiError(
                    403,
                    "User account is not active"
                );
            }


            // 4. CHECK EMAIL VERIFICATION STATUS

            if (user.emailVerifiedAt) {

                failureReason = "EMAIL_ALREADY_VERIFIED";

                throw new ApiError(
                    409,
                    "Email is already verified"
                );
            }


            // 5. REQUEST NEW OTP

            failureReason = "OTP_ISSUANCE_FAILED";

            const queued = await queueVerificationEmail(
                user,
                tx
            );

            if (!queued) {

                failureReason = "OTP_COOLDOWN_ACTIVE";

                throw new ApiError(
                    429,
                    "Please wait before requesting another OTP"
                );
            }


            // 6. RECORD SUCCESS AUDIT

            await auditService.record(
                {
                    ...context,
                    actorId: user.id,
                    targetId: user.id,
                    action: "OTP_RESEND",
                    status: "SUCCESS",
                },
                tx
            );

        });


        // 7. LOG SUCCESS AFTER COMMIT

        log.info(
            {
                userId: targetId,
                requestId: context.requestId,
            },
            "Verification email request persisted"
        );


    } catch (error) {

        await recordAuthFailure(
            "OTP_RESEND",
            context,
            targetId,
            failureReason,
            error
        );

        throw error;
    }
}












export const authenticationService = {
    register,
    verifyEmail,
    resendOtp,
};

