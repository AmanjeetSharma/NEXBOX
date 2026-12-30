import { prisma } from "../../app/config/database.js";

import type { Prisma, User } from "../../generated/prisma/client.js";

import type { CreateUserInput } from "./authentication.types.js";

import { publicUserSelect } from "./entities/user.entity.js";


export const authenticationRepository = {

    async createUser(
        input: CreateUserInput,
        db: Prisma.TransactionClient = prisma
    ) {
        return db.user.create({
            data: {
                name: input.name,
                email: input.email,
                passwordHash: input.passwordHash,
            },
            select: publicUserSelect,
        });
    },


    async findByEmail(
        email: string,
        db: Prisma.TransactionClient = prisma
    ) {
        return db.user.findUnique({
            where: { email },
            select: publicUserSelect,
        });
    },


    async findById(
        id: string,
        db: Prisma.TransactionClient = prisma
    ) {
        return db.user.findUnique({
            where: { id },
            select: publicUserSelect,
        });
    },


    async markEmailVerified(
        userId: string,
        db: Prisma.TransactionClient = prisma
    ) {
        return db.user.updateMany({
            where: {
                id: userId,
                emailVerifiedAt: null,
                status: "ACTIVE",
            },
            data: {
                emailVerifiedAt: new Date(),
            },
        });
    },
    async findByEmailForUpdate(
        email: string,
        db: Prisma.TransactionClient
    ): Promise<User | null> {

        const rows = await db.$queryRaw<{ id: string }[]>`
        SELECT id
        FROM users
        WHERE email = ${email}
        FOR UPDATE
    `;

        const user = rows[0];

        if (!user) {
            return null;
        }

        return db.user.findUnique({
            where: {
                id: user.id,
            },
        });
    },
};