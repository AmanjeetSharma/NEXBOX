import { pinoHttp } from "pino-http";
import type { Request } from "express";
import { logger } from "../app/config/logger.js";

const ignoredPaths = new Set([
    "/api/v1/health",
    "/api/v1/health/live",
    "/api/v1/health/ready",
]);

export const httpLoggerMiddleware = pinoHttp({
    logger,

    genReqId: (req) => (req as Request).requestId,

    customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return "error";
        if (res.statusCode >= 400) return "warn";
        return "info";
    },

    serializers: {
        req: (req) => ({
            id: req.id,
            method: req.method,
            url: req.url?.split("?")[0],
        }),

        res: (res) => ({
            statusCode: res.statusCode,
        }),
    },

    autoLogging: {
        ignore: (req) => {
            const path = req.url?.split("?")[0] ?? "";

            return req.method === "GET" && ignoredPaths.has(path);
        },
    },
});