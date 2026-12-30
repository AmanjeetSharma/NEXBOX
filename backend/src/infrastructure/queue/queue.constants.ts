export const QUEUE_PREFIX = "nexbox:queue";

export const QueueNames = {
    EMAIL: "email",
    CLEANUP: "cleanup",
} as const;

export const EmailJobNames = {
    EMAIL_VERIFICATION: "email-verification",
    PASSWORD_RESET: "password-reset"
} as const;

export const CleanupJobNames = {
    UNVERIFIED_USER: "unverified-user",
} as const;