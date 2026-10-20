-- CreateEnum
CREATE TYPE "DisposalUnloadSource" AS ENUM ('CONDUCTOR', 'BASCULA');

-- AlterTable
ALTER TABLE "disposal_trips" ADD COLUMN     "unload_lat" DOUBLE PRECISION,
ADD COLUMN     "unload_lng" DOUBLE PRECISION,
ADD COLUMN     "unloaded_at" TIMESTAMP(3),
ADD COLUMN     "unloaded_by_driver_id" UUID,
ADD COLUMN     "unloaded_by_member_id" TEXT,
ADD COLUMN     "unloaded_source" "DisposalUnloadSource";

-- AddForeignKey
ALTER TABLE "disposal_trips" ADD CONSTRAINT "disposal_trips_unloaded_by_driver_id_fkey" FOREIGN KEY ("unloaded_by_driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "disposal_trips"
SET "unloaded_at" = COALESCE("entry_at", now()),
    "unloaded_source" = 'BASCULA'
WHERE "status" = 'EN_PLANTA' AND "unloaded_at" IS NULL;
