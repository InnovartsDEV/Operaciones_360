-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN     "pickup_start_date" TIMESTAMP(3),
ADD COLUMN     "pickup_weekdays" TEXT[] DEFAULT ARRAY[]::TEXT[];
