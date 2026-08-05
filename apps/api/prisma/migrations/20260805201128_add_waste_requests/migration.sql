-- CreateEnum
CREATE TYPE "WasteRequestChannel" AS ENUM ('PUBLIC', 'INTERNAL');

-- CreateEnum
CREATE TYPE "WasteRequestStatus" AS ENUM ('PENDIENTE', 'PROGRAMADA', 'PENDIENTE_VALIDACION_CARTERA', 'RETENIDA_CARTERA');

-- CreateTable
CREATE TABLE "waste_requests" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "folio" TEXT NOT NULL,
    "channel" "WasteRequestChannel" NOT NULL,
    "status" "WasteRequestStatus" NOT NULL,
    "requester_document_type_id" TEXT NOT NULL,
    "requester_document_number" TEXT NOT NULL,
    "requester_name" TEXT NOT NULL,
    "requester_email" TEXT NOT NULL,
    "requester_phone" TEXT NOT NULL,
    "is_public_utility" BOOLEAN NOT NULL DEFAULT false,
    "nuap_code" TEXT,
    "waste_type_id" TEXT NOT NULL,
    "approximate_quantity" DECIMAL(10,2) NOT NULL,
    "measurement_unit_id" TEXT NOT NULL,
    "requires_transport" BOOLEAN NOT NULL DEFAULT false,
    "vehicle_type_id" TEXT,
    "pickup_address" TEXT,
    "pickup_frequency_id" TEXT,
    "observations" TEXT,
    "data_processing_accepted" BOOLEAN NOT NULL DEFAULT false,
    "credit_study_authorized" BOOLEAN NOT NULL DEFAULT false,
    "client_id" TEXT,
    "cartera_has_overdue" BOOLEAN,
    "cartera_checked_at" TIMESTAMP(3),
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "waste_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "waste_request_documents" (
    "id" TEXT NOT NULL,
    "waste_request_id" TEXT NOT NULL,
    "document_kind" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "waste_request_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "folio_counters" (
    "organization_id" TEXT NOT NULL,
    "last_value" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "folio_counters_pkey" PRIMARY KEY ("organization_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "waste_requests_folio_key" ON "waste_requests"("folio");

-- CreateIndex
CREATE INDEX "waste_requests_organization_id_idx" ON "waste_requests"("organization_id");

-- CreateIndex
CREATE INDEX "waste_requests_status_idx" ON "waste_requests"("status");

-- CreateIndex
CREATE INDEX "waste_requests_client_id_idx" ON "waste_requests"("client_id");

-- CreateIndex
CREATE INDEX "waste_request_documents_waste_request_id_idx" ON "waste_request_documents"("waste_request_id");

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_documents" ADD CONSTRAINT "waste_request_documents_waste_request_id_fkey" FOREIGN KEY ("waste_request_id") REFERENCES "waste_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
