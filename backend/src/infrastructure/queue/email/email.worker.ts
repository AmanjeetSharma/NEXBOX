import { Worker, UnrecoverableError } from "bullmq";
import type { Redis } from "ioredis";
import { z } from "zod";

import { logger } from "../../../app/config/logger.js";
import { decryptEmailPayload } from "../../../shared/security/encryption.js";

import { emailRepository } from "../../email/email.repository.js";

import { QUEUE_PREFIX, QueueNames } from "../queue.constants.js";

import { processEmailVerification } from "./processors/email-verification.processor.js";
import { processPasswordReset } from "./processors/password-reset.processor.js";

import type {
    EmailJobData,
    EmailJobName,
    EmailJobResult,
    AuthEmailProcessorInput,
} from "./email.types.js";


const authEmailPayloadSchema = z.object({
    name: z.string().min(1),
    otp: z.string().regex(/^\d+$/),
});


export function createEmailWorker(connection: Redis) {

    const worker = new Worker<
        EmailJobData,
        EmailJobResult,
        EmailJobName
    >(
        QueueNames.EMAIL,

        async (job): Promise<EmailJobResult> => {

            const { emailId } = job.data;

            const email = await emailRepository.findById(emailId);

            // 1. Check delivery status

            if (!email || email.status !== "PENDING") {
                return { status: "skipped" };
            }

            // 2. Check expiration

            if (
                email.expiresAt &&
                email.expiresAt <= new Date()
            ) {
                await emailRepository.markSkipped(
                    emailId,
                    "EMAIL_EXPIRED"
                );

                return { status: "skipped" };
            }

            // 3. Decrypt and validate payload

            let input: AuthEmailProcessorInput;

            try {

                if (
                    !email.encryptedPayload ||
                    !email.challengeId ||
                    !email.expiresAt
                ) {
                    throw new Error("Missing email payload");
                }

                const aad = JSON.stringify([
                    email.userId,
                    email.type,
                    email.challengeId,
                ]);

                const plaintext = decryptEmailPayload(
                    email.encryptedPayload,
                    aad
                );

                const payload = authEmailPayloadSchema.parse(
                    JSON.parse(plaintext)
                );

                input = {
                    ...payload,
                    recipient: email.recipient,
                    expiresInMinutes: Math.max(
                        1,
                        Math.ceil(
                            (email.expiresAt.getTime() - Date.now())
                            / 60_000
                        )
                    ),
                };

            } catch {

                await emailRepository.markFailed(
                    emailId,
                    "INVALID_EMAIL_PAYLOAD"
                );

                throw new UnrecoverableError(
                    "Invalid email payload"
                );
            }

            // 4. Increment delivery attempts

            const updated =
                await emailRepository.incrementAttempts(emailId);

            if (!updated) {
                return { status: "skipped" };
            }

            // 5. Process email

            try {

                const result =
                    email.type === "EMAIL_VERIFICATION"
                        ? await processEmailVerification(input)
                        : await processPasswordReset(input);

                await emailRepository.markSent(
                    emailId,
                    result.messageId
                );

                return {
                    status: "sent",
                    messageId: result.messageId,
                };

            } catch (error) {

                const maxAttempts = job.opts.attempts ?? 1;

                const isFinalAttempt =
                    job.attemptsMade + 1 >= maxAttempts;

                if (isFinalAttempt) {

                    await emailRepository.markFailed(
                        emailId,
                        "EMAIL_DELIVERY_FAILED"
                    );

                } else {

                    await emailRepository.recordFailure(
                        emailId,
                        "EMAIL_DELIVERY_FAILED"
                    );
                }

                throw error;
            }
        },

        {
            connection,
            prefix: QUEUE_PREFIX,
            concurrency: 5,
            autorun: false,
        }
    );


    // Worker lifecycle events

    worker.on("completed", (job, result) => {

        logger.info(
            {
                jobId: job.id,
                emailId: job.data.emailId,
                status: result.status,
            },
            "Email job completed"
        );
    });


    worker.on("failed", (job, error) => {

        logger.warn(
            {
                jobId: job?.id,
                emailId: job?.data.emailId,
                attemptsMade: job?.attemptsMade,
                errorName: error.name,
            },
            "Email job failed"
        );
    });


    worker.on("error", (error) => {

        logger.error(
            { errorName: error.name },
            "Email worker error"
        );
    });


    return worker;
}