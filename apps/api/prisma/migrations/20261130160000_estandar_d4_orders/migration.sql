-- Modelo estandar, D4 (F4.1 a F4.3): las solicitudes pasan a pedidos del nucleo.
-- waste_requests -> orders, waste_request_items -> order_lines, waste_request_documents ->
-- order_documents, waste_request_drafts -> order_drafts, waste_request_notification_settings ->
-- order_notification_settings y waste_request_generador -> order_waste_generators.
-- Se conservan los ids y los estados (P3). delivered_kg pasa a fulfilled_kg (avance del pedido).
-- H9: las referencias a parametros guardadas como texto pasan a uuid con llave foranea.
-- H10: cada documento pertenece a un pedido o a un borrador, exactamente uno (CHECK).

ALTER TABLE "waste_requests" RENAME TO "orders";
ALTER TABLE "orders" RENAME CONSTRAINT "waste_requests_pkey" TO "orders_pkey";
ALTER TABLE "orders" RENAME CONSTRAINT "waste_requests_assigned_member_id_fkey" TO "orders_assigned_member_id_fkey";
ALTER TABLE "orders" RENAME CONSTRAINT "waste_requests_axle_configuration_id_fkey" TO "orders_axle_configuration_id_fkey";
ALTER TABLE "orders" RENAME CONSTRAINT "waste_requests_client_id_fkey" TO "orders_client_id_fkey";
ALTER TABLE "orders" RENAME CONSTRAINT "waste_requests_organization_id_fkey" TO "orders_organization_id_fkey";
ALTER TABLE "orders" RENAME CONSTRAINT "waste_requests_tarifa_vehiculo_id_fkey" TO "orders_tarifa_vehiculo_id_fkey";
ALTER TABLE "orders" RENAME CONSTRAINT "waste_requests_vehicle_type_id_fkey" TO "orders_vehicle_type_id_fkey";
ALTER INDEX "waste_requests_assigned_member_id_idx" RENAME TO "orders_assigned_member_id_idx";
ALTER INDEX "waste_requests_axle_configuration_id_idx" RENAME TO "orders_axle_configuration_id_idx";
ALTER INDEX "waste_requests_client_id_idx" RENAME TO "orders_client_id_idx";
ALTER INDEX "waste_requests_organization_id_deleted_at_submitted_at_idx" RENAME TO "orders_organization_id_deleted_at_submitted_at_idx";
ALTER INDEX "waste_requests_organization_id_folio_key" RENAME TO "orders_organization_id_folio_key";
ALTER INDEX "waste_requests_organization_id_idx" RENAME TO "orders_organization_id_idx";
ALTER INDEX "waste_requests_status_idx" RENAME TO "orders_status_idx";
ALTER TABLE "orders" RENAME COLUMN "delivered_kg" TO "fulfilled_kg";

ALTER TABLE "orders"
  ALTER COLUMN "requester_document_type_id" SET DATA TYPE UUID USING "requester_document_type_id"::uuid,
  ALTER COLUMN "pickup_frequency_id" SET DATA TYPE UUID USING "pickup_frequency_id"::uuid,
  ALTER COLUMN "status_changed_by" SET DATA TYPE UUID USING "status_changed_by"::uuid;
