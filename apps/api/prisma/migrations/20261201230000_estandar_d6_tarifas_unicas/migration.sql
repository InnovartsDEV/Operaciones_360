-- Modelo estandar, D6.2a: tabla unica de tarifas (nucleo) y su dimension de residuos.
-- tarifa_residuo (por item + tratamiento + unidad) y tarifa_vehiculo (por tipo de vehiculo) se copian a
-- tariffs con los mismos ids; basis dice como se cobra. El tratamiento, que es de residuos, va a
-- tariff_waste_dimensions (1:1). Decision del dueno (2026-12-01): basis arranca con los dos usos de
-- Bioger; kilometro, hora y viaje se agregan con los flujos de Gan Dynamic.
-- Fase a: la app sigue escribiendo en las tablas viejas y la base copia cada cambio a las nuevas.
-- En D6.2b el codigo pasa a las tablas nuevas, los pedidos apuntan a tariffs y se borran las viejas.
-- La regla "una tarifa por item + tratamiento + unidad" sigue en tarifa_residuo; pasa a tariffs en D6.2b.

CREATE TYPE "TariffBasis" AS ENUM ('ITEM_UNIT', 'VEHICLE_TYPE');

CREATE TABLE "tariffs" (
  "id" UUID NOT NULL DEFAULT uuidv7(),
  "organization_id" UUID NOT NULL,
  "basis" "TariffBasis" NOT NULL,
  "name" TEXT NOT NULL,
  "item_type_id" UUID,
  "measurement_unit_id" UUID,
  "vehicle_type_id" UUID,
  "value" DECIMAL(14,2) NOT NULL,
  "annual_increase_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "status" "TariffStatus" NOT NULL DEFAULT 'ACTIVA',
  "expires_at" DATE,
  "value_updated_at" TIMESTAMPTZ(3),
  "deleted_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "tariffs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tariffs_basis_check" CHECK (
    ("basis" = 'ITEM_UNIT' AND "item_type_id" IS NOT NULL AND "measurement_unit_id" IS NOT NULL AND "vehicle_type_id" IS NULL)
    OR ("basis" = 'VEHICLE_TYPE' AND "vehicle_type_id" IS NOT NULL AND "item_type_id" IS NULL AND "measurement_unit_id" IS NULL))
);
CREATE INDEX "tariffs_organization_id_basis_idx" ON "tariffs"("organization_id", "basis");
CREATE INDEX "tariffs_item_type_id_idx" ON "tariffs"("item_type_id");
CREATE INDEX "tariffs_measurement_unit_id_idx" ON "tariffs"("measurement_unit_id");
CREATE INDEX "tariffs_vehicle_type_id_idx" ON "tariffs"("vehicle_type_id");
CREATE UNIQUE INDEX "tariffs_org_basis_name_key" ON "tariffs"("organization_id", "basis", "name") WHERE ("deleted_at" IS NULL);
CREATE UNIQUE INDEX "tariffs_org_vehicle_type_key" ON "tariffs"("organization_id", "vehicle_type_id") WHERE ("deleted_at" IS NULL AND "basis" = 'VEHICLE_TYPE');
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_item_type_id_fkey" FOREIGN KEY ("item_type_id") REFERENCES "item_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_measurement_unit_id_fkey" FOREIGN KEY ("measurement_unit_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "tariff_waste_dimensions" (
  "tariff_id" UUID NOT NULL,
  "treatment_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "tariff_waste_dimensions_pkey" PRIMARY KEY ("tariff_id")
);
CREATE INDEX "tariff_waste_dimensions_treatment_id_idx" ON "tariff_waste_dimensions"("treatment_id");
ALTER TABLE "tariff_waste_dimensions" ADD CONSTRAINT "tariff_waste_dimensions_tariff_id_fkey" FOREIGN KEY ("tariff_id") REFERENCES "tariffs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tariff_waste_dimensions" ADD CONSTRAINT "tariff_waste_dimensions_treatment_id_fkey" FOREIGN KEY ("treatment_id") REFERENCES "waste_treatments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Copia de cada cambio en las tablas viejas. Se borra en D6.2b.
CREATE FUNCTION "tarifa_residuo_sync_tariffs"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "tariffs" WHERE "id" = OLD."id";
    RETURN NULL;
  END IF;
  INSERT INTO "tariffs" ("id", "organization_id", "basis", "name", "item_type_id", "measurement_unit_id", "vehicle_type_id",
    "value", "annual_increase_percent", "status", "expires_at", "value_updated_at", "deleted_at", "created_at", "updated_at")
  VALUES (NEW."id", NEW."organization_id", 'ITEM_UNIT', NEW."name", NEW."waste_type_id", NEW."measurement_unit_id", NULL,
    NEW."value", NEW."annual_increase_percent", NEW."status", NEW."expires_at",
    NEW."value_updated_at" AT TIME ZONE 'UTC', NEW."deleted_at" AT TIME ZONE 'UTC',
    NEW."created_at" AT TIME ZONE 'UTC', NEW."updated_at" AT TIME ZONE 'UTC')
  ON CONFLICT ("id") DO UPDATE SET
    "organization_id" = EXCLUDED."organization_id", "name" = EXCLUDED."name",
    "item_type_id" = EXCLUDED."item_type_id", "measurement_unit_id" = EXCLUDED."measurement_unit_id",
    "value" = EXCLUDED."value", "annual_increase_percent" = EXCLUDED."annual_increase_percent",
    "status" = EXCLUDED."status", "expires_at" = EXCLUDED."expires_at", "value_updated_at" = EXCLUDED."value_updated_at",
    "deleted_at" = EXCLUDED."deleted_at", "updated_at" = EXCLUDED."updated_at";
  INSERT INTO "tariff_waste_dimensions" ("tariff_id", "treatment_id", "created_at", "updated_at")
  VALUES (NEW."id", NEW."tratamiento_id", NEW."created_at" AT TIME ZONE 'UTC', NEW."updated_at" AT TIME ZONE 'UTC')
  ON CONFLICT ("tariff_id") DO UPDATE SET "treatment_id" = EXCLUDED."treatment_id", "updated_at" = EXCLUDED."updated_at";
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "tarifa_vehiculo_sync_tariffs"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "tariffs" WHERE "id" = OLD."id";
    RETURN NULL;
  END IF;
  INSERT INTO "tariffs" ("id", "organization_id", "basis", "name", "item_type_id", "measurement_unit_id", "vehicle_type_id",
    "value", "annual_increase_percent", "status", "expires_at", "value_updated_at", "deleted_at", "created_at", "updated_at")
  VALUES (NEW."id", NEW."organization_id", 'VEHICLE_TYPE', NEW."name", NULL, NULL, NEW."vehicle_type_id",
    NEW."value", NEW."annual_increase_percent", NEW."status", NEW."expires_at",
    NEW."value_updated_at" AT TIME ZONE 'UTC', NEW."deleted_at" AT TIME ZONE 'UTC',
    NEW."created_at" AT TIME ZONE 'UTC', NEW."updated_at" AT TIME ZONE 'UTC')
  ON CONFLICT ("id") DO UPDATE SET
    "organization_id" = EXCLUDED."organization_id", "name" = EXCLUDED."name", "vehicle_type_id" = EXCLUDED."vehicle_type_id",
    "value" = EXCLUDED."value", "annual_increase_percent" = EXCLUDED."annual_increase_percent",
    "status" = EXCLUDED."status", "expires_at" = EXCLUDED."expires_at", "value_updated_at" = EXCLUDED."value_updated_at",
    "deleted_at" = EXCLUDED."deleted_at", "updated_at" = EXCLUDED."updated_at";
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "tarifa_residuo_sync_tariffs"
  AFTER INSERT OR UPDATE OR DELETE ON "tarifa_residuo"
  FOR EACH ROW EXECUTE FUNCTION "tarifa_residuo_sync_tariffs"();
CREATE TRIGGER "tarifa_vehiculo_sync_tariffs"
  AFTER INSERT OR UPDATE OR DELETE ON "tarifa_vehiculo"
  FOR EACH ROW EXECUTE FUNCTION "tarifa_vehiculo_sync_tariffs"();

UPDATE "tarifa_residuo" SET "id" = "id";
UPDATE "tarifa_vehiculo" SET "id" = "id";

DO $$
DECLARE
  missing INT;
BEGIN
  SELECT (SELECT count(*) FROM "tarifa_residuo" r WHERE NOT EXISTS (
            SELECT 1 FROM "tariffs" t JOIN "tariff_waste_dimensions" d ON d."tariff_id" = t."id"
            WHERE t."id" = r."id" AND t."basis" = 'ITEM_UNIT'))
       + (SELECT count(*) FROM "tarifa_vehiculo" v WHERE NOT EXISTS (
            SELECT 1 FROM "tariffs" t WHERE t."id" = v."id" AND t."basis" = 'VEHICLE_TYPE'))
  INTO missing;
  IF missing > 0 THEN
    RAISE EXCEPTION 'D6.2a no cuadra: % tarifas sin copiar', missing;
  END IF;
END $$;
