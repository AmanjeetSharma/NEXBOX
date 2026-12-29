import { randomUUID } from "node:crypto";

import { env } from "../../app/config/env.js";

import { redis } from "../../infrastructure/redis/redis.client.js";
import { RedisKeys } from "../../infrastructure/redis/redis.keys.js";
import { RedisTTL } from "../../infrastructure/redis/redis.ttl.js";

import {
    generateOtp,
    hashOtp,
    verifyOtp,
    type OtpPurpose,
} from "../../shared/security/otp.js";

import type {
    OtpChallenge,
    GeneratedOtpChallenge,
    OtpVerificationResult,
} from "./authentication.types.js";


// LUA: STORE OTP

const STORE_OTP_SCRIPT = `
    if redis.call("EXISTS", KEYS[2]) == 1 then
        return 0
    end

    redis.call("SET", KEYS[1], ARGV[1], "PXAT", ARGV[2])
    redis.call("SET", KEYS[2], "1", "EX", ARGV[3])

    return 1
`;


// LUA: VERIFY AND CONSUME OTP

const VERIFY_OTP_SCRIPT = `
    local raw = redis.call("GET", KEYS[1])

    if not raw then
        return "EXPIRED"
    end

    local challenge = cjson.decode(raw)

    if challenge.challengeId ~= ARGV[1] then
        return "REPLACED"
    end

    local maxAttempts = tonumber(ARGV[3])

    if challenge.attempts >= maxAttempts then
        redis.call("DEL", KEYS[1])
        return "ATTEMPTS_EXCEEDED"
    end

    if ARGV[2] == "1" then
        redis.call("DEL", KEYS[1])
        return "VERIFIED"
    end

    challenge.attempts = challenge.attempts + 1

    if challenge.attempts >= maxAttempts then
        redis.call("DEL", KEYS[1])
        return "ATTEMPTS_EXCEEDED"
    end

    redis.call(
        "SET",
        KEYS[1],
        cjson.encode(challenge),
        "KEEPTTL"
    )

    return "INVALID"
`;


// RESOLVE REDIS KEYS

function getOtpKeys(
    userId: string,
    purpose: OtpPurpose
) {
    return purpose === "EMAIL_VERIFICATION"
        ? {
            challenge: RedisKeys.auth.emailVerificationOtp(userId),
            cooldown: RedisKeys.auth.emailVerificationCooldown(userId),
        }
        : {
            challenge: RedisKeys.auth.passwordResetOtp(userId),
            cooldown: RedisKeys.auth.passwordResetCooldown(userId),
        };
}


// CREATE OTP CHALLENGE

export function createOtpChallenge(
    userId: string,
    purpose: OtpPurpose
): GeneratedOtpChallenge {

    const otp = generateOtp();

    return {
        otp,
        challenge: {
            challengeId: randomUUID(),
            otpHash: hashOtp(otp, userId, purpose),
            attempts: 0,
            expiresAt: Date.now() + RedisTTL.auth.OTP * 1000,
        },
    };
}


// STORE OTP CHALLENGE

export async function storeOtpChallenge(
    userId: string,
    purpose: OtpPurpose,
    challenge: OtpChallenge
): Promise<boolean> {

    const keys = getOtpKeys(userId, purpose);

    if (challenge.expiresAt <= Date.now()) {
        throw new Error("Cannot store expired OTP challenge");
    }

    const result = await redis.eval(
        STORE_OTP_SCRIPT,
        2,
        keys.challenge,
        keys.cooldown,
        JSON.stringify(challenge),
        challenge.expiresAt,
        RedisTTL.auth.OTP_RESEND_COOLDOWN
    );

    return result === 1;
}


// GET OTP CHALLENGE

export async function getOtpChallenge(
    userId: string,
    purpose: OtpPurpose
): Promise<OtpChallenge | null> {

    const { challenge } = getOtpKeys(userId, purpose);

    const value = await redis.get(challenge);

    return value
        ? JSON.parse(value) as OtpChallenge
        : null;
}


// VERIFY AND CONSUME OTP

export async function verifyAndConsumeOtp(
    userId: string,
    purpose: OtpPurpose,
    otp: string
): Promise<OtpVerificationResult> {

    const challenge = await getOtpChallenge(userId, purpose);

    if (!challenge) {
        return "EXPIRED";
    }

    const isValid = verifyOtp(
        otp,
        userId,
        purpose,
        challenge.otpHash
    );

    const keys = getOtpKeys(userId, purpose);

    return await redis.eval(
        VERIFY_OTP_SCRIPT,
        1,
        keys.challenge,
        challenge.challengeId,
        isValid ? "1" : "0",
        env.OTP_MAX_ATTEMPTS
    ) as OtpVerificationResult;
}