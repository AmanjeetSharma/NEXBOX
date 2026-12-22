import jwt from "jsonwebtoken";

import {
    randomUUID,
    randomBytes,
    createHash,
    timingSafeEqual,
} from "node:crypto";

import { env } from "../../app/config/env.js";

const TOKEN_ISSUER = "nexbox";
const ACCESS_TOKEN_AUDIENCE = "nexbox-api";
const REFRESH_TOKEN_AUDIENCE = "nexbox-auth";

// TOKEN TYPES

export interface AccessTokenPayload {
    sub: string;
    sid: string;
    ver: number;
}

export interface RefreshTokenPayload {
    sub: string;
    sid: string;
    ver: number;
    jti: string;
}

// SESSION ID

export const generateSessionId = (): string => {
    return randomUUID();
};

// ACCESS TOKEN

export const generateAccessToken = (
    payload: AccessTokenPayload
): string => {
    return jwt.sign(
        {
            ...payload,
            type: "access",
        },
        env.JWT_ACCESS_SECRET,
        {
            algorithm: "HS256",
            expiresIn: env.JWT_ACCESS_TTL_SECONDS,
            issuer: TOKEN_ISSUER,
            audience: ACCESS_TOKEN_AUDIENCE,
        }
    );
};

export const verifyAccessToken = (
    token: string
): AccessTokenPayload => {

    const decoded = jwt.verify(
        token,
        env.JWT_ACCESS_SECRET,
        {
            algorithms: ["HS256"],
            issuer: TOKEN_ISSUER,
            audience: ACCESS_TOKEN_AUDIENCE,
        }
    );

    if (
        typeof decoded === "string" ||
        decoded.type !== "access" ||
        typeof decoded.sub !== "string" ||
        typeof decoded.sid !== "string" ||
        typeof decoded.ver !== "number" ||
        !Number.isSafeInteger(decoded.ver) ||
        decoded.ver < 0 ||
        typeof decoded.exp !== "number"
    ) {
        throw new jwt.JsonWebTokenError(
            "Invalid access token payload"
        );
    }

    return {
        sub: decoded.sub,
        sid: decoded.sid,
        ver: decoded.ver,
    };
};

// REFRESH TOKEN

export const generateRefreshToken = (
    payload: AccessTokenPayload,
    ttlSeconds: number
): string => {
    if (
        !Number.isSafeInteger(ttlSeconds) ||
        ttlSeconds <= 0 ||
        ttlSeconds > env.SESSION_IDLE_TTL_SECONDS
    ) {
        throw new Error("Invalid refresh token TTL");
    }

    return jwt.sign(
        {
            ...payload,
            type: "refresh",
        },
        env.JWT_REFRESH_SECRET,
        {
            algorithm: "HS256",
            expiresIn: ttlSeconds,
            issuer: TOKEN_ISSUER,
            audience: REFRESH_TOKEN_AUDIENCE,
            jwtid: randomUUID(),
        }
    );
};

export const verifyRefreshToken = (
    token: string
): RefreshTokenPayload => {
    const decoded = jwt.verify(
        token,
        env.JWT_REFRESH_SECRET,
        {
            algorithms: ["HS256"],
            issuer: TOKEN_ISSUER,
            audience: REFRESH_TOKEN_AUDIENCE,
        }
    );

    if (
        typeof decoded === "string" ||
        decoded.type !== "refresh" ||
        typeof decoded.sub !== "string" ||
        typeof decoded.sid !== "string" ||
        typeof decoded.ver !== "number" ||
        !Number.isSafeInteger(decoded.ver) ||
        decoded.ver < 0 ||
        typeof decoded.jti !== "string" ||
        typeof decoded.exp !== "number"
    ) {
        throw new jwt.JsonWebTokenError(
            "Invalid refresh token payload"
        );
    }

    return {
        sub: decoded.sub,
        sid: decoded.sid,
        ver: decoded.ver,
        jti: decoded.jti,
    };
};

// RANDOM TOKEN
export const generateRandomToken = (): string => {
    return randomBytes(32).toString("base64url");
};

// TOKEN HASHING
export const hashToken = (token: string): string => {
    return createHash("sha256")
        .update(token)
        .digest("hex");
};

export const verifyTokenHash = (
    token: string,
    expectedHash: string
): boolean => {
    if (!/^[a-fA-F0-9]{64}$/.test(expectedHash)) {
        return false;
    }

    const actual = Buffer.from(hashToken(token), "hex");
    const expected = Buffer.from(expectedHash, "hex");

    return timingSafeEqual(actual, expected);
};