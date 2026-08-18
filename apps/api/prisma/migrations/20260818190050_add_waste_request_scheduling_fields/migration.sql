-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN     "scheduled_driver_name" TEXT,
ADD COLUMN     "scheduled_pickup_date" TIMESTAMP(3),
ADD COLUMN     "scheduled_vehicle_id" TEXT;

-- CreateIndex
CREATE INDEX "waste_requests_scheduled_vehicle_id_idx" ON "waste_requests"("scheduled_vehicle_id");

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_scheduled_vehicle_id_fkey" FOREIGN KEY ("scheduled_vehicle_id") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
