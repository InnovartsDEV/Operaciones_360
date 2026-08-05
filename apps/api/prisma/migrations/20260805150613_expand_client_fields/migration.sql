-- Preserve existing data: rename active -> is_active instead of drop+add
ALTER TABLE "clients" RENAME COLUMN "active" TO "is_active";
ALTER TABLE "clients" ALTER COLUMN "is_active" SET DEFAULT true;

-- AlterTable: new nullable/defaulted columns
ALTER TABLE "clients"
  ADD COLUMN     "address" TEXT,
  ADD COLUMN     "admission_date" TEXT NOT NULL DEFAULT '',
  ADD COLUMN     "city" TEXT NOT NULL DEFAULT '',
  ADD COLUMN     "contact" TEXT NOT NULL DEFAULT '',
  ADD COLUMN     "country" TEXT NOT NULL DEFAULT '',
  ADD COLUMN     "days_delinquent" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN     "deparment" TEXT NOT NULL DEFAULT '',
  ADD COLUMN     "document" TEXT,
  ADD COLUMN     "domiciliary" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN     "economic_activity" TEXT NOT NULL DEFAULT '',
  ADD COLUMN     "email" TEXT,
  ADD COLUMN     "environmental_authority_num" TEXT,
  ADD COLUMN     "id_assigned_user" TEXT,
  ADD COLUMN     "is_business_agent" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN     "is_check_enabled" BOOLEAN DEFAULT true,
  ADD COLUMN     "is_hospital" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN     "is_route_sheet" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN     "is_ship" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN     "legal_representative" TEXT,
  ADD COLUMN     "phone" TEXT,
  ADD COLUMN     "tolerance" DECIMAL DEFAULT 0,
  ADD COLUMN     "validation_type" INTEGER NOT NULL DEFAULT 1,
  ALTER COLUMN "name" SET DATA TYPE VARCHAR(150);

-- Backfill document for pre-existing rows (placeholder, unique) before enforcing NOT NULL
UPDATE "clients" SET "document" = 'PENDIENTE-' || "id" WHERE "document" IS NULL;
ALTER TABLE "clients" ALTER COLUMN "document" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "clients_document_key" ON "clients"("document");

-- CreateIndex
CREATE INDEX "clients_id_assigned_user_idx" ON "clients"("id_assigned_user");

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_id_assigned_user_fkey" FOREIGN KEY ("id_assigned_user") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
