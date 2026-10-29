-- CreateEnum
CREATE TYPE "VehicleDepartureSource" AS ENUM ('VEHICULO', 'RUTA_FIJA');

-- CreateTable
CREATE TABLE "vehicle_departures" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "service_date" DATE NOT NULL,
    "departed_at" TIMESTAMP(3) NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "checklist" JSONB NOT NULL,
    "source" "VehicleDepartureSource" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_departures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vehicle_departures_organization_id_idx" ON "vehicle_departures"("organization_id");

-- CreateIndex
CREATE INDEX "vehicle_departures_driver_id_idx" ON "vehicle_departures"("driver_id");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_departures_vehicle_id_service_date_key" ON "vehicle_departures"("vehicle_id", "service_date");

-- AddForeignKey
ALTER TABLE "vehicle_departures" ADD CONSTRAINT "vehicle_departures_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_departures" ADD CONSTRAINT "vehicle_departures_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "vehicle_departures" ("organization_id", "vehicle_id", "driver_id", "service_date", "departed_at", "lat", "lng", "checklist", "source")
SELECT DISTINCT ON (rd."vehicle_id", rd."service_date")
    rd."organization_id", rd."vehicle_id", rd."driver_id", rd."service_date", rd."departed_at", rd."lat", rd."lng", rd."checklist", 'RUTA_FIJA'
FROM "route_departures" rd
ORDER BY rd."vehicle_id", rd."service_date", rd."departed_at";
