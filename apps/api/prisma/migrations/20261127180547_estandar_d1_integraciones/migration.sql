-- CreateEnum
CREATE TYPE "IntegrationProvider" AS ENUM ('SIESA');

-- CreateTable
CREATE TABLE "organization_integration" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "provider" "IntegrationProvider" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "config" JSONB NOT NULL DEFAULT '{}',
    "last_sync_success_at" TIMESTAMP(3),
    "last_sync_error_at" TIMESTAMP(3),
    "last_sync_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_integration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organization_integration_organization_id_provider_key" ON "organization_integration"("organization_id", "provider");

-- AddForeignKey
ALTER TABLE "organization_integration" ADD CONSTRAINT "organization_integration_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Datos (modelo estándar, dominio 1)
-- ---------------------------------------------------------------------------

-- Siesa es opcional por organización. Las organizaciones que ya existen hoy usan sus reglas
-- (cartera, cliente verificado), así que quedan con Siesa activo y heredan el estado de la
-- última sincronización, que hasta ahora era global (system_settings).
-- Las organizaciones que se creen después no tienen fila: trabajan sin Siesa.
INSERT INTO "organization_integration"
  ("organization_id", "provider", "enabled", "last_sync_success_at", "last_sync_error_at", "last_sync_error", "updated_at")
SELECT o."id", 'SIESA'::"IntegrationProvider", true,
       s."siesa_last_sync_success_at", s."siesa_last_sync_error_at", s."siesa_last_sync_error", CURRENT_TIMESTAMP
FROM "organization" o
LEFT JOIN "system_settings" s ON s."id" = 'singleton'
ON CONFLICT ("organization_id", "provider") DO NOTHING;

-- Las columnas siesa_* de system_settings se conservan sin uso hasta la fase de contracción.