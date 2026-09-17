ALTER TABLE "waste_requests"
  ALTER COLUMN "pickup_start_date" TYPE DATE USING ("pickup_start_date")::date;

ALTER TABLE "waste_requests"
  ALTER COLUMN "scheduled_pickup_date" TYPE DATE USING ("scheduled_pickup_date")::date;
