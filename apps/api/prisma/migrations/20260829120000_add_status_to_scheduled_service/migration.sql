-- CreateEnum
CREATE TYPE "ScheduledServiceStatus" AS ENUM ('PROGRAMADO', 'EJECUTADO', 'CANCELADO');

-- AlterTable
ALTER TABLE "scheduled_services" ADD COLUMN     "status" "ScheduledServiceStatus" NOT NULL DEFAULT 'PROGRAMADO';
