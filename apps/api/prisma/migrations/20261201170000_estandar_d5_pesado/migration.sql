-- Modelo estandar, D5.4c (F5.5, tercera fase): lo pesado en bascula.
-- disposal_trip_entries -> weighing_entries con los mismos ids: una fila por pesaje, parada e item.
-- Igual que lo recolectado en D5.4b (decision del dueno, amarre opcional): trip_stop_line_id apunta
-- a la linea programada de la misma parada e item cuando existe; lo pesado sin programar queda sin
-- linea hasta D5.4d/D6. La base llena y mantiene el amarre.
-- H9: client_id pasa de texto a uuid con llave a clients. treatment_id y origin_id siguen igual:
-- son datos de residuos y salen a trip_stop_line_wastes en D5.4d.

ALTER TABLE "disposal_trip_entries" RENAME TO "weighing_entries";
ALTER TABLE "weighing_entries" RENAME COLUMN "scheduled_service_id" TO "trip_stop_id";
ALTER TABLE "weighing_entries" RENAME COLUMN "waste_type_id" TO "item_type_id";
ALTER TABLE "weighing_entries" RENAME CONSTRAINT "disposal_trip_entries_pkey" TO "weighing_entries_pkey";
ALTER TABLE "weighing_entries" RENAME CONSTRAINT "disposal_trip_entries_disposal_site_id_fkey" TO "weighing_entries_disposal_site_id_fkey";
ALTER TABLE "weighing_entries" RENAME CONSTRAINT "disposal_trip_entries_generator_id_fkey" TO "weighing_entries_generator_id_fkey";
ALTER TABLE "weighing_entries" RENAME CONSTRAINT "disposal_trip_entries_organization_id_fkey" TO "weighing_entries_organization_id_fkey";
ALTER TABLE "weighing_entries" RENAME CONSTRAINT "disposal_trip_entries_scheduled_service_id_fkey" TO "weighing_entries_trip_stop_id_fkey";
ALTER TABLE "weighing_entries" RENAME CONSTRAINT "disposal_trip_entries_waste_type_id_fkey" TO "weighing_entries_item_type_id_fkey";
ALTER TABLE "weighing_entries" RENAME CONSTRAINT "disposal_trip_entries_weighing_id_fkey" TO "weighing_entries_weighing_id_fkey";
ALTER INDEX "disposal_trip_entries_disposal_site_id_idx" RENAME TO "weighing_entries_disposal_site_id_idx";
ALTER INDEX "disposal_trip_entries_organization_id_idx" RENAME TO "weighing_entries_organization_id_idx";
ALTER INDEX "disposal_trip_entries_scheduled_service_id_waste_type_id_key" RENAME TO "weighing_entries_trip_stop_id_item_type_id_key";
ALTER INDEX "disposal_trip_entries_weighing_id_idx" RENAME TO "weighing_entries_weighing_id_idx";
ALTER TABLE "weighing_entries"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';

ALTER TABLE "weighing_entries" ALTER COLUMN "client_id" SET DATA TYPE UUID USING "client_id"::uuid;
CREATE INDEX "weighing_entries_client_id_idx" ON "weighing_entries"("client_id");
ALTER TABLE "weighing_entries" ADD CONSTRAINT "weighing_entries_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "weighing_entries" ADD COLUMN "trip_stop_line_id" UUID;
CREATE INDEX "weighing_entries_trip_stop_line_id_idx" ON "weighing_entries"("trip_stop_line_id");
ALTER TABLE "weighing_entries" ADD CONSTRAINT "weighing_entries_trip_stop_line_id_fkey" FOREIGN KEY ("trip_stop_line_id") REFERENCES "trip_stop_lines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "weighing_entries" e
SET "trip_stop_line_id" = l."id"
FROM "trip_stop_lines" l
WHERE l."trip_stop_id" = e."trip_stop_id" AND l."item_type_id" = e."item_type_id";

-- Al guardar una entrada la base decide su linea; lo que mande el codigo en trip_stop_line_id no cuenta.
CREATE FUNCTION "weighing_entries_link_line"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT l."id" INTO NEW."trip_stop_line_id"
  FROM "trip_stop_lines" l
  WHERE l."trip_stop_id" = NEW."trip_stop_id" AND l."item_type_id" = NEW."item_type_id";
  RETURN NEW;
END;
$$;

CREATE TRIGGER "weighing_entries_link_line"
BEFORE INSERT OR UPDATE ON "weighing_entries"
FOR EACH ROW EXECUTE FUNCTION "weighing_entries_link_line"();

-- La funcion de D5.4b pasa a amarrar tambien las entradas de bascula al crear o cambiar una linea.
CREATE OR REPLACE FUNCTION "trip_stop_lines_link_collections"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    UPDATE "stop_collections" SET "trip_stop_line_id" = NULL WHERE "trip_stop_line_id" = NEW."id";
    UPDATE "weighing_entries" SET "trip_stop_line_id" = NULL WHERE "trip_stop_line_id" = NEW."id";
  END IF;
  UPDATE "stop_collections" c
  SET "trip_stop_line_id" = NEW."id"
  FROM "trip_stop_results" r
  WHERE r."id" = c."trip_stop_result_id"
    AND r."trip_stop_id" = NEW."trip_stop_id"
    AND c."item_type_id" = NEW."item_type_id";
  UPDATE "weighing_entries" e
  SET "trip_stop_line_id" = NEW."id"
  WHERE e."trip_stop_id" = NEW."trip_stop_id"
    AND e."item_type_id" = NEW."item_type_id";
  RETURN NULL;
END;
$$;
