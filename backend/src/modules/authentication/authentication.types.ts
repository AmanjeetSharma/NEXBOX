export interface CreateUserInput {
    name: string;
    email: string;
    passwordHash: string;
}

export interface OtpChallenge {
    challengeId: string;
    otpHash: string;
    attempts: number;
    expiresAt: number;
}

export interface GeneratedOtpChallenge {
    otp: string;
    challenge: OtpChallenge;
}

export type OtpVerificationResult = "VERIFIED" | "INVALID" | "EXPIRED" | "REPLACED" | "ATTEMPTS_EXCEEDED";

export type RegistrationResult = "CREATED" | "OTP_RESENT";

export type VerifyEmailResult = "VERIFIED" | "ALREADY_VERIFIED";

