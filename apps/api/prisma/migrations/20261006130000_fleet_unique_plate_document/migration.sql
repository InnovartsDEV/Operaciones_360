-- Backfill
UPDATE "vehicles"
SET "plate" = upper(regexp_replace("plate", '[\s-]+', '', 'g'))
WHERE "plate" IS DISTINCT FROM upper(regexp_replace("plate", '[\s-]+', '', 'g'));

UPDATE "drivers"
SET "number_document" = CASE
    WHEN "type_document" = 'PASAPORTE' THEN upper(trim("number_document"))
    ELSE trim("number_document")
END
WHERE "number_document" IS DISTINCT FROM CASE
    WHEN "type_document" = 'PASAPORTE' THEN upper(trim("number_document"))
    ELSE trim("number_document")
END;

UPDATE "transportation_companies"
SET "number_document" = trim("number_document")
WHERE "number_document" IS DISTINCT FROM trim("number_document");

UPDATE "driver_crew_members"
SET "document_number" = trim("document_number")
WHERE "document_number" IS DISTINCT FROM trim("document_number");

-- Pre-check: vehicles
DO $$
DECLARE
    duplicates TEXT;
BEGIN
    SELECT string_agg(
        format('organizacion %s, placa "%s": %s registros', d."organization_id", d."plate", d."total"),
        E'\n' ORDER BY d."organization_id", d."plate"
    )
    INTO duplicates
    FROM (
        SELECT "organization_id", "plate", count(*) AS "total"
        FROM "vehicles"
        WHERE "deleted_at" IS NULL
        GROUP BY "organization_id", "plate"
        HAVING count(*) > 1
    ) d;

    IF duplicates IS NOT NULL THEN
        RAISE EXCEPTION E'No se puede crear el indice unico de vehiculos: existen placas duplicadas entre vehiculos activos. Depure los siguientes registros y vuelva a aplicar la migracion:\n%', duplicates;
    END IF;
END
$$;

-- Pre-check: drivers
DO $$
DECLARE
    duplicates TEXT;
BEGIN
    SELECT string_agg(
        format('organizacion %s, documento %s %s: %s registros', d."organization_id", d."type_document", d."number_document", d."total"),
        E'\n' ORDER BY d."organization_id", d."type_document", d."number_document"
    )
    INTO duplicates
    FROM (
        SELECT "organization_id", "type_document", "number_document", count(*) AS "total"
        FROM "drivers"
        WHERE "deleted_at" IS NULL
        GROUP BY "organization_id", "type_document", "number_document"
        HAVING count(*) > 1
    ) d;

    IF duplicates IS NOT NULL THEN
        RAISE EXCEPTION E'No se puede crear el indice unico de conductores: existen documentos duplicados entre conductores activos. Depure los siguientes registros y vuelva a aplicar la migracion:\n%', duplicates;
    END IF;
END
$$;

-- Pre-check: transportation_companies
DO $$
DECLARE
    duplicates TEXT;
BEGIN
    SELECT string_agg(
        format('organizacion %s, documento %s %s: %s registros', d."organization_id", d."type_document", d."number_document", d."total"),
        E'\n' ORDER BY d."organization_id", d."type_document", d."number_document"
    )
    INTO duplicates
    FROM (
        SELECT "organization_id", "type_document", "number_document", count(*) AS "total"
        FROM "transportation_companies"
        WHERE "deleted_at" IS NULL
        GROUP BY "organization_id", "type_document", "number_document"
        HAVING count(*) > 1
    ) d;

    IF duplicates IS NOT NULL THEN
        RAISE EXCEPTION E'No se puede crear el indice unico de empresas transportadoras: existen documentos duplicados entre empresas activas. Depure los siguientes registros y vuelva a aplicar la migracion:\n%', duplicates;
    END IF;
END
$$;

-- Pre-check: driver_crew_members
DO $$
DECLARE
    duplicates TEXT;
BEGIN
    SELECT string_agg(
        format('organizacion %s, documento %s: %s registros', d."organization_id", d."document_number", d."total"),
        E'\n' ORDER BY d."organization_id", d."document_number"
    )
    INTO duplicates
    FROM (
        SELECT "organization_id", "document_number", count(*) AS "total"
        FROM "driver_crew_members"
        GROUP BY "organization_id", "document_number"
        HAVING count(*) > 1
    ) d;

    IF duplicates IS NOT NULL THEN
        RAISE EXCEPTION E'No se puede crear el indice unico de auxiliares: existen documentos duplicados entre auxiliares. Depure los siguientes registros y vuelva a aplicar la migracion:\n%', duplicates;
    END IF;
END
$$;

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_organization_id_plate_key" ON "vehicles"("organization_id", "plate") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "drivers_organization_id_type_document_number_document_key" ON "drivers"("organization_id", "type_document", "number_document") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "transportation_companies_org_id_type_doc_number_doc_key" ON "transportation_companies"("organization_id", "type_document", "number_document") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "driver_crew_members_organization_id_document_number_key" ON "driver_crew_members"("organization_id", "document_number");
