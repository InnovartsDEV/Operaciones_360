-- CreateEnum
CREATE TYPE "ClienteTarifaGeneracionStatus" AS ENUM ('GENERADA', 'PENDIENTE_REVISION');

-- CreateEnum
CREATE TYPE "ClienteTarifaTipo" AS ENUM ('RESIDUO', 'VEHICULO');

-- CreateTable
CREATE TABLE "cliente_tarifa_generacion" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "client_id" UUID NOT NULL,
    "waste_request_id" UUID NOT NULL,
    "folio" TEXT NOT NULL,
    "cotizacion_document_id" UUID,
    "contrato_document_id" UUID,
    "contrato_firmado_document_id" UUID,
    "contract_start_date" DATE,
    "contract_end_date" DATE,
    "status" "ClienteTarifaGeneracionStatus" NOT NULL,
    "pendientes" JSONB NOT NULL DEFAULT '[]',
    "source" TEXT NOT NULL,
    "actor_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cliente_tarifa_generacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cliente_tarifa_version" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "generacion_id" UUID NOT NULL,
    "organization_id" TEXT NOT NULL,
    "client_id" UUID NOT NULL,
    "tipo" "ClienteTarifaTipo" NOT NULL,
    "tarifa_residuo_id" UUID,
    "tarifa_vehiculo_id" UUID,
    "cliente_tarifa_residuo_id" UUID,
    "cliente_tarifa_vehiculo_id" UUID,
    "waste_type_id" UUID,
    "tratamiento_id" UUID,
    "measurement_unit_id" UUID,
    "vehicle_type_id" UUID,
    "valor_lista" DECIMAL(14,2),
    "valor_negociado" DECIMAL(14,2),
    "valor_acordado" DECIMAL(14,2) NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_until" DATE,
    "superseded_at" TIMESTAMP(3),
    "superseded_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cliente_tarifa_version_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cliente_tarifa_generacion_waste_request_id_key" ON "cliente_tarifa_generacion"("waste_request_id");

-- CreateIndex
CREATE INDEX "cliente_tarifa_generacion_organization_id_idx" ON "cliente_tarifa_generacion"("organization_id");

-- CreateIndex
CREATE INDEX "cliente_tarifa_generacion_client_id_idx" ON "cliente_tarifa_generacion"("client_id");

-- CreateIndex
CREATE INDEX "cliente_tarifa_generacion_organization_id_status_idx" ON "cliente_tarifa_generacion"("organization_id", "status");

-- CreateIndex
CREATE INDEX "cliente_tarifa_version_generacion_id_idx" ON "cliente_tarifa_version"("generacion_id");

-- CreateIndex
CREATE INDEX "cliente_tarifa_version_client_id_tipo_tarifa_residuo_id_idx" ON "cliente_tarifa_version"("client_id", "tipo", "tarifa_residuo_id");

-- CreateIndex
CREATE INDEX "cliente_tarifa_version_client_id_tipo_tarifa_vehiculo_id_idx" ON "cliente_tarifa_version"("client_id", "tipo", "tarifa_vehiculo_id");

-- CreateIndex
CREATE INDEX "cliente_tarifa_version_superseded_by_id_idx" ON "cliente_tarifa_version"("superseded_by_id");

-- AddForeignKey
ALTER TABLE "cliente_tarifa_generacion" ADD CONSTRAINT "cliente_tarifa_generacion_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_generacion" ADD CONSTRAINT "cliente_tarifa_generacion_waste_request_id_fkey" FOREIGN KEY ("waste_request_id") REFERENCES "waste_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_generacion" ADD CONSTRAINT "cliente_tarifa_generacion_cotizacion_document_id_fkey" FOREIGN KEY ("cotizacion_document_id") REFERENCES "waste_request_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_generacion" ADD CONSTRAINT "cliente_tarifa_generacion_contrato_document_id_fkey" FOREIGN KEY ("contrato_document_id") REFERENCES "waste_request_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_generacion" ADD CONSTRAINT "cliente_tarifa_generacion_contrato_firmado_document_id_fkey" FOREIGN KEY ("contrato_firmado_document_id") REFERENCES "waste_request_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_version" ADD CONSTRAINT "cliente_tarifa_version_generacion_id_fkey" FOREIGN KEY ("generacion_id") REFERENCES "cliente_tarifa_generacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_version" ADD CONSTRAINT "cliente_tarifa_version_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_version" ADD CONSTRAINT "cliente_tarifa_version_tarifa_residuo_id_fkey" FOREIGN KEY ("tarifa_residuo_id") REFERENCES "tarifa_residuo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_version" ADD CONSTRAINT "cliente_tarifa_version_tarifa_vehiculo_id_fkey" FOREIGN KEY ("tarifa_vehiculo_id") REFERENCES "tarifa_vehiculo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_version" ADD CONSTRAINT "cliente_tarifa_version_cliente_tarifa_residuo_id_fkey" FOREIGN KEY ("cliente_tarifa_residuo_id") REFERENCES "cliente_tarifa_residuo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_version" ADD CONSTRAINT "cliente_tarifa_version_cliente_tarifa_vehiculo_id_fkey" FOREIGN KEY ("cliente_tarifa_vehiculo_id") REFERENCES "cliente_tarifa_vehiculo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_version" ADD CONSTRAINT "cliente_tarifa_version_superseded_by_id_fkey" FOREIGN KEY ("superseded_by_id") REFERENCES "cliente_tarifa_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddCheckConstraint
ALTER TABLE "cliente_tarifa_version" ADD CONSTRAINT "cliente_tarifa_version_tarifa_check" CHECK (
    ("tipo" = 'RESIDUO' AND "tarifa_residuo_id" IS NOT NULL AND "tarifa_vehiculo_id" IS NULL)
    OR ("tipo" = 'VEHICULO' AND "tarifa_vehiculo_id" IS NOT NULL AND "tarifa_residuo_id" IS NULL)
);
