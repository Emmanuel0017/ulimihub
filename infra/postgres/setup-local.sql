-- One-time local database setup (no Docker). Safe to re-run.
--
-- Run as the Postgres superuser. On Windows / Git Bash:
--   "/c/Program Files/PostgreSQL/16/bin/psql.exe" -U postgres -f infra/postgres/setup-local.sql
--
-- Passwords below must match DATABASE_URL / DATABASE_URL_MIGRATE in your .env.
-- LOCAL DEV ONLY: the owner is a superuser so Prisma's shadow database can run
-- CREATE EXTENSION postgis. Never do this in production.

-- 1. Roles ------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ulimihub_owner') THEN
    CREATE ROLE ulimihub_owner LOGIN SUPERUSER PASSWORD 'change_me_owner';
  END IF;
  -- Runtime role: not owner, not superuser, cannot bypass RLS
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ulimihub_app') THEN
    CREATE ROLE ulimihub_app LOGIN PASSWORD 'change_me_app' NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

-- 2. Database (CREATE DATABASE can't run inside DO, so use \gexec) ------------
SELECT 'CREATE DATABASE ulimihub OWNER ulimihub_owner'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'ulimihub')
\gexec

-- 3. Extensions and grants, inside the new database ---------------------------
\connect ulimihub

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

GRANT CONNECT ON DATABASE ulimihub TO ulimihub_app;
GRANT USAGE ON SCHEMA public TO ulimihub_app;

-- Tables created later by the owner (via Prisma migrations) are usable by the app role
ALTER DEFAULT PRIVILEGES FOR ROLE ulimihub_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ulimihub_app;
ALTER DEFAULT PRIVILEGES FOR ROLE ulimihub_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO ulimihub_app;

SELECT postgis_version() AS postgis_ok;
