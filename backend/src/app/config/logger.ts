
import pino from "pino";
import { env } from "../../app/config/env.js";

export const logger = pino({
    level: env.LOG_LEVEL,

    base: {
        // service: "nexbox-api",
    },

    timestamp: pino.stdTimeFunctions.isoTime,

    redact: {
        paths: [
            "password",
            "passwordHash",
            "token",
            "tokenHash",
            "secret",
            "authorization",
            "cookie",
            "req.headers.authorization",
            "req.headers.cookie",
        ],
        censor: "[REDACTED]",
    },

    transport:
        env.NODE_ENV === "development"
            ? {
                target: "pino-pretty",
                options: {
                    colorize: true,
                    translateTime: "SYS:standard",
                    ignore: "pid,hostname",
                    singleLine: false,
                },
            }
            : undefined,
});
