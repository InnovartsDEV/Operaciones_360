-- CreateEnum
CREATE TYPE "DeclaredKgSource" AS ENUM ('CONDUCTOR', 'CLIENTE', 'BASCULA');

-- AlterEnum
ALTER TYPE "WasteRequestStatus" ADD VALUE 'EN_EJECUCION';

-- AlterTable
ALTER TABLE "disposal_trip_entries" ADD COLUMN     "allocated_net_weight" DECIMAL(12,2),
ADD COLUMN     "declared_kg" DECIMAL(12,2),
ADD COLUMN     "declared_kg_source" "DeclaredKgSource";

-- AlterTable
ALTER TABLE "waste_request_items" ADD COLUMN     "delivered_kg" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "requested_kg" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "waste_request_notification_settings" ADD COLUMN     "close_tolerance_percent" DECIMAL(5,2) NOT NULL DEFAULT 5;

-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN     "close_suggested_at" TIMESTAMP(3),
ADD COLUMN     "delivered_kg" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "overage_notified_at" TIMESTAMP(3),
ADD COLUMN     "progress_updated_at" TIMESTAMP(3),
ADD COLUMN     "requested_kg" DECIMAL(12,2),
ADD COLUMN     "shortfall_notified_at" TIMESTAMP(3);
