/*
  Warnings:

  - A unique constraint covering the columns `[id,organisation_id]` on the table `planting_cycles` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('LAND_PREPARATION', 'PLANTING', 'WEEDING', 'FERTILIZING', 'SPRAYING', 'IRRIGATION', 'PRUNING', 'SCOUTING', 'HARVESTING', 'OTHER');

-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('SEED', 'FERTILIZER', 'PESTICIDE', 'LABOUR', 'EQUIPMENT', 'IRRIGATION', 'TRANSPORT', 'STORAGE', 'LAND_RENT', 'OTHER');

-- CreateEnum
CREATE TYPE "Currency" AS ENUM ('MWK', 'USD');

-- CreateTable
CREATE TABLE "farm_activities" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "plot_id" UUID,
    "planting_cycle_id" UUID,
    "type" "ActivityType" NOT NULL,
    "activity_date" DATE NOT NULL,
    "description" TEXT,
    "input_name" TEXT,
    "quantity" DOUBLE PRECISION,
    "unit" TEXT,
    "labor_hours" DOUBLE PRECISION,
    "performed_by_user_id" UUID,
    "recorded_by_id" UUID NOT NULL,
    "voided_at" TIMESTAMP(3),
    "voided_by_id" UUID,
    "void_reason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "farm_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "harvests" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "plot_id" UUID NOT NULL,
    "planting_cycle_id" UUID NOT NULL,
    "harvest_date" DATE NOT NULL,
    "quantity_kg" DOUBLE PRECISION NOT NULL,
    "grade" TEXT,
    "revenue_amount" DECIMAL(14,2),
    "currency" "Currency" NOT NULL DEFAULT 'MWK',
    "notes" TEXT,
    "recorded_by_id" UUID NOT NULL,
    "voided_at" TIMESTAMP(3),
    "voided_by_id" UUID,
    "void_reason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "harvests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "plot_id" UUID,
    "planting_cycle_id" UUID,
    "category" "ExpenseCategory" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'MWK',
    "expense_date" DATE NOT NULL,
    "description" TEXT,
    "recorded_by_id" UUID NOT NULL,
    "voided_at" TIMESTAMP(3),
    "voided_by_id" UUID,
    "void_reason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "farm_activities_organisation_id_farm_id_activity_date_idx" ON "farm_activities"("organisation_id", "farm_id", "activity_date");

-- CreateIndex
CREATE INDEX "farm_activities_plot_id_idx" ON "farm_activities"("plot_id");

-- CreateIndex
CREATE INDEX "farm_activities_planting_cycle_id_idx" ON "farm_activities"("planting_cycle_id");

-- CreateIndex
CREATE INDEX "harvests_organisation_id_farm_id_harvest_date_idx" ON "harvests"("organisation_id", "farm_id", "harvest_date");

-- CreateIndex
CREATE INDEX "harvests_planting_cycle_id_idx" ON "harvests"("planting_cycle_id");

-- CreateIndex
CREATE INDEX "expenses_organisation_id_farm_id_expense_date_idx" ON "expenses"("organisation_id", "farm_id", "expense_date");

-- CreateIndex
CREATE INDEX "expenses_planting_cycle_id_idx" ON "expenses"("planting_cycle_id");

-- CreateIndex
CREATE UNIQUE INDEX "planting_cycles_id_organisation_id_key" ON "planting_cycles"("id", "organisation_id");

-- AddForeignKey
ALTER TABLE "farm_activities" ADD CONSTRAINT "farm_activities_farm_id_organisation_id_fkey" FOREIGN KEY ("farm_id", "organisation_id") REFERENCES "farms"("id", "organisation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_activities" ADD CONSTRAINT "farm_activities_plot_id_fkey" FOREIGN KEY ("plot_id") REFERENCES "farm_plots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_activities" ADD CONSTRAINT "farm_activities_planting_cycle_id_fkey" FOREIGN KEY ("planting_cycle_id") REFERENCES "planting_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_farm_id_organisation_id_fkey" FOREIGN KEY ("farm_id", "organisation_id") REFERENCES "farms"("id", "organisation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_plot_id_organisation_id_fkey" FOREIGN KEY ("plot_id", "organisation_id") REFERENCES "farm_plots"("id", "organisation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_planting_cycle_id_organisation_id_fkey" FOREIGN KEY ("planting_cycle_id", "organisation_id") REFERENCES "planting_cycles"("id", "organisation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_farm_id_organisation_id_fkey" FOREIGN KEY ("farm_id", "organisation_id") REFERENCES "farms"("id", "organisation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_plot_id_fkey" FOREIGN KEY ("plot_id") REFERENCES "farm_plots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_planting_cycle_id_fkey" FOREIGN KEY ("planting_cycle_id") REFERENCES "planting_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- =====================================================================
-- Phase 3: RLS + data-integrity checks for farm records
-- =====================================================================
ALTER TABLE "farm_activities" ENABLE ROW LEVEL SECURITY;
CREATE POLICY farm_activities_tenant ON "farm_activities"
  USING ("organisation_id" = app_org_id()) WITH CHECK ("organisation_id" = app_org_id());

ALTER TABLE "harvests" ENABLE ROW LEVEL SECURITY;
CREATE POLICY harvests_tenant ON "harvests"
  USING ("organisation_id" = app_org_id()) WITH CHECK ("organisation_id" = app_org_id());

ALTER TABLE "expenses" ENABLE ROW LEVEL SECURITY;
CREATE POLICY expenses_tenant ON "expenses"
  USING ("organisation_id" = app_org_id()) WITH CHECK ("organisation_id" = app_org_id());

ALTER TABLE "farm_activities" ADD CONSTRAINT farm_activities_nonneg
  CHECK (("quantity" IS NULL OR "quantity" >= 0) AND ("labor_hours" IS NULL OR "labor_hours" >= 0));
ALTER TABLE "harvests" ADD CONSTRAINT harvests_qty_positive CHECK ("quantity_kg" > 0);
ALTER TABLE "harvests" ADD CONSTRAINT harvests_revenue_nonneg
  CHECK ("revenue_amount" IS NULL OR "revenue_amount" >= 0);
ALTER TABLE "expenses" ADD CONSTRAINT expenses_amount_positive CHECK ("amount" > 0);