-- AlterTable
ALTER TABLE "system_settings" ADD COLUMN     "siesa_last_sync_error" TEXT,
ADD COLUMN     "siesa_last_sync_error_at" TIMESTAMP(3),
ADD COLUMN     "siesa_last_sync_success_at" TIMESTAMP(3);
