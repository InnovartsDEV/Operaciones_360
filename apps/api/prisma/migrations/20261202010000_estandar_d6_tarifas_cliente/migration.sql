-- Modelo estandar, D6.3a: tarifas de cliente en una sola tabla (nucleo).
-- cliente_tarifa_residuo y cliente_tarifa_vehiculo se copian a client_tariffs con los mismos ids; si la
-- asignacion es de residuo o de vehiculo lo dice la basis de la tarifa. organization_id es la del cliente
-- y la de la tarifa (client_tariffs_assert_org lo exige).
-- Fase a: la app sigue escribiendo en las tablas viejas y la base copia cada cambio a la nueva.
-- En D6.3b el codigo pasa a client_tariffs, el historial apunta a ella y se borran las viejas.

CREATE TABLE "client_tariffs" (
  "id" UUID NOT NULL DEFAULT uuidv7(),
  "organization_id" UUID NOT NULL,
  "client_id" UUID NOT NULL,
  "tariff_id" UUID NOT NULL,
  "negotiated_value" DECIMAL(14,2),
  "valid_from" DATE,
  "valid_until" DATE,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "client_tariffs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "client_tariffs_client_id_tariff_id_key" ON "client_tariffs"("client_id", "tariff_id");
CREATE INDEX "client_tariffs_organization_id_idx" ON "client_tariffs"("organization_id");
CREATE INDEX "client_tariffs_tariff_id_idx" ON "client_tariffs"("tariff_id");
ALTER TABLE "client_tariffs" ADD CONSTRAINT "client_tariffs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_tariffs" ADD CONSTRAINT "client_tariffs_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_tariffs" ADD CONSTRAINT "client_tariffs_tariff_id_fkey" FOREIGN KEY ("tariff_id") REFERENCES "tariffs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- El cliente y la tarifa tienen que ser de la organizacion de la fila.
CREATE FUNCTION "client_tariffs_assert_org"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "clients" WHERE "id" = NEW."client_id" AND "organization_id" = NEW."organization_id")
     OR NOT EXISTS (SELECT 1 FROM "tariffs" WHERE "id" = NEW."tariff_id" AND "organization_id" = NEW."organization_id") THEN
    RAISE EXCEPTION 'client_tariffs %: el cliente y la tarifa deben ser de la organizacion %', NEW."id", NEW."organization_id"
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "client_tariffs_assert_org"
  BEFORE INSERT OR UPDATE OF "organization_id", "client_id", "tariff_id" ON "client_tariffs"
  FOR EACH ROW EXECUTE FUNCTION "client_tariffs_assert_org"();

-- Copia de cada cambio en las tablas viejas. Se borra en D6.3b.
CREATE FUNCTION "cliente_tarifa_sync_client_tariffs"() RETURNS trigger AS $$
DECLARE
  tariff UUID;
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM "client_tariffs" WHERE "id" = OLD."id";
    RETURN NULL;
  END IF;
  EXECUTE format('SELECT ($1).%I', TG_ARGV[0]) INTO tariff USING NEW;
  INSERT INTO "client_tariffs" ("id", "organization_id", "client_id", "tariff_id", "negotiated_value",
    "valid_from", "valid_until", "created_at", "updated_at")
  SELECT NEW."id", c."organization_id", NEW."client_id", tariff, NEW."negotiated_value",
    NEW."valid_from", NEW."valid_until", NEW."created_at" AT TIME ZONE 'UTC', NEW."updated_at" AT TIME ZONE 'UTC'
  FROM "clients" c WHERE c."id" = NEW."client_id"
  ON CONFLICT ("id") DO UPDATE SET
    "organization_id" = EXCLUDED."organization_id", "client_id" = EXCLUDED."client_id", "tariff_id" = EXCLUDED."tariff_id",
    "negotiated_value" = EXCLUDED."negotiated_value", "valid_from" = EXCLUDED."valid_from",
    "valid_until" = EXCLUDED."valid_until", "updated_at" = EXCLUDED."updated_at";
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "cliente_tarifa_residuo_sync_client_tariffs"
  AFTER INSERT OR UPDATE OR DELETE ON "cliente_tarifa_residuo"
  FOR EACH ROW EXECUTE FUNCTION "cliente_tarifa_sync_client_tariffs"('tarifa_residuo_id');
CREATE TRIGGER "cliente_tarifa_vehiculo_sync_client_tariffs"
  AFTER INSERT OR UPDATE OR DELETE ON "cliente_tarifa_vehiculo"
  FOR EACH ROW EXECUTE FUNCTION "cliente_tarifa_sync_client_tariffs"('tarifa_vehiculo_id');

UPDATE "cliente_tarifa_residuo" SET "id" = "id";
UPDATE "cliente_tarifa_vehiculo" SET "id" = "id";

DO $$
DECLARE
  missing INT;
BEGIN
  SELECT (SELECT count(*) FROM "cliente_tarifa_residuo" r WHERE NOT EXISTS (
            SELECT 1 FROM "client_tariffs" ct WHERE ct."id" = r."id" AND ct."client_id" = r."client_id"
              AND ct."tariff_id" = r."tarifa_residuo_id" AND ct."negotiated_value" IS NOT DISTINCT FROM r."negotiated_value"
              AND ct."valid_from" IS NOT DISTINCT FROM r."valid_from" AND ct."valid_until" IS NOT DISTINCT FROM r."valid_until"))
       + (SELECT count(*) FROM "cliente_tarifa_vehiculo" v WHERE NOT EXISTS (
            SELECT 1 FROM "client_tariffs" ct WHERE ct."id" = v."id" AND ct."client_id" = v."client_id"
              AND ct."tariff_id" = v."tarifa_vehiculo_id" AND ct."negotiated_value" IS NOT DISTINCT FROM v."negotiated_value"
              AND ct."valid_from" IS NOT DISTINCT FROM v."valid_from" AND ct."valid_until" IS NOT DISTINCT FROM v."valid_until"))
       + (SELECT count(*) FROM "client_tariffs") - (SELECT count(*) FROM "cliente_tarifa_residuo") - (SELECT count(*) FROM "cliente_tarifa_vehiculo")
  INTO missing;
  IF missing <> 0 THEN
    RAISE EXCEPTION 'D6.3a no cuadra: % diferencias', missing;
  END IF;
END $$;
