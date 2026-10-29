CREATE TABLE "tipo_vehiculo" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "capacidad_maxima" DECIMAL(12,2) NOT NULL,
    "capacidad_unidad_id" UUID,
    "codigo_runt" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tipo_vehiculo_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "configuracion_ejes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "vehicle_type_id" UUID NOT NULL,
    "designacion" TEXT NOT NULL,
    "numero_ejes" INTEGER,
    "peso_maximo_kg" DECIMAL(12,2),
    "tolerancia_positiva_pct" DECIMAL(5,2),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "configuracion_ejes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "tipo_vehiculo_organization_id_idx" ON "tipo_vehiculo"("organization_id");
CREATE UNIQUE INDEX "tipo_vehiculo_organization_id_code_key" ON "tipo_vehiculo"("organization_id", "code") WHERE ("deleted_at" IS NULL);
CREATE INDEX "configuracion_ejes_vehicle_type_id_idx" ON "configuracion_ejes"("vehicle_type_id");
CREATE UNIQUE INDEX "configuracion_ejes_vehicle_type_id_designacion_key" ON "configuracion_ejes"("vehicle_type_id", "designacion") WHERE ("deleted_at" IS NULL);

DO $$
DECLARE
    invalid TEXT;
BEGIN
    SELECT string_agg(format('%s (%s): capacidad_maxima=%s', p."id", p."code", COALESCE(p."attributes" ->> 'capacidad_maxima', 'NULL')), E'\n')
    INTO invalid
    FROM "parameters" p
    JOIN "parameter_types" t ON t."id" = p."parameter_type_id"
    WHERE t."code" = 'TIPO_VEHICULO'
      AND COALESCE(btrim(p."attributes" ->> 'capacidad_maxima'), '') !~ '^[0-9]+(\.[0-9]+)?$';

    IF invalid IS NOT NULL THEN
        RAISE EXCEPTION 'TIPO_VEHICULO sin capacidad_maxima numerica (id (code)):%', E'\n' || invalid;
    END IF;
END $$;

INSERT INTO "tipo_vehiculo" (
    "id", "organization_id", "code", "name", "description",
    "capacidad_maxima", "capacidad_unidad_id", "codigo_runt",
    "active", "deleted_at", "created_at", "updated_at"
)
SELECT
    p."id",
    p."organization_id",
    p."code",
    p."name",
    p."description",
    btrim(p."attributes" ->> 'capacidad_maxima')::numeric,
    u."id",
    NULLIF(btrim(p."attributes" ->> 'codigo_runt'), ''),
    p."active",
    p."deleted_at",
    p."created_at",
    p."updated_at"
