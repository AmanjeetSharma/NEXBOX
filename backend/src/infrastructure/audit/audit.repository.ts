import { prisma } from "../../app/config/database.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { AuditEvent } from "./audit.types.js";

export const auditRepository = {

    async create(
        event: AuditEvent,
        db: Prisma.TransactionClient = prisma
    ): Promise<void> {

        await db.auditLog.create({
            data: {
                actorId: event.actorId ?? null,
                targetId: event.targetId ?? null,

                action: event.action,
                status: event.status,
                reason: event.reason ?? null,

                ipAddress: event.ipAddress ?? null,
                userAgent: event.userAgent ?? null,
                requestId: event.requestId ?? null,

                ...(event.metadata !== undefined && {
                    metadata: event.metadata,
                }),
            },
        });
    },
};