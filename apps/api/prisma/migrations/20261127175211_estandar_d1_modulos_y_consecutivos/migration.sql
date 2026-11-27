-- CreateEnum
CREATE TYPE "OrganizationModuleCode" AS ENUM ('TMS_CORE', 'WEIGHING', 'WASTE', 'CUSTOMER_PORTAL', 'BILLING', 'CARRIER_SETTLEMENT');

-- CreateEnum
CREATE TYPE "SequenceScope" AS ENUM ('ORDER_FOLIO', 'SERVICE_NUMBER', 'WEIGHING_TICKET', 'PROPOSAL_FOLIO', 'DISCHARGE');

-- CreateTable
CREATE TABLE "organization_module" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "module" "OrganizationModuleCode" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "config" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_module_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sequence_counter" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "scope" "SequenceScope" NOT NULL,
    "scope_key" TEXT NOT NULL DEFAULT '',
    "last_value" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sequence_counter_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organization_module_organization_id_module_key" ON "organization_module"("organization_id", "module");

-- CreateIndex
CREATE UNIQUE INDEX "sequence_counter_organization_id_scope_scope_key_key" ON "sequence_counter"("organization_id", "scope", "scope_key");

-- AddForeignKey
ALTER TABLE "organization_module" ADD CONSTRAINT "organization_module_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sequence_counter" ADD CONSTRAINT "sequence_counter_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Datos (modelo estÃ¡ndar, dominio 1)
-- ---------------------------------------------------------------------------

-- Las organizaciones que ya existen conservan todo lo que ven hoy.
-- CARRIER_SETTLEMENT no existe todavÃ­a como funciÃ³n, asÃ­ que no se activa.
INSERT INTO "organization_module" ("organization_id", "module", "enabled", "updated_at")
SELECT o."id", m."module"::"OrganizationModuleCode", true, CURRENT_TIMESTAMP
FROM "organization" o
CROSS JOIN (VALUES ('TMS_CORE'), ('WEIGHING'), ('WASTE'), ('CUSTOMER_PORTAL'), ('BILLING')) AS m("module")
ON CONFLICT ("organization_id", "module") DO NOTHING;

-- Los consecutivos arrancan en el Ãºltimo valor entregado por cada contador viejo.
-- Solo se copian los de organizaciones que existen (la FK lo exige).
INSERT INTO "sequence_counter" ("organization_id", "scope", "last_value", "updated_at")
SELECT c."organization_id"::uuid, 'ORDER_FOLIO'::"SequenceScope", c."last_value", CURRENT_TIMESTAMP
FROM "folio_counters" c JOIN "organization" o ON o."id" = c."organization_id"::uuid
UNION ALL
SELECT c."organization_id"::uuid, 'SERVICE_NUMBER'::"SequenceScope", c."last_value", CURRENT_TIMESTAMP
FROM "scheduled_service_counters" c JOIN "organization" o ON o."id" = c."organization_id"::uuid
UNION ALL
SELECT c."organization_id"::uuid, 'WEIGHING_TICKET'::"SequenceScope", c."last_number", CURRENT_TIMESTAMP
FROM "disposal_trip_ticket_counters" c JOIN "organization" o ON o."id" = c."organization_id"::uuid
UNION ALL
SELECT c."organization_id"::uuid, 'PROPOSAL_FOLIO'::"SequenceScope", c."last_number", CURRENT_TIMESTAMP
FROM "delivery_proposal_counters" c JOIN "organization" o ON o."id" = c."organization_id"::uuid
UNION ALL
SELECT c."organization_id"::uuid, 'DISCHARGE'::"SequenceScope", c."last_number", CURRENT_TIMESTAMP
FROM "scheduled_service_discharge_counters" c JOIN "organization" o ON o."id" = c."organization_id"::uuid
ON CONFLICT ("organization_id", "scope", "scope_key") DO UPDATE
SET "last_value" = GREATEST("sequence_counter"."last_value", EXCLUDED."last_value");

-- Las tablas de contadores viejas se conservan hasta la fase de contracciÃ³n.
