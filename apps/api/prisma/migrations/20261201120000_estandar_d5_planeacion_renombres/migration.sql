-- Modelo estandar, D5.1 (F5.1, F5.8, F5.9): planeacion al nucleo, solo renombres.
-- fixed_routes -> route_templates (+ _stops, _stop_lines, _crew_members), route_exclusions -> route_exceptions,
-- client_delivery_windows -> receiving_windows (+ _lines) y waste_request_delivery_proposals ->
-- schedule_proposals (+ _items, _item_lines). Mismas filas, mismos ids.
-- Las columnas que apuntan a scheduled_services se renombran en D5.2, cuando esa tabla pase a trip_stops.
-- H9: unidades de medida, cliente de la parada y pedido de referencia pasan a llaves foraneas reales.

ALTER TABLE "fixed_routes" RENAME TO "route_templates";
ALTER TABLE "route_templates" RENAME COLUMN "reference_waste_request_id" TO "reference_order_id";
ALTER TABLE "route_templates" RENAME CONSTRAINT "fixed_routes_disposal_site_id_fkey" TO "route_templates_disposal_site_id_fkey";
ALTER TABLE "route_templates" RENAME CONSTRAINT "fixed_routes_driver_id_fkey" TO "route_templates_driver_id_fkey";
ALTER TABLE "route_templates" RENAME CONSTRAINT "fixed_routes_organization_id_fkey" TO "route_templates_organization_id_fkey";
ALTER TABLE "route_templates" RENAME CONSTRAINT "fixed_routes_pkey" TO "route_templates_pkey";
ALTER TABLE "route_templates" RENAME CONSTRAINT "fixed_routes_vehicle_id_fkey" TO "route_templates_vehicle_id_fkey";
ALTER TABLE "route_templates" RENAME CONSTRAINT "fixed_routes_zone_id_fkey" TO "route_templates_zone_id_fkey";
ALTER INDEX "fixed_routes_disposal_site_id_idx" RENAME TO "route_templates_disposal_site_id_idx";
ALTER INDEX "fixed_routes_driver_id_idx" RENAME TO "route_templates_driver_id_idx";
ALTER INDEX "fixed_routes_organization_id_client_id_idx" RENAME TO "route_templates_organization_id_client_id_idx";
ALTER INDEX "fixed_routes_organization_id_idx" RENAME TO "route_templates_organization_id_idx";
ALTER INDEX "fixed_routes_vehicle_id_idx" RENAME TO "route_templates_vehicle_id_idx";
ALTER INDEX "fixed_routes_zone_id_idx" RENAME TO "route_templates_zone_id_idx";
ALTER TABLE "route_templates"
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(3) USING "deleted_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "fixed_route_crew_members" RENAME TO "route_template_crew_members";
ALTER TABLE "route_template_crew_members" RENAME COLUMN "fixed_route_id" TO "route_template_id";
ALTER TABLE "route_template_crew_members" RENAME CONSTRAINT "fixed_route_crew_members_fixed_route_id_fkey" TO "route_template_crew_members_route_template_id_fkey";
ALTER TABLE "route_template_crew_members" RENAME CONSTRAINT "fixed_route_crew_members_pkey" TO "route_template_crew_members_pkey";
ALTER INDEX "fixed_route_crew_members_fixed_route_id_idx" RENAME TO "route_template_crew_members_route_template_id_idx";
ALTER TABLE "route_template_crew_members"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';

ALTER TABLE "fixed_route_stops" RENAME TO "route_template_stops";
ALTER TABLE "route_template_stops" RENAME COLUMN "fixed_route_id" TO "route_template_id";
ALTER TABLE "route_template_stops" RENAME COLUMN "order" TO "position";
ALTER TABLE "route_template_stops" RENAME CONSTRAINT "fixed_route_stops_fixed_route_id_fkey" TO "route_template_stops_route_template_id_fkey";
ALTER TABLE "route_template_stops" RENAME CONSTRAINT "fixed_route_stops_pkey" TO "route_template_stops_pkey";
ALTER INDEX "fixed_route_stops_client_id_idx" RENAME TO "route_template_stops_client_id_idx";
ALTER INDEX "fixed_route_stops_fixed_route_id_client_id_key" RENAME TO "route_template_stops_route_template_id_client_id_key";
ALTER TABLE "route_template_stops"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';

