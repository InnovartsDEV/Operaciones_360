DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "trip_stops" s
    LEFT JOIN "orders" o
      ON o."id"::text = lower(s."external_request_id")
      AND o."organization_id" = s."organization_id"
    WHERE s."external_request_id" IS NOT NULL
      AND s."external_request_id" NOT LIKE 'native:%'
      AND o."id" IS NULL
  ) THEN
    RAISE EXCEPTION 'Hay paradas cuyo external_request_id no corresponde a una solicitud de su empresa. Corregirlas antes de migrar.';
  END IF;
END $$;

DROP INDEX "trip_stops_external_request_id_idx";
DROP INDEX "trip_stops_external_request_id_request_sequence_key";

UPDATE "trip_stops"
SET "external_request_id" = NULL, "request_sequence" = NULL
WHERE "external_request_id" LIKE 'native:%';

ALTER TABLE "trip_stops" RENAME COLUMN "external_request_id" TO "order_id";
ALTER TABLE "trip_stops" ALTER COLUMN "order_id" TYPE UUID USING "order_id"::uuid;

CREATE UNIQUE INDEX "trip_stops_order_id_request_sequence_key" ON "trip_stops"("order_id", "request_sequence");

ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_request_sequence_check"
  CHECK ("request_sequence" IS NULL OR "order_id" IS NOT NULL);
