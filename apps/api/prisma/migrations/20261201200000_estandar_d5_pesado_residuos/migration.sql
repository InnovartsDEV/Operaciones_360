-- Modelo estandar, D5.4d-1: datos de residuos de lo pesado en su propia tabla (extension de residuos).
-- Decision del dueno (2026-12-01): cuelgan de la entrada de bascula (weighing_entry_wastes, 1:1) y no
-- de la linea, porque lo pesado sin programar no tiene linea. Se hace en dos fases:
--   D5.4d-1 (esta): se crea la tabla, se copian los datos y la base la mantiene igual a las columnas
--                   viejas de weighing_entries. La app sigue leyendo y escribiendo como hoy.
--   D5.4d-2: el codigo usa la tabla nueva y se borran las columnas viejas.
-- H9: treatment_id y origin_id pasan de texto a uuid con llave (todos los valores eran validos).

CREATE TABLE "weighing_entry_wastes" (
  "weighing_entry_id" UUID NOT NULL,
  "generator_id" UUID,
  "generator_name" TEXT NOT NULL,
  "generator_document" TEXT,
  "origin_id" UUID,
  "treatment_id" UUID NOT NULL,
  "disposal_site_id" UUID,
  "manifest_number" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "weighing_entry_wastes_pkey" PRIMARY KEY ("weighing_entry_id")
);
CREATE INDEX "weighing_entry_wastes_generator_id_idx" ON "weighing_entry_wastes"("generator_id");
CREATE INDEX "weighing_entry_wastes_origin_id_idx" ON "weighing_entry_wastes"("origin_id");
CREATE INDEX "weighing_entry_wastes_treatment_id_idx" ON "weighing_entry_wastes"("treatment_id");
CREATE INDEX "weighing_entry_wastes_disposal_site_id_idx" ON "weighing_entry_wastes"("disposal_site_id");
ALTER TABLE "weighing_entry_wastes" ADD CONSTRAINT "weighing_entry_wastes_weighing_entry_id_fkey" FOREIGN KEY ("weighing_entry_id") REFERENCES "weighing_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "weighing_entry_wastes" ADD CONSTRAINT "weighing_entry_wastes_generator_id_fkey" FOREIGN KEY ("generator_id") REFERENCES "parties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "weighing_entry_wastes" ADD CONSTRAINT "weighing_entry_wastes_origin_id_fkey" FOREIGN KEY ("origin_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "weighing_entry_wastes" ADD CONSTRAINT "weighing_entry_wastes_treatment_id_fkey" FOREIGN KEY ("treatment_id") REFERENCES "waste_treatments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "weighing_entry_wastes" ADD CONSTRAINT "weighing_entry_wastes_disposal_site_id_fkey" FOREIGN KEY ("disposal_site_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Mientras el codigo escriba en weighing_entries, la base copia los datos de residuos a la tabla nueva.
-- Se borra en D5.4d-2.
CREATE FUNCTION "weighing_entries_sync_wastes"() RETURNS trigger AS $$
BEGIN
  INSERT INTO "weighing_entry_wastes" AS w (
    "weighing_entry_id", "generator_id", "generator_name", "generator_document", "origin_id",
    "treatment_id", "disposal_site_id", "manifest_number", "created_at", "updated_at")
  VALUES (
    NEW."id", NEW."generator_id", NEW."generator_name", NEW."generator_document", NEW."origin_id"::uuid,
    NEW."treatment_id"::uuid, NEW."disposal_site_id", NEW."manifest_number", NEW."created_at", CURRENT_TIMESTAMP)
  ON CONFLICT ("weighing_entry_id") DO UPDATE SET
    "generator_id" = EXCLUDED."generator_id",
    "generator_name" = EXCLUDED."generator_name",
    "generator_document" = EXCLUDED."generator_document",
    "origin_id" = EXCLUDED."origin_id",
    "treatment_id" = EXCLUDED."treatment_id",
    "disposal_site_id" = EXCLUDED."disposal_site_id",
    "manifest_number" = EXCLUDED."manifest_number",
    "updated_at" = CURRENT_TIMESTAMP
  WHERE (w."generator_id", w."generator_name", w."generator_document", w."origin_id", w."treatment_id", w."disposal_site_id", w."manifest_number")
        IS DISTINCT FROM
        (EXCLUDED."generator_id", EXCLUDED."generator_name", EXCLUDED."generator_document", EXCLUDED."origin_id", EXCLUDED."treatment_id", EXCLUDED."disposal_site_id", EXCLUDED."manifest_number");
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "weighing_entries_sync_wastes"
  AFTER INSERT OR UPDATE ON "weighing_entries"
  FOR EACH ROW EXECUTE FUNCTION "weighing_entries_sync_wastes"();

INSERT INTO "weighing_entry_wastes" (
  "weighing_entry_id", "generator_id", "generator_name", "generator_document", "origin_id",
  "treatment_id", "disposal_site_id", "manifest_number", "created_at", "updated_at")
SELECT "id", "generator_id", "generator_name", "generator_document", "origin_id"::uuid,
       "treatment_id"::uuid, "disposal_site_id", "manifest_number", "created_at", CURRENT_TIMESTAMP
FROM "weighing_entries";

DO $$
DECLARE
  missing INT;
BEGIN
  SELECT count(*) INTO missing FROM "weighing_entries" e
  WHERE NOT EXISTS (SELECT 1 FROM "weighing_entry_wastes" w WHERE w."weighing_entry_id" = e."id");
  IF missing > 0 THEN
    RAISE EXCEPTION 'D5.4d-1 no cuadra: % entradas sin datos de residuos', missing;
  END IF;
END $$;
