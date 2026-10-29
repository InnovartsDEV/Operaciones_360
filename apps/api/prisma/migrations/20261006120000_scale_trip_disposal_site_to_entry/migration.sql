ALTER TABLE "disposal_trip_entries" ADD COLUMN     "disposal_site_id" UUID;

CREATE INDEX "disposal_trip_entries_disposal_site_id_idx" ON "disposal_trip_entries"("disposal_site_id");

ALTER TABLE "disposal_trip_entries" ADD CONSTRAINT "disposal_trip_entries_disposal_site_id_fkey" FOREIGN KEY ("disposal_site_id") REFERENCES "disposal_sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

UPDATE "disposal_trip_entries" e
SET "disposal_site_id" = t."disposal_site_id"
FROM "disposal_trips" t
WHERE e."trip_id" = t."id";

ALTER TABLE "disposal_trips" DROP CONSTRAINT "disposal_trips_disposal_site_id_fkey";

ALTER TABLE "scales" DROP CONSTRAINT "scales_disposal_site_id_fkey";

DROP INDEX "disposal_trips_disposal_site_id_idx";

DROP INDEX "scales_disposal_site_id_idx";

ALTER TABLE "disposal_trips" DROP COLUMN "disposal_site_id";

ALTER TABLE "scales" DROP COLUMN "disposal_site_id";
