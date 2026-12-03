CREATE TABLE "order_transports" (
  "order_id" UUID NOT NULL,
  "vehicle_type_id" UUID,
  "axle_configuration_id" UUID,
  "manual_trips" INTEGER,
  "trips_count" INTEGER,
  "transport_tariff_id" UUID,
  "vehicle_tariff_value" DECIMAL(14,2),
  "list_vehicle_tariff_value" DECIMAL(14,2),
  "transport_value" DECIMAL(14,2),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "order_transports_pkey" PRIMARY KEY ("order_id")
);

INSERT INTO "order_transports" (
  "order_id", "vehicle_type_id", "axle_configuration_id", "manual_trips", "trips_count", "transport_tariff_id",
  "vehicle_tariff_value", "list_vehicle_tariff_value", "transport_value", "created_at", "updated_at"
)
SELECT
  "id", "vehicle_type_id", "axle_configuration_id", "manual_trips", "trips_count", "transport_tariff_id",
  "vehicle_tariff_value", "list_vehicle_tariff_value", "transport_value", "created_at", "updated_at"
FROM "orders"
WHERE num_nonnulls("vehicle_type_id", "axle_configuration_id", "manual_trips", "trips_count", "transport_tariff_id",
  "vehicle_tariff_value", "list_vehicle_tariff_value", "transport_value") > 0;

DO $$
DECLARE
  different INTEGER;
BEGIN
  SELECT count(*) INTO different
  FROM "orders" o
  LEFT JOIN "order_transports" t ON t."order_id" = o."id"
  WHERE ROW(o."vehicle_type_id", o."axle_configuration_id", o."manual_trips", o."trips_count", o."transport_tariff_id",
            o."vehicle_tariff_value", o."list_vehicle_tariff_value", o."transport_value")
    IS DISTINCT FROM
        ROW(t."vehicle_type_id", t."axle_configuration_id", t."manual_trips", t."trips_count", t."transport_tariff_id",
            t."vehicle_tariff_value", t."list_vehicle_tariff_value", t."transport_value");
  IF different > 0 THEN
    RAISE EXCEPTION 'order_transports no cuadra con orders en % solicitudes. No se borra nada.', different;
  END IF;
END $$;

CREATE INDEX "order_transports_vehicle_type_id_idx" ON "order_transports"("vehicle_type_id");
CREATE INDEX "order_transports_axle_configuration_id_idx" ON "order_transports"("axle_configuration_id");
CREATE INDEX "order_transports_transport_tariff_id_idx" ON "order_transports"("transport_tariff_id");

ALTER TABLE "order_transports" ADD CONSTRAINT "order_transports_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_transports" ADD CONSTRAINT "order_transports_vehicle_type_id_fkey"
  FOREIGN KEY ("vehicle_type_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_transports" ADD CONSTRAINT "order_transports_axle_configuration_id_fkey"
  FOREIGN KEY ("axle_configuration_id") REFERENCES "axle_configurations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_transports" ADD CONSTRAINT "order_transports_transport_tariff_id_fkey"
  FOREIGN KEY ("transport_tariff_id") REFERENCES "tariffs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TRIGGER "order_transports_tariff_basis"
  BEFORE INSERT OR UPDATE OF "transport_tariff_id" ON "order_transports"
  FOR EACH ROW EXECUTE FUNCTION "tariffs_assert_basis"('transport_tariff_id', 'VEHICLE_TYPE');

DROP TRIGGER "orders_transport_tariff_basis" ON "orders";

ALTER TABLE "orders"
  DROP COLUMN "vehicle_type_id",
  DROP COLUMN "axle_configuration_id",
  DROP COLUMN "manual_trips",
  DROP COLUMN "trips_count",
  DROP COLUMN "transport_tariff_id",
  DROP COLUMN "vehicle_tariff_value",
  DROP COLUMN "list_vehicle_tariff_value",
  DROP COLUMN "transport_value";
