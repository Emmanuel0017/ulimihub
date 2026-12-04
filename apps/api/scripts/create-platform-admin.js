#!/usr/bin/env node
/**
 * Creates (or promotes) a platform administrator.
 *   PLATFORM_ADMIN_PASSWORD='long-password' node scripts/create-platform-admin.js admin@example.com "Full Name"
 * Run `npm run prisma:generate` first.
 */
const path = require('node:path');

for (const file of [path.resolve(__dirname, '../../../.env'), path.resolve(__dirname, '../.env')]) {
  try {
    process.loadEnvFile(file);
  } catch {
    /* missing: fine */
  }
}
if (process.env.DATABASE_URL_MIGRATE) process.env.DATABASE_URL = process.env.DATABASE_URL_MIGRATE;

const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');

(async () => {
  const [email, fullName] = process.argv.slice(2);
  const password = process.env.PLATFORM_ADMIN_PASSWORD;
  if (!email || !fullName || !password || password.length < 12) {
    console.error('Usage: PLATFORM_ADMIN_PASSWORD=<12+ chars> node scripts/create-platform-admin.js <email> "<Full Name>"');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    const user = await prisma.user.upsert({
      where: { email: email.trim().toLowerCase() },
      update: { isPlatformAdmin: true, passwordHash },
      create: { email: email.trim().toLowerCase(), fullName, passwordHash, isPlatformAdmin: true },
    });
    console.log(`Platform admin ready: ${user.email} (${user.id})`);
  } finally {
    await prisma.$disconnect();
  }
})();