-- DropIndex
DROP INDEX "clients_organization_id_document_number_key";

-- DropIndex
DROP INDEX "forms_organization_id_code_key";

-- DropIndex
DROP INDEX "tariffs_organization_id_name_key";

-- DropIndex
DROP INDEX "vehicle_assigned_driver_id_vehicle_id_key";

-- CreateIndex
CREATE UNIQUE INDEX "clients_organization_id_document_number_key" ON "clients"("organization_id", "document_number") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "forms_organization_id_code_key" ON "forms"("organization_id", "code") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "tariffs_organization_id_name_key" ON "tariffs"("organization_id", "name") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_assigned_driver_id_vehicle_id_key" ON "vehicle_assigned"("driver_id", "vehicle_id") WHERE ("deleted_at" IS NULL);
