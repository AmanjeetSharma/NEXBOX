import { prisma } from "../../app/config/database.js";

import type {
    Prisma,
    OutboxEvent,
} from "../../generated/prisma/client.js";

import type {
    CreateOutboxEventInput,
} from "./outbox.types.js";


export const outboxRepository = {

    async create(
        input: CreateOutboxEventInput,
        db: Prisma.TransactionClient = prisma
    ): Promise<OutboxEvent> {

        return db.outboxEvent.create({
            data: {
                type: input.type,
                payload: input.payload,
                availableAt: input.availableAt ?? new Date(),
            },
        });
    },


    async findPendingBatch(
        limit: number,
        tx: Prisma.TransactionClient
    ): Promise<OutboxEvent[]> {

        const rows = await tx.$queryRaw<{ id: string }[]>`
            SELECT id
            FROM outbox_events
            WHERE status = 'PENDING'
              AND available_at <= NOW()
            ORDER BY available_at ASC, created_at ASC, id ASC
            LIMIT ${limit}
            FOR UPDATE SKIP LOCKED
        `;

        return tx.outboxEvent.findMany({
            where: {
                id: {
                    in: rows.map(row => row.id),
                },
            },
            orderBy: [
                { availableAt: "asc" },
                { createdAt: "asc" },
                { id: "asc" },
            ],
        });
    },


    async markPublished(
        id: string,
        tx: Prisma.TransactionClient
    ): Promise<void> {

        await tx.outboxEvent.update({
            where: { id },
            data: {
                status: "PUBLISHED",
                publishedAt: new Date(),
                attempts: {
                    increment: 1,
                },
                lastError: null,
            },
        });
    },


    async scheduleRetry(
        id: string,
        reason: string,
        availableAt: Date,
        tx: Prisma.TransactionClient
    ): Promise<void> {

        await tx.outboxEvent.update({
            where: { id },
            data: {
                attempts: {
                    increment: 1,
                },
                lastError: reason.slice(0, 500),
                availableAt,
            },
        });
    },


    async markFailed(
        id: string,
        reason: string,
        tx: Prisma.TransactionClient
    ): Promise<void> {

        await tx.outboxEvent.update({
            where: { id },
            data: {
                status: "FAILED",
                attempts: {
                    increment: 1,
                },
                lastError: reason.slice(0, 500),
            },
        });
    },
};