ALTER TABLE "fixed_route_stop_waste_types" RENAME TO "route_template_stop_lines";
ALTER TABLE "route_template_stop_lines" RENAME COLUMN "fixed_route_stop_id" TO "route_template_stop_id";
ALTER TABLE "route_template_stop_lines" RENAME COLUMN "waste_type_id" TO "item_type_id";
ALTER TABLE "route_template_stop_lines" RENAME CONSTRAINT "fixed_route_stop_waste_types_fixed_route_stop_id_fkey" TO "route_template_stop_lines_route_template_stop_id_fkey";
ALTER TABLE "route_template_stop_lines" RENAME CONSTRAINT "fixed_route_stop_waste_types_organization_id_fkey" TO "route_template_stop_lines_organization_id_fkey";
ALTER TABLE "route_template_stop_lines" RENAME CONSTRAINT "fixed_route_stop_waste_types_pkey" TO "route_template_stop_lines_pkey";
ALTER TABLE "route_template_stop_lines" RENAME CONSTRAINT "fixed_route_stop_waste_types_waste_type_id_fkey" TO "route_template_stop_lines_item_type_id_fkey";
ALTER INDEX "fixed_route_stop_waste_types_fixed_route_stop_id_waste_type_key" RENAME TO "route_template_stop_lines_stop_id_item_type_id_key";
ALTER INDEX "fixed_route_stop_waste_types_organization_id_idx" RENAME TO "route_template_stop_lines_organization_id_idx";
ALTER TABLE "route_template_stop_lines"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';

ALTER TABLE "route_exclusions" RENAME TO "route_exceptions";
ALTER TABLE "route_exceptions" RENAME COLUMN "fixed_route_stop_id" TO "route_template_stop_id";
ALTER TABLE "route_exceptions" RENAME CONSTRAINT "route_exclusions_fixed_route_stop_id_fkey" TO "route_exceptions_route_template_stop_id_fkey";
ALTER TABLE "route_exceptions" RENAME CONSTRAINT "route_exclusions_organization_id_fkey" TO "route_exceptions_organization_id_fkey";
ALTER TABLE "route_exceptions" RENAME CONSTRAINT "route_exclusions_pkey" TO "route_exceptions_pkey";
ALTER TABLE "route_exceptions" RENAME CONSTRAINT "route_exclusions_rescheduled_service_id_fkey" TO "route_exceptions_rescheduled_service_id_fkey";
ALTER INDEX "route_exclusions_fixed_route_stop_id_date_key" RENAME TO "route_exceptions_route_template_stop_id_date_key";
ALTER INDEX "route_exclusions_organization_id_idx" RENAME TO "route_exceptions_organization_id_idx";
ALTER INDEX "route_exclusions_rescheduled_service_id_idx" RENAME TO "route_exceptions_rescheduled_service_id_idx";
ALTER TABLE "route_exceptions"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';

ALTER TABLE "client_delivery_windows" RENAME TO "receiving_windows";
ALTER TABLE "receiving_windows" RENAME COLUMN "external_request_id" TO "order_id";
ALTER TABLE "receiving_windows" RENAME CONSTRAINT "client_delivery_windows_dates_check" TO "receiving_windows_dates_check";
ALTER TABLE "receiving_windows" RENAME CONSTRAINT "client_delivery_windows_driver_id_fkey" TO "receiving_windows_driver_id_fkey";
ALTER TABLE "receiving_windows" RENAME CONSTRAINT "client_delivery_windows_organization_id_fkey" TO "receiving_windows_organization_id_fkey";
ALTER TABLE "receiving_windows" RENAME CONSTRAINT "client_delivery_windows_pkey" TO "receiving_windows_pkey";
ALTER TABLE "receiving_windows" RENAME CONSTRAINT "client_delivery_windows_times_check" TO "receiving_windows_times_check";
ALTER TABLE "receiving_windows" RENAME CONSTRAINT "client_delivery_windows_vehicle_id_fkey" TO "receiving_windows_vehicle_id_fkey";
ALTER INDEX "client_delivery_windows_external_request_id_status_idx" RENAME TO "receiving_windows_order_id_status_idx";
ALTER INDEX "client_delivery_windows_organization_id_vehicle_id_status_idx" RENAME TO "receiving_windows_organization_id_vehicle_id_status_idx";
ALTER TABLE "receiving_windows"
  ALTER COLUMN "closed_at" SET DATA TYPE TIMESTAMPTZ(3) USING "closed_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "client_delivery_window_wastes" RENAME TO "receiving_window_lines";
ALTER TABLE "receiving_window_lines" RENAME COLUMN "window_id" TO "receiving_window_id";
ALTER TABLE "receiving_window_lines" RENAME COLUMN "waste_type_id" TO "item_type_id";
ALTER TABLE "receiving_window_lines" RENAME CONSTRAINT "client_delivery_window_wastes_pkey" TO "receiving_window_lines_pkey";
ALTER TABLE "receiving_window_lines" RENAME CONSTRAINT "client_delivery_window_wastes_waste_type_id_fkey" TO "receiving_window_lines_item_type_id_fkey";
ALTER TABLE "receiving_window_lines" RENAME CONSTRAINT "client_delivery_window_wastes_window_id_fkey" TO "receiving_window_lines_receiving_window_id_fkey";
ALTER INDEX "client_delivery_window_wastes_window_id_waste_type_id_key" RENAME TO "receiving_window_lines_receiving_window_id_item_type_id_key";

