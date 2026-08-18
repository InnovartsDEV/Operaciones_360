-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN     "pickup_city" TEXT,
ADD COLUMN     "pickup_department" TEXT,
ADD COLUMN     "pickup_lat" DOUBLE PRECISION,
ADD COLUMN     "pickup_lng" DOUBLE PRECISION;
