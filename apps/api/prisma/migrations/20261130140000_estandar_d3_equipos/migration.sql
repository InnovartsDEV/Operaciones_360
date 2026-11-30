-- Modelo estandar, D3 (F3.3, F3.4 y alcance de 2026-11-30): vehicles pasa a registrar cualquier
-- equipo de la empresa, se mueva por carretera o no (tractocamion, remolque, volqueta, maquina).
--   * plate deja de ser obligatoria; un equipo sin placa se identifica por internal_code (CHECK).
--   * usage_unit dice si el uso se mide en kilometros o en horas (horometro).
--   * capacity_kg y capacity_m3 numericas, copiadas de la ficha tecnica cuando el texto es un numero.
--   * owner_party_id: propietario o tenedor del equipo cuando no es de la empresa (parties, role OWNER).
-- scales.location_id liga la bascula con su sede (locations).

ALTER TYPE "PartyRole" ADD VALUE 'OWNER';

CREATE TYPE "UsageUnit" AS ENUM ('KILOMETERS', 'HOURS');

ALTER TABLE "vehicles"
  ALTER COLUMN "plate" DROP NOT NULL,
  ADD COLUMN "internal_code" TEXT,
  ADD COLUMN "usage_unit" "UsageUnit" NOT NULL DEFAULT 'KILOMETERS',
  ADD COLUMN "capacity_kg" DECIMAL(12,2),
  ADD COLUMN "capacity_m3" DECIMAL(10,2),
  ADD COLUMN "owner_party_id" UUID;

ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_identifier_check" CHECK ("plate" IS NOT NULL OR "internal_code" IS NOT NULL);
CREATE UNIQUE INDEX "vehicles_organization_id_internal_code_key" ON "vehicles"("organization_id", "internal_code") WHERE "deleted_at" IS NULL AND "internal_code" IS NOT NULL;
CREATE INDEX "vehicles_owner_party_id_idx" ON "vehicles"("owner_party_id");
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_owner_party_id_fkey" FOREIGN KEY ("owner_party_id") REFERENCES "parties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

UPDATE "vehicles" v
   SET "capacity_kg" = replace(trim(s."capacity"), ',', '.')::numeric
  FROM "vehicle_technical_sheets" s
 WHERE s."vehicle_id" = v."id"
   AND trim(s."capacity") ~ '^\d{1,10}([.,]\d{1,2})?$';

DO $$
DECLARE
  sin_convertir integer;
BEGIN
  SELECT count(*) INTO sin_convertir FROM "vehicle_technical_sheets"
   WHERE nullif(trim("capacity"), '') IS NOT NULL
     AND trim("capacity") !~ '^\d{1,10}([.,]\d{1,2})?$';
  RAISE NOTICE 'Fichas tecnicas con capacidad en texto que no se pudo pasar a numero: %', sin_convertir;
END $$;

ALTER TABLE "scales" ADD COLUMN "location_id" UUID;
CREATE INDEX "scales_location_id_idx" ON "scales"("location_id");
ALTER TABLE "scales" ADD CONSTRAINT "scales_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
