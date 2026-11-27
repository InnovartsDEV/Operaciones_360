-- El número de servicio (SRV-000001…) sale de un consecutivo por organización
-- (sequence_counter, scope SERVICE_NUMBER). Era único en toda la base, así que el primer
-- servicio de una segunda organización chocaba con el de la primera.
-- Ahora es único dentro de cada organización.

-- DropIndex
DROP INDEX "scheduled_services_service_number_key";

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_services_organization_id_service_number_key" ON "scheduled_services"("organization_id", "service_number");