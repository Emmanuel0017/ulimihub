-- CreateEnum
CREATE TYPE "GeographicLevel" AS ENUM ('REGION', 'DISTRICT', 'TRADITIONAL_AUTHORITY');

-- CreateEnum
CREATE TYPE "CropCategory" AS ENUM ('CEREAL', 'LEGUME', 'ROOT_TUBER', 'OILSEED', 'VEGETABLE', 'FRUIT', 'CASH_CROP', 'FIBRE', 'OTHER');

-- CreateEnum
CREATE TYPE "FarmStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "FarmAccessLevel" AS ENUM ('VIEW', 'WORK', 'MANAGE');

-- CreateEnum
CREATE TYPE "PlotStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PlantingCycleStatus" AS ENUM ('PLANNED', 'ACTIVE', 'HARVESTED', 'ABANDONED');

-- CreateTable
CREATE TABLE "geographic_areas" (
    "id" UUID NOT NULL,
    "level" "GeographicLevel" NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parent_id" UUID,
    "boundary" geometry(MultiPolygon,4326),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "geographic_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crops" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "scientific_name" TEXT,
    "category" "CropCategory" NOT NULL,
    "maturity_days_min" INTEGER,
    "maturity_days_max" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "crops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farms" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "FarmStatus" NOT NULL DEFAULT 'ACTIVE',
    "area_hectares" DOUBLE PRECISION,
    "district_id" UUID,
    "ta_area_id" UUID,
    "location" geometry(Point,4326),
    "created_by_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "farms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm_access" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "level" "FarmAccessLevel" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "farm_access_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm_plots" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "area_hectares" DOUBLE PRECISION,
    "soil_type" TEXT,
    "irrigated" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "status" "PlotStatus" NOT NULL DEFAULT 'ACTIVE',
    "boundary" geometry(Polygon,4326),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "farm_plots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "planting_cycles" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "plot_id" UUID NOT NULL,
    "crop_id" UUID NOT NULL,
    "season" TEXT NOT NULL,
    "variety" TEXT,
    "status" "PlantingCycleStatus" NOT NULL DEFAULT 'PLANNED',
    "planned_planting_date" DATE,
    "planting_date" DATE,
    "expected_harvest_date" DATE,
    "ended_on" DATE,
    "area_planted_ha" DOUBLE PRECISION,
    "notes" TEXT,
    "created_by_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "planting_cycles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "geographic_areas_code_key" ON "geographic_areas"("code");

-- CreateIndex
CREATE INDEX "geographic_areas_level_parent_id_idx" ON "geographic_areas"("level", "parent_id");

-- CreateIndex
CREATE INDEX "geographic_areas_boundary_idx" ON "geographic_areas" USING GIST ("boundary");

-- CreateIndex
CREATE UNIQUE INDEX "crops_name_key" ON "crops"("name");

-- CreateIndex
CREATE INDEX "farms_organisation_id_idx" ON "farms"("organisation_id");

-- CreateIndex
CREATE INDEX "farms_district_id_idx" ON "farms"("district_id");

-- CreateIndex
CREATE INDEX "farms_location_idx" ON "farms" USING GIST ("location");

-- CreateIndex
CREATE UNIQUE INDEX "farms_organisation_id_name_key" ON "farms"("organisation_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "farms_id_organisation_id_key" ON "farms"("id", "organisation_id");

-- CreateIndex
CREATE INDEX "farm_access_user_id_idx" ON "farm_access"("user_id");

-- CreateIndex
CREATE INDEX "farm_access_organisation_id_idx" ON "farm_access"("organisation_id");

-- CreateIndex
CREATE UNIQUE INDEX "farm_access_farm_id_user_id_key" ON "farm_access"("farm_id", "user_id");

-- CreateIndex
CREATE INDEX "farm_plots_organisation_id_idx" ON "farm_plots"("organisation_id");

-- CreateIndex
CREATE INDEX "farm_plots_boundary_idx" ON "farm_plots" USING GIST ("boundary");

-- CreateIndex
CREATE UNIQUE INDEX "farm_plots_farm_id_name_key" ON "farm_plots"("farm_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "farm_plots_id_organisation_id_key" ON "farm_plots"("id", "organisation_id");

-- CreateIndex
CREATE INDEX "planting_cycles_organisation_id_plot_id_idx" ON "planting_cycles"("organisation_id", "plot_id");

-- CreateIndex
CREATE INDEX "planting_cycles_organisation_id_season_idx" ON "planting_cycles"("organisation_id", "season");

-- AddForeignKey
ALTER TABLE "geographic_areas" ADD CONSTRAINT "geographic_areas_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "geographic_areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farms" ADD CONSTRAINT "farms_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farms" ADD CONSTRAINT "farms_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "geographic_areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farms" ADD CONSTRAINT "farms_ta_area_id_fkey" FOREIGN KEY ("ta_area_id") REFERENCES "geographic_areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_access" ADD CONSTRAINT "farm_access_farm_id_organisation_id_fkey" FOREIGN KEY ("farm_id", "organisation_id") REFERENCES "farms"("id", "organisation_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_access" ADD CONSTRAINT "farm_access_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_plots" ADD CONSTRAINT "farm_plots_farm_id_organisation_id_fkey" FOREIGN KEY ("farm_id", "organisation_id") REFERENCES "farms"("id", "organisation_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planting_cycles" ADD CONSTRAINT "planting_cycles_plot_id_organisation_id_fkey" FOREIGN KEY ("plot_id", "organisation_id") REFERENCES "farm_plots"("id", "organisation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planting_cycles" ADD CONSTRAINT "planting_cycles_crop_id_fkey" FOREIGN KEY ("crop_id") REFERENCES "crops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- =====================================================================
-- Phase 2: Row-Level Security for tenant-owned farm data
-- (app_org_id() was created in the Phase 1 migration)
-- =====================================================================
ALTER TABLE "farms" ENABLE ROW LEVEL SECURITY;
CREATE POLICY farms_tenant ON "farms"
  USING ("organisation_id" = app_org_id()) WITH CHECK ("organisation_id" = app_org_id());

ALTER TABLE "farm_access" ENABLE ROW LEVEL SECURITY;
CREATE POLICY farm_access_tenant ON "farm_access"
  USING ("organisation_id" = app_org_id()) WITH CHECK ("organisation_id" = app_org_id());

ALTER TABLE "farm_plots" ENABLE ROW LEVEL SECURITY;
CREATE POLICY farm_plots_tenant ON "farm_plots"
  USING ("organisation_id" = app_org_id()) WITH CHECK ("organisation_id" = app_org_id());

ALTER TABLE "planting_cycles" ENABLE ROW LEVEL SECURITY;
CREATE POLICY planting_cycles_tenant ON "planting_cycles"
  USING ("organisation_id" = app_org_id()) WITH CHECK ("organisation_id" = app_org_id());

-- =====================================================================
-- Seed: Malawi regions and districts (idempotent). TAs are added via the admin API.
-- =====================================================================
INSERT INTO "geographic_areas" ("id", "level", "code", "name", "parent_id", "updated_at")
VALUES
  (gen_random_uuid(), 'REGION', 'mw-northern', 'Northern Region', NULL, now()),
  (gen_random_uuid(), 'REGION', 'mw-central',  'Central Region',  NULL, now()),
  (gen_random_uuid(), 'REGION', 'mw-southern', 'Southern Region', NULL, now())
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "geographic_areas" ("id", "level", "code", "name", "parent_id", "updated_at")
SELECT gen_random_uuid(), 'DISTRICT'::"GeographicLevel", 'mw-' || d.slug, d.name, r."id", now()
FROM (VALUES
  ('northern', 'chitipa', 'Chitipa'), ('northern', 'karonga', 'Karonga'),
  ('northern', 'likoma', 'Likoma'), ('northern', 'mzimba', 'Mzimba'),
  ('northern', 'nkhata-bay', 'Nkhata Bay'), ('northern', 'rumphi', 'Rumphi'),
  ('central', 'dedza', 'Dedza'), ('central', 'dowa', 'Dowa'),
  ('central', 'kasungu', 'Kasungu'), ('central', 'lilongwe', 'Lilongwe'),
  ('central', 'mchinji', 'Mchinji'), ('central', 'nkhotakota', 'Nkhotakota'),
  ('central', 'ntcheu', 'Ntcheu'), ('central', 'ntchisi', 'Ntchisi'),
  ('central', 'salima', 'Salima'),
  ('southern', 'balaka', 'Balaka'), ('southern', 'blantyre', 'Blantyre'),
  ('southern', 'chikwawa', 'Chikwawa'), ('southern', 'chiradzulu', 'Chiradzulu'),
  ('southern', 'machinga', 'Machinga'), ('southern', 'mangochi', 'Mangochi'),
  ('southern', 'mulanje', 'Mulanje'), ('southern', 'mwanza', 'Mwanza'),
  ('southern', 'neno', 'Neno'), ('southern', 'nsanje', 'Nsanje'),
  ('southern', 'phalombe', 'Phalombe'), ('southern', 'thyolo', 'Thyolo'),
  ('southern', 'zomba', 'Zomba')
) AS d(region, slug, name)
JOIN "geographic_areas" r ON r."code" = 'mw-' || d.region
ON CONFLICT ("code") DO NOTHING;

-- =====================================================================
-- Seed: starter crop catalogue. Maturity ranges are left for agronomists to fill in.
-- =====================================================================
INSERT INTO "crops" ("id", "name", "scientific_name", "category", "updated_at") VALUES
  (gen_random_uuid(), 'Maize', 'Zea mays', 'CEREAL', now()),
  (gen_random_uuid(), 'Rice', 'Oryza sativa', 'CEREAL', now()),
  (gen_random_uuid(), 'Sorghum', 'Sorghum bicolor', 'CEREAL', now()),
  (gen_random_uuid(), 'Pearl millet', 'Pennisetum glaucum', 'CEREAL', now()),
  (gen_random_uuid(), 'Groundnut', 'Arachis hypogaea', 'LEGUME', now()),
  (gen_random_uuid(), 'Soybean', 'Glycine max', 'LEGUME', now()),
  (gen_random_uuid(), 'Common bean', 'Phaseolus vulgaris', 'LEGUME', now()),
  (gen_random_uuid(), 'Pigeon pea', 'Cajanus cajan', 'LEGUME', now()),
  (gen_random_uuid(), 'Cowpea', 'Vigna unguiculata', 'LEGUME', now()),
  (gen_random_uuid(), 'Cassava', 'Manihot esculenta', 'ROOT_TUBER', now()),
  (gen_random_uuid(), 'Sweet potato', 'Ipomoea batatas', 'ROOT_TUBER', now()),
  (gen_random_uuid(), 'Irish potato', 'Solanum tuberosum', 'ROOT_TUBER', now()),
  (gen_random_uuid(), 'Sunflower', 'Helianthus annuus', 'OILSEED', now()),
  (gen_random_uuid(), 'Tobacco', 'Nicotiana tabacum', 'CASH_CROP', now()),
  (gen_random_uuid(), 'Cotton', 'Gossypium hirsutum', 'FIBRE', now()),
  (gen_random_uuid(), 'Tomato', 'Solanum lycopersicum', 'VEGETABLE', now()),
  (gen_random_uuid(), 'Banana', 'Musa spp.', 'FRUIT', now())
ON CONFLICT ("name") DO NOTHING;