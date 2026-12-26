import type { EmailType } from "../../generated/prisma/client.js";

export type { EmailType };

// SMTP

export interface SendEmailOptions {
    to: string;
    subject: string;
    text: string;
    html?: string;
}

export interface SendEmailResult {
    messageId: string;
    accepted: string[];
    rejected: string[];
}

export interface EmailService {
    send(options: SendEmailOptions): Promise<SendEmailResult>;
}

// Templates

export type EmailTemplate = Omit<SendEmailOptions, "to">;

// Email Delivery

export interface CreateEmailDeliveryInput {
    userId: string;
    recipient: string;
    type: EmailType;

    challengeId?: string;
    encryptedPayload?: string;
    expiresAt?: Date;
}