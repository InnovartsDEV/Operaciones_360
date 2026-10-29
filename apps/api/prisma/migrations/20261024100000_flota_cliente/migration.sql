-- DropIndex
DROP INDEX "drivers_organization_id_type_document_number_document_key";

-- AlterTable
ALTER TABLE "drivers" ADD COLUMN     "client_id" UUID,
ALTER COLUMN "email" DROP NOT NULL;

-- AlterTable
ALTER TABLE "fixed_route_stop_waste_types" ADD COLUMN     "declared_quantity" DECIMAL(10,2),
ADD COLUMN     "measurement_unit_id" TEXT;

-- AlterTable
ALTER TABLE "fixed_routes" ADD COLUMN     "client_id" UUID,
ADD COLUMN     "pickup_time" TEXT,
ADD COLUMN     "reference_waste_request_id" UUID;

-- AlterTable
ALTER TABLE "scheduled_service_waste_types" ADD COLUMN     "declared_quantity" DECIMAL(10,2),
ADD COLUMN     "measurement_unit_id" TEXT;

-- AlterTable
ALTER TABLE "scheduled_services" ADD COLUMN     "is_client_delivery" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reference_waste_request_id" UUID;

-- AlterTable
ALTER TABLE "vehicles" ADD COLUMN     "client_id" UUID;

-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN     "delivery_date" DATE,
ADD COLUMN     "delivery_driver_id" UUID,
ADD COLUMN     "delivery_principal_vehicle_id" UUID,
ADD COLUMN     "delivery_time" TEXT,
ADD COLUMN     "delivery_vehicle_ids" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateIndex
CREATE INDEX "drivers_organization_id_client_id_idx" ON "drivers"("organization_id", "client_id");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_organization_id_type_document_number_document_key" ON "drivers"("organization_id", "type_document", "number_document") WHERE ("deleted_at" IS NULL AND "client_id" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "drivers_organization_id_client_id_document_key" ON "drivers"("organization_id", "client_id", "type_document", "number_document") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "fixed_routes_organization_id_client_id_idx" ON "fixed_routes"("organization_id", "client_id");

-- CreateIndex
CREATE INDEX "scheduled_services_reference_waste_request_id_idx" ON "scheduled_services"("reference_waste_request_id");

-- CreateIndex
CREATE INDEX "vehicles_organization_id_client_id_idx" ON "vehicles"("organization_id", "client_id");

