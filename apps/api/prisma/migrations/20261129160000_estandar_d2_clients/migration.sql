-- Modelo estandar, D2 (F2.4): clients queda en el nucleo y sus datos de residuos pasan a
-- client_waste_profiles (1:1). Columnas en ingles y sin errores (M4): deparment -> department,
-- tolerance -> tolerance_pct, id_assigned_member -> assigned_member_id. Instantes en timestamptz.
-- Corrige H8: el documento deja de ser unico en toda la base y pasa a serlo por empresa.

ALTER TABLE "clients" RENAME COLUMN "deparment" TO "department";
ALTER TABLE "clients" RENAME COLUMN "tolerance" TO "tolerance_pct";
ALTER TABLE "clients" RENAME COLUMN "id_assigned_member" TO "assigned_member_id";
ALTER TABLE "clients" RENAME CONSTRAINT "clients_id_assigned_member_fkey" TO "clients_assigned_member_id_fkey";
ALTER INDEX "clients_id_assigned_member_idx" RENAME TO "clients_assigned_member_id_idx";

DROP INDEX "clients_document_key";
CREATE UNIQUE INDEX "clients_organization_id_document_key" ON "clients"("organization_id", "document");

ALTER TABLE "clients"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(3) USING "deleted_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "credit_study_at" SET DATA TYPE TIMESTAMPTZ(3) USING "credit_study_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "overdue_cartera_actions_at" SET DATA TYPE TIMESTAMPTZ(3) USING "overdue_cartera_actions_at" AT TIME ZONE 'UTC';

CREATE TABLE "client_waste_profiles" (
    "client_id" UUID NOT NULL,
    "is_hospital" BOOLEAN NOT NULL DEFAULT false,
    "is_ship" BOOLEAN NOT NULL DEFAULT false,
    "domiciliary" BOOLEAN NOT NULL DEFAULT false,
    "environmental_authority_num" TEXT,
    "is_route_sheet" BOOLEAN NOT NULL DEFAULT false,
    "validation_type" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "client_waste_profiles_pkey" PRIMARY KEY ("client_id")
);

ALTER TABLE "client_waste_profiles" ADD CONSTRAINT "client_waste_profiles_client_id_fkey"
  FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "client_waste_profiles" ("client_id", "is_hospital", "is_ship", "domiciliary", "environmental_authority_num", "is_route_sheet", "validation_type", "created_at", "updated_at")
SELECT c."id", c."is_hospital", c."is_ship", c."domiciliary", c."environmental_authority_num", c."is_route_sheet", c."validation_type", c."created_at", c."updated_at"
FROM "clients" c
WHERE EXISTS (
  SELECT 1 FROM "organization_modules" m
  WHERE m."organization_id" = c."organization_id" AND m."module" = 'WASTE' AND m."enabled"
);

-- Cuadre antes de borrar: ningun dato de residuos distinto del valor por defecto puede quedar sin perfil.
DO $$
DECLARE
  lost INTEGER;
BEGIN
  SELECT COUNT(*) INTO lost
  FROM "clients" c
  LEFT JOIN "client_waste_profiles" p ON p."client_id" = c."id"
  WHERE (c."is_hospital" OR c."is_ship" OR c."domiciliary" OR c."is_route_sheet"
         OR c."environmental_authority_num" IS NOT NULL OR c."validation_type" <> 1)
    AND (p."client_id" IS NULL
         OR p."is_hospital" <> c."is_hospital"
         OR p."is_ship" <> c."is_ship"
         OR p."domiciliary" <> c."domiciliary"
         OR p."is_route_sheet" <> c."is_route_sheet"
         OR p."environmental_authority_num" IS DISTINCT FROM c."environmental_authority_num"
         OR p."validation_type" <> c."validation_type");
  IF lost > 0 THEN
    RAISE EXCEPTION 'client_waste_profiles: % clientes con datos de residuos sin copiar', lost;
  END IF;
END $$;

ALTER TABLE "clients"
  DROP COLUMN "is_hospital",
  DROP COLUMN "is_ship",
  DROP COLUMN "domiciliary",
  DROP COLUMN "environmental_authority_num",
  DROP COLUMN "is_route_sheet",
  DROP COLUMN "validation_type";
