import type { Request } from "express";
import type { AuditContext } from "./audit.types.js";

export function extractAuditContext(req: Request): AuditContext {
    const ipAddress = req.ip;
    const userAgent = req.get("user-agent");
    const requestId = req.requestId;

    return {
        ...(ipAddress !== undefined && { ipAddress }),
        ...(userAgent !== undefined && { userAgent }),
        ...(requestId !== undefined && { requestId }),
    };
}