-- Modelo estandar, D2 (F2.2): disposal_sites pasa a locations, todo lugar donde se carga o
-- se descarga. Las celdas de hoy quedan con kind = FACILITY. client_id queda listo para las
-- sedes del cliente (CLIENT_SITE), que se agregan al migrar pedidos y paradas (D4 y D5).
-- location_time_windows reemplaza al horario en texto libre (schedule), que hoy esta vacio.
-- Se conservan los ids; las llaves foraneas de las demas tablas siguen apuntando a la misma tabla.

CREATE TYPE "LocationKind" AS ENUM ('FACILITY', 'CLIENT_SITE', 'DEPOT', 'OTHER');

ALTER TABLE "disposal_sites" RENAME TO "locations";
ALTER TABLE "locations" RENAME CONSTRAINT "disposal_sites_pkey" TO "locations_pkey";
ALTER TABLE "locations" RENAME CONSTRAINT "disposal_sites_organization_id_fkey" TO "locations_organization_id_fkey";
DROP INDEX "disposal_sites_organization_id_idx";

ALTER TABLE "locations"
  ADD COLUMN "kind" "LocationKind" NOT NULL DEFAULT 'FACILITY',
  ADD COLUMN "client_id" UUID;

ALTER TABLE "locations" ADD CONSTRAINT "locations_client_id_fkey"
  FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "locations" ADD CONSTRAINT "locations_client_site_check"
  CHECK ("kind" <> 'CLIENT_SITE' OR "client_id" IS NOT NULL);

CREATE INDEX "locations_organization_id_kind_idx" ON "locations"("organization_id", "kind");
CREATE INDEX "locations_client_id_idx" ON "locations"("client_id");

ALTER TABLE "locations"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(3) USING "deleted_at" AT TIME ZONE 'UTC';

CREATE TABLE "location_time_windows" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "location_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "from_time" TEXT NOT NULL,
    "to_time" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "location_time_windows_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "location_time_windows_weekday_check" CHECK ("weekday" BETWEEN 1 AND 7),
    CONSTRAINT "location_time_windows_times_check" CHECK ("to_time" > "from_time")
);

CREATE INDEX "location_time_windows_location_id_idx" ON "location_time_windows"("location_id");

ALTER TABLE "location_time_windows" ADD CONSTRAINT "location_time_windows_location_id_fkey"
  FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
