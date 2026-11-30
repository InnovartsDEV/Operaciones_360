-- Modelo estandar, D5.2 (F5.2, F5.3, F5.6 y F5.7 en parte): viajes y paradas.
-- scheduled_services -> trip_stops (mismo id: enlaces del portal, fotos), scheduled_service_results ->
-- trip_stop_results, scheduled_service_result_photos -> stop_evidences y scheduled_service_crew_members ->
-- trip_crew_members. Nueva tabla trips: un viaje por vehiculo y fecha de inicio. end_date queda abierta
-- para viajes de varios dias. Un trigger asigna el viaje de cada parada al crearla o al cambiarle vehiculo
-- o fecha, y otro borra el viaje que se queda sin paradas, sin tocar el codigo que crea servicios.
-- external_request_id sigue como texto sin llave: guarda pedidos y tambien claves "native:" de servicios
-- creados en programacion. Las lineas de residuos de la parada pasan en D5.4.

ALTER TABLE "scheduled_services" RENAME TO "trip_stops";
ALTER TABLE "trip_stops" RENAME COLUMN "fixed_route_id" TO "route_template_id";
ALTER TABLE "trip_stops" RENAME COLUMN "fixed_route_stop_id" TO "route_template_stop_id";
ALTER TABLE "trip_stops" RENAME COLUMN "reference_waste_request_id" TO "reference_order_id";
ALTER TABLE "trip_stops" RENAME COLUMN "delivery_window_id" TO "receiving_window_id";
ALTER TABLE "trip_stops" RENAME CONSTRAINT "scheduled_services_delivery_window_id_fkey" TO "trip_stops_receiving_window_id_fkey";
ALTER TABLE "trip_stops" RENAME CONSTRAINT "scheduled_services_driver_id_fkey" TO "trip_stops_driver_id_fkey";
ALTER TABLE "trip_stops" RENAME CONSTRAINT "scheduled_services_fixed_route_stop_id_fkey" TO "trip_stops_route_template_stop_id_fkey";
ALTER TABLE "trip_stops" RENAME CONSTRAINT "scheduled_services_organization_id_fkey" TO "trip_stops_organization_id_fkey";
ALTER TABLE "trip_stops" RENAME CONSTRAINT "scheduled_services_pkey" TO "trip_stops_pkey";
ALTER INDEX "scheduled_services_delivery_window_id_idx" RENAME TO "trip_stops_receiving_window_id_idx";
ALTER INDEX "scheduled_services_driver_id_idx" RENAME TO "trip_stops_driver_id_idx";
ALTER INDEX "scheduled_services_external_request_id_idx" RENAME TO "trip_stops_external_request_id_idx";
ALTER INDEX "scheduled_services_external_request_id_request_sequence_key" RENAME TO "trip_stops_external_request_id_request_sequence_key";
ALTER INDEX "scheduled_services_fixed_route_stop_id_service_date_key" RENAME TO "trip_stops_route_template_stop_id_service_date_key";
ALTER INDEX "scheduled_services_organization_id_idx" RENAME TO "trip_stops_organization_id_idx";
ALTER INDEX "scheduled_services_organization_id_service_date_idx" RENAME TO "trip_stops_organization_id_service_date_idx";
ALTER INDEX "scheduled_services_organization_id_service_number_key" RENAME TO "trip_stops_organization_id_service_number_key";
ALTER INDEX "scheduled_services_reference_waste_request_id_idx" RENAME TO "trip_stops_reference_order_id_idx";
ALTER INDEX "scheduled_services_service_date_idx" RENAME TO "trip_stops_service_date_idx";
ALTER TABLE "trip_stops"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "notification_sent_at" SET DATA TYPE TIMESTAMPTZ(3) USING "notification_sent_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "completed_at" SET DATA TYPE TIMESTAMPTZ(3) USING "completed_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "started_at" SET DATA TYPE TIMESTAMPTZ(3) USING "started_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "arrived_at" SET DATA TYPE TIMESTAMPTZ(3) USING "arrived_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "confirmed_at" SET DATA TYPE TIMESTAMPTZ(3) USING "confirmed_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "collection_notified_at" SET DATA TYPE TIMESTAMPTZ(3) USING "collection_notified_at" AT TIME ZONE 'UTC';

ALTER TABLE "scheduled_service_results" RENAME TO "trip_stop_results";
ALTER TABLE "trip_stop_results" RENAME COLUMN "scheduled_service_id" TO "trip_stop_id";
ALTER TABLE "trip_stop_results" RENAME CONSTRAINT "scheduled_service_results_organization_id_fkey" TO "trip_stop_results_organization_id_fkey";
ALTER TABLE "trip_stop_results" RENAME CONSTRAINT "scheduled_service_results_pkey" TO "trip_stop_results_pkey";
ALTER TABLE "trip_stop_results" RENAME CONSTRAINT "scheduled_service_results_scheduled_service_id_fkey" TO "trip_stop_results_trip_stop_id_fkey";
ALTER INDEX "scheduled_service_results_organization_id_idx" RENAME TO "trip_stop_results_organization_id_idx";
ALTER INDEX "scheduled_service_results_scheduled_service_id_key" RENAME TO "trip_stop_results_trip_stop_id_key";
ALTER TABLE "trip_stop_results"
  ALTER COLUMN "recorded_at" SET DATA TYPE TIMESTAMPTZ(3) USING "recorded_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "scheduled_service_result_photos" RENAME TO "stop_evidences";
