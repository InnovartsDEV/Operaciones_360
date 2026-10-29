-- AlterEnum
ALTER TYPE "ScheduledServiceStatus" ADD VALUE 'EN_RUTA';

-- AlterTable
ALTER TABLE "scheduled_services" ADD COLUMN     "started_at" TIMESTAMP(3);
