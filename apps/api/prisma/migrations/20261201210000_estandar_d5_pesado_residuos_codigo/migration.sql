-- Modelo estandar, D5.4d-2: el codigo ya lee y escribe los datos de residuos de lo pesado en
-- weighing_entry_wastes. Se quita la copia automatica de D5.4d-1 y se borran las columnas viejas de
-- weighing_entries. Antes de borrar se comprueba que la tabla nueva tenga todo igual.

DO $$
DECLARE
  different INT;
BEGIN
  SELECT count(*) INTO different
  FROM "weighing_entries" e
  LEFT JOIN "weighing_entry_wastes" w ON w."weighing_entry_id" = e."id"
  WHERE w."weighing_entry_id" IS NULL
     OR (e."generator_id", e."generator_name", e."generator_document", e."origin_id", e."treatment_id", e."disposal_site_id", e."manifest_number")
        IS DISTINCT FROM
        (w."generator_id", w."generator_name", w."generator_document", w."origin_id"::text, w."treatment_id"::text, w."disposal_site_id", w."manifest_number");
  IF different > 0 THEN
    RAISE EXCEPTION 'D5.4d-2 no cuadra: % entradas con datos de residuos distintos', different;
  END IF;
END $$;

DROP TRIGGER "weighing_entries_sync_wastes" ON "weighing_entries";
DROP FUNCTION "weighing_entries_sync_wastes"();

ALTER TABLE "weighing_entries" DROP CONSTRAINT "weighing_entries_generator_id_fkey";
ALTER TABLE "weighing_entries" DROP CONSTRAINT "weighing_entries_disposal_site_id_fkey";
DROP INDEX "weighing_entries_disposal_site_id_idx";
ALTER TABLE "weighing_entries"
  DROP COLUMN "generator_id",
  DROP COLUMN "generator_name",
  DROP COLUMN "generator_document",
  DROP COLUMN "origin_id",
  DROP COLUMN "treatment_id",
  DROP COLUMN "disposal_site_id",
  DROP COLUMN "manifest_number";
