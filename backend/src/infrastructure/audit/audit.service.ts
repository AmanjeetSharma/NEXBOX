import { logger } from "../../app/config/logger.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { auditRepository } from "./audit.repository.js";
import type { AuditEvent } from "./audit.types.js";

const ALLOWED_METADATA_KEYS = new Set([
    "sessionId",
    "previousRole",
    "newRole",
    "previousStatus",
    "newStatus",
    "revokedSessionCount",
]);

function sanitizeMetadata(
    metadata?: Prisma.InputJsonObject
): Prisma.InputJsonObject | undefined {

    if (!metadata) {
        return undefined;
    }

    const sanitized: Record<string, string | number | boolean> = {};

    for (const [key, value] of Object.entries(metadata)) {

        if (!ALLOWED_METADATA_KEYS.has(key)) {
            continue;
        }

        if (typeof value === "string") {
            sanitized[key] = value.slice(0, 255);

        } else if (
            typeof value === "number" &&
            Number.isFinite(value)
        ) {
            sanitized[key] = value;

        } else if (typeof value === "boolean") {
            sanitized[key] = value;
        }
    }

    return Object.keys(sanitized).length > 0
        ? sanitized
        : undefined;
}

function sanitizeEvent(event: AuditEvent): AuditEvent {

    const metadata = sanitizeMetadata(event.metadata);

    const { metadata: _, ...rest } = event;

    return {
        ...rest,

        ...(event.reason !== undefined && {
            reason: event.reason.slice(0, 255),
        }),

        ...(event.ipAddress !== undefined && {
            ipAddress: event.ipAddress.slice(0, 45),
        }),

        ...(event.userAgent !== undefined && {
            userAgent: event.userAgent.slice(0, 1024),
        }),

        ...(event.requestId !== undefined && {
            requestId: event.requestId.slice(0, 100),
        }),

        ...(metadata !== undefined && {
            metadata,
        }),
    };
}

async function record(
    event: AuditEvent,
    tx?: Prisma.TransactionClient
): Promise<void> {

    await auditRepository.create(
        sanitizeEvent(event),
        tx
    );
}

async function recordBestEffort(
    event: AuditEvent
): Promise<void> {

    try {
        await record(event);

    } catch (error) {

        logger.error(
            {
                action: event.action,
                status: event.status,
                requestId: event.requestId,

                errorName:
                    error instanceof Error
                        ? error.name
                        : "UnknownError",
            },
            "Failed to persist audit event"
        );
    }
}

export const auditService = {
    record,
    recordBestEffort,
};