ALTER TABLE "stop_evidences" RENAME COLUMN "scheduled_service_result_id" TO "trip_stop_result_id";
ALTER TABLE "stop_evidences" RENAME CONSTRAINT "scheduled_service_result_photos_pkey" TO "stop_evidences_pkey";
ALTER TABLE "stop_evidences" RENAME CONSTRAINT "scheduled_service_result_photos_scheduled_service_result_id_fke" TO "stop_evidences_trip_stop_result_id_fkey";
ALTER INDEX "scheduled_service_result_photos_scheduled_service_result_id_idx" RENAME TO "stop_evidences_trip_stop_result_id_idx";
ALTER TABLE "stop_evidences"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';

ALTER TABLE "scheduled_service_crew_members" RENAME TO "trip_crew_members";
ALTER TABLE "trip_crew_members" RENAME COLUMN "scheduled_service_id" TO "trip_stop_id";
ALTER TABLE "trip_crew_members" RENAME CONSTRAINT "scheduled_service_crew_members_pkey" TO "trip_crew_members_pkey";
ALTER TABLE "trip_crew_members" RENAME CONSTRAINT "scheduled_service_crew_members_scheduled_service_id_fkey" TO "trip_crew_members_trip_stop_id_fkey";
ALTER INDEX "scheduled_service_crew_members_scheduled_service_id_idx" RENAME TO "trip_crew_members_trip_stop_id_idx";
ALTER TABLE "trip_crew_members"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';

ALTER TABLE "trip_stops"
  ALTER COLUMN "vehicle_id" SET DATA TYPE UUID USING "vehicle_id"::uuid,
  ALTER COLUMN "client_id" SET DATA TYPE UUID USING "client_id"::uuid,
  ALTER COLUMN "route_template_id" SET DATA TYPE UUID USING "route_template_id"::uuid;
CREATE INDEX "trip_stops_vehicle_id_idx" ON "trip_stops"("vehicle_id");
CREATE INDEX "trip_stops_client_id_idx" ON "trip_stops"("client_id");
CREATE INDEX "trip_stops_route_template_id_idx" ON "trip_stops"("route_template_id");
ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_route_template_id_fkey" FOREIGN KEY ("route_template_id") REFERENCES "route_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_reference_order_id_fkey" FOREIGN KEY ("reference_order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "route_exceptions" RENAME COLUMN "rescheduled_service_id" TO "rescheduled_trip_stop_id";
ALTER TABLE "route_exceptions" RENAME CONSTRAINT "route_exceptions_rescheduled_service_id_fkey" TO "route_exceptions_rescheduled_trip_stop_id_fkey";
ALTER INDEX "route_exceptions_rescheduled_service_id_idx" RENAME TO "route_exceptions_rescheduled_trip_stop_id_idx";

ALTER TABLE "schedule_proposals" RENAME COLUMN "replaces_scheduled_service_id" TO "replaces_trip_stop_id";
ALTER TABLE "schedule_proposals" RENAME CONSTRAINT "schedule_proposals_replaces_scheduled_service_id_fkey" TO "schedule_proposals_replaces_trip_stop_id_fkey";
ALTER INDEX "schedule_proposals_pending_service_key" RENAME TO "schedule_proposals_pending_stop_key";

ALTER TABLE "schedule_proposal_items" RENAME COLUMN "scheduled_service_id" TO "trip_stop_id";
ALTER TABLE "schedule_proposal_items" RENAME CONSTRAINT "schedule_proposal_items_scheduled_service_id_fkey" TO "schedule_proposal_items_trip_stop_id_fkey";
ALTER INDEX "schedule_proposal_items_scheduled_service_id_key" RENAME TO "schedule_proposal_items_trip_stop_id_key";

CREATE TYPE "StopEvidenceKind" AS ENUM ('PHOTO', 'SIGNATURE', 'DOCUMENT');
ALTER TABLE "stop_evidences" ADD COLUMN "kind" "StopEvidenceKind" NOT NULL DEFAULT 'PHOTO';

CREATE TYPE "TripSource" AS ENUM ('FLEET', 'CLIENT_ARRIVAL');
CREATE TYPE "TripStopKind" AS ENUM ('PICKUP', 'DELIVERY', 'UNLOAD');

CREATE TABLE "trips" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "source" "TripSource" NOT NULL DEFAULT 'FLEET',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "trips_dates_check" CHECK ("end_date" IS NULL OR "end_date" >= "start_date")
);
CREATE UNIQUE INDEX "trips_single_day_key" ON "trips"("vehicle_id", "start_date") WHERE "end_date" IS NULL;
CREATE INDEX "trips_organization_id_start_date_idx" ON "trips"("organization_id", "start_date");
CREATE INDEX "trips_vehicle_id_idx" ON "trips"("vehicle_id");
ALTER TABLE "trips" ADD CONSTRAINT "trips_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "trips" ADD CONSTRAINT "trips_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "trips" ("organization_id", "vehicle_id", "start_date", "source", "created_at", "updated_at")
SELECT s."organization_id", s."vehicle_id", s."service_date",
       CASE WHEN bool_or(s."is_client_delivery") THEN 'CLIENT_ARRIVAL'::"TripSource" ELSE 'FLEET'::"TripSource" END,
       min(s."created_at"), min(s."created_at")
FROM "trip_stops" s
GROUP BY s."organization_id", s."vehicle_id", s."service_date"
ORDER BY min(s."created_at");

ALTER TABLE "trip_stops"
  ADD COLUMN "trip_id" UUID,
  ADD COLUMN "kind" "TripStopKind" NOT NULL DEFAULT 'PICKUP';
UPDATE "trip_stops" s SET
  "trip_id" = t."id",
  "kind" = CASE WHEN s."is_client_delivery" THEN 'DELIVERY'::"TripStopKind" ELSE 'PICKUP'::"TripStopKind" END
FROM "trips" t
WHERE t."vehicle_id" = s."vehicle_id" AND t."start_date" = s."service_date" AND t."end_date" IS NULL;

DO $$
DECLARE
  stops_without_trip INT;
  trips_without_stops INT;
BEGIN
  SELECT count(*) INTO stops_without_trip FROM "trip_stops" WHERE "trip_id" IS NULL;
  SELECT count(*) INTO trips_without_stops FROM "trips" t WHERE NOT EXISTS (SELECT 1 FROM "trip_stops" s WHERE s."trip_id" = t."id");
  IF stops_without_trip > 0 OR trips_without_stops > 0 THEN
    RAISE EXCEPTION 'D5.2 no cuadra: % paradas sin viaje, % viajes sin paradas', stops_without_trip, trips_without_stops;
  END IF;
END $$;

ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_trip_check" CHECK ("trip_id" IS NOT NULL);
CREATE INDEX "trip_stops_trip_id_idx" ON "trip_stops"("trip_id");
ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "trip_stops_assign_trip"() RETURNS trigger AS $$
DECLARE
  found_trip UUID;
BEGIN
  IF NEW."kind" <> 'UNLOAD' THEN
    NEW."kind" := CASE WHEN NEW."is_client_delivery" THEN 'DELIVERY'::"TripStopKind" ELSE 'PICKUP'::"TripStopKind" END;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW."trip_id" IS DISTINCT FROM OLD."trip_id" THEN
    RETURN NEW;
  END IF;
  IF NEW."trip_id" IS NOT NULL AND EXISTS (
    SELECT 1 FROM "trips" t
    WHERE t."id" = NEW."trip_id" AND t."vehicle_id" = NEW."vehicle_id"
      AND NEW."service_date" >= t."start_date" AND NEW."service_date" <= coalesce(t."end_date", t."start_date")
  ) THEN
    RETURN NEW;
  END IF;
  LOOP
    SELECT t."id" INTO found_trip FROM "trips" t
    WHERE t."vehicle_id" = NEW."vehicle_id" AND t."start_date" = NEW."service_date" AND t."end_date" IS NULL
    FOR KEY SHARE;
    EXIT WHEN found_trip IS NOT NULL;
    INSERT INTO "trips" ("organization_id", "vehicle_id", "start_date", "source")
    VALUES (NEW."organization_id", NEW."vehicle_id", NEW."service_date",
            CASE WHEN NEW."is_client_delivery" THEN 'CLIENT_ARRIVAL'::"TripSource" ELSE 'FLEET'::"TripSource" END)
    ON CONFLICT ("vehicle_id", "start_date") WHERE "end_date" IS NULL DO NOTHING;
  END LOOP;
  NEW."trip_id" := found_trip;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trip_stops_assign_trip"
  BEFORE INSERT OR UPDATE OF "vehicle_id", "service_date", "is_client_delivery", "trip_id", "kind" ON "trip_stops"
  FOR EACH ROW EXECUTE FUNCTION "trip_stops_assign_trip"();

CREATE FUNCTION "trip_stops_release_trip"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW."trip_id" IS DISTINCT FROM OLD."trip_id" THEN
    DELETE FROM "trips" t
    WHERE t."id" = OLD."trip_id" AND t."end_date" IS NULL
      AND NOT EXISTS (SELECT 1 FROM "trip_stops" s WHERE s."trip_id" = t."id");
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trip_stops_release_trip"
  AFTER UPDATE OR DELETE ON "trip_stops"
  FOR EACH ROW EXECUTE FUNCTION "trip_stops_release_trip"();
