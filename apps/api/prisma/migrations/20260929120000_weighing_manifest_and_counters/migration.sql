ALTER TABLE "disposal_trips" ADD COLUMN "served_requests_count" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "disposal_trips" ADD COLUMN "date_review_needed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "disposal_trip_entries" ADD COLUMN "manifest_number" TEXT;
