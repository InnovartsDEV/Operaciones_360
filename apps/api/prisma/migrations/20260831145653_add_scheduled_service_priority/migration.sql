-- CreateEnum
CREATE TYPE "ScheduledServicePriority" AS ENUM ('BAJA', 'MEDIA', 'ALTA', 'URGENTE');

-- AlterTable
ALTER TABLE "scheduled_services" ADD COLUMN     "priority" "ScheduledServicePriority" NOT NULL DEFAULT 'MEDIA';
