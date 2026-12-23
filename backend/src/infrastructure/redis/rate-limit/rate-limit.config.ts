import type { RateLimitPolicy } from "./rate-limit.types.js";

export const RateLimitConfig = {

    global: {
        algorithm: "SLIDING_WINDOW_COUNTER",
        limit: 100,
        windowSeconds: 60,
        failureMode: "FAIL_OPEN",
        message: "Too many requests. Please try again later.",
    },

    auth: {

        login: {
            algorithm: "SLIDING_WINDOW_LOG",
            limit: 10,
            windowSeconds: 60,
            failureMode: "FAIL_CLOSED",
            message: "Too many login attempts. Please try again later.",
        },

        register: {
            algorithm: "SLIDING_WINDOW_LOG",
            limit: 5,
            windowSeconds: 10 * 60,
            failureMode: "FAIL_CLOSED",
            message: "Too many registration attempts. Please try again later.",
        },

        verifyEmail: {
            algorithm: "SLIDING_WINDOW_LOG",
            limit: 10,
            windowSeconds: 60,
            failureMode: "FAIL_CLOSED",
            message: "Too many verification attempts. Please try again later.",
        },

        resendOtp: {
            algorithm: "SLIDING_WINDOW_LOG",
            limit: 5,
            windowSeconds: 60 * 60,
            failureMode: "FAIL_CLOSED",
            message: "Too many OTP requests. Please try again later.",
        },

        forgotPassword: {
            algorithm: "SLIDING_WINDOW_LOG",
            limit: 3,
            windowSeconds: 15 * 60,
            failureMode: "FAIL_CLOSED",
            message: "Too many password reset requests. Please try again later.",
        },

        verifyResetOtp: {
            algorithm: "SLIDING_WINDOW_LOG",
            limit: 10,
            windowSeconds: 60,
            failureMode: "FAIL_CLOSED",
            message: "Too many verification attempts. Please try again later.",
        },

        resetPassword: {
            algorithm: "SLIDING_WINDOW_LOG",
            limit: 5,
            windowSeconds: 15 * 60,
            failureMode: "FAIL_CLOSED",
            message: "Too many password reset attempts. Please try again later.",
        },

        refresh: {
            algorithm: "SLIDING_WINDOW_LOG",
            limit: 20,
            windowSeconds: 60,
            failureMode: "FAIL_CLOSED",
            message: "Too many refresh requests. Please try again later.",
        },

    },

} as const satisfies {
    global: RateLimitPolicy;
    auth: Record<string, RateLimitPolicy>;
};