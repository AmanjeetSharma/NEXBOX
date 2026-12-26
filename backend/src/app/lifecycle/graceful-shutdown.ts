import type { Server } from "node:http";

import { logger } from "../config/logger.js";
import { disconnectDatabase } from "../config/database.js";
import { disconnectRedis } from "../../infrastructure/redis/redis.client.js";
import { closeEmailTransporter } from "../../infrastructure/email/email.transporter.js";
import { queueManager } from "../../infrastructure/queue/index.js";

let isShuttingDown = false;

const SHUTDOWN_TIMEOUT = 15_000;
const HTTP_DRAIN_TIMEOUT = 10_000;

export const cleanupInfrastructure = async (): Promise<void> => {

    let hasFailed = false;

    // Stoping background processing before closing dependencies

    try {

        await queueManager.stop();

    } catch (error) {

        hasFailed = true;

        logger.error(
            { err: error, service: "Queue Manager" },
            "Infrastructure cleanup failed"
        );
    }


    // Closing remaining infrastructure

    const results = await Promise.allSettled([

        disconnectRedis(),

        disconnectDatabase(),

        Promise.resolve().then(() => closeEmailTransporter())

    ]);

    const services = ["Redis", "PostgreSQL", "SMTP"];

    results.forEach((result, index) => {

        if (result.status === "rejected") {

            hasFailed = true;

            logger.error(
                {
                    err: result.reason,
                    service: services[index]
                },
                "Infrastructure cleanup failed"
            );
        }
    });

    if (hasFailed) {
        throw new Error("Infrastructure cleanup failed");
    }
};

export const gracefulShutdown = async (
    server: Server,
    signal: string
): Promise<void> => {

    if (isShuttingDown) return;

    isShuttingDown = true;

    logger.info(
        { signal },
        "Graceful shutdown initiated"
    );

    const forceShutdown = setTimeout(() => {
        logger.fatal("Graceful shutdown timed out");
        process.exit(1);
    }, SHUTDOWN_TIMEOUT);

    forceShutdown.unref();

    let exitCode = 0;

    try {
        logger.info("Closing HTTP server");

        const drainTimer = setTimeout(() => {

            logger.warn("HTTP drain timeout reached, closing remaining connections");

            server.closeAllConnections();

        }, HTTP_DRAIN_TIMEOUT);

        drainTimer.unref();

        try {

            await new Promise<void>((resolve, reject) => {

                server.close((error) => {

                    if (error) {
                        return reject(error);
                    }

                    resolve();
                });

                server.closeIdleConnections();
            });

        } finally {
            clearTimeout(drainTimer);
        }

        logger.info("HTTP server closed");

    } catch (error) {

        exitCode = 1;

        logger.error(
            { err: error },
            "HTTP server shutdown failed"
        );
    }

    try {
        await cleanupInfrastructure();

    } catch (error) {
        exitCode = 1;

        logger.error(
            { err: error },
            "Infrastructure shutdown failed"
        );
    }

    clearTimeout(forceShutdown);

    if (exitCode === 0) {
        logger.info("Application shut down successfully");
    }

    process.exit(exitCode);
};