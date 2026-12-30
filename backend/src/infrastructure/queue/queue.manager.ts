import { logger } from "../../app/config/logger.js";

import {
    createQueueProducerConnection,
    createQueueWorkerConnection,
} from "./queue.connection.js";

import { createEmailQueue } from "./email/email.queue.js";
import { EmailProducer } from "./email/email.producer.js";
import { createEmailWorker } from "./email/email.worker.js";

import { OutboxPublisher } from "../outbox/outbox.publisher.js";
import { OutboxRelay } from "../outbox/outbox.relay.js";

import { createCleanupQueue } from "./cleanup/cleanup.queue.js";
import { createCleanupWorker } from "./cleanup/cleanup.worker.js";
import { scheduleCleanupJobs } from "./cleanup/cleanup.scheduler.js";

class QueueManager {

    private producerConnection: ReturnType<typeof createQueueProducerConnection> | null = null;

    private workerConnection: ReturnType<typeof createQueueWorkerConnection> | null = null;

    private emailQueue: ReturnType<typeof createEmailQueue> | null = null;

    private emailWorker: ReturnType<typeof createEmailWorker> | null = null;

    private outboxRelay: OutboxRelay | null = null;

    private cleanupQueue: ReturnType<typeof createCleanupQueue> | null = null;

    private cleanupWorker: ReturnType<typeof createCleanupWorker> | null = null;

    private started = false;



    async start(): Promise<void> {

        if (this.started) {
            return;
        }

        logger.info("Initializing queue infrastructure");


        // 1. Initialize Redis connections

        this.producerConnection = createQueueProducerConnection();
        this.workerConnection = createQueueWorkerConnection();

        await Promise.all([
            this.producerConnection.connect(),
            this.workerConnection.connect(),
        ]);


        // 2. Initialize email queue and producer

        this.emailQueue = createEmailQueue(
            this.producerConnection
        );

        const emailProducer = new EmailProducer(
            this.emailQueue
        );

        await this.emailQueue.waitUntilReady();


        // 3. Initialize email worker

        this.emailWorker = createEmailWorker(
            this.workerConnection
        );

        await this.emailWorker.waitUntilReady();


        // 4. Initialize Outbox infrastructure

        const outboxPublisher = new OutboxPublisher(
            emailProducer
        );

        this.outboxRelay = new OutboxRelay(
            outboxPublisher
        );

        // 5. Initialize cleanup queue and worker

        this.cleanupQueue = createCleanupQueue(
            this.producerConnection
        );

        await this.cleanupQueue.waitUntilReady();


        this.cleanupWorker = createCleanupWorker(
            this.workerConnection
        );

        await this.cleanupWorker.waitUntilReady();


        await scheduleCleanupJobs(this.cleanupQueue);


        // 6. Start background processing

        void this.emailWorker.run().catch((error: unknown) => {

            logger.error(
                { err: error },
                "Email worker execution failed"
            );
        });

        void this.cleanupWorker.run().catch((error: unknown) => {
            logger.error(
                { err: error },
                "Cleanup worker execution failed"
            );
        });

        this.outboxRelay.start();

        this.started = true;

        logger.info("Queue infrastructure started");
    }


    async stop(): Promise<void> {

        logger.info("Stopping queue infrastructure");

        this.started = false;

        try {

            // 1. Stop publishing new jobs

            await this.outboxRelay?.stop();

        } finally {

            try {

                // 2. Wait for active email jobs

                try {
                    await this.emailWorker?.close();
                } finally {
                    await this.cleanupWorker?.close();
                }

            } finally {

                try {

                    // 3. Close queue resources

                    try {
                        await this.emailQueue?.close();
                    } finally {
                        await this.cleanupQueue?.close();
                    }

                } finally {

                    // 4. Close owned Redis connections

                    this.workerConnection?.disconnect();
                    this.producerConnection?.disconnect();

                    this.outboxRelay = null;
                    this.emailWorker = null;
                    this.emailQueue = null;
                    this.workerConnection = null;
                    this.producerConnection = null;
                    this.cleanupWorker = null;
                    this.cleanupQueue = null;
                }
            }
        }

        logger.info("Queue infrastructure stopped");
    }
}


export const queueManager = new QueueManager();