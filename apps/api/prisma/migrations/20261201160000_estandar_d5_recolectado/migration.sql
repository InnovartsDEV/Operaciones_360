-- Modelo estandar, D5.4b (F5.5, segunda fase): lo recolectado por el conductor.
-- scheduled_service_discharges -> stop_collections con los mismos ids, colgado del resultado de la parada.
-- Decision del dueno (2026-11-30): amarre opcional. trip_stop_line_id apunta a la linea programada
-- de la misma parada e item cuando existe; lo recogido sin programar queda sin linea hasta D5.4d/D6.
-- La base llena y mantiene el amarre: al guardar una recoleccion, y al crear o recrear las lineas
-- de la parada (editar los residuos de un servicio borra y vuelve a crear sus lineas).
-- H9: measurement_unit_id pasa de texto a uuid con llave a parameters.

ALTER TABLE "scheduled_service_discharges" RENAME TO "stop_collections";
ALTER TABLE "stop_collections" RENAME COLUMN "scheduled_service_result_id" TO "trip_stop_result_id";
ALTER TABLE "stop_collections" RENAME COLUMN "waste_type_id" TO "item_type_id";
ALTER TABLE "stop_collections" RENAME CONSTRAINT "scheduled_service_discharges_pkey" TO "stop_collections_pkey";
ALTER TABLE "stop_collections" RENAME CONSTRAINT "scheduled_service_discharges_organization_id_fkey" TO "stop_collections_organization_id_fkey";
ALTER TABLE "stop_collections" RENAME CONSTRAINT "scheduled_service_discharges_scheduled_service_result_id_fkey" TO "stop_collections_trip_stop_result_id_fkey";
ALTER TABLE "stop_collections" RENAME CONSTRAINT "scheduled_service_discharges_waste_type_id_fkey" TO "stop_collections_item_type_id_fkey";
ALTER INDEX "scheduled_service_discharges_organization_id_consecutive_key" RENAME TO "stop_collections_organization_id_consecutive_key";
ALTER INDEX "scheduled_service_discharges_scheduled_service_result_id_idx" RENAME TO "stop_collections_trip_stop_result_id_idx";
ALTER TABLE "stop_collections"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';

ALTER TABLE "stop_collections" ALTER COLUMN "measurement_unit_id" SET DATA TYPE UUID USING "measurement_unit_id"::uuid;
CREATE INDEX "stop_collections_measurement_unit_id_idx" ON "stop_collections"("measurement_unit_id");
ALTER TABLE "stop_collections" ADD CONSTRAINT "stop_collections_measurement_unit_id_fkey" FOREIGN KEY ("measurement_unit_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "stop_collections" ADD COLUMN "trip_stop_line_id" UUID;
CREATE INDEX "stop_collections_trip_stop_line_id_idx" ON "stop_collections"("trip_stop_line_id");
ALTER TABLE "stop_collections" ADD CONSTRAINT "stop_collections_trip_stop_line_id_fkey" FOREIGN KEY ("trip_stop_line_id") REFERENCES "trip_stop_lines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "stop_collections" c
SET "trip_stop_line_id" = l."id"
FROM "trip_stop_results" r
JOIN "trip_stop_lines" l ON l."trip_stop_id" = r."trip_stop_id"
WHERE r."id" = c."trip_stop_result_id" AND l."item_type_id" = c."item_type_id";

-- Al guardar una recoleccion la base decide su linea; lo que mande el codigo en trip_stop_line_id no cuenta.
CREATE FUNCTION "stop_collections_link_line"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT l."id" INTO NEW."trip_stop_line_id"
  FROM "trip_stop_results" r
  JOIN "trip_stop_lines" l ON l."trip_stop_id" = r."trip_stop_id" AND l."item_type_id" = NEW."item_type_id"
  WHERE r."id" = NEW."trip_stop_result_id";
  RETURN NEW;
END;
$$;

CREATE TRIGGER "stop_collections_link_line"
BEFORE INSERT OR UPDATE ON "stop_collections"
FOR EACH ROW EXECUTE FUNCTION "stop_collections_link_line"();

-- Al crear o cambiar una linea, amarra las recolecciones de su parada e item que esten sin linea
-- (por ejemplo, despues de editar los residuos de un servicio que ya tenia recoleccion).
CREATE FUNCTION "trip_stop_lines_link_collections"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    UPDATE "stop_collections" SET "trip_stop_line_id" = NULL WHERE "trip_stop_line_id" = NEW."id";
  END IF;
  UPDATE "stop_collections" c
  SET "trip_stop_line_id" = NEW."id"
  FROM "trip_stop_results" r
  WHERE r."id" = c."trip_stop_result_id"
    AND r."trip_stop_id" = NEW."trip_stop_id"
    AND c."item_type_id" = NEW."item_type_id";
  RETURN NULL;
END;
$$;

CREATE TRIGGER "trip_stop_lines_link_collections"
AFTER INSERT OR UPDATE OF "trip_stop_id", "item_type_id" ON "trip_stop_lines"
FOR EACH ROW EXECUTE FUNCTION "trip_stop_lines_link_collections"();