FROM "parameters" p
JOIN "parameter_types" t ON t."id" = p."parameter_type_id"
LEFT JOIN "parameters" u
    ON (p."attributes" ->> 'capacidadMaximaUnidadId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   AND u."id" = (p."attributes" ->> 'capacidadMaximaUnidadId')::uuid
WHERE t."code" = 'TIPO_VEHICULO';

INSERT INTO "configuracion_ejes" (
    "vehicle_type_id", "designacion", "numero_ejes", "deleted_at", "created_at", "updated_at"
)
SELECT
    tv."id",
    COALESCE(NULLIF(btrim(p."attributes" ->> 'DESIGNACION'), ''), tv."code"),
    CASE
        WHEN btrim(p."attributes" ->> 'numero_ejes') ~ '^[0-9]{1,9}$'
             AND btrim(p."attributes" ->> 'numero_ejes')::int > 0
        THEN btrim(p."attributes" ->> 'numero_ejes')::int
    END,
    tv."deleted_at",
    tv."created_at",
    tv."updated_at"
FROM "tipo_vehiculo" tv
JOIN "parameters" p ON p."id" = tv."id";

UPDATE "vehicles" SET "vehicle_type_id" = NULL WHERE "vehicle_type_id" = '';
UPDATE "waste_requests" SET "vehicle_type_id" = NULL WHERE "vehicle_type_id" = '';
UPDATE "tariffs" SET "vehicle_type_id" = NULL WHERE "vehicle_type_id" = '';

DO $$
DECLARE
    orphans TEXT;
BEGIN
    SELECT string_agg(format('%s: %s (%s)', tbl, vid, n), E'\n')
    INTO orphans
    FROM (
        SELECT 'vehicles' AS tbl, x."vehicle_type_id"::text AS vid, count(*) AS n
        FROM "vehicles" x
        WHERE x."vehicle_type_id" IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM "tipo_vehiculo" r WHERE r."id"::text = x."vehicle_type_id"::text)
        GROUP BY 1, 2
        UNION ALL
        SELECT 'waste_requests', x."vehicle_type_id"::text, count(*)
        FROM "waste_requests" x
        WHERE x."vehicle_type_id" IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM "tipo_vehiculo" r WHERE r."id"::text = x."vehicle_type_id"::text)
        GROUP BY 1, 2
        UNION ALL
        SELECT 'tariffs', x."vehicle_type_id"::text, count(*)
        FROM "tariffs" x
        WHERE x."vehicle_type_id" IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM "tipo_vehiculo" r WHERE r."id"::text = x."vehicle_type_id"::text)
        GROUP BY 1, 2
        UNION ALL
        SELECT 'tarifa_vehiculo', x."vehicle_type_id"::text, count(*)
        FROM "tarifa_vehiculo" x
        WHERE NOT EXISTS (SELECT 1 FROM "tipo_vehiculo" r WHERE r."id" = x."vehicle_type_id")
        GROUP BY 1, 2
    ) o;

    IF orphans IS NOT NULL THEN
        RAISE EXCEPTION 'vehicle_type_id huerfanos (tabla: id (cantidad)):%', E'\n' || orphans;
    END IF;
END $$;

ALTER TABLE "tarifa_vehiculo" DROP CONSTRAINT "tarifa_vehiculo_vehicle_type_id_fkey";

ALTER TABLE "vehicles" ALTER COLUMN "vehicle_type_id" TYPE UUID USING "vehicle_type_id"::uuid;
ALTER TABLE "waste_requests" ALTER COLUMN "vehicle_type_id" TYPE UUID USING "vehicle_type_id"::uuid;
ALTER TABLE "tariffs" ALTER COLUMN "vehicle_type_id" TYPE UUID USING "vehicle_type_id"::uuid;

ALTER TABLE "vehicles" ADD COLUMN "axle_configuration_id" UUID;

UPDATE "vehicles" v
SET "axle_configuration_id" = c."id"
FROM "configuracion_ejes" c
WHERE v."vehicle_type_id" IS NOT NULL
  AND c."vehicle_type_id" = v."vehicle_type_id";

CREATE INDEX "vehicles_vehicle_type_id_idx" ON "vehicles"("vehicle_type_id");
CREATE INDEX "vehicles_axle_configuration_id_idx" ON "vehicles"("axle_configuration_id");

ALTER TABLE "tipo_vehiculo" ADD CONSTRAINT "tipo_vehiculo_capacidad_unidad_id_fkey" FOREIGN KEY ("capacidad_unidad_id") REFERENCES "parameters"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "configuracion_ejes" ADD CONSTRAINT "configuracion_ejes_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "tipo_vehiculo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "tipo_vehiculo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "tipo_vehiculo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tarifa_vehiculo" ADD CONSTRAINT "tarifa_vehiculo_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "tipo_vehiculo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "tipo_vehiculo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_axle_configuration_id_fkey" FOREIGN KEY ("axle_configuration_id") REFERENCES "configuracion_ejes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DELETE FROM "parameters"
WHERE "parameter_type_id" IN (SELECT "id" FROM "parameter_types" WHERE "code" = 'TIPO_VEHICULO');
DELETE FROM "parameter_type_attributes"
WHERE "parameter_type_id" IN (SELECT "id" FROM "parameter_types" WHERE "code" = 'TIPO_VEHICULO');
DELETE FROM "parameter_types" WHERE "code" = 'TIPO_VEHICULO';
