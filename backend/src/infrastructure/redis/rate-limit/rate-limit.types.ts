export type RateLimitAlgorithm = "SLIDING_WINDOW_COUNTER" | "SLIDING_WINDOW_LOG";

export type RateLimitFailureMode = "FAIL_OPEN" | "FAIL_CLOSED";

export interface RateLimitPolicy {
    algorithm: RateLimitAlgorithm;
    limit: number;
    windowSeconds: number;
    failureMode: RateLimitFailureMode;
    message: string;
}

export interface RateLimitResult {
    allowed: boolean;
    limit: number;
    remaining: number;
    retryAfterSeconds: number;
}

export type RateLimitStrategy = (
    key: string,
    policy: RateLimitPolicy
) => Promise<RateLimitResult>;

export class RateLimiterUnavailableError extends Error {
    constructor(cause: unknown) {
        super("Rate limiter temporarily unavailable", {
            cause,
        });

        this.name = "RateLimiterUnavailableError";
    }
}