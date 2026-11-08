-- AlterTable
ALTER TABLE "disposal_trip_entries" ADD COLUMN     "origin_address" TEXT,
ALTER COLUMN "origin_id" DROP NOT NULL;

