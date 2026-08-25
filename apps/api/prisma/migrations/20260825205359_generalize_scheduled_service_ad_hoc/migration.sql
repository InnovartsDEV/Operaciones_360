-- CreateEnum
CREATE TYPE "ScheduledServiceSource" AS ENUM ('FIXED_ROUTE', 'AD_HOC');

-- AlterTable
ALTER TABLE "scheduled_services" ADD COLUMN     "driver_name" TEXT,
ADD COLUMN     "duration_minutes" INTEGER,
ADD COLUMN     "estimated_load" DOUBLE PRECISION,
ADD COLUMN     "external_request_id" TEXT,
ADD COLUMN     "label" TEXT,
ADD COLUMN     "pickup_time" TEXT,
ADD COLUMN     "source_type" "ScheduledServiceSource" NOT NULL DEFAULT 'FIXED_ROUTE',
ALTER COLUMN "fixed_route_id" DROP NOT NULL,
ALTER COLUMN "fixed_route_stop_id" DROP NOT NULL,
ALTER COLUMN "client_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN     "scheduled_service_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_services_external_request_id_key" ON "scheduled_services"("external_request_id");

-- CreateIndex
CREATE INDEX "waste_requests_scheduled_service_id_idx" ON "waste_requests"("scheduled_service_id");

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_scheduled_service_id_fkey" FOREIGN KEY ("scheduled_service_id") REFERENCES "scheduled_services"("id") ON DELETE SET NULL ON UPDATE CASCADE;

