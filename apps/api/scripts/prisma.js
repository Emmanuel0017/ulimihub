#!/usr/bin/env node
/**
 * Runs the Prisma CLI with the right database URL, cross-platform (Windows, Git Bash, Linux).
 *
 *   node scripts/prisma.js generate                  -> uses DATABASE_URL (app role)
 *   node scripts/prisma.js --owner migrate dev       -> uses DATABASE_URL_MIGRATE (owner role)
 *
 * Why: migrations must run as the table OWNER, but the API must run as a NON-owner so
 * Row-Level Security is enforced. Prisma only reads DATABASE_URL, so we swap it here.
 * Also loads the repo-root .env, which Prisma would not find when run from apps/api.
 */
const path = require('node:path');
const { spawnSync } = require('node:child_process');

for (const file of [path.resolve(__dirname, '../../../.env'), path.resolve(__dirname, '../.env')]) {
  try {
    process.loadEnvFile(file); // Node >= 20.12; real environment variables win over file values
  } catch {
    /* file missing: fine (CI and production inject real env vars) */
  }
}

const args = process.argv.slice(2);
const owner = args[0] === '--owner';
if (owner) args.shift();

if (owner && process.env.DATABASE_URL_MIGRATE) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_MIGRATE;
}
if (!process.env.DATABASE_URL) {
  if (args[0] === 'generate') {
    // generate never connects; it only needs the variable to exist
    process.env.DATABASE_URL = 'postgresql://placeholder:placeholder@localhost:5432/placeholder';
  } else {
    console.error('DATABASE_URL is not set. Copy .env.example to .env at the repo root.');
    process.exit(1);
  }
}

const result = spawnSync('npx', ['prisma', ...args], {
  stdio: 'inherit',
  shell: true,
  cwd: path.resolve(__dirname, '..'),
  env: process.env,
});
process.exit(result.status ?? 1);
