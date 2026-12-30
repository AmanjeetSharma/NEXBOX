import { Worker, UnrecoverableError } from "bullmq";
import type { Redis } from "ioredis";

import { logger } from "../../../app/config/logger.js";

import {
    QUEUE_PREFIX,
    QueueNames,
    CleanupJobNames,
} from "../queue.constants.js";

import {
    processUnverifiedUsers,
} from "./processors/unverified-user.processor.js";

import type {
    CleanupJobData,
    CleanupJobResult,
    CleanupJobName,
} from "./cleanup.types.js";


export function createCleanupWorker(connection: Redis) {

    const worker = new Worker<
        CleanupJobData,
        CleanupJobResult,
        CleanupJobName
    >(
        QueueNames.CLEANUP,

        async (job): Promise<CleanupJobResult> => {

            switch (job.name) {

                case CleanupJobNames.UNVERIFIED_USER:
                    return processUnverifiedUsers();

                default:
                    throw new UnrecoverableError(
                        "Unsupported cleanup job"
                    );
            }
        },

        {
            connection,
            prefix: QUEUE_PREFIX,
            concurrency: 1,
            autorun: false,
        }
    );


    worker.on("completed", (job, result) => {

        logger.info(
            {
                jobId: job.id,
                jobName: job.name,
                scanned: result.scanned,
                deleted: result.deleted,
            },
            "Cleanup job completed"
        );
    });


    worker.on("failed", (job, error) => {

        logger.warn(
            {
                jobId: job?.id,
                jobName: job?.name,
                errorName: error.name,
                attemptsMade: job?.attemptsMade,
            },
            "Cleanup job failed"
        );
    });


    worker.on("error", (error) => {

        logger.error(
            { errorName: error.name },
            "Cleanup worker error"
        );
    });


    return worker;
}