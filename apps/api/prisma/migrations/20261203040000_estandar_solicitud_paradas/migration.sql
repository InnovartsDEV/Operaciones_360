CREATE TABLE "order_stops" (
  "id" UUID NOT NULL DEFAULT uuidv7(),
  "order_id" UUID NOT NULL,
  "position" INTEGER NOT NULL,
  "kind" "TripStopKind" NOT NULL,
  "location_id" UUID,
  "address" TEXT,
  "department" TEXT,
  "city" TEXT,
  "lat" DOUBLE PRECISION,
  "lng" DOUBLE PRECISION,
  "start_date" DATE,
  "weekdays" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "frequency_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "order_stops_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "order_stops_position_check" CHECK ("position" >= 1),
  CONSTRAINT "order_stops_kind_check" CHECK ("kind" IN ('PICKUP', 'DELIVERY')),
  CONSTRAINT "order_stops_coordinates_check" CHECK (("lat" IS NULL) = ("lng" IS NULL))
);

INSERT INTO "order_stops" (
  "order_id", "position", "kind", "location_id", "address", "department", "city", "lat", "lng",
  "start_date", "weekdays", "frequency_id", "created_at", "updated_at"
)
SELECT
  "id", 1, 'PICKUP', "pickup_location_id", "pickup_address", "pickup_department", "pickup_city", "pickup_lat", "pickup_lng",
  "pickup_start_date", COALESCE("pickup_weekdays", ARRAY[]::TEXT[]), "pickup_frequency_id", "created_at", "updated_at"
FROM "orders"
WHERE num_nonnulls("pickup_location_id", "pickup_address", "pickup_department", "pickup_city", "pickup_lat", "pickup_lng", "pickup_start_date", "pickup_frequency_id") > 0
  OR cardinality("pickup_weekdays") > 0;

DO $$
DECLARE
  different INTEGER;
BEGIN
  SELECT count(*) INTO different
  FROM "orders" o
  LEFT JOIN "order_stops" s ON s."order_id" = o."id"
  WHERE ROW(o."pickup_location_id", o."pickup_address", o."pickup_department", o."pickup_city", o."pickup_lat", o."pickup_lng",
            o."pickup_start_date", COALESCE(o."pickup_weekdays", ARRAY[]::TEXT[]), o."pickup_frequency_id")
    IS DISTINCT FROM
        ROW(s."location_id", s."address", s."department", s."city", s."lat", s."lng",
            s."start_date", COALESCE(s."weekdays", ARRAY[]::TEXT[]), s."frequency_id");
  IF different > 0 THEN
    RAISE EXCEPTION 'order_stops no cuadra con orders en % solicitudes. No se borra nada.', different;
  END IF;
END $$;

CREATE UNIQUE INDEX "order_stops_order_id_position_key" ON "order_stops"("order_id", "position");
CREATE INDEX "order_stops_location_id_idx" ON "order_stops"("location_id");
CREATE INDEX "order_stops_frequency_id_idx" ON "order_stops"("frequency_id");

ALTER TABLE "order_stops" ADD CONSTRAINT "order_stops_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_stops" ADD CONSTRAINT "order_stops_location_id_fkey"
  FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "order_stops" ADD CONSTRAINT "order_stops_frequency_id_fkey"
  FOREIGN KEY ("frequency_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DROP TRIGGER "orders_pickup_location" ON "orders";
DROP FUNCTION "orders_pickup_location"();

ALTER TABLE "orders"
  DROP COLUMN "pickup_location_id",
  DROP COLUMN "pickup_address",
  DROP COLUMN "pickup_department",
  DROP COLUMN "pickup_city",
  DROP COLUMN "pickup_lat",
  DROP COLUMN "pickup_lng",
  DROP COLUMN "pickup_start_date",
  DROP COLUMN "pickup_weekdays",
  DROP COLUMN "pickup_frequency_id";

CREATE FUNCTION "order_stops_location"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT "locations_client_site"(o."organization_id", o."client_id", NEW."address", NEW."city", NEW."department", NEW."lat", NEW."lng")
  INTO NEW."location_id"
  FROM "orders" o
  WHERE o."id" = NEW."order_id";
  RETURN NEW;
END;
$$;

CREATE TRIGGER "order_stops_location"
  BEFORE INSERT OR UPDATE OF "order_id", "kind", "address", "city", "department", "lat", "lng", "location_id" ON "order_stops"
  FOR EACH ROW WHEN (NEW."kind" = 'PICKUP') EXECUTE FUNCTION "order_stops_location"();

CREATE FUNCTION "orders_client_stops"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "order_stops" SET "address" = "address" WHERE "order_id" = NEW."id" AND "kind" = 'PICKUP';
  RETURN NULL;
END;
$$;

CREATE TRIGGER "orders_client_stops"
  AFTER UPDATE OF "client_id" ON "orders"
  FOR EACH ROW WHEN (OLD."client_id" IS DISTINCT FROM NEW."client_id") EXECUTE FUNCTION "orders_client_stops"();
