import {
    randomInt,
    createHmac,
    timingSafeEqual,
} from "node:crypto";
import { env } from "../../app/config/env.js";

export type OtpPurpose = "EMAIL_VERIFICATION" | "PASSWORD_RESET";

// GENERATE OTP
export const generateOtp = (): string => {
    const length = env.OTP_LENGTH;

    return randomInt(0, 10 ** length)
        .toString()
        .padStart(length, "0");
};

// HASH OTP
export const hashOtp = (
    otp: string,
    userId: string,
    purpose: OtpPurpose
): string => {
    return createHmac("sha256", env.OTP_SECRET)
        .update(JSON.stringify([userId, purpose, otp]))
        .digest("hex");
};

// VERIFY OTP
export const verifyOtp = (
    otp: string,
    userId: string,
    purpose: OtpPurpose,
    expectedHash: string
): boolean => {
    const actual = Buffer.from(
        hashOtp(otp, userId, purpose),
        "hex"
    );

    const expected = Buffer.from(expectedHash, "hex");

    if (actual.length !== expected.length) {
        return false;
    }

    return timingSafeEqual(actual, expected);
};