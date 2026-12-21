const PREFIX = "nexbox" as const;

export const RedisKeys = {
    auth: {
        // Sessions
        session: (sessionId: string) => `${PREFIX}:auth:session:${sessionId}`,

        userSessions: (userId: string) => `${PREFIX}:auth:sessions:${userId}`,

        // Email verification
        emailVerificationOtp: (userId: string) => `${PREFIX}:auth:otp:verify:${userId}`,

        emailVerificationCooldown: (userId: string) => `${PREFIX}:auth:cooldown:verify:${userId}`,

        // Password reset
        passwordResetOtp: (userId: string) => `${PREFIX}:auth:otp:reset:${userId}`,

        passwordResetCooldown: (userId: string) => `${PREFIX}:auth:cooldown:reset:${userId}`,

        passwordResetToken: (tokenHash: string) => `${PREFIX}:auth:reset:${tokenHash}`,
    },

    // Rate limiting
    rateLimit: {
        global: (identifier: string) => `${PREFIX}:rate:global:${identifier}`,

        login: (identifier: string) => `${PREFIX}:rate:login:${identifier}`,

        register: (identifier: string) => `${PREFIX}:rate:register:${identifier}`,

        otp: (identifier: string) => `${PREFIX}:rate:otp:${identifier}`,

        passwordReset: (identifier: string) => `${PREFIX}:rate:reset:${identifier}`,
    },
} as const;