CREATE TABLE "order_client_deliveries" (
  "order_id" UUID NOT NULL,
  "delivery_date" DATE NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "order_client_deliveries_pkey" PRIMARY KEY ("order_id")
);

CREATE TABLE "order_client_delivery_vehicles" (
  "order_id" UUID NOT NULL,
  "vehicle_id" UUID NOT NULL,
  "position" INTEGER,
  "is_principal" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "order_client_delivery_vehicles_pkey" PRIMARY KEY ("order_id", "vehicle_id"),
  CONSTRAINT "order_client_delivery_vehicles_position_check" CHECK ("position" IS NULL OR "position" >= 1),
  CONSTRAINT "order_client_delivery_vehicles_listed_or_principal_check" CHECK ("position" IS NOT NULL OR "is_principal")
);

CREATE INDEX "order_client_delivery_vehicles_vehicle_id_idx" ON "order_client_delivery_vehicles"("vehicle_id");
CREATE UNIQUE INDEX "order_client_delivery_vehicles_order_id_position_key" ON "order_client_delivery_vehicles"("order_id", "position");
CREATE UNIQUE INDEX "order_client_delivery_vehicles_principal_key" ON "order_client_delivery_vehicles"("order_id") WHERE "is_principal";

INSERT INTO "order_client_deliveries" ("order_id", "delivery_date", "created_at", "updated_at")
SELECT "id", "delivery_date", "created_at", "updated_at"
FROM "orders"
WHERE "delivery_date" IS NOT NULL;

INSERT INTO "order_client_delivery_vehicles" ("order_id", "vehicle_id", "position", "is_principal", "created_at", "updated_at")
SELECT o."id", v."vehicle_id"::uuid, v."position"::integer, v."vehicle_id"::uuid IS NOT DISTINCT FROM o."delivery_principal_vehicle_id", o."created_at", o."updated_at"
FROM "orders" o
CROSS JOIN LATERAL unnest(o."delivery_vehicle_ids") WITH ORDINALITY AS v("vehicle_id", "position");

INSERT INTO "order_client_delivery_vehicles" ("order_id", "vehicle_id", "position", "is_principal", "created_at", "updated_at")
SELECT o."id", o."delivery_principal_vehicle_id", NULL, true, o."created_at", o."updated_at"
FROM "orders" o
WHERE o."delivery_principal_vehicle_id" IS NOT NULL
  AND NOT (o."delivery_principal_vehicle_id"::text = ANY (o."delivery_vehicle_ids"));

DO $$
DECLARE
  different INTEGER;
BEGIN
  SELECT count(*) INTO different
  FROM "orders" o
  LEFT JOIN "order_client_deliveries" d ON d."order_id" = o."id"
  WHERE ROW(
      o."delivery_date",
      o."delivery_principal_vehicle_id",
      o."delivery_vehicle_ids"
    ) IS DISTINCT FROM ROW(
      d."delivery_date",
      (SELECT x."vehicle_id" FROM "order_client_delivery_vehicles" x WHERE x."order_id" = o."id" AND x."is_principal"),
      COALESCE((SELECT array_agg(x."vehicle_id"::text ORDER BY x."position") FROM "order_client_delivery_vehicles" x WHERE x."order_id" = o."id" AND x."position" IS NOT NULL), ARRAY[]::text[])
    );
  IF different > 0 THEN
    RAISE EXCEPTION 'order_client_deliveries no cuadra con orders en % solicitudes. No se borra nada.', different;
  END IF;
END $$;

ALTER TABLE "order_client_deliveries" ADD CONSTRAINT "order_client_deliveries_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_client_delivery_vehicles" ADD CONSTRAINT "order_client_delivery_vehicles_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_client_delivery_vehicles" ADD CONSTRAINT "order_client_delivery_vehicles_vehicle_id_fkey"
  FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "orders"
  DROP COLUMN "delivery_vehicle_ids",
  DROP COLUMN "delivery_principal_vehicle_id",
  DROP COLUMN "delivery_date";
