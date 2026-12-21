import { Redis } from "ioredis";
import { env } from "../../app/config/env.js";
import { logger } from "../../app/config/logger.js";


export const createQueueProducerConnection = (): Redis => {

    const connection = new Redis(env.REDIS_URL, {

        connectionName: "nexbox-queue-producer",

        lazyConnect: true,

        maxRetriesPerRequest: 1,

        enableReadyCheck: true,

        enableOfflineQueue: false,

        connectTimeout: 10_000,

        commandTimeout: 5_000,

        retryStrategy: (times: number): number => {
            return Math.min(
                100 * Math.pow(2, times - 1),
                5000
            );
        }

    });

    connection.on("error", (error: Error) => {
        logger.error(
            { err: error },
            "Queue producer Redis connection error"
        );
    });

    return connection;
};


export const createQueueWorkerConnection = (): Redis => {

    const connection = new Redis(env.REDIS_URL, {

        connectionName: "nexbox-queue-worker",

        lazyConnect: true,

        maxRetriesPerRequest: null,

        enableReadyCheck: true,

        enableOfflineQueue: true,

        connectTimeout: 10_000,

        retryStrategy: (times: number): number => {
            return Math.min(
                100 * Math.pow(2, times - 1),
                5000
            );
        }

    });

    connection.on("error", (error: Error) => {
        logger.error(
            { err: error },
            "Queue worker Redis connection error"
        );
    });

    return connection;
};