ALTER TABLE "waste_request_delivery_proposals" RENAME TO "schedule_proposals";
ALTER TABLE "schedule_proposals" RENAME COLUMN "waste_request_id" TO "order_id";
ALTER TABLE "schedule_proposals" RENAME COLUMN "replaces_fixed_route_id" TO "replaces_route_template_id";
ALTER TABLE "schedule_proposals" RENAME COLUMN "created_fixed_route_id" TO "created_route_template_id";
ALTER TABLE "schedule_proposals" RENAME COLUMN "replaces_delivery_window_id" TO "replaces_receiving_window_id";
ALTER TABLE "schedule_proposals" RENAME CONSTRAINT "waste_request_delivery_proposals_client_id_fkey" TO "schedule_proposals_client_id_fkey";
ALTER TABLE "schedule_proposals" RENAME CONSTRAINT "waste_request_delivery_proposals_created_fixed_route_id_fkey" TO "schedule_proposals_created_route_template_id_fkey";
ALTER TABLE "schedule_proposals" RENAME CONSTRAINT "waste_request_delivery_proposals_organization_id_fkey" TO "schedule_proposals_organization_id_fkey";
ALTER TABLE "schedule_proposals" RENAME CONSTRAINT "waste_request_delivery_proposals_pkey" TO "schedule_proposals_pkey";
ALTER TABLE "schedule_proposals" RENAME CONSTRAINT "waste_request_delivery_proposals_replaces_delivery_window__fkey" TO "schedule_proposals_replaces_receiving_window_id_fkey";
ALTER TABLE "schedule_proposals" RENAME CONSTRAINT "waste_request_delivery_proposals_replaces_fixed_route_id_fkey" TO "schedule_proposals_replaces_route_template_id_fkey";
ALTER TABLE "schedule_proposals" RENAME CONSTRAINT "waste_request_delivery_proposals_replaces_scheduled_servic_fkey" TO "schedule_proposals_replaces_scheduled_service_id_fkey";
ALTER TABLE "schedule_proposals" RENAME CONSTRAINT "waste_request_delivery_proposals_waste_request_id_fkey" TO "schedule_proposals_order_id_fkey";
ALTER INDEX "waste_request_delivery_proposals_client_id_status_idx" RENAME TO "schedule_proposals_client_id_status_idx";
ALTER INDEX "waste_request_delivery_proposals_created_fixed_route_id_key" RENAME TO "schedule_proposals_created_route_template_id_key";
ALTER INDEX "waste_request_delivery_proposals_organization_id_folio_key" RENAME TO "schedule_proposals_organization_id_folio_key";
ALTER INDEX "waste_request_delivery_proposals_organization_id_status_pro_idx" RENAME TO "schedule_proposals_organization_id_status_proposed_at_idx";
ALTER INDEX "waste_request_delivery_proposals_waste_request_id_status_idx" RENAME TO "schedule_proposals_order_id_status_idx";
ALTER TABLE "schedule_proposals"
  ALTER COLUMN "proposed_at" SET DATA TYPE TIMESTAMPTZ(3) USING "proposed_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "reviewed_at" SET DATA TYPE TIMESTAMPTZ(3) USING "reviewed_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "cancelled_at" SET DATA TYPE TIMESTAMPTZ(3) USING "cancelled_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "waste_request_delivery_proposal_trips" RENAME TO "schedule_proposal_items";
ALTER TABLE "schedule_proposal_items" RENAME COLUMN "delivery_window_id" TO "receiving_window_id";
ALTER TABLE "schedule_proposal_items" RENAME CONSTRAINT "waste_request_delivery_proposal_trips_delivery_window_id_fkey" TO "schedule_proposal_items_receiving_window_id_fkey";
ALTER TABLE "schedule_proposal_items" RENAME CONSTRAINT "waste_request_delivery_proposal_trips_driver_id_fkey" TO "schedule_proposal_items_driver_id_fkey";
ALTER TABLE "schedule_proposal_items" RENAME CONSTRAINT "waste_request_delivery_proposal_trips_pkey" TO "schedule_proposal_items_pkey";
ALTER TABLE "schedule_proposal_items" RENAME CONSTRAINT "waste_request_delivery_proposal_trips_proposal_id_fkey" TO "schedule_proposal_items_proposal_id_fkey";
ALTER TABLE "schedule_proposal_items" RENAME CONSTRAINT "waste_request_delivery_proposal_trips_scheduled_service_id_fkey" TO "schedule_proposal_items_scheduled_service_id_fkey";
ALTER TABLE "schedule_proposal_items" RENAME CONSTRAINT "waste_request_delivery_proposal_trips_vehicle_id_fkey" TO "schedule_proposal_items_vehicle_id_fkey";
ALTER INDEX "waste_request_delivery_proposal_trips_delivery_window_id_key" RENAME TO "schedule_proposal_items_receiving_window_id_key";
ALTER INDEX "waste_request_delivery_proposal_trips_driver_id_idx" RENAME TO "schedule_proposal_items_driver_id_idx";
ALTER INDEX "waste_request_delivery_proposal_trips_proposal_id_position_key" RENAME TO "schedule_proposal_items_proposal_id_position_key";
ALTER INDEX "waste_request_delivery_proposal_trips_scheduled_service_id_key" RENAME TO "schedule_proposal_items_scheduled_service_id_key";
ALTER INDEX "waste_request_delivery_proposal_trips_vehicle_id_idx" RENAME TO "schedule_proposal_items_vehicle_id_idx";
ALTER TABLE "schedule_proposal_items"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "waste_request_delivery_proposal_trip_wastes" RENAME TO "schedule_proposal_item_lines";
ALTER TABLE "schedule_proposal_item_lines" RENAME COLUMN "trip_id" TO "proposal_item_id";
ALTER TABLE "schedule_proposal_item_lines" RENAME COLUMN "waste_type_id" TO "item_type_id";
ALTER TABLE "schedule_proposal_item_lines" RENAME CONSTRAINT "waste_request_delivery_proposal_trip_wastes_pkey" TO "schedule_proposal_item_lines_pkey";
ALTER TABLE "schedule_proposal_item_lines" RENAME CONSTRAINT "waste_request_delivery_proposal_trip_wastes_trip_id_fkey" TO "schedule_proposal_item_lines_proposal_item_id_fkey";
ALTER TABLE "schedule_proposal_item_lines" RENAME CONSTRAINT "waste_request_delivery_proposal_trip_wastes_waste_type_id_fkey" TO "schedule_proposal_item_lines_item_type_id_fkey";
ALTER INDEX "waste_request_delivery_proposal_trip_wastes_trip_id_waste_t_key" RENAME TO "schedule_proposal_item_lines_proposal_item_id_item_type_id_key";

ALTER INDEX "delivery_proposals_pending_request_key" RENAME TO "schedule_proposals_pending_order_key";
ALTER INDEX "delivery_proposals_pending_service_key" RENAME TO "schedule_proposals_pending_service_key";
ALTER INDEX "delivery_proposals_pending_route_key" RENAME TO "schedule_proposals_pending_route_key";
ALTER INDEX "delivery_proposals_pending_window_key" RENAME TO "schedule_proposals_pending_window_key";

ALTER TABLE "route_template_stops" ALTER COLUMN "client_id" SET DATA TYPE UUID USING "client_id"::uuid;
ALTER TABLE "route_template_stops" ADD CONSTRAINT "route_template_stops_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "route_templates_reference_order_id_idx" ON "route_templates"("reference_order_id");
ALTER TABLE "route_templates" ADD CONSTRAINT "route_templates_reference_order_id_fkey" FOREIGN KEY ("reference_order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "receiving_windows" ADD CONSTRAINT "receiving_windows_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "route_template_stop_lines" ALTER COLUMN "measurement_unit_id" SET DATA TYPE UUID USING "measurement_unit_id"::uuid;
CREATE INDEX "route_template_stop_lines_measurement_unit_id_idx" ON "route_template_stop_lines"("measurement_unit_id");
ALTER TABLE "route_template_stop_lines" ADD CONSTRAINT "route_template_stop_lines_measurement_unit_id_fkey" FOREIGN KEY ("measurement_unit_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "receiving_window_lines" ALTER COLUMN "measurement_unit_id" SET DATA TYPE UUID USING "measurement_unit_id"::uuid;
CREATE INDEX "receiving_window_lines_measurement_unit_id_idx" ON "receiving_window_lines"("measurement_unit_id");
ALTER TABLE "receiving_window_lines" ADD CONSTRAINT "receiving_window_lines_measurement_unit_id_fkey" FOREIGN KEY ("measurement_unit_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "schedule_proposal_item_lines" ALTER COLUMN "measurement_unit_id" SET DATA TYPE UUID USING "measurement_unit_id"::uuid;
CREATE INDEX "schedule_proposal_item_lines_measurement_unit_id_idx" ON "schedule_proposal_item_lines"("measurement_unit_id");
ALTER TABLE "schedule_proposal_item_lines" ADD CONSTRAINT "schedule_proposal_item_lines_measurement_unit_id_fkey" FOREIGN KEY ("measurement_unit_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
