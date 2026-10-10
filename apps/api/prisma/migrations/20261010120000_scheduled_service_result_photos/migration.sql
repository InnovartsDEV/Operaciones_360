-- CreateTable
CREATE TABLE "scheduled_service_result_photos" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "scheduled_service_result_id" UUID NOT NULL,
    "storage_path" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheduled_service_result_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "scheduled_service_result_photos_scheduled_service_result_id_idx" ON "scheduled_service_result_photos"("scheduled_service_result_id");

-- AddForeignKey
ALTER TABLE "scheduled_service_result_photos" ADD CONSTRAINT "scheduled_service_result_photos_scheduled_service_result_id_fkey" FOREIGN KEY ("scheduled_service_result_id") REFERENCES "scheduled_service_results"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill
INSERT INTO "scheduled_service_result_photos" ("scheduled_service_result_id", "storage_path", "mime_type", "position")
SELECT "id", "photo_storage_path", COALESCE("photo_mime_type", 'image/jpeg'), 0
FROM "scheduled_service_results"
WHERE "photo_storage_path" IS NOT NULL;

-- AlterTable
ALTER TABLE "scheduled_service_results" DROP COLUMN "photo_storage_path",
DROP COLUMN "photo_mime_type";
