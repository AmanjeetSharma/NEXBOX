import { readFileSync } from "node:fs";
import { LuaScriptExecutor } from "../lua-script.executor.js";
import type {
    RateLimitPolicy,
    RateLimitResult,
} from "../rate-limit.types.js";

const script = readFileSync(
    new URL(
        "../scripts/sliding-window-counter.lua",
        import.meta.url
    ),
    "utf-8"
);

const executor = new LuaScriptExecutor(script);

export async function slidingWindowCounter(
    key: string,
    policy: RateLimitPolicy
): Promise<RateLimitResult> {

    const result = await executor.execute(
        [key],
        [
            policy.limit,
            policy.windowSeconds * 1000,
        ]
    );

    if (
        !Array.isArray(result) ||
        result.length !== 3 ||
        !result.every(
            (value) =>
                typeof value === "number" &&
                Number.isSafeInteger(value)
        ) ||
        (result[0] !== 0 && result[0] !== 1) ||
        result[1] < 0 ||
        result[2] < 0
    ) {
        throw new Error("Invalid sliding window counter response");
    }

    const [allowed, remaining, retryAfterSeconds] = result;

    return {
        allowed: allowed === 1,
        limit: policy.limit,
        remaining,
        retryAfterSeconds,
    };
}