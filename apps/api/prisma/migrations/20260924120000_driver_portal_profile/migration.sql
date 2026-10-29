-- AlterTable
ALTER TABLE "fixed_routes" ADD COLUMN     "zone_id" UUID;

-- AlterTable
ALTER TABLE "scheduled_services" ADD COLUMN     "completed_at" TIMESTAMP(3),
ADD COLUMN     "completed_by_driver_id" UUID;

-- AlterTable
ALTER TABLE "drivers" ADD COLUMN     "user_id" UUID;

-- CreateIndex
CREATE INDEX "fixed_routes_zone_id_idx" ON "fixed_routes"("zone_id");

-- CreateIndex
CREATE INDEX "scheduled_services_organization_id_service_date_idx" ON "scheduled_services"("organization_id", "service_date");

-- CreateIndex
CREATE INDEX "drivers_user_id_idx" ON "drivers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_organization_id_user_id_key" ON "drivers"("organization_id", "user_id");

-- AddForeignKey
ALTER TABLE "fixed_routes" ADD CONSTRAINT "fixed_routes_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "zones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