CREATE INDEX "orders_requester_document_type_id_idx" ON "orders"("requester_document_type_id");
CREATE INDEX "orders_pickup_frequency_id_idx" ON "orders"("pickup_frequency_id");
ALTER TABLE "orders" ADD CONSTRAINT "orders_requester_document_type_id_fkey" FOREIGN KEY ("requester_document_type_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_pickup_frequency_id_fkey" FOREIGN KEY ("pickup_frequency_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "orders"
  ALTER COLUMN "cartera_checked_at" SET DATA TYPE TIMESTAMPTZ(3) USING "cartera_checked_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "close_suggested_at" SET DATA TYPE TIMESTAMPTZ(3) USING "close_suggested_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(3) USING "deleted_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "overage_notified_at" SET DATA TYPE TIMESTAMPTZ(3) USING "overage_notified_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "progress_updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "progress_updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "quote_responded_at" SET DATA TYPE TIMESTAMPTZ(3) USING "quote_responded_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "shortfall_notified_at" SET DATA TYPE TIMESTAMPTZ(3) USING "shortfall_notified_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "status_changed_at" SET DATA TYPE TIMESTAMPTZ(3) USING "status_changed_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "submitted_at" SET DATA TYPE TIMESTAMPTZ(3) USING "submitted_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "waste_request_items" RENAME TO "order_lines";
ALTER TABLE "order_lines" RENAME COLUMN "waste_request_id" TO "order_id";
ALTER TABLE "order_lines" RENAME COLUMN "waste_type_id" TO "item_type_id";
ALTER TABLE "order_lines" RENAME COLUMN "delivered_kg" TO "fulfilled_kg";
ALTER TABLE "order_lines" RENAME CONSTRAINT "waste_request_items_pkey" TO "order_lines_pkey";
ALTER TABLE "order_lines" RENAME CONSTRAINT "waste_request_items_waste_request_id_fkey" TO "order_lines_order_id_fkey";
ALTER TABLE "order_lines" RENAME CONSTRAINT "waste_request_items_waste_type_id_fkey" TO "order_lines_item_type_id_fkey";
ALTER TABLE "order_lines" RENAME CONSTRAINT "waste_request_items_tariff_id_fkey" TO "order_lines_tariff_id_fkey";
ALTER TABLE "order_lines" RENAME CONSTRAINT "waste_request_items_tarifa_residuo_id_fkey" TO "order_lines_tarifa_residuo_id_fkey";
ALTER TABLE "order_lines" RENAME CONSTRAINT "waste_request_items_treatment_id_fkey" TO "order_lines_treatment_id_fkey";
ALTER TABLE "order_lines" RENAME CONSTRAINT "waste_request_items_disposal_site_id_fkey" TO "order_lines_disposal_site_id_fkey";
ALTER INDEX "waste_request_items_waste_request_id_idx" RENAME TO "order_lines_order_id_idx";
ALTER INDEX "waste_request_items_waste_type_id_idx" RENAME TO "order_lines_item_type_id_idx";
ALTER INDEX "waste_request_items_tariff_id_idx" RENAME TO "order_lines_tariff_id_idx";
ALTER INDEX "waste_request_items_treatment_id_idx" RENAME TO "order_lines_treatment_id_idx";
ALTER INDEX "waste_request_items_disposal_site_id_idx" RENAME TO "order_lines_disposal_site_id_idx";
ALTER TABLE "order_lines"
  ALTER COLUMN "measurement_unit_id" SET DATA TYPE UUID USING "measurement_unit_id"::uuid,
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';
CREATE INDEX "order_lines_measurement_unit_id_idx" ON "order_lines"("measurement_unit_id");
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_measurement_unit_id_fkey" FOREIGN KEY ("measurement_unit_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "waste_request_drafts" RENAME TO "order_drafts";
ALTER TABLE "order_drafts" RENAME CONSTRAINT "waste_request_drafts_pkey" TO "order_drafts_pkey";
ALTER TABLE "order_drafts" RENAME CONSTRAINT "waste_request_drafts_client_id_fkey" TO "order_drafts_client_id_fkey";
ALTER TABLE "order_drafts" RENAME CONSTRAINT "waste_request_drafts_organization_id_fkey" TO "order_drafts_organization_id_fkey";
ALTER TABLE "order_drafts" RENAME CONSTRAINT "waste_request_drafts_user_id_fkey" TO "order_drafts_user_id_fkey";
ALTER INDEX "waste_request_drafts_expires_at_idx" RENAME TO "order_drafts_expires_at_idx";
ALTER INDEX "waste_request_drafts_organization_id_idx" RENAME TO "order_drafts_organization_id_idx";
ALTER INDEX "waste_request_drafts_user_id_idx" RENAME TO "order_drafts_user_id_idx";
ALTER TABLE "order_drafts"
  ALTER COLUMN "consumed_at" SET DATA TYPE TIMESTAMPTZ(3) USING "consumed_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "expires_at" SET DATA TYPE TIMESTAMPTZ(3) USING "expires_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "waste_request_documents" RENAME TO "order_documents";
ALTER TABLE "order_documents" RENAME COLUMN "waste_request_id" TO "order_id";
ALTER TABLE "order_documents" RENAME CONSTRAINT "waste_request_documents_pkey" TO "order_documents_pkey";
ALTER TABLE "order_documents" RENAME CONSTRAINT "waste_request_documents_waste_request_id_fkey" TO "order_documents_order_id_fkey";
ALTER TABLE "order_documents" RENAME CONSTRAINT "waste_request_documents_draft_id_fkey" TO "order_documents_draft_id_fkey";
ALTER INDEX "waste_request_documents_waste_request_id_idx" RENAME TO "order_documents_order_id_idx";
ALTER INDEX "waste_request_documents_draft_id_idx" RENAME TO "order_documents_draft_id_idx";
ALTER TABLE "order_documents"
  ALTER COLUMN "uploaded_at" SET DATA TYPE TIMESTAMPTZ(3) USING "uploaded_at" AT TIME ZONE 'UTC';
ALTER TABLE "order_documents" ADD CONSTRAINT "order_documents_parent_check" CHECK (num_nonnulls("order_id", "draft_id") = 1);

ALTER TABLE "waste_request_generador" RENAME TO "order_waste_generators";
ALTER TABLE "order_waste_generators" RENAME COLUMN "waste_request_id" TO "order_id";
ALTER TABLE "order_waste_generators" RENAME COLUMN "generador_id" TO "party_id";
ALTER TABLE "order_waste_generators" RENAME CONSTRAINT "waste_request_generador_pkey" TO "order_waste_generators_pkey";
ALTER TABLE "order_waste_generators" RENAME CONSTRAINT "waste_request_generador_waste_request_id_fkey" TO "order_waste_generators_order_id_fkey";
ALTER TABLE "order_waste_generators" RENAME CONSTRAINT "waste_request_generador_generador_id_fkey" TO "order_waste_generators_party_id_fkey";
ALTER INDEX "waste_request_generador_generador_id_idx" RENAME TO "order_waste_generators_party_id_idx";
ALTER INDEX "waste_request_generador_waste_request_id_generador_id_key" RENAME TO "order_waste_generators_order_id_party_id_key";

ALTER TABLE "waste_request_notification_settings" RENAME TO "order_notification_settings";
ALTER TABLE "order_notification_settings" RENAME CONSTRAINT "waste_request_notification_settings_pkey" TO "order_notification_settings_pkey";
ALTER TABLE "order_notification_settings" RENAME CONSTRAINT "waste_request_notification_settings_organization_id_fkey" TO "order_notification_settings_organization_id_fkey";
ALTER INDEX "waste_request_notification_settings_organization_id_key" RENAME TO "order_notification_settings_organization_id_key";
ALTER TABLE "order_notification_settings"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';
