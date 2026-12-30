import { Queue } from "bullmq";
import type { Redis } from "ioredis";

import {
    QUEUE_PREFIX,
    QueueNames,
} from "../queue.constants.js";

import { defaultJobOptions } from "../queue.config.js";

import type {
    CleanupJobData,
    CleanupJobResult,
    CleanupJobName,
} from "./cleanup.types.js";


export function createCleanupQueue(connection: Redis) {

    return new Queue<
        CleanupJobData,
        CleanupJobResult,
        CleanupJobName
    >(
        QueueNames.CLEANUP,
        {
            connection,
            prefix: QUEUE_PREFIX,
            defaultJobOptions,
        }
    );
}