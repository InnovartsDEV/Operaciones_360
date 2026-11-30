-- Modelo estandar, D5.3 (F5.4, decision del 2026-11-30): pesajes colgados del viaje.
-- disposal_trips -> weighings con los mismos ids (los QR de tiquetes viejos siguen abriendo).
-- Cada pesaje queda en el viaje de su vehiculo y dia (trips), que un trigger crea si hace falta.
-- Un viaje se borra solo cuando no le quedan paradas ni pesajes.
-- La parada de descargue (UNLOAD) no se crea por ahora: los datos de descargue siguen en el pesaje.
-- disposal_trip_entries.trip_id pasa a weighing_id para no confundirse con trips; la tabla pasa en D5.4.

ALTER TABLE "disposal_trips" RENAME TO "weighings";
ALTER TABLE "weighings" RENAME CONSTRAINT "disposal_trips_driver_id_fkey" TO "weighings_driver_id_fkey";
ALTER TABLE "weighings" RENAME CONSTRAINT "disposal_trips_entry_scale_id_fkey" TO "weighings_entry_scale_id_fkey";
ALTER TABLE "weighings" RENAME CONSTRAINT "disposal_trips_exit_scale_id_fkey" TO "weighings_exit_scale_id_fkey";
ALTER TABLE "weighings" RENAME CONSTRAINT "disposal_trips_organization_id_fkey" TO "weighings_organization_id_fkey";
ALTER TABLE "weighings" RENAME CONSTRAINT "disposal_trips_pkey" TO "weighings_pkey";
ALTER TABLE "weighings" RENAME CONSTRAINT "disposal_trips_unloaded_by_driver_id_fkey" TO "weighings_unloaded_by_driver_id_fkey";
ALTER TABLE "weighings" RENAME CONSTRAINT "disposal_trips_vehicle_id_fkey" TO "weighings_vehicle_id_fkey";
ALTER INDEX "disposal_trips_driver_id_idx" RENAME TO "weighings_driver_id_idx";
ALTER INDEX "disposal_trips_organization_id_service_date_idx" RENAME TO "weighings_organization_id_service_date_idx";
ALTER INDEX "disposal_trips_organization_id_status_idx" RENAME TO "weighings_organization_id_status_idx";
ALTER INDEX "disposal_trips_organization_id_ticket_number_key" RENAME TO "weighings_organization_id_ticket_number_key";
ALTER INDEX "disposal_trips_organization_id_vehicle_id_service_date_trip_key" RENAME TO "weighings_org_vehicle_date_trip_number_key";
ALTER INDEX "disposal_trips_vehicle_id_idx" RENAME TO "weighings_vehicle_id_idx";
ALTER TABLE "weighings"
  ALTER COLUMN "entry_at" SET DATA TYPE TIMESTAMPTZ(3) USING "entry_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "exit_at" SET DATA TYPE TIMESTAMPTZ(3) USING "exit_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "unloaded_at" SET DATA TYPE TIMESTAMPTZ(3) USING "unloaded_at" AT TIME ZONE 'UTC';

ALTER TABLE "disposal_trip_entries" RENAME COLUMN "trip_id" TO "weighing_id";
ALTER TABLE "disposal_trip_entries" RENAME CONSTRAINT "disposal_trip_entries_trip_id_fkey" TO "disposal_trip_entries_weighing_id_fkey";
ALTER INDEX "disposal_trip_entries_trip_id_idx" RENAME TO "disposal_trip_entries_weighing_id_idx";

ALTER INDEX "disposal_trips_open_vehicle_key" RENAME TO "weighings_open_vehicle_key";

ALTER TABLE "weighings" ADD COLUMN "trip_id" UUID;

CREATE FUNCTION "trips_find_or_create"(org UUID, vehicle UUID, day DATE, src "TripSource") RETURNS UUID AS $$
DECLARE
  found_trip UUID;
BEGIN
  LOOP
    SELECT t."id" INTO found_trip FROM "trips" t
    WHERE t."vehicle_id" = vehicle AND t."start_date" = day AND t."end_date" IS NULL
    FOR KEY SHARE;
    EXIT WHEN found_trip IS NOT NULL;
    INSERT INTO "trips" ("organization_id", "vehicle_id", "start_date", "source")
    VALUES (org, vehicle, day, src)
    ON CONFLICT ("vehicle_id", "start_date") WHERE "end_date" IS NULL DO NOTHING;
  END LOOP;
  RETURN found_trip;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "trips_covers"(trip UUID, vehicle UUID, day DATE) RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM "trips" t
    WHERE t."id" = trip AND t."vehicle_id" = vehicle
      AND day >= t."start_date" AND day <= coalesce(t."end_date", t."start_date")
  );
$$ LANGUAGE sql STABLE;

CREATE FUNCTION "trips_release"(trip UUID) RETURNS VOID AS $$
  DELETE FROM "trips" t
  WHERE t."id" = trip AND t."end_date" IS NULL
    AND NOT EXISTS (SELECT 1 FROM "trip_stops" s WHERE s."trip_id" = t."id")
    AND NOT EXISTS (SELECT 1 FROM "weighings" w WHERE w."trip_id" = t."id");
$$ LANGUAGE sql;

CREATE OR REPLACE FUNCTION "trip_stops_assign_trip"() RETURNS trigger AS $$
BEGIN
  IF NEW."kind" <> 'UNLOAD' THEN
    NEW."kind" := CASE WHEN NEW."is_client_delivery" THEN 'DELIVERY'::"TripStopKind" ELSE 'PICKUP'::"TripStopKind" END;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW."trip_id" IS DISTINCT FROM OLD."trip_id" THEN
    RETURN NEW;
  END IF;
  IF NEW."trip_id" IS NOT NULL AND "trips_covers"(NEW."trip_id", NEW."vehicle_id", NEW."service_date") THEN
    RETURN NEW;
  END IF;
  NEW."trip_id" := "trips_find_or_create"(
    NEW."organization_id", NEW."vehicle_id", NEW."service_date",
    CASE WHEN NEW."is_client_delivery" THEN 'CLIENT_ARRIVAL'::"TripSource" ELSE 'FLEET'::"TripSource" END);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION "trip_stops_release_trip"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW."trip_id" IS DISTINCT FROM OLD."trip_id" THEN
    PERFORM "trips_release"(OLD."trip_id");
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

INSERT INTO "trips" ("organization_id", "vehicle_id", "start_date", "source", "created_at", "updated_at")
SELECT w."organization_id", w."vehicle_id", w."service_date",
       CASE WHEN bool_or(v."client_id" IS NOT NULL) THEN 'CLIENT_ARRIVAL'::"TripSource" ELSE 'FLEET'::"TripSource" END,
       min(w."created_at"), min(w."created_at")
FROM "weighings" w JOIN "vehicles" v ON v."id" = w."vehicle_id"
WHERE NOT EXISTS (
  SELECT 1 FROM "trips" t WHERE t."vehicle_id" = w."vehicle_id" AND t."start_date" = w."service_date" AND t."end_date" IS NULL)
GROUP BY w."organization_id", w."vehicle_id", w."service_date";

UPDATE "weighings" w SET "trip_id" = t."id"
FROM "trips" t
WHERE t."vehicle_id" = w."vehicle_id" AND t."start_date" = w."service_date" AND t."end_date" IS NULL;

DO $$
DECLARE
  without_trip INT;
BEGIN
  SELECT count(*) INTO without_trip FROM "weighings" WHERE "trip_id" IS NULL;
  IF without_trip > 0 THEN
    RAISE EXCEPTION 'D5.3 no cuadra: % pesajes sin viaje', without_trip;
  END IF;
END $$;

ALTER TABLE "weighings" ADD CONSTRAINT "weighings_trip_check" CHECK ("trip_id" IS NOT NULL);
CREATE INDEX "weighings_trip_id_idx" ON "weighings"("trip_id");
ALTER TABLE "weighings" ADD CONSTRAINT "weighings_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "weighings_assign_trip"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW."trip_id" IS DISTINCT FROM OLD."trip_id" THEN
    RETURN NEW;
  END IF;
  IF NEW."trip_id" IS NOT NULL AND "trips_covers"(NEW."trip_id", NEW."vehicle_id", NEW."service_date") THEN
    RETURN NEW;
  END IF;
  NEW."trip_id" := "trips_find_or_create"(
    NEW."organization_id", NEW."vehicle_id", NEW."service_date",
    CASE WHEN EXISTS (SELECT 1 FROM "vehicles" v WHERE v."id" = NEW."vehicle_id" AND v."client_id" IS NOT NULL)
         THEN 'CLIENT_ARRIVAL'::"TripSource" ELSE 'FLEET'::"TripSource" END);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "weighings_assign_trip"
  BEFORE INSERT OR UPDATE OF "vehicle_id", "service_date", "trip_id" ON "weighings"
  FOR EACH ROW EXECUTE FUNCTION "weighings_assign_trip"();

CREATE FUNCTION "weighings_release_trip"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW."trip_id" IS DISTINCT FROM OLD."trip_id" THEN
    PERFORM "trips_release"(OLD."trip_id");
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "weighings_release_trip"
  AFTER UPDATE OR DELETE ON "weighings"
  FOR EACH ROW EXECUTE FUNCTION "weighings_release_trip"();
