-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateEnum
CREATE TYPE "OrganisationType" AS ENUM ('GOVERNMENT_DEPARTMENT', 'NGO_DONOR', 'COMMERCIAL_FARM', 'AGRIBUSINESS', 'COOPERATIVE', 'INDEPENDENT_FARMER', 'EXTENSION_SERVICE');

-- CreateEnum
CREATE TYPE "OrganisationStatus" AS ENUM ('PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'DISABLED');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'REVOKED');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ORG_ADMIN', 'PROGRAM_MANAGER', 'FARM_MANAGER', 'FIELD_OFFICER', 'AGRONOMIST', 'INVENTORY_MANAGER', 'BUYER', 'SUPPLIER', 'ANALYST', 'FARM_WORKER', 'FARMER');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "is_platform_admin" BOOLEAN NOT NULL DEFAULT false,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "last_login_at" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organisations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "OrganisationType" NOT NULL,
    "status" "OrganisationStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "created_by_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organisations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "role" "Role" NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organisation_invitations" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "invited_by_id" UUID NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "accepted_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organisation_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "replaced_by_id" UUID,
    "user_agent" TEXT,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "organisation_id" UUID,
    "actor_user_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "metadata" JSONB,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE INDEX "memberships_organisation_id_idx" ON "memberships"("organisation_id");

-- CreateIndex
CREATE UNIQUE INDEX "memberships_user_id_organisation_id_key" ON "memberships"("user_id", "organisation_id");

-- CreateIndex
CREATE UNIQUE INDEX "organisation_invitations_token_hash_key" ON "organisation_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "organisation_invitations_organisation_id_idx" ON "organisation_invitations"("organisation_id");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE INDEX "audit_logs_organisation_id_created_at_idx" ON "audit_logs"("organisation_id", "created_at");

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organisation_invitations" ADD CONSTRAINT "organisation_invitations_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- =====================================================================
-- Phase 1: Row-Level Security
-- The API sets these per-transaction via set_config(..., true):
--   app.user_id, app.org_id, app.is_platform_admin, app.invite_token_hash
-- =====================================================================

CREATE OR REPLACE FUNCTION app_user_id() RETURNS uuid
  LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.user_id', true), '')::uuid $$;

CREATE OR REPLACE FUNCTION app_org_id() RETURNS uuid
  LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.org_id', true), '')::uuid $$;

CREATE OR REPLACE FUNCTION app_is_platform_admin() RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT COALESCE(current_setting('app.is_platform_admin', true), '') = 'true' $$;

CREATE OR REPLACE FUNCTION app_invite_hash() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.invite_token_hash', true), '') $$;

-- ---------- memberships ----------
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;

-- A user can always see their own memberships; org-wide visibility needs the org context.
CREATE POLICY memberships_select ON "memberships" FOR SELECT
  USING ("user_id" = app_user_id() OR "organisation_id" = app_org_id());
-- Writes ONLY inside a verified org context.
CREATE POLICY memberships_insert ON "memberships" FOR INSERT
  WITH CHECK ("organisation_id" = app_org_id());
CREATE POLICY memberships_update ON "memberships" FOR UPDATE
  USING ("organisation_id" = app_org_id()) WITH CHECK ("organisation_id" = app_org_id());
CREATE POLICY memberships_delete ON "memberships" FOR DELETE
  USING ("organisation_id" = app_org_id());

-- ---------- organisations ----------
ALTER TABLE "organisations" ENABLE ROW LEVEL SECURITY;

CREATE POLICY organisations_select ON "organisations" FOR SELECT
  USING (
    "id" = app_org_id()
    OR app_is_platform_admin()
    OR "id" IN (SELECT "organisation_id" FROM "memberships" WHERE "user_id" = app_user_id())
  );
CREATE POLICY organisations_insert ON "organisations" FOR INSERT
  WITH CHECK (app_user_id() IS NOT NULL AND "id" = app_org_id());
CREATE POLICY organisations_update ON "organisations" FOR UPDATE
  USING ("id" = app_org_id()) WITH CHECK ("id" = app_org_id());

-- ---------- organisation_invitations ----------
ALTER TABLE "organisation_invitations" ENABLE ROW LEVEL SECURITY;

-- An invitee can read/update ONLY the invitation whose token hash they present.
CREATE POLICY invitations_select ON "organisation_invitations" FOR SELECT
  USING ("organisation_id" = app_org_id() OR "token_hash" = app_invite_hash());
CREATE POLICY invitations_insert ON "organisation_invitations" FOR INSERT
  WITH CHECK ("organisation_id" = app_org_id());
CREATE POLICY invitations_update ON "organisation_invitations" FOR UPDATE
  USING ("organisation_id" = app_org_id() OR "token_hash" = app_invite_hash())
  WITH CHECK ("organisation_id" = app_org_id() OR "token_hash" = app_invite_hash());

-- ---------- audit_logs ----------
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;

CREATE POLICY audit_select ON "audit_logs" FOR SELECT
  USING ("organisation_id" = app_org_id() OR app_is_platform_admin());
CREATE POLICY audit_insert ON "audit_logs" FOR INSERT
  WITH CHECK ("organisation_id" IS NULL OR "organisation_id" = app_org_id());

-- Append-only: the app role can never edit or delete audit rows.
-- (Adjust the role name if you changed APP_DB_USER.)
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ulimihub_app') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON "audit_logs" FROM ulimihub_app;
  END IF;
END
$$;