import { prisma } from "../../app/config/database.js";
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
} from "./authentication.helper.js";

import type { RegisterDto } from "./dto/register.dto.js";

async function queueVerificationEmail(
    user: Pick<User, "id" | "name" | "email">,
    tx: Prisma.TransactionClient
): Promise<boolean> {

    const purpose = "EMAIL_VERIFICATION";

    const { otp, challenge } = createOtpChallenge(
        user.id,
        purpose
    );

    const stored = await storeOtpChallenge(
        user.id,
        purpose,
        challenge
    );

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
): Promise<void> {

    const email = input.email.trim().toLowerCase();

    try {

        await prisma.$transaction(async (tx) => {

            const existingUser =
                await authenticationRepository.findByEmailForUpdate(
                    email,
                    tx
                );


            // EXISTING USER

            if (existingUser) {

                // Account status check

                if (existingUser.status !== "ACTIVE") {
                    return;
                }


                // Already verified

                if (existingUser.emailVerifiedAt) {
                    return;
                }


                // Validate original registration password

                const passwordMatches = await verifyPassword(
                    input.password,
                    existingUser.passwordHash
                );

                if (!passwordMatches) {

                    await auditService.record(
                        {
                            ...context,
                            targetId: existingUser.id,
                            action: "REGISTER",
                            status: "FAILURE",
                            reason: "PASSWORD_MISMATCH",
                        },
                        tx
                    );

                    return;
                }


                // Resend verification email

                const queued = await queueVerificationEmail(
                    existingUser,
                    tx
                );

                if (!queued) {
                    return;
                }


                await auditService.record(
                    {
                        ...context,
                        targetId: existingUser.id,
                        action: "OTP_RESEND",
                        status: "SUCCESS",
                    },
                    tx
                );

                return;
            }


            // NEW USER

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


            // Queue verification email

            const queued = await queueVerificationEmail(
                user,
                tx
            );

            if (!queued) {
                throw new Error(
                    "Failed to initialize verification challenge"
                );
            }


            // Record registration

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

        });

    } catch (error) {

        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
        ) {

            await auditService.recordBestEffort({
                ...context,
                action: "REGISTER",
                status: "FAILURE",
                reason: "UNIQUE_CONSTRAINT_CONFLICT",
            });

            return;
        }

        await auditService.recordBestEffort({
            ...context,
            action: "REGISTER",
            status: "FAILURE",
            reason: "REGISTRATION_FAILED",
        });

        throw error;
    }
}


export const authenticationService = {
    register,
};