-- Fase 1: folio unique per organization (was global)
DROP INDEX IF EXISTS "waste_requests_folio_key";
CREATE UNIQUE INDEX IF NOT EXISTS "waste_requests_organization_id_folio_key" ON "waste_requests"("organization_id", "folio");

-- Fase 2: normalized document number for NIT matching
ALTER TABLE "clients" ADD COLUMN IF NOT EXISTS "document_number" TEXT;

-- Backfill: strip dots/spaces, then trailing -N check digit if present, then non-digits
UPDATE "clients"
SET "document_number" = regexp_replace(
  CASE
    WHEN regexp_replace(trim("document"), '[.\s]', '', 'g') ~ '-\d$'
      THEN regexp_replace(regexp_replace(trim("document"), '[.\s]', '', 'g'), '-\d$', '')
    ELSE regexp_replace(trim("document"), '[.\s]', '', 'g')
  END,
  '\D',
  '',
  'g'
)
WHERE "document" IS NOT NULL AND trim("document") <> ''
  AND ("document_number" IS NULL OR "document_number" = '');

-- Empty after normalize → null (unique allows multiple nulls)
UPDATE "clients" SET "document_number" = NULL WHERE "document_number" = '';

-- Collapse duplicates per org: keep the earliest row, null the rest
UPDATE "clients" c
SET "document_number" = NULL
WHERE c."document_number" IS NOT NULL
  AND c."id" NOT IN (
    SELECT DISTINCT ON ("organization_id", "document_number") "id"
    FROM "clients"
    WHERE "document_number" IS NOT NULL
    ORDER BY "organization_id", "document_number", "created_at" ASC
  );

CREATE UNIQUE INDEX IF NOT EXISTS "clients_organization_id_document_number_key"
  ON "clients"("organization_id", "document_number");

-- Fase 3: status transition audit fields
ALTER TABLE "waste_requests" ADD COLUMN IF NOT EXISTS "status_reason" TEXT;
ALTER TABLE "waste_requests" ADD COLUMN IF NOT EXISTS "status_changed_at" TIMESTAMP(3);
ALTER TABLE "waste_requests" ADD COLUMN IF NOT EXISTS "status_changed_by" TEXT;

-- Fase 4: RUT field
ALTER TABLE "waste_requests" ADD COLUMN IF NOT EXISTS "requester_rut" VARCHAR(20);

-- Fase 5: drafts + documents belonging to draft OR request
CREATE TABLE IF NOT EXISTS "waste_request_drafts" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "channel" "WasteRequestChannel" NOT NULL,
    "document_number" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "waste_request_drafts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "waste_request_drafts_token_key" ON "waste_request_drafts"("token");
CREATE INDEX IF NOT EXISTS "waste_request_drafts_organization_id_idx" ON "waste_request_drafts"("organization_id");
CREATE INDEX IF NOT EXISTS "waste_request_drafts_expires_at_idx" ON "waste_request_drafts"("expires_at");

-- Make waste_request_id nullable and add draft_id
ALTER TABLE "waste_request_documents" ALTER COLUMN "waste_request_id" DROP NOT NULL;
ALTER TABLE "waste_request_documents" ADD COLUMN IF NOT EXISTS "draft_id" TEXT;

CREATE INDEX IF NOT EXISTS "waste_request_documents_draft_id_idx" ON "waste_request_documents"("draft_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'waste_request_documents_draft_id_fkey'
  ) THEN
    ALTER TABLE "waste_request_documents"
      ADD CONSTRAINT "waste_request_documents_draft_id_fkey"
      FOREIGN KEY ("draft_id") REFERENCES "waste_request_drafts"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Exactly one parent: waste request OR draft
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'waste_request_documents_parent_check'
  ) THEN
    ALTER TABLE "waste_request_documents"
      ADD CONSTRAINT "waste_request_documents_parent_check"
      CHECK (num_nonnulls("waste_request_id", "draft_id") = 1);
  END IF;
END $$;
