import type {
    AuditAction,
    AuditStatus,
    Prisma,
} from "../../generated/prisma/client.js";

export interface AuditContext {
    ipAddress?: string;
    userAgent?: string;
    requestId?: string;
}

export interface AuditEvent extends AuditContext {
    actorId?: string;
    targetId?: string;

    action: AuditAction;
    status: AuditStatus;

    reason?: string;
    metadata?: Prisma.InputJsonObject;
}