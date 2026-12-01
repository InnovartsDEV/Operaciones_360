-- Modelo estandar, D5.5a: salidas colgadas del viaje y posiciones del viaje.
-- Decision del dueno (2026-12-01): las salidas no se juntan. Un vehiculo tiene una salida por dia
-- (vehicle_departures) pero puede iniciar varias rutas fijas el mismo dia (route_departures); al
-- juntarlas se perderia un inicio de ruta. Las dos se cuelgan del viaje del vehiculo y dia.
-- route_departures -> route_template_runs (inicio de una ruta fija en una fecha), mismos ids.
-- trip_positions: nueva y vacia, para GPS o la app del conductor cuando existan.
-- Un viaje se borra solo cuando no le queda nada colgado: paradas, pesajes, salidas, inicios de ruta
-- ni posiciones.

ALTER TABLE "route_departures" RENAME TO "route_template_runs";
ALTER TABLE "route_template_runs" RENAME COLUMN "fixed_route_id" TO "route_template_id";
ALTER TABLE "route_template_runs" RENAME CONSTRAINT "route_departures_pkey" TO "route_template_runs_pkey";
ALTER TABLE "route_template_runs" RENAME CONSTRAINT "route_departures_driver_id_fkey" TO "route_template_runs_driver_id_fkey";
ALTER TABLE "route_template_runs" RENAME CONSTRAINT "route_departures_fixed_route_id_fkey" TO "route_template_runs_route_template_id_fkey";
ALTER TABLE "route_template_runs" RENAME CONSTRAINT "route_departures_organization_id_fkey" TO "route_template_runs_organization_id_fkey";
ALTER TABLE "route_template_runs" RENAME CONSTRAINT "route_departures_vehicle_id_fkey" TO "route_template_runs_vehicle_id_fkey";
ALTER INDEX "route_departures_driver_id_idx" RENAME TO "route_template_runs_driver_id_idx";
ALTER INDEX "route_departures_fixed_route_id_service_date_key" RENAME TO "route_template_runs_route_template_id_service_date_key";
ALTER INDEX "route_departures_organization_id_idx" RENAME TO "route_template_runs_organization_id_idx";

ALTER TABLE "route_template_runs"
  ALTER COLUMN "departed_at" SET DATA TYPE TIMESTAMPTZ(3) USING "departed_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';
ALTER TABLE "vehicle_departures"
  ALTER COLUMN "departed_at" SET DATA TYPE TIMESTAMPTZ(3) USING "departed_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';

CREATE TYPE "TripPositionSource" AS ENUM ('DEVICE', 'DRIVER_APP', 'MANUAL');

CREATE TABLE "trip_positions" (
  "id" UUID NOT NULL DEFAULT uuidv7(),
  "organization_id" UUID NOT NULL,
  "trip_id" UUID NOT NULL,
  "recorded_at" TIMESTAMPTZ(3) NOT NULL,
  "lat" DOUBLE PRECISION NOT NULL,
  "lng" DOUBLE PRECISION NOT NULL,
  "accuracy_m" DOUBLE PRECISION,
  "speed_kmh" DOUBLE PRECISION,
  "heading" DOUBLE PRECISION,
  "source" "TripPositionSource" NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "trip_positions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "trip_positions_organization_id_idx" ON "trip_positions"("organization_id");
CREATE INDEX "trip_positions_trip_id_recorded_at_idx" ON "trip_positions"("trip_id", "recorded_at");
ALTER TABLE "trip_positions" ADD CONSTRAINT "trip_positions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "trip_positions" ADD CONSTRAINT "trip_positions_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "vehicle_departures" ADD COLUMN "trip_id" UUID;
ALTER TABLE "route_template_runs" ADD COLUMN "trip_id" UUID;

CREATE OR REPLACE FUNCTION "trips_release"(trip UUID) RETURNS VOID AS $$
  DELETE FROM "trips" t
  WHERE t."id" = trip AND t."end_date" IS NULL
    AND NOT EXISTS (SELECT 1 FROM "trip_stops" s WHERE s."trip_id" = t."id")
    AND NOT EXISTS (SELECT 1 FROM "weighings" w WHERE w."trip_id" = t."id")
    AND NOT EXISTS (SELECT 1 FROM "vehicle_departures" d WHERE d."trip_id" = t."id")
    AND NOT EXISTS (SELECT 1 FROM "route_template_runs" r WHERE r."trip_id" = t."id")
    AND NOT EXISTS (SELECT 1 FROM "trip_positions" p WHERE p."trip_id" = t."id");
$$ LANGUAGE sql;

-- Asigna el viaje del vehiculo y dia a una salida o a un inicio de ruta (lo crea si no existe).
CREATE FUNCTION "departures_assign_trip"() RETURNS trigger AS $$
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

CREATE FUNCTION "departures_release_trip"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW."trip_id" IS DISTINCT FROM OLD."trip_id" THEN
    PERFORM "trips_release"(OLD."trip_id");
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "vehicle_departures_assign_trip"
  BEFORE INSERT OR UPDATE OF "vehicle_id", "service_date", "trip_id" ON "vehicle_departures"
  FOR EACH ROW EXECUTE FUNCTION "departures_assign_trip"();
CREATE TRIGGER "route_template_runs_assign_trip"
  BEFORE INSERT OR UPDATE OF "vehicle_id", "service_date", "trip_id" ON "route_template_runs"
  FOR EACH ROW EXECUTE FUNCTION "departures_assign_trip"();

UPDATE "vehicle_departures" SET "vehicle_id" = "vehicle_id";
UPDATE "route_template_runs" SET "vehicle_id" = "vehicle_id";

DO $$
DECLARE
  without_trip INT;
BEGIN
  SELECT (SELECT count(*) FROM "vehicle_departures" WHERE "trip_id" IS NULL)
       + (SELECT count(*) FROM "route_template_runs" WHERE "trip_id" IS NULL)
  INTO without_trip;
  IF without_trip > 0 THEN
    RAISE EXCEPTION 'D5.5a no cuadra: % salidas sin viaje', without_trip;
  END IF;
END $$;

CREATE TRIGGER "vehicle_departures_release_trip"
  AFTER UPDATE OR DELETE ON "vehicle_departures"
  FOR EACH ROW EXECUTE FUNCTION "departures_release_trip"();
CREATE TRIGGER "route_template_runs_release_trip"
  AFTER UPDATE OR DELETE ON "route_template_runs"
  FOR EACH ROW EXECUTE FUNCTION "departures_release_trip"();

ALTER TABLE "vehicle_departures" ADD CONSTRAINT "vehicle_departures_trip_check" CHECK ("trip_id" IS NOT NULL);
CREATE INDEX "vehicle_departures_trip_id_idx" ON "vehicle_departures"("trip_id");
ALTER TABLE "vehicle_departures" ADD CONSTRAINT "vehicle_departures_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "route_template_runs" ADD CONSTRAINT "route_template_runs_trip_check" CHECK ("trip_id" IS NOT NULL);
CREATE INDEX "route_template_runs_trip_id_idx" ON "route_template_runs"("trip_id");
ALTER TABLE "route_template_runs" ADD CONSTRAINT "route_template_runs_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
