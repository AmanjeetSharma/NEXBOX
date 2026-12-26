import { prisma } from "../../app/config/database.js";
import { logger } from "../../app/config/logger.js";

import type {
    OutboxEvent,
    Prisma,
} from "../../generated/prisma/client.js";

import { OUTBOX_CONFIG } from "./outbox.constants.js";
import { outboxRepository } from "./outbox.repository.js";

import type { OutboxPublisher } from "./outbox.publisher.js";


export class OutboxRelay {

    private running = false;

    private timer: ReturnType<typeof setTimeout> | null = null;

    private activeCycle: Promise<void> | null = null;


    constructor(
        private readonly publisher: OutboxPublisher
    ) { }


    // Lifecycle

    start(): void {

        if (this.running || this.activeCycle) {
            return;
        }

        this.running = true;

        logger.info("Outbox relay started");

        this.scheduleNextCycle(0);
    }


    async stop(): Promise<void> {

        this.running = false;

        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = null;
        }

        await this.activeCycle;

        logger.info("Outbox relay stopped");
    }


    // Polling

    private scheduleNextCycle(
        delay: number = OUTBOX_CONFIG.POLL_INTERVAL_MS
    ): void {

        if (!this.running) {
            return;
        }

        this.timer = setTimeout(() => {

            this.timer = null;

            this.activeCycle = this.processBatch()
                .catch((error: unknown) => {

                    logger.error(
                        {
                            errorName: error instanceof Error
                                ? error.name
                                : "UnknownError"
                        },
                        "Outbox relay cycle failed"
                    );

                })
                .finally(() => {

                    this.activeCycle = null;

                    this.scheduleNextCycle();
                });

        }, delay);
    }


    // Batch processing

    private async processBatch(): Promise<void> {

        for (
            let i = 0;
            i < OUTBOX_CONFIG.BATCH_SIZE && this.running;
            i++
        ) {

            const processed = await prisma.$transaction(
                async (tx) => {

                    const [event] =
                        await outboxRepository.findPendingBatch(
                            1,
                            tx
                        );

                    if (!event) {
                        return false;
                    }

                    await this.processEvent(event, tx);

                    return true;
                },
                {
                    maxWait: 5_000,
                    timeout: 10_000,
                }
            );

            if (!processed) {
                break;
            }
        }
    }


    // Event processing

    private async processEvent(
        event: OutboxEvent,
        tx: Prisma.TransactionClient
    ): Promise<void> {

        try {

            await this.publisher.publish(event, tx);

        } catch (error) {

            await this.handleFailure(event, error, tx);

            return;
        }

        await outboxRepository.markPublished(
            event.id,
            tx
        );
    }


    // Retry handling

    private async handleFailure(
        event: OutboxEvent,
        error: unknown,
        tx: Prisma.TransactionClient
    ): Promise<void> {

        const attempt = event.attempts + 1;

        const reason = error instanceof Error
            ? error.name
            : "UnknownError";


        if (attempt >= OUTBOX_CONFIG.MAX_ATTEMPTS) {

            await outboxRepository.markFailed(
                event.id,
                reason,
                tx
            );

            logger.error(
                {
                    eventId: event.id,
                    attempt,
                    reason,
                },
                "Outbox publication attempts exhausted"
            );

            return;
        }


        const delay = this.calculateRetryDelay(attempt);

        const availableAt = new Date(Date.now() + delay);

        await outboxRepository.scheduleRetry(
            event.id,
            reason,
            availableAt,
            tx
        );

        logger.warn(
            {
                eventId: event.id,
                attempt,
                availableAt,
                reason,
            },
            "Outbox publication retry scheduled"
        );
    }


    private calculateRetryDelay(attempt: number): number {

        return Math.min(OUTBOX_CONFIG.BASE_RETRY_DELAY_MS * 2 ** (attempt - 1), OUTBOX_CONFIG.MAX_RETRY_DELAY_MS);
    }
}