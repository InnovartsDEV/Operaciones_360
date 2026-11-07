-- AlterTable
ALTER TABLE "disposal_trip_entries" ADD COLUMN     "generator_id" UUID;

-- AlterTable
ALTER TABLE "waste_requests" DROP COLUMN "is_waste_generator",
DROP COLUMN "waste_generator_name";

-- CreateTable
CREATE TABLE "generadores" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "document_type_id" UUID NOT NULL,
    "document_number" VARCHAR(50) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "generadores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cliente_generador" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "client_id" UUID NOT NULL,
    "generador_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cliente_generador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "waste_request_generador" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "waste_request_id" UUID NOT NULL,
    "generador_id" UUID NOT NULL,

    CONSTRAINT "waste_request_generador_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "generadores_organization_id_idx" ON "generadores"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "generadores_organization_id_document_type_id_document_numbe_key" ON "generadores"("organization_id", "document_type_id", "document_number");

-- CreateIndex
CREATE INDEX "cliente_generador_generador_id_idx" ON "cliente_generador"("generador_id");

-- CreateIndex
CREATE UNIQUE INDEX "cliente_generador_client_id_generador_id_key" ON "cliente_generador"("client_id", "generador_id");

-- CreateIndex
CREATE INDEX "waste_request_generador_generador_id_idx" ON "waste_request_generador"("generador_id");

-- CreateIndex
CREATE UNIQUE INDEX "waste_request_generador_waste_request_id_generador_id_key" ON "waste_request_generador"("waste_request_id", "generador_id");

-- AddForeignKey
ALTER TABLE "disposal_trip_entries" ADD CONSTRAINT "disposal_trip_entries_generator_id_fkey" FOREIGN KEY ("generator_id") REFERENCES "generadores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generadores" ADD CONSTRAINT "generadores_document_type_id_fkey" FOREIGN KEY ("document_type_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_generador" ADD CONSTRAINT "cliente_generador_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_generador" ADD CONSTRAINT "cliente_generador_generador_id_fkey" FOREIGN KEY ("generador_id") REFERENCES "generadores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_generador" ADD CONSTRAINT "waste_request_generador_waste_request_id_fkey" FOREIGN KEY ("waste_request_id") REFERENCES "waste_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_generador" ADD CONSTRAINT "waste_request_generador_generador_id_fkey" FOREIGN KEY ("generador_id") REFERENCES "generadores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

