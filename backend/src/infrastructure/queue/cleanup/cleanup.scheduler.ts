import { logger } from "../../../app/config/logger.js";

import { CleanupJobNames } from "../queue.constants.js";
import { defaultJobOptions } from "../queue.config.js";

import type {
    createCleanupQueue,
} from "./cleanup.queue.js";


const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;


export async function scheduleCleanupJobs(
    queue: ReturnType<typeof createCleanupQueue>
): Promise<void> {

    await queue.upsertJobScheduler(
        CleanupJobNames.UNVERIFIED_USER,
        {
            every: CLEANUP_INTERVAL_MS,
        },
        {
            name: CleanupJobNames.UNVERIFIED_USER,
            data: {},
            opts: defaultJobOptions,
        }
    );

    logger.info(
        {
            schedulerId: "unverified-user-cleanup",
            intervalMs: CLEANUP_INTERVAL_MS,
        },
        "Cleanup job scheduler initialized"
    );
}