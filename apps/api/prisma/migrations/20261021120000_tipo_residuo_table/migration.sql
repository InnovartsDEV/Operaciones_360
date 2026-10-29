CREATE TABLE "tipo_residuo" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "codigo_respel" TEXT,
    "peligroso" BOOLEAN NOT NULL DEFAULT false,
    "ordinario" BOOLEAN NOT NULL DEFAULT false,
    "default_measurement_unit_id" UUID,
    "lock_measurement_unit" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "tipo_residuo_pkey" PRIMARY KEY ("id")
);

INSERT INTO "tipo_residuo" (
    "id", "organization_id", "code", "name", "description",
    "codigo_respel", "peligroso", "ordinario",
    "default_measurement_unit_id", "lock_measurement_unit",
    "active", "deleted_at", "created_at", "updated_at"
)
SELECT
    p."id",
    p."organization_id",
    p."code",
    p."name",
    p."description",
    NULLIF(btrim(p."attributes" ->> 'codigo_respel'), ''),
    COALESCE(p."attributes" ->> 'peligroso', 'false') = 'true',
    COALESCE(p."attributes" ->> 'ordinario', 'false') = 'true',
    u."id",
    u."id" IS NOT NULL AND COALESCE(p."attributes" ->> 'lockMeasurementUnit', 'false') = 'true',
    p."active",
    p."deleted_at",
    p."created_at",
    p."updated_at"
FROM "parameters" p
JOIN "parameter_types" t ON t."id" = p."parameter_type_id"
LEFT JOIN "parameters" u
    ON (p."attributes" ->> 'defaultMeasurementUnitId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   AND u."id" = (p."attributes" ->> 'defaultMeasurementUnitId')::uuid
WHERE t."code" = 'TIPO_RESIDUO';

DO $$
DECLARE
    orphans TEXT;
BEGIN
    SELECT string_agg(format('%s: %s (%s)', tbl, wid, n), E'\n')
    INTO orphans
    FROM (
        SELECT 'waste_request_items' AS tbl, x."waste_type_id"::text AS wid, count(*) AS n
        FROM "waste_request_items" x
        WHERE NOT EXISTS (SELECT 1 FROM "tipo_residuo" r WHERE r."id"::text = x."waste_type_id"::text)
        GROUP BY 1, 2
        UNION ALL
        SELECT 'fixed_route_stop_waste_types', x."waste_type_id"::text, count(*)
        FROM "fixed_route_stop_waste_types" x
        WHERE NOT EXISTS (SELECT 1 FROM "tipo_residuo" r WHERE r."id"::text = x."waste_type_id"::text)
        GROUP BY 1, 2
        UNION ALL
        SELECT 'scheduled_service_waste_types', x."waste_type_id"::text, count(*)
        FROM "scheduled_service_waste_types" x
        WHERE NOT EXISTS (SELECT 1 FROM "tipo_residuo" r WHERE r."id"::text = x."waste_type_id"::text)
        GROUP BY 1, 2
        UNION ALL
        SELECT 'scheduled_service_discharges', x."waste_type_id"::text, count(*)
        FROM "scheduled_service_discharges" x
        WHERE NOT EXISTS (SELECT 1 FROM "tipo_residuo" r WHERE r."id"::text = x."waste_type_id"::text)
        GROUP BY 1, 2
        UNION ALL
        SELECT 'disposal_trip_entries', x."waste_type_id"::text, count(*)
        FROM "disposal_trip_entries" x
        WHERE NOT EXISTS (SELECT 1 FROM "tipo_residuo" r WHERE r."id"::text = x."waste_type_id"::text)
        GROUP BY 1, 2
        UNION ALL
        SELECT 'tariffs', x."waste_type_id"::text, count(*)
        FROM "tariffs" x
        WHERE x."waste_type_id" IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM "tipo_residuo" r WHERE r."id" = x."waste_type_id")
        GROUP BY 1, 2
        UNION ALL
        SELECT 'tratamiento_tipo_residuo', x."waste_type_id"::text, count(*)
        FROM "tratamiento_tipo_residuo" x
        WHERE NOT EXISTS (SELECT 1 FROM "tipo_residuo" r WHERE r."id" = x."waste_type_id")
        GROUP BY 1, 2
    ) o;

    IF orphans IS NOT NULL THEN
        RAISE EXCEPTION 'waste_type_id huérfanos (tabla: id (cantidad)):%', E'\n' || orphans;
    END IF;
END $$;

ALTER TABLE "tariffs" DROP CONSTRAINT "tariffs_waste_type_id_fkey";
ALTER TABLE "tratamiento_tipo_residuo" DROP CONSTRAINT "tratamiento_tipo_residuo_waste_type_id_fkey";

ALTER TABLE "waste_request_items" ALTER COLUMN "waste_type_id" TYPE UUID USING "waste_type_id"::uuid;
ALTER TABLE "fixed_route_stop_waste_types" ALTER COLUMN "waste_type_id" TYPE UUID USING "waste_type_id"::uuid;
ALTER TABLE "scheduled_service_waste_types" ALTER COLUMN "waste_type_id" TYPE UUID USING "waste_type_id"::uuid;
ALTER TABLE "scheduled_service_discharges" ALTER COLUMN "waste_type_id" TYPE UUID USING "waste_type_id"::uuid;
ALTER TABLE "disposal_trip_entries" ALTER COLUMN "waste_type_id" TYPE UUID USING "waste_type_id"::uuid;

CREATE INDEX "tipo_residuo_organization_id_idx" ON "tipo_residuo"("organization_id");
CREATE UNIQUE INDEX "tipo_residuo_organization_id_code_key" ON "tipo_residuo"("organization_id", "code") WHERE ("deleted_at" IS NULL);

ALTER TABLE "tipo_residuo" ADD CONSTRAINT "tipo_residuo_default_measurement_unit_id_fkey" FOREIGN KEY ("default_measurement_unit_id") REFERENCES "parameters"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "waste_request_items" ADD CONSTRAINT "waste_request_items_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "tipo_residuo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "tipo_residuo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tratamiento_tipo_residuo" ADD CONSTRAINT "tratamiento_tipo_residuo_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "tipo_residuo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fixed_route_stop_waste_types" ADD CONSTRAINT "fixed_route_stop_waste_types_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "tipo_residuo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "scheduled_service_waste_types" ADD CONSTRAINT "scheduled_service_waste_types_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "tipo_residuo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "scheduled_service_discharges" ADD CONSTRAINT "scheduled_service_discharges_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "tipo_residuo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "disposal_trip_entries" ADD CONSTRAINT "disposal_trip_entries_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "tipo_residuo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DELETE FROM "parameters"
WHERE "parameter_type_id" IN (SELECT "id" FROM "parameter_types" WHERE "code" = 'TIPO_RESIDUO');
DELETE FROM "parameter_type_attributes"
WHERE "parameter_type_id" IN (SELECT "id" FROM "parameter_types" WHERE "code" = 'TIPO_RESIDUO');
DELETE FROM "parameter_types" WHERE "code" = 'TIPO_RESIDUO';
