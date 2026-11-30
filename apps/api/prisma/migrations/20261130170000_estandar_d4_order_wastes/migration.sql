-- Modelo estandar, D4 (F4.1 y F4.2): lo propio de residuos sale de los pedidos a tablas 1:1.
--   orders.is_public_utility, nuap_code y contract_type -> order_wastes.
--   order_lines.treatment_id y disposal_site_id -> order_line_wastes.
-- Un perfil que no existe vale lo mismo que los valores por defecto (false y null). Se copian los
-- perfiles de las organizaciones con WASTE y la migracion se detiene si algo no cuadra antes de
-- borrar las columnas viejas.

CREATE TABLE "order_wastes" (
    "order_id" UUID NOT NULL,
    "is_public_utility" BOOLEAN NOT NULL DEFAULT false,
    "nuap_code" TEXT,
    "contract_type" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "order_wastes_pkey" PRIMARY KEY ("order_id")
);
ALTER TABLE "order_wastes" ADD CONSTRAINT "order_wastes_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "order_wastes" ("order_id", "is_public_utility", "nuap_code", "contract_type", "created_at", "updated_at")
SELECT o."id", o."is_public_utility", o."nuap_code", o."contract_type", o."created_at", o."updated_at"
FROM "orders" o
WHERE EXISTS (
  SELECT 1 FROM "organization_modules" m
  WHERE m."organization_id" = o."organization_id" AND m."module" = 'WASTE' AND m."enabled"
);

CREATE TABLE "order_line_wastes" (
    "order_line_id" UUID NOT NULL,
    "treatment_id" UUID,
    "disposal_site_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "order_line_wastes_pkey" PRIMARY KEY ("order_line_id")
);
CREATE INDEX "order_line_wastes_treatment_id_idx" ON "order_line_wastes"("treatment_id");
CREATE INDEX "order_line_wastes_disposal_site_id_idx" ON "order_line_wastes"("disposal_site_id");
ALTER TABLE "order_line_wastes" ADD CONSTRAINT "order_line_wastes_order_line_id_fkey"
  FOREIGN KEY ("order_line_id") REFERENCES "order_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_line_wastes" ADD CONSTRAINT "order_line_wastes_treatment_id_fkey"
  FOREIGN KEY ("treatment_id") REFERENCES "waste_treatments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "order_line_wastes" ADD CONSTRAINT "order_line_wastes_disposal_site_id_fkey"
  FOREIGN KEY ("disposal_site_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "order_line_wastes" ("order_line_id", "treatment_id", "disposal_site_id", "created_at", "updated_at")
SELECT l."id", l."treatment_id", l."disposal_site_id", l."created_at", l."updated_at"
FROM "order_lines" l
WHERE l."treatment_id" IS NOT NULL OR l."disposal_site_id" IS NOT NULL;

DO $$
DECLARE
  lost INTEGER;
BEGIN
  SELECT COUNT(*) INTO lost
  FROM "orders" o
  LEFT JOIN "order_wastes" w ON w."order_id" = o."id"
  WHERE coalesce(w."is_public_utility", false) IS DISTINCT FROM o."is_public_utility"
     OR w."nuap_code" IS DISTINCT FROM o."nuap_code"
     OR w."contract_type" IS DISTINCT FROM o."contract_type";
  IF lost > 0 THEN
    RAISE EXCEPTION 'order_wastes no cuadra con orders: % pedidos', lost;
  END IF;

  SELECT COUNT(*) INTO lost
  FROM "order_lines" l
  LEFT JOIN "order_line_wastes" w ON w."order_line_id" = l."id"
  WHERE w."treatment_id" IS DISTINCT FROM l."treatment_id"
     OR w."disposal_site_id" IS DISTINCT FROM l."disposal_site_id";
  IF lost > 0 THEN
    RAISE EXCEPTION 'order_line_wastes no cuadra con order_lines: % lineas', lost;
  END IF;
END $$;

ALTER TABLE "orders"
  DROP COLUMN "is_public_utility",
  DROP COLUMN "nuap_code",
  DROP COLUMN "contract_type";

DROP INDEX "order_lines_treatment_id_idx";
DROP INDEX "order_lines_disposal_site_id_idx";
ALTER TABLE "order_lines"
  DROP COLUMN "treatment_id",
  DROP COLUMN "disposal_site_id";
