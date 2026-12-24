import { slidingWindowCounter } from "./algorithms/sliding-window-counter.js";
import { slidingWindowLog } from "./algorithms/sliding-window-log.js";

import { RateLimiterUnavailableError } from "./rate-limit.types.js";

import type {
    RateLimitAlgorithm,
    RateLimitPolicy,
    RateLimitResult,
    RateLimitStrategy,
} from "./rate-limit.types.js";

const strategies: Record<
    RateLimitAlgorithm,
    RateLimitStrategy
> = {
    SLIDING_WINDOW_COUNTER: slidingWindowCounter,
    SLIDING_WINDOW_LOG: slidingWindowLog,
};

function validatePolicy(policy: RateLimitPolicy): void {
    if (
        !Number.isSafeInteger(policy.limit) ||
        policy.limit <= 0
    ) {
        throw new Error("Invalid rate limit");
    }

    if (
        !Number.isSafeInteger(policy.windowSeconds) ||
        policy.windowSeconds <= 0 ||
        !Number.isSafeInteger(policy.windowSeconds * 2000)
    ) {
        throw new Error("Invalid rate limit window");
    }

    if (!Object.hasOwn(strategies, policy.algorithm)) {
        throw new Error("Invalid rate limit algorithm");
    }

    if (policy.failureMode !== "FAIL_OPEN" && policy.failureMode !== "FAIL_CLOSED") {
        throw new Error("Invalid rate limit failure mode");
    }
}

export async function consumeRateLimit(
    key: string,
    policy: RateLimitPolicy
): Promise<RateLimitResult | null> {

    validatePolicy(policy);

    const strategy = strategies[policy.algorithm];

    try {
        return await strategy(key, policy);
    } catch (error) {
        if (policy.failureMode === "FAIL_OPEN") {
            return null;
        }

        throw new RateLimiterUnavailableError(error);
    }
}