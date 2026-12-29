import { prisma } from "../../app/config/database.js";
import { Prisma } from "../../generated/prisma/client.js";

import { ApiError } from "../../shared/errors/ApiError.js";
import { hashPassword } from "../../shared/security/password.js";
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


async function register(
    input: RegisterDto,
    context: AuditContext
): Promise<void> {

    const email = input.email.trim().toLowerCase();

    const passwordHash = await hashPassword(input.password);

    try {

        await prisma.$transaction(async (tx) => {

            // 1. CREATE USER

            const user = await authenticationRepository.createUser(
                {
                    name: input.name,
                    email,
                    passwordHash,
                },
                tx
            );


            // 2. GENERATE OTP CHALLENGE

            const purpose = "EMAIL_VERIFICATION";

            const { otp, challenge } = createOtpChallenge(
                user.id,
                purpose
            );


            // 3. STORE CHALLENGE IN REDIS

            const stored = await storeOtpChallenge(
                user.id,
                purpose,
                challenge
            );

            if (!stored) {
                throw new ApiError(
                    429,
                    "Please wait before requesting another OTP"
                );
            }


            // 4. ENCRYPT EMAIL PAYLOAD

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


            // 5. CREATE EMAIL DELIVERY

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


            // 6. CREATE OUTBOX EVENT

            await outboxRepository.create(
                {
                    type: "EMAIL_REQUESTED",
                    payload: {
                        emailId: delivery.id,
                    },
                },
                tx
            );


            // 7. RECORD AUDIT LOG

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