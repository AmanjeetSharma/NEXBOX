
import pino from "pino";
import { env } from "../../app/config/env.js";

export const logger = pino({
    level: env.LOG_LEVEL,

    base: {
        // service: "nexbox-api",
        // environment: env.NODE_ENV,
    },

    timestamp: pino.stdTimeFunctions.isoTime,

    redact: {
        paths: [
            "password",
            "passwordHash",
            "token",
            "tokenHash",
            "accessToken",
            "refreshToken",
            "otp",
            "secret",
            "authorization",
            "cookie",

            "req.headers.authorization",
            "req.headers.cookie",
            'res.headers["set-cookie"]',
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
