CREATE TYPE "ResourceKind" AS ENUM ('VEHICLE', 'MACHINERY');

ALTER TABLE "vehicles" ADD COLUMN "kind" "ResourceKind" NOT NULL DEFAULT 'VEHICLE';

UPDATE "vehicles" SET "kind" = 'MACHINERY' WHERE "plate" IS NULL;
UPDATE "vehicles" SET "internal_code" = upper(regexp_replace("internal_code", '\s+', '', 'g')) WHERE "internal_code" IS NOT NULL;

ALTER TABLE "vehicles" DROP CONSTRAINT "vehicles_identifier_check";
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_identifier_check" CHECK (
  ("kind" = 'VEHICLE' AND "plate" IS NOT NULL AND "internal_code" IS NULL)
  OR ("kind" = 'MACHINERY' AND "internal_code" IS NOT NULL)
);
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_internal_code_check" CHECK ("internal_code" ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$');

ALTER TABLE "organization_fleet_settings" DROP COLUMN "requires_plate";

CREATE INDEX "account_userId_idx" ON "account"("userId");
CREATE INDEX "client_portal_notifications_client_id_idx" ON "client_portal_notifications"("client_id");
CREATE INDEX "client_tariff_generations_contract_document_id_idx" ON "client_tariff_generations"("contract_document_id");
CREATE INDEX "client_tariff_generations_quote_document_id_idx" ON "client_tariff_generations"("quote_document_id");
CREATE INDEX "client_tariff_generations_signed_contract_document_id_idx" ON "client_tariff_generations"("signed_contract_document_id");
CREATE INDEX "client_tariff_versions_tariff_id_idx" ON "client_tariff_versions"("tariff_id");
CREATE INDEX "drivers_client_id_idx" ON "drivers"("client_id");
CREATE INDEX "item_types_default_measurement_unit_id_idx" ON "item_types"("default_measurement_unit_id");
CREATE INDEX "order_drafts_client_id_idx" ON "order_drafts"("client_id");
CREATE INDEX "order_lines_tariff_id_idx" ON "order_lines"("tariff_id");
CREATE INDEX "orders_delivery_principal_vehicle_id_idx" ON "orders"("delivery_principal_vehicle_id");
CREATE INDEX "orders_transport_tariff_id_idx" ON "orders"("transport_tariff_id");
CREATE INDEX "orders_vehicle_type_id_idx" ON "orders"("vehicle_type_id");
CREATE INDEX "parties_document_type_id_idx" ON "parties"("document_type_id");
CREATE INDEX "receiving_window_lines_item_type_id_idx" ON "receiving_window_lines"("item_type_id");
CREATE INDEX "receiving_windows_client_id_idx" ON "receiving_windows"("client_id");
CREATE INDEX "receiving_windows_vehicle_id_idx" ON "receiving_windows"("vehicle_id");
CREATE INDEX "receiving_windows_driver_id_idx" ON "receiving_windows"("driver_id");
CREATE INDEX "resource_documents_uploaded_by_user_id_idx" ON "resource_documents"("uploaded_by_user_id");
CREATE INDEX "route_template_runs_vehicle_id_idx" ON "route_template_runs"("vehicle_id");
CREATE INDEX "route_template_stop_lines_item_type_id_idx" ON "route_template_stop_lines"("item_type_id");
CREATE INDEX "route_templates_client_id_idx" ON "route_templates"("client_id");
CREATE INDEX "schedule_proposal_item_lines_item_type_id_idx" ON "schedule_proposal_item_lines"("item_type_id");
CREATE INDEX "stop_collections_item_type_id_idx" ON "stop_collections"("item_type_id");
CREATE INDEX "trip_stop_lines_item_type_id_idx" ON "trip_stop_lines"("item_type_id");
CREATE INDEX "trip_stops_completed_by_driver_id_idx" ON "trip_stops"("completed_by_driver_id");
CREATE INDEX "vehicles_client_id_idx" ON "vehicles"("client_id");
CREATE INDEX "weighing_entries_item_type_id_idx" ON "weighing_entries"("item_type_id");
CREATE INDEX "weighings_entry_scale_id_idx" ON "weighings"("entry_scale_id");
CREATE INDEX "weighings_exit_scale_id_idx" ON "weighings"("exit_scale_id");
CREATE INDEX "weighings_unloaded_by_driver_id_idx" ON "weighings"("unloaded_by_driver_id");

ALTER TABLE "orders" ADD CONSTRAINT "orders_delivery_principal_vehicle_id_fkey" FOREIGN KEY ("delivery_principal_vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "receiving_windows" ADD CONSTRAINT "receiving_windows_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "client_portal_notifications" ADD CONSTRAINT "client_portal_notifications_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "route_templates" ADD CONSTRAINT "route_templates_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_completed_by_driver_id_fkey" FOREIGN KEY ("completed_by_driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "drivers" ADD CONSTRAINT "drivers_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
