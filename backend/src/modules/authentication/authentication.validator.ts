import { z } from "zod";
import { env } from "../../app/config/env.js";


const emailSchema = z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .email("Invalid email address");


const passwordSchema = z
    .string()
    .min(8, "Password must contain at least 8 characters")
    .max(128, "Password must not exceed 128 characters");


const otpSchema = z
    .string()
    .length(env.OTP_LENGTH, `OTP must contain ${env.OTP_LENGTH} digits`)
    .regex(/^\d+$/, "OTP must contain only digits");


// Registration

export const registerSchema = z.strictObject({
    name: z
        .string()
        .trim()
        .min(2, "Name must contain at least 2 characters")
        .max(100, "Name must not exceed 100 characters"),

    email: emailSchema,

    password: passwordSchema,
});


// Email verification

export const verifyEmailSchema = z.strictObject({
    email: emailSchema,
    password: passwordSchema,
    otp: otpSchema,
});


// Resend verification OTP

export const resendOtpSchema = z.strictObject({
    email: emailSchema,
    password: passwordSchema,
});

