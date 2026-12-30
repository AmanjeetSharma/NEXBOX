import { prisma } from "../../../../app/config/database.js";

import type {
    Prisma,
} from "../../../../generated/prisma/client.js";

import {
    getOtpChallenge,
} from "../../../../modules/authentication/authentication.helper.js";

import type {
    CleanupJobResult,
} from "../cleanup.types.js";


const RETENTION_MS = 24 * 60 * 60 * 1000;

const BATCH_SIZE = 100;


export async function processUnverifiedUsers(): Promise<CleanupJobResult> {

    const cutoff = new Date(Date.now() - RETENTION_MS);


    // 1. Determine eligible users

    const eligibility: Prisma.UserWhereInput = {
        emailVerifiedAt: null,
        createdAt: {
            lte: cutoff,
        },
        status: "ACTIVE",
        role: "USER",
        avatarUrl: null,
        avatarPublicId: null,
        sessions: {
            none: {},
        },
    };


    // 2. Fetch cleanup candidates

    const candidates = await prisma.user.findMany({
        where: eligibility,

        select: {
            id: true,
        },

        orderBy: [
            { createdAt: "asc" },
            { id: "asc" },
        ],

        take: BATCH_SIZE,
    });


    let deleted = 0;


    // 3. Process each candidate

    for (const candidate of candidates) {

        const count = await prisma.$transaction(async (tx) => {

            // Lock the user row

            const rows = await tx.$queryRaw<{ id: string }[]>`
                SELECT id
                FROM users
                WHERE id = ${candidate.id}::uuid
                FOR UPDATE SKIP LOCKED
            `;

            if (!rows.length) {
                return 0;
            }


            // Do not delete users with an active OTP

            const challenge = await getOtpChallenge(
                candidate.id,
                "EMAIL_VERIFICATION"
            );

            if (
                challenge &&
                challenge.expiresAt > Date.now()
            ) {
                return 0;
            }


            // Recheck eligibility and delete

            const result = await tx.user.deleteMany({
                where: {
                    ...eligibility,
                    id: candidate.id,
                },
            });

            return result.count;
        });

        deleted += count;
    }


    return {
        scanned: candidates.length,
        deleted,
    };
}