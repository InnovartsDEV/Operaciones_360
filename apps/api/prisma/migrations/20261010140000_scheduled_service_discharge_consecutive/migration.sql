-- CreateTable
CREATE TABLE "scheduled_service_discharge_counters" (
    "organization_id" TEXT NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scheduled_service_discharge_counters_pkey" PRIMARY KEY ("organization_id")
);

-- AlterTable
ALTER TABLE "scheduled_service_discharges" ADD COLUMN "organization_id" TEXT,
ADD COLUMN "consecutive" INTEGER;

-- Backfill
UPDATE "scheduled_service_discharges" d
SET "organization_id" = r."organization_id"
FROM "scheduled_service_results" r
WHERE r."id" = d."scheduled_service_result_id";

UPDATE "scheduled_service_discharges" d
SET "consecutive" = n."rn"
FROM (
    SELECT "id", ROW_NUMBER() OVER (
        PARTITION BY "organization_id" ORDER BY "created_at", "id"
    ) AS "rn"
    FROM "scheduled_service_discharges"
) n
WHERE n."id" = d."id";

INSERT INTO "scheduled_service_discharge_counters" ("organization_id", "last_number", "updated_at")
SELECT "organization_id", MAX("consecutive"), CURRENT_TIMESTAMP
FROM "scheduled_service_discharges"
GROUP BY "organization_id";

-- AlterTable
ALTER TABLE "scheduled_service_discharges" ALTER COLUMN "organization_id" SET NOT NULL,
ALTER COLUMN "consecutive" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_service_discharges_organization_id_consecutive_key" ON "scheduled_service_discharges"("organization_id", "consecutive");
