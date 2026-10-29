-- Clients: SIESA verification flag (existing clients come from SIESA sync)
ALTER TABLE "clients" ADD COLUMN "siesa_verified" BOOLEAN NOT NULL DEFAULT false;
UPDATE "clients" SET "siesa_verified" = true;

-- Drafts: drop all existing drafts and their documents (token-based, public flow)
DELETE FROM "waste_request_documents" WHERE "draft_id" IS NOT NULL AND "waste_request_id" IS NULL;
UPDATE "waste_request_documents" SET "draft_id" = NULL WHERE "draft_id" IS NOT NULL;
DELETE FROM "waste_request_drafts";

-- Waste requests without client (legacy public new-client requests)
DELETE FROM "waste_request_documents" WHERE "waste_request_id" IN (SELECT "id" FROM "waste_requests" WHERE "client_id" IS NULL);
DELETE FROM "waste_request_items" WHERE "waste_request_id" IN (SELECT "id" FROM "waste_requests" WHERE "client_id" IS NULL);
DELETE FROM "waste_requests" WHERE "client_id" IS NULL;

-- Channel PUBLIC -> PORTAL
BEGIN;
CREATE TYPE "WasteRequestChannel_new" AS ENUM ('PORTAL', 'INTERNAL');
ALTER TABLE "waste_requests" ALTER COLUMN "channel" TYPE "WasteRequestChannel_new" USING (CASE WHEN "channel"::text = 'PUBLIC' THEN 'PORTAL' ELSE "channel"::text END::"WasteRequestChannel_new");
ALTER TABLE "waste_request_drafts" ALTER COLUMN "channel" TYPE "WasteRequestChannel_new" USING (CASE WHEN "channel"::text = 'PUBLIC' THEN 'PORTAL' ELSE "channel"::text END::"WasteRequestChannel_new");
ALTER TYPE "WasteRequestChannel" RENAME TO "WasteRequestChannel_old";
ALTER TYPE "WasteRequestChannel_new" RENAME TO "WasteRequestChannel";
DROP TYPE "public"."WasteRequestChannel_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "waste_requests" DROP CONSTRAINT "waste_requests_client_id_fkey";

-- DropIndex
DROP INDEX "waste_request_drafts_token_key";

-- DropIndex
DROP INDEX "waste_requests_quote_token_key";

-- AlterTable
ALTER TABLE "waste_request_drafts" DROP COLUMN "document_number",
DROP COLUMN "token",
ADD COLUMN     "client_id" UUID NOT NULL,
ADD COLUMN     "user_id" UUID NOT NULL;

-- AlterTable
ALTER TABLE "waste_request_notification_settings" DROP COLUMN "quote_token_ttl_days";

-- AlterTable
ALTER TABLE "waste_requests" DROP COLUMN "quote_token",
DROP COLUMN "quote_token_expires_at",
ALTER COLUMN "client_id" SET NOT NULL;

-- CreateIndex
CREATE INDEX "waste_request_drafts_user_id_idx" ON "waste_request_drafts"("user_id");

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_drafts" ADD CONSTRAINT "waste_request_drafts_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_drafts" ADD CONSTRAINT "waste_request_drafts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
