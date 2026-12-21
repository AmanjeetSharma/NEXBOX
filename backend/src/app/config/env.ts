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
});

export const env = envSchema.parse(process.env);
