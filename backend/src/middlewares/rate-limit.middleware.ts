import { createHash } from "node:crypto";
import type {
    Request,
    RequestHandler,
} from "express";
import { RateLimitConfig } from "../infrastructure/redis/rate-limit/rate-limit.config.js";
import { consumeRateLimit } from "../infrastructure/redis/rate-limit/rate-limit.service.js";
import { RateLimiterUnavailableError } from "../infrastructure/redis/rate-limit/rate-limit.types.js";
import type { RateLimitPolicy } from "../infrastructure/redis/rate-limit/rate-limit.types.js";
import { RedisKeys } from "../infrastructure/redis/redis.keys.js";

// Types
type KeyGenerator = (req: Request) => string;

type AuthAction = keyof typeof RateLimitConfig.auth;

// Client identification
function getClientIp(req: Request): string {
    return req.ip ?? req.socket.remoteAddress ?? "unknown";
}

function hashIdentifier(value: string): string {
    return createHash("sha256")
        .update(value)
        .digest("hex");
}

// Generic rate limit middleware factory
function createRateLimiter(
    policy: RateLimitPolicy,
    keyGenerator: KeyGenerator
): RequestHandler {

    return async (req, res, next) => {
        try {
            const key = keyGenerator(req);

            const result = await consumeRateLimit(
                key,
                policy
            );

            // Fail Open
            if (result === null) {
                req.log.warn("Rate limiter unavailable; bypassing");

                return next();
            }

            // Rate limit headers
            res.setHeader("RateLimit-Limit", result.limit);
            res.setHeader("RateLimit-Remaining", result.remaining);

            // Quota exceeded
            if (!result.allowed) {
                res.setHeader(
                    "Retry-After",
                    result.retryAfterSeconds
                );

                res.status(429).json({
                    success: false,
                    message: policy.message,
                });

                return;
            }

            return next();

        } catch (error) {

            // Fail Closed
            if (
                error instanceof RateLimiterUnavailableError
            ) {
                req.log.error(
                    { err: error },
                    "Rate limiter unavailable"
                );

                res.status(503).json({
                    success: false,
                    message: "Service temporarily unavailable",
                });

                return;
            }

            return next(error);
        }
    };
}

// Global rate limiter
export const globalRateLimiter = createRateLimiter(
    RateLimitConfig.global,
    (req) => RedisKeys.rateLimit.global(`ip:${getClientIp(req)}`)
);

// Authentication IP rate limiter
export function authRateLimiter(
    action: AuthAction
): RequestHandler {

    return createRateLimiter(
        RateLimitConfig.auth[action],
        (req) => RedisKeys.rateLimit.auth(action, `ip:${getClientIp(req)}`)
    );
}

// Authentication account rate limiter
export function authAccountRateLimiter(
    action: AuthAction
): RequestHandler {

    const limiter = createRateLimiter(RateLimitConfig.auth[action], (req) => {
        const email = req.body.email
            .trim()
            .toLowerCase();

        return RedisKeys.rateLimit.auth(
            action,
            `account:${hashIdentifier(email)}`
        );
    });

    return (req, res, next) => {
        if (
            typeof req.body?.email !== "string" || !req.body.email.trim()
        ) {
            return next();
        }

        return limiter(req, res, next);
    };
}