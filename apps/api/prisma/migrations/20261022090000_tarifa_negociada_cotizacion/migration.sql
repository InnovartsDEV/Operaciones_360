ALTER TABLE "waste_request_items" ADD COLUMN "list_tariff_value" DECIMAL(14,2);
UPDATE "waste_request_items" SET "list_tariff_value" = "tariff_value" WHERE "tariff_value" IS NOT NULL;

ALTER TABLE "waste_requests" ADD COLUMN "list_vehicle_tariff_value" DECIMAL(14,2);
UPDATE "waste_requests" SET "list_vehicle_tariff_value" = "vehicle_tariff_value" WHERE "vehicle_tariff_value" IS NOT NULL;
