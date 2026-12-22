import { env } from "../../app/config/env.js";

export const RedisTTL = {
    auth: {
        // Sessions
        SESSION_IDLE: env.SESSION_IDLE_TTL_SECONDS,

        SESSION_ABSOLUTE: env.SESSION_ABSOLUTE_TTL_SECONDS,

        SESSION_CACHE: 5 * 60,

        // OTP
        OTP: env.OTP_TTL_SECONDS,

        OTP_RESEND_COOLDOWN: env.OTP_RESEND_COOLDOWN_SECONDS,

        // Password reset authorization
        PASSWORD_RESET: env.PASSWORD_RESET_TTL_SECONDS,
    },

    rateLimit: {
        GLOBAL: 60,
        LOGIN: 15 * 60,
        REGISTER: 60 * 60,
        OTP: 15 * 60,
        PASSWORD_RESET: 15 * 60,
    },
} as const;