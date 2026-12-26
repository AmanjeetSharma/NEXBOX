import { EmailJobNames } from "../queue.constants.js";


export type EmailJobName = typeof EmailJobNames[keyof typeof EmailJobNames];

export interface EmailJobData {
    emailId: string;
}

export interface EmailJobResult {
    status: "sent" | "skipped";
    messageId?: string;
}


export interface AuthEmailPayload {
    name: string;
    otp: string;
}

export interface AuthEmailProcessorInput extends AuthEmailPayload {
    recipient: string;
    expiresInMinutes: number;
}