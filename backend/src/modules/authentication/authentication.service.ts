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
} from "./dto/register.dto.js";

import { logger } from "../../app/config/logger.js";

import type {
    RegistrationResult,
} from "./authentication.types.js";


const log = logger.child({
    module: "authentication.service",
});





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

        let finalError = error;


        // Handle concurrent duplicate registration

        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
        ) {

            failureReason = "UNIQUE_CONSTRAINT_CONFLICT";

            finalError = new ApiError(
                409,
                "An account with this email already exists"
            );
        }


        // Record failed registration

        await auditService.recordBestEffort({
            ...context,
            ...(targetId !== undefined && { targetId }),
            action: "REGISTER",
            status: "FAILURE",
            reason: failureReason,
        });


        // Application logging

        const logContext = {
            userId: targetId,
            requestId: context.requestId,
            reason: failureReason,
            errorName: finalError instanceof Error
                ? finalError.name
                : "UnknownError",
        };


        if (
            finalError instanceof ApiError &&
            finalError.statusCode < 500
        ) {

            log.warn(
                logContext,
                "Registration request rejected"
            );

        } else {

            log.error(
                logContext,
                "Registration failed"
            );
        }


        throw finalError;
    }
}













async function verifyEmail(
    input: VerifyEmailDto,
    context: AuditContext
): Promise<void> {

    try {

        await prisma.$transaction(async (tx) => {

            // 1. FIND AND LOCK USER

            const user =
                await authenticationRepository.findByEmailForUpdate(
                    input.email,
                    tx
                );


            // 2. VALIDATE ACCOUNT

            if (!user || user.status !== "ACTIVE") {
                throw new ApiError(
                    400,
                    "User not found"
                );
            }


            // 3. VERIFY REGISTRATION PASSWORD

            const passwordMatches = await verifyPassword(
                input.password,
                user.passwordHash
            );

            if (!passwordMatches) {
                throw new ApiError(
                    400,
                    "Invalid verification request"
                );
            }


            // 4. ALREADY VERIFIED

            if (user.emailVerifiedAt) {
                return;
            }


            // 5. VERIFY AND CONSUME OTP

            const result = await verifyAndConsumeOtp(
                user.id,
                "EMAIL_VERIFICATION",
                input.otp
            );


            switch (result) {

                case "VERIFIED":
                    break;

                case "ATTEMPTS_EXCEEDED":
                    throw new ApiError(
                        400,
                        "Maximum OTP attempts exceeded. Request a new OTP."
                    );

                case "EXPIRED":
                case "REPLACED":
                    throw new ApiError(
                        400,
                        "OTP expired or replaced. Request a new OTP."
                    );

                case "INVALID":
                default:
                    throw new ApiError(
                        400,
                        "Invalid OTP"
                    );
            }


            // 6. MARK EMAIL AS VERIFIED

            const updated =
                await authenticationRepository.markEmailVerified(
                    user.id,
                    tx
                );

            if (updated.count !== 1) {
                throw new Error(
                    "Failed to update email verification status"
                );
            }


            // 7. RECORD AUDIT LOG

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

        });

    } catch (error) {

        await auditService.recordBestEffort({
            ...context,
            action: "EMAIL_VERIFICATION",
            status: "FAILURE",
            reason: "EMAIL_VERIFICATION_FAILED",
        });

        throw error;
    }
}










export const authenticationService = {
    register,
    verifyEmail
};

