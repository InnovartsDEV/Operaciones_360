-- Modelo estandar, D2 (F2.1): tipo_residuo pasa a item_types, lo que se mueve en un viaje
-- (un residuo, un producto, un pallet). Los datos RESPEL pasan a la extension de residuos
-- item_type_waste_profiles (1:1). Se conservan los ids; las llaves foraneas de las demas
-- tablas siguen apuntando a la misma tabla.

ALTER TABLE "tipo_residuo" RENAME TO "item_types";
ALTER TABLE "item_types" RENAME CONSTRAINT "tipo_residuo_pkey" TO "item_types_pkey";
ALTER TABLE "item_types" RENAME CONSTRAINT "tipo_residuo_organization_id_fkey" TO "item_types_organization_id_fkey";
ALTER TABLE "item_types" RENAME CONSTRAINT "tipo_residuo_default_measurement_unit_id_fkey" TO "item_types_default_measurement_unit_id_fkey";
ALTER INDEX "tipo_residuo_organization_id_code_key" RENAME TO "item_types_organization_id_code_key";
ALTER INDEX "tipo_residuo_organization_id_idx" RENAME TO "item_types_organization_id_idx";

ALTER TABLE "item_types"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(3) USING "deleted_at" AT TIME ZONE 'UTC';

CREATE TABLE "item_type_waste_profiles" (
    "item_type_id" UUID NOT NULL,
    "respel_code" TEXT,
    "hazardous" BOOLEAN NOT NULL DEFAULT false,
    "ordinary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "item_type_waste_profiles_pkey" PRIMARY KEY ("item_type_id")
);

ALTER TABLE "item_type_waste_profiles" ADD CONSTRAINT "item_type_waste_profiles_item_type_id_fkey"
  FOREIGN KEY ("item_type_id") REFERENCES "item_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Un perfil por cada tipo de las organizaciones con el modulo WASTE (hoy, todas las que tienen tipos).
INSERT INTO "item_type_waste_profiles" ("item_type_id", "respel_code", "hazardous", "ordinary", "created_at", "updated_at")
SELECT t."id", t."codigo_respel", t."peligroso", t."ordinario", t."created_at", t."updated_at"
FROM "item_types" t
WHERE EXISTS (
  SELECT 1 FROM "organization_modules" m
  WHERE m."organization_id" = t."organization_id" AND m."module" = 'WASTE' AND m."enabled"
);

-- Cuadre antes de borrar: ningun dato RESPEL puede quedar sin perfil.
DO $$
DECLARE
  lost INTEGER;
BEGIN
  SELECT COUNT(*) INTO lost
  FROM "item_types" t
  LEFT JOIN "item_type_waste_profiles" p ON p."item_type_id" = t."id"
  WHERE (t."codigo_respel" IS NOT NULL OR t."peligroso" OR t."ordinario")
    AND (p."item_type_id" IS NULL
         OR p."respel_code" IS DISTINCT FROM t."codigo_respel"
         OR p."hazardous" <> t."peligroso"
         OR p."ordinary" <> t."ordinario");
  IF lost > 0 THEN
    RAISE EXCEPTION 'item_type_waste_profiles: % tipos con datos RESPEL sin copiar', lost;
  END IF;
END $$;

ALTER TABLE "item_types"
  DROP COLUMN "codigo_respel",
  DROP COLUMN "peligroso",
  DROP COLUMN "ordinario";
