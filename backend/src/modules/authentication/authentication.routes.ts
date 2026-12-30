import { Router } from "express";

import {
    authenticationController,
} from "./authentication.controller.js";

import {
    registerSchema,
    verifyEmailSchema,
    resendOtpSchema,
} from "./authentication.validator.js";

import {
    validate,
} from "../../middlewares/validate.middleware.js";

import {
    authRateLimiter,
    authAccountRateLimiter,
} from "../../middlewares/rate-limit.middleware.js";


const router = Router();


// Registration
router.post(
    "/register",
    authRateLimiter("register"),
    validate(registerSchema),
    authAccountRateLimiter("register"),
    authenticationController.register
);

// Email Verification
router.post(
    "/verify-email",
    authRateLimiter("verifyEmail"),
    validate(verifyEmailSchema),
    authAccountRateLimiter("verifyEmail"),
    authenticationController.verifyEmail
);

// RESEND OTP
router.post(
    "/resend-otp",
    authRateLimiter("resendOtp"),
    validate(resendOtpSchema),
    authAccountRateLimiter("resendOtp"),
    authenticationController.resendOtp
);


export default router;