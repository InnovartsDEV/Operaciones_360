CREATE TYPE "NodoCategoria" AS ENUM ('AREA', 'ZONA');

CREATE TABLE "nodos" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "name" TEXT NOT NULL,
    "org_id" UUID NOT NULL,
    "nodo_parent" UUID,
    "categoria" "NodoCategoria" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "nodos_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "nodos_org_id_idx" ON "nodos"("org_id");
CREATE INDEX "nodos_name_idx" ON "nodos"("name");
CREATE INDEX "nodos_org_id_categoria_name_idx" ON "nodos"("org_id", "categoria", "name");
CREATE INDEX "nodos_nodo_parent_idx" ON "nodos"("nodo_parent");

ALTER TABLE "nodos"
    ADD CONSTRAINT "nodos_org_id_fkey"
    FOREIGN KEY ("org_id") REFERENCES "organization"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "nodos"
    ADD CONSTRAINT "nodos_nodo_parent_fkey"
    FOREIGN KEY ("nodo_parent") REFERENCES "nodos"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "nodos" (
    "id",
    "name",
    "org_id",
    "nodo_parent",
    "categoria",
    "active",
    "deleted_at",
    "created_at",
    "updated_at"
)
SELECT
    "id",
    "name",
    "organization_id",
    NULL,
    'AREA'::"NodoCategoria",
    "active",
    "deleted_at",
    "created_at",
    "updated_at"
FROM "areas"
WHERE "deleted_at" IS NULL;

INSERT INTO "nodos" (
    "id",
    "name",
    "org_id",
    "nodo_parent",
    "categoria",
    "active",
    "deleted_at",
    "created_at",
    "updated_at"
)
SELECT
    "id",
    "name",
    "organization_id",
    NULL,
    'ZONA'::"NodoCategoria",
    "active",
    "deleted_at",
    "created_at",
    "updated_at"
FROM "zones"
WHERE "deleted_at" IS NULL;

UPDATE "nodos" AS n
SET "nodo_parent" = a."parent_id"
FROM "areas" AS a
WHERE n."id" = a."id"
  AND a."parent_id" IS NOT NULL
  AND a."deleted_at" IS NULL
  AND EXISTS (
      SELECT 1 FROM "nodos" AS p
      WHERE p."id" = a."parent_id"
        AND p."org_id" = n."org_id"
        AND p."categoria" = 'AREA'::"NodoCategoria"
  );

UPDATE "nodos" AS n
SET "nodo_parent" = z."parent_id"
FROM "zones" AS z
WHERE n."id" = z."id"
  AND z."parent_id" IS NOT NULL
  AND z."deleted_at" IS NULL
  AND EXISTS (
      SELECT 1 FROM "nodos" AS p
      WHERE p."id" = z."parent_id"
        AND p."org_id" = n."org_id"
        AND p."categoria" = 'ZONA'::"NodoCategoria"
  );

UPDATE "member"
SET "area_id" = NULL
WHERE "area_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "nodos" WHERE "nodos"."id" = "member"."area_id");

UPDATE "route_templates"
SET "zone_id" = NULL
WHERE "zone_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "nodos" WHERE "nodos"."id" = "route_templates"."zone_id");

ALTER TABLE "member" DROP CONSTRAINT "member_area_id_fkey";
ALTER TABLE "route_templates" DROP CONSTRAINT "route_templates_zone_id_fkey";

DROP TABLE "areas";
DROP TABLE "zones";

ALTER TABLE "member"
    ADD CONSTRAINT "member_area_id_fkey"
    FOREIGN KEY ("area_id") REFERENCES "nodos"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "route_templates"
    ADD CONSTRAINT "route_templates_zone_id_fkey"
    FOREIGN KEY ("zone_id") REFERENCES "nodos"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
