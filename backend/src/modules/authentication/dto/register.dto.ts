import type { z } from "zod";

import type {
    registerSchema,
    verifyEmailSchema,
    resendOtpSchema,
} from "../authentication.validator.js";


export type RegisterDto = z.infer<typeof registerSchema>;

export type VerifyEmailDto = z.infer<typeof verifyEmailSchema>;

export type ResendOtpDto = z.infer<typeof resendOtpSchema>;