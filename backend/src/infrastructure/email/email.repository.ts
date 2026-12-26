import { prisma } from "../../app/config/database.js";
import type {
    Prisma,
    EmailDelivery,
} from "../../generated/prisma/client.js";
import type {
    CreateEmailDeliveryInput,
} from "./email.types.js";

export const emailRepository = {

    async create(
        input: CreateEmailDeliveryInput,
        db: Prisma.TransactionClient = prisma
    ): Promise<EmailDelivery> {

        return db.emailDelivery.create({
            data: {
                userId: input.userId,
                recipient: input.recipient,
                type: input.type,

                challengeId: input.challengeId ?? null,
                encryptedPayload: input.encryptedPayload ?? null,
                expiresAt: input.expiresAt ?? null,
            },
        });
    },

    async findById(
        id: string,
        db: Prisma.TransactionClient = prisma
    ): Promise<EmailDelivery | null> {

        return db.emailDelivery.findUnique({
            where: { id },
        });
    },

    async incrementAttempts(
        id: string
    ): Promise<boolean> {

        const result = await prisma.emailDelivery.updateMany({
            where: {
                id,
                status: "PENDING",
            },
            data: {
                attempts: {
                    increment: 1,
                },
            },
        });

        return result.count === 1;
    },

    async markSent(
        id: string,
        messageId: string
    ): Promise<boolean> {

        const result = await prisma.emailDelivery.updateMany({
            where: {
                id,
                status: "PENDING",
            },
            data: {
                status: "SENT",
                messageId,
                sentAt: new Date(),
                lastError: null,
                encryptedPayload: null,
            },
        });

        return result.count === 1;
    },

    async recordFailure(
        id: string,
        reason: string
    ): Promise<boolean> {

        const result = await prisma.emailDelivery.updateMany({
            where: {
                id,
                status: "PENDING",
            },
            data: {
                lastError: reason.slice(0, 500),
            },
        });

        return result.count === 1;
    },

    async markFailed(
        id: string,
        reason: string
    ): Promise<boolean> {

        const result = await prisma.emailDelivery.updateMany({
            where: {
                id,
                status: "PENDING",
            },
            data: {
                status: "FAILED",
                lastError: reason.slice(0, 500),
                encryptedPayload: null,
            },
        });

        return result.count === 1;
    },

    async markSkipped(
        id: string,
        reason: string
    ): Promise<boolean> {

        const result = await prisma.emailDelivery.updateMany({
            where: {
                id,
                status: "PENDING",
            },
            data: {
                status: "SKIPPED",
                lastError: reason.slice(0, 500),
                encryptedPayload: null,
            },
        });

        return result.count === 1;
    },
};