-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN     "scheduled_duration_minutes" INTEGER,
ADD COLUMN     "scheduled_pickup_time" TEXT;
