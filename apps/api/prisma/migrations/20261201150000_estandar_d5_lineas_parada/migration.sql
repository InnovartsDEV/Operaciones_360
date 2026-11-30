-- Modelo estandar, D5.4a (F5.5, primera fase): lineas de la parada.
-- scheduled_service_waste_types -> trip_stop_lines con los mismos ids: una fila por parada e item
-- (lo programado). Lo recolectado y lo pesado se amarran a estas lineas en D5.4b y D5.4c.
-- H9: measurement_unit_id pasa de texto a uuid con llave a parameters.

ALTER TABLE "scheduled_service_waste_types" RENAME TO "trip_stop_lines";
ALTER TABLE "trip_stop_lines" RENAME COLUMN "scheduled_service_id" TO "trip_stop_id";
ALTER TABLE "trip_stop_lines" RENAME COLUMN "waste_type_id" TO "item_type_id";
ALTER TABLE "trip_stop_lines" RENAME CONSTRAINT "scheduled_service_waste_types_organization_id_fkey" TO "trip_stop_lines_organization_id_fkey";
ALTER TABLE "trip_stop_lines" RENAME CONSTRAINT "scheduled_service_waste_types_pkey" TO "trip_stop_lines_pkey";
ALTER TABLE "trip_stop_lines" RENAME CONSTRAINT "scheduled_service_waste_types_scheduled_service_id_fkey" TO "trip_stop_lines_trip_stop_id_fkey";
ALTER TABLE "trip_stop_lines" RENAME CONSTRAINT "scheduled_service_waste_types_waste_type_id_fkey" TO "trip_stop_lines_item_type_id_fkey";
ALTER INDEX "scheduled_service_waste_types_organization_id_idx" RENAME TO "trip_stop_lines_organization_id_idx";
ALTER INDEX "scheduled_service_waste_types_scheduled_service_id_waste_ty_key" RENAME TO "trip_stop_lines_trip_stop_id_item_type_id_key";
ALTER TABLE "trip_stop_lines"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';

ALTER TABLE "trip_stop_lines" ALTER COLUMN "measurement_unit_id" SET DATA TYPE UUID USING "measurement_unit_id"::uuid;
CREATE INDEX "trip_stop_lines_measurement_unit_id_idx" ON "trip_stop_lines"("measurement_unit_id");
ALTER TABLE "trip_stop_lines" ADD CONSTRAINT "trip_stop_lines_measurement_unit_id_fkey" FOREIGN KEY ("measurement_unit_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
