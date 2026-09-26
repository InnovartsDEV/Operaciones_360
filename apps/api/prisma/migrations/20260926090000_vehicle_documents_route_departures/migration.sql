ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "documents" JSONB NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS "route_departures" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "fixed_route_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "service_date" DATE NOT NULL,
    "departed_at" TIMESTAMP(3) NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "crew" JSONB NOT NULL,
    "checklist" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "route_departures_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "route_departures_fixed_route_id_service_date_key" ON "route_departures"("fixed_route_id", "service_date");

CREATE INDEX IF NOT EXISTS "route_departures_organization_id_idx" ON "route_departures"("organization_id");

CREATE INDEX IF NOT EXISTS "route_departures_driver_id_idx" ON "route_departures"("driver_id");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'route_departures_fixed_route_id_fkey') THEN
    ALTER TABLE "route_departures" ADD CONSTRAINT "route_departures_fixed_route_id_fkey" FOREIGN KEY ("fixed_route_id") REFERENCES "fixed_routes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'route_departures_vehicle_id_fkey') THEN
    ALTER TABLE "route_departures" ADD CONSTRAINT "route_departures_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'route_departures_driver_id_fkey') THEN
    ALTER TABLE "route_departures" ADD CONSTRAINT "route_departures_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
