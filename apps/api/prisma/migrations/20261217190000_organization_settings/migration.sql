CREATE TYPE "OrganizationSettingSection" AS ENUM ('SEQUENCES', 'TICKET', 'DRIVER_APP');

CREATE TABLE "organization_settings" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "section" "OrganizationSettingSection" NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "organization_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "organization_settings_organization_id_section_key"
    ON "organization_settings"("organization_id", "section");

ALTER TABLE "organization_settings"
    ADD CONSTRAINT "organization_settings_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "organization_settings" ("organization_id", "section", "config", "updated_at")
SELECT
    o."id",
    'SEQUENCES'::"OrganizationSettingSection",
    '{
        "orderFolio": {"prefix": "PAB", "digits": 5, "includeYear": false, "resetYearly": false, "startAt": 1},
        "serviceNumber": {"prefix": "SRV", "digits": 6, "includeYear": false, "resetYearly": false, "startAt": 1},
        "proposalFolio": {"prefix": "PRG", "digits": 6, "includeYear": false, "resetYearly": false, "startAt": 1},
        "weighingTicket": {"prefix": "", "digits": 1, "includeYear": false, "resetYearly": false, "startAt": 1}
    }'::jsonb,
    NOW()
FROM "organization" AS o
ON CONFLICT ("organization_id", "section") DO NOTHING;

CREATE FUNCTION pg_temp.organization_settings_metadata(value text) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
    parsed jsonb;
BEGIN
    IF value IS NULL OR btrim(value) = '' THEN
        RETURN '{}'::jsonb;
    END IF;
    parsed := value::jsonb;
    IF jsonb_typeof(parsed) <> 'object' THEN
        RETURN '{}'::jsonb;
    END IF;
    RETURN parsed;
EXCEPTION WHEN others THEN
    RETURN '{}'::jsonb;
END;
$$;

INSERT INTO "organization_settings" ("organization_id", "section", "config", "updated_at")
SELECT
    o."id",
    'TICKET'::"OrganizationSettingSection",
    jsonb_build_object(
        'header', jsonb_build_object(
            'legalName', md -> 'ticketHeader' -> 'legalName',
            'taxId', md -> 'ticketHeader' -> 'taxId',
            'facilityName', md -> 'ticketHeader' -> 'facilityName',
            'address', md -> 'ticketHeader' -> 'address',
            'phone', md -> 'ticketHeader' -> 'phone'
        ),
        'fields', '{
            "client": true,
            "nit": true,
            "generator": true,
            "plate": true,
            "weights": true,
            "netWeightMethod": true,
            "allocation": true,
            "vehicleType": true,
            "capacity": true,
            "driver": true,
            "product": true,
            "entryType": true,
            "origin": true,
            "destination": true,
            "note": true
        }'::jsonb,
        'texts', '{
            "qrCaption": "Escanee para ver su servicio en el portal de clientes",
            "footerNote": null,
            "stageEntry": "Pesaje de entrada",
            "stageExit": "Pesaje completo"
        }'::jsonb
    ),
    NOW()
FROM (
    SELECT
        "id",
        pg_temp.organization_settings_metadata("metadata") AS md
    FROM "organization"
) AS o
ON CONFLICT ("organization_id", "section") DO NOTHING;

INSERT INTO "organization_settings" ("organization_id", "section", "config", "updated_at")
SELECT
    o."id",
    'DRIVER_APP'::"OrganizationSettingSection",
    '{
        "document": {"mode": "required", "label": "Número de manifiesto"},
        "items": "required",
        "photos": {"min": 1},
        "proofOfDelivery": {
            "enabled": false,
            "name": "required",
            "document": "optional",
            "signature": "optional"
        },
        "checklist": [
            {"key": "documents", "label": "Documentos al día"},
            {"key": "maintenance", "label": "Mantenimiento verificado"},
            {"key": "fuel", "label": "Combustible completo"},
            {"key": "safetyKit", "label": "Kit de seguridad revisado"}
        ]
    }'::jsonb,
    NOW()
FROM "organization" AS o
ON CONFLICT ("organization_id", "section") DO NOTHING;
