-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ScheduledServiceStatus" ADD VALUE 'CONFIRMADO';
ALTER TYPE "ScheduledServiceStatus" ADD VALUE 'RECOLECTANDO';

-- AlterTable
ALTER TABLE "scheduled_service_results" ADD COLUMN     "manifest_number" TEXT,
ADD COLUMN     "photo_mime_type" TEXT,
ADD COLUMN     "photo_storage_path" TEXT;

-- AlterTable
ALTER TABLE "scheduled_services" ADD COLUMN     "arrived_at" TIMESTAMP(3),
ADD COLUMN     "confirmed_at" TIMESTAMP(3);
