import { createHash } from "node:crypto";
import { redis } from "../redis.client.js";

export class LuaScriptExecutor {
    private readonly sha: string;

    constructor(private readonly script: string) {
        this.sha = createHash("sha1")
            .update(script)
            .digest("hex");
    }

    async execute(
        keys: string[],
        args: (string | number)[]
    ): Promise<unknown> {
        try {
            return await redis.evalsha(
                this.sha,
                keys.length,
                ...keys,
                ...args
            );
        } catch (error) {
            if (
                error instanceof Error &&
                error.message.startsWith("NOSCRIPT")
            ) {
                return await redis.eval(
                    this.script,
                    keys.length,
                    ...keys,
                    ...args
                );
            }

            throw error;
        }
    }
}