-- AlterTable
ALTER TABLE "waste_request_notification_settings" ADD COLUMN     "quote_token_ttl_days" INTEGER NOT NULL DEFAULT 15;

-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN     "quote_responded_at" TIMESTAMP(3),
ADD COLUMN     "quote_token" TEXT,
ADD COLUMN     "quote_token_expires_at" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "waste_requests_quote_token_key" ON "waste_requests"("quote_token");

