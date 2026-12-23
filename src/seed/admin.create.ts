import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { Role } from "../generated/prisma/enums";
import { hashPassword } from "../modules/auth/auth.password";

async function main() {
  const credentials = z.object({
    email: z.string().trim().email().max(254),
    password: z.string().min(16).max(128),
  }).safeParse({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });

  if (!credentials.success) {
    throw new Error("Set ADMIN_EMAIL and a unique ADMIN_PASSWORD of 16–128 characters in the environment.");
  }

  const email = credentials.data.email.toLowerCase();
  const existing = await prisma.account.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw new Error("That email already has an account. No account or role was changed.");

  const id = randomUUID();
  await prisma.account.create({
    data: {
      email,
      passwordHash: await hashPassword(credentials.data.password),
      emailVerifiedAt: new Date(),
      profile: { create: { id, role: Role.ADMIN } },
    },
  });
  console.log("Admin account created. Sign in at /login using the configured email.");
}

main()
  .catch(error => {
    console.error(error instanceof Error ? error.message : "Admin account creation failed.");
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
