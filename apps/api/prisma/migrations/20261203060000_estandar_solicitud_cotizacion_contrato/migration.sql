CREATE TABLE "order_quotes" (
  "order_id" UUID NOT NULL,
  "value" DECIMAL(14,2),
  "vat_rate" DECIMAL(5,2),
  "vat_value" DECIMAL(14,2),
  "observations" TEXT,
  "responded_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "order_quotes_pkey" PRIMARY KEY ("order_id")
);

CREATE TABLE "order_contracts" (
  "order_id" UUID NOT NULL,
  "legal_representative" VARCHAR(150),
  "legal_representative_document" VARCHAR(30),
  "legal_representative_document_place" VARCHAR(80),
  "start_date" DATE,
  "end_date" DATE,
  "duration_months" INTEGER,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "order_contracts_pkey" PRIMARY KEY ("order_id")
);

CREATE TABLE "order_contract_vehicles" (
  "id" UUID NOT NULL DEFAULT uuidv7(),
  "order_id" UUID NOT NULL,
  "position" INTEGER NOT NULL,
  "plate" VARCHAR(20) NOT NULL,
  "vehicle_type" VARCHAR(60),
  "driver" VARCHAR(120) NOT NULL,
  "driver_document" VARCHAR(30),
  "arl" VARCHAR(60),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "order_contract_vehicles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "order_contract_vehicles_position_check" CHECK ("position" >= 1)
);

INSERT INTO "order_quotes" ("order_id", "value", "vat_rate", "vat_value", "observations", "responded_at", "created_at", "updated_at")
SELECT "id", "quoted_value", "quote_vat_rate", "quote_vat_value", "quote_observations", "quote_responded_at", "created_at", "updated_at"
FROM "orders"
WHERE num_nonnulls("quoted_value", "quote_vat_rate", "quote_vat_value", "quote_observations", "quote_responded_at") > 0;

INSERT INTO "order_contracts" (
  "order_id", "legal_representative", "legal_representative_document", "legal_representative_document_place",
  "start_date", "end_date", "duration_months", "created_at", "updated_at"
)
SELECT "id", "legal_representative", "legal_representative_document", "legal_representative_document_place",
  "contract_start_date", "contract_end_date", "contract_duration_months", "created_at", "updated_at"
FROM "orders"
WHERE num_nonnulls("legal_representative", "legal_representative_document", "legal_representative_document_place",
  "contract_start_date", "contract_end_date", "contract_duration_months") > 0
  OR jsonb_array_length(COALESCE(NULLIF("contract_vehicles", 'null'::jsonb), '[]'::jsonb)) > 0;

INSERT INTO "order_contract_vehicles" ("order_id", "position", "plate", "vehicle_type", "driver", "driver_document", "arl", "created_at")
SELECT o."id", v.position, v.item->>'plate', v.item->>'vehicleType', v.item->>'driver', v.item->>'driverDocument', v.item->>'arl', o."created_at"
FROM "orders" o
CROSS JOIN LATERAL jsonb_array_elements(o."contract_vehicles") WITH ORDINALITY AS v(item, position)
WHERE jsonb_typeof(o."contract_vehicles") = 'array';

DO $$
DECLARE
  quotes INTEGER;
  contracts INTEGER;
  vehicles INTEGER;
BEGIN
  SELECT count(*) INTO quotes
  FROM "orders" o LEFT JOIN "order_quotes" q ON q."order_id" = o."id"
  WHERE ROW(o."quoted_value", o."quote_vat_rate", o."quote_vat_value", o."quote_observations", o."quote_responded_at")
    IS DISTINCT FROM ROW(q."value", q."vat_rate", q."vat_value", q."observations", q."responded_at");

  SELECT count(*) INTO contracts
  FROM "orders" o LEFT JOIN "order_contracts" c ON c."order_id" = o."id"
  WHERE ROW(o."legal_representative", o."legal_representative_document", o."legal_representative_document_place",
            o."contract_start_date", o."contract_end_date", o."contract_duration_months")
    IS DISTINCT FROM ROW(c."legal_representative", c."legal_representative_document", c."legal_representative_document_place",
            c."start_date", c."end_date", c."duration_months");

  SELECT count(*) INTO vehicles
  FROM "orders" o
  WHERE NULLIF(NULLIF(o."contract_vehicles", 'null'::jsonb), '[]'::jsonb) IS DISTINCT FROM (
    SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'plate', v."plate", 'vehicleType', v."vehicle_type", 'driver', v."driver",
      'driverDocument', v."driver_document", 'arl', v."arl")) ORDER BY v."position")
    FROM "order_contract_vehicles" v WHERE v."order_id" = o."id");

  IF quotes > 0 OR contracts > 0 OR vehicles > 0 THEN
    RAISE EXCEPTION 'No cuadra: % cotizaciones, % contratos, % listas de vehículos. No se borra nada.', quotes, contracts, vehicles;
  END IF;
END $$;

CREATE UNIQUE INDEX "order_contract_vehicles_order_id_position_key" ON "order_contract_vehicles"("order_id", "position");

ALTER TABLE "order_quotes" ADD CONSTRAINT "order_quotes_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_contracts" ADD CONSTRAINT "order_contracts_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_contract_vehicles" ADD CONSTRAINT "order_contract_vehicles_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "order_contracts"("order_id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "orders"
  DROP COLUMN "quoted_value",
  DROP COLUMN "quote_vat_rate",
  DROP COLUMN "quote_vat_value",
  DROP COLUMN "quote_observations",
  DROP COLUMN "quote_responded_at",
  DROP COLUMN "legal_representative",
  DROP COLUMN "legal_representative_document",
  DROP COLUMN "legal_representative_document_place",
  DROP COLUMN "contract_start_date",
  DROP COLUMN "contract_end_date",
  DROP COLUMN "contract_duration_months",
  DROP COLUMN "contract_vehicles";
