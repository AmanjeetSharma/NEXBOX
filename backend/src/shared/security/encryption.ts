import {
    randomBytes,
    createCipheriv,
    createDecipheriv,
} from "node:crypto";
import { env } from "../../app/config/env.js";

const ALGORITHM = "aes-256-gcm";

const KEY = Buffer.from(env.EMAIL_PAYLOAD_ENCRYPTION_KEY, "hex");

export function encryptEmailPayload(
    plaintext: string,
    context: string
): string {

    const iv = randomBytes(12);

    const cipher = createCipheriv(ALGORITHM, KEY, iv, {
        authTagLength: 16,
    });

    cipher.setAAD(Buffer.from(context, "utf8"));

    const encrypted = Buffer.concat([
        cipher.update(plaintext, "utf8"),
        cipher.final(),
    ]);

    const authTag = cipher.getAuthTag();

    return [
        "v1",
        iv.toString("hex"),
        authTag.toString("hex"),
        encrypted.toString("hex"),
    ].join(".");
}

export function decryptEmailPayload(
    payload: string,
    context: string
): string {

    const parts = payload.split(".");
    const [version, iv, authTag, encrypted] = parts;

    if (
        parts.length !== 4 ||
        version !== "v1" ||
        !iv ||
        !/^[a-f0-9]{24}$/.test(iv) ||
        !authTag ||
        !/^[a-f0-9]{32}$/.test(authTag) ||
        encrypted === undefined ||
        !/^(?:[a-f0-9]{2})*$/.test(encrypted)
    ) {
        throw new Error("Invalid encrypted email payload");
    }

    const decipher = createDecipheriv(
        ALGORITHM,
        KEY,
        Buffer.from(iv, "hex"),
        {
            authTagLength: 16,
        }
    );

    decipher.setAAD(Buffer.from(context, "utf8"));
    decipher.setAuthTag(Buffer.from(authTag, "hex"));

    return Buffer.concat([
        decipher.update(Buffer.from(encrypted, "hex")),
        decipher.final(),
    ]).toString("utf8");
}