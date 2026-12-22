import argon2 from "argon2";

const PASSWORD_HASH_OPTIONS = {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
} as const;

export const hashPassword = async (password: string): Promise<string> => {

    return argon2.hash(password, PASSWORD_HASH_OPTIONS);
};

export const verifyPassword = async (password: string, passwordHash: string): Promise<boolean> => {

    return argon2.verify(passwordHash, password);
};

export const needsPasswordRehash = (passwordHash: string): boolean => {

    return argon2.needsRehash(
        passwordHash,
        PASSWORD_HASH_OPTIONS
    );
};