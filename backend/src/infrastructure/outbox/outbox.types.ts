import type {
    OutboxEventType,
    Prisma,
} from "../../generated/prisma/client.js";

export type { OutboxEventType };

export interface EmailRequestedPayload {
    emailId: string;
}

export interface CreateOutboxEventInput {
    type: OutboxEventType;
    payload: Prisma.InputJsonObject;
    availableAt?: Date;
}