-- DropForeignKey
ALTER TABLE "waste_requests" DROP CONSTRAINT "waste_requests_scheduled_service_id_fkey";

-- DropForeignKey
ALTER TABLE "waste_requests" DROP CONSTRAINT "waste_requests_scheduled_vehicle_id_fkey";

-- DropIndex
DROP INDEX "scheduled_services_external_request_id_key";

-- DropIndex
DROP INDEX "waste_requests_scheduled_service_id_idx";

-- DropIndex
DROP INDEX "waste_requests_scheduled_vehicle_id_idx";

-- AlterTable
ALTER TABLE "scheduled_services" ADD COLUMN     "request_sequence" INTEGER;

-- Backfill
UPDATE "scheduled_services" SET "request_sequence" = 1 WHERE "external_request_id" IS NOT NULL;

-- AlterTable
ALTER TABLE "waste_requests" DROP COLUMN "scheduled_driver_name",
DROP COLUMN "scheduled_duration_minutes",
DROP COLUMN "scheduled_pickup_date",
DROP COLUMN "scheduled_pickup_time",
DROP COLUMN "scheduled_service_id",
DROP COLUMN "scheduled_vehicle_id";

-- CreateIndex
CREATE INDEX "scheduled_services_external_request_id_idx" ON "scheduled_services"("external_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_services_external_request_id_request_sequence_key" ON "scheduled_services"("external_request_id", "request_sequence");

