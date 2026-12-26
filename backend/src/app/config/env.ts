import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
    NODE_ENV: z
        .enum(["development", "production", "test"])
        .default("development"),

    PORT: z.coerce.number().int().positive().default(5000),

    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

    LOG_LEVEL: z
        .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
        .default("info"),

    CLIENT_ORIGIN: z.url().default("http://localhost:5173"),

    REDIS_URL: z.url().refine((value) => value.startsWith("redis://") || value.startsWith("rediss://"), "Invalid Redis connection URL"),


    // Email / SMTP Configuration

    SMTP_HOST: z.string().min(1),

    SMTP_PORT: z.coerce.number()
        .int()
        .min(1)
        .max(65535),

    SMTP_SECURE: z.enum(["true", "false"])
        .default("false")
        .transform((value) => value === "true"),

    SMTP_USER: z.string().default(""),

    SMTP_PASSWORD: z.string().default(""),

    EMAIL_FROM_NAME: z.string().min(1),

    EMAIL_FROM_ADDRESS: z.email(),


    // Authentication Configuration

    JWT_ACCESS_SECRET: z.string().min(64),

    JWT_REFRESH_SECRET: z.string().min(64),

    JWT_ACCESS_TTL_SECONDS: z.coerce.number()
        .int()
        .positive()
        .default(900),

    // Session Configuration

    SESSION_IDLE_TTL_SECONDS: z.coerce.number()
        .int()
        .positive()
        .default(604800),

    SESSION_ABSOLUTE_TTL_SECONDS: z.coerce.number()
        .int()
        .positive()
        .default(2592000),

    // OTP Configuration

    OTP_SECRET: z.string().min(64),

    OTP_LENGTH: z.coerce.number()
        .int()
        .min(6)
        .max(8)
        .default(6),

    OTP_TTL_SECONDS: z.coerce.number()
        .int()
        .positive()
        .default(600),

    OTP_MAX_ATTEMPTS: z.coerce.number()
        .int()
        .positive()
        .default(5),

    OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number()
        .int()
        .positive()
        .default(60),

    // Password Reset Configuration

    PASSWORD_RESET_TTL_SECONDS: z.coerce.number()
        .int()
        .positive()
        .default(300),

    // Email Encryption Key

    EMAIL_PAYLOAD_ENCRYPTION_KEY: z.string()
        .regex(/^[a-fA-F0-9]{64}$/, "Invalid email encryption key"),

    // Cloudinary
    CLOUDINARY_CLOUD_NAME: z.string().min(1),
    CLOUDINARY_API_KEY: z.string().min(1),
    CLOUDINARY_API_SECRET: z.string().min(1),
});

export const env = envSchema.parse(process.env);
