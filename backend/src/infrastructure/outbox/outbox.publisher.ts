import { z } from "zod";
import type {
    OutboxEvent,
    Prisma,
} from "../../generated/prisma/client.js";
import { emailRepository } from "../email/email.repository.js";
import type { EmailProducer } from "../queue/email/email.producer.js";


const emailRequestedPayloadSchema = z.object({
    emailId: z.uuid(),
});


export class OutboxPublisher {

    constructor(private readonly emailProducer: EmailProducer) { }


    async publish(
        event: OutboxEvent,
        tx: Prisma.TransactionClient
    ): Promise<void> {

        switch (event.type) {

            case "EMAIL_REQUESTED":
                await this.publishEmailRequested(event, tx);
                return;

            default:
                throw new Error("Unsupported outbox event type");
        }
    }


    private async publishEmailRequested(
        event: OutboxEvent,
        tx: Prisma.TransactionClient
    ): Promise<void> {

        const { emailId } =
            emailRequestedPayloadSchema.parse(event.payload);

        const email = await emailRepository.findById(emailId, tx);

        if (!email || email.status !== "PENDING") {
            return;
        }

        switch (email.type) {

            case "EMAIL_VERIFICATION":

                await this.emailProducer.enqueueVerificationEmail({
                    emailId,
                });

                return;


            case "PASSWORD_RESET":

                await this.emailProducer.enqueuePasswordResetEmail({
                    emailId,
                });

                return;


            default:
                throw new Error("Unsupported email type");
        }
    }
}