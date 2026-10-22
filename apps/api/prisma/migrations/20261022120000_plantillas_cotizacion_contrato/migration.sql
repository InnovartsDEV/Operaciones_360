ALTER TABLE "clients" ADD COLUMN "legal_representative_document" TEXT;
ALTER TABLE "clients" ADD COLUMN "legal_representative_document_place" TEXT;

ALTER TABLE "waste_requests" ADD COLUMN "contract_start_date" DATE;
ALTER TABLE "waste_requests" ADD COLUMN "contract_end_date" DATE;
ALTER TABLE "waste_requests" ADD COLUMN "contract_duration_months" INTEGER;
ALTER TABLE "waste_requests" ADD COLUMN "contract_vehicles" JSONB;

ALTER TABLE "waste_request_documents" ADD COLUMN "external_document_id" TEXT;
ALTER TABLE "waste_request_documents" ADD COLUMN "template_code" TEXT;
