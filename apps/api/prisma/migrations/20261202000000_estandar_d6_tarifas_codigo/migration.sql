-- Modelo estandar, D6.2b: el codigo usa la tabla unica de tarifas.
-- Todo lo que apuntaba a tarifa_residuo o tarifa_vehiculo pasa a tariffs (los ids son los mismos):
--   order_lines.tarifa_residuo_id -> tariff_id, orders.tarifa_vehiculo_id -> transport_tariff_id,
--   cliente_tarifa_residuo / _vehiculo y cliente_tarifa_version solo cambian la llave (se renombran en D6.3 y D6.4).
-- Antes, tener dos tablas garantizaba el tipo de tarifa. Ahora lo garantiza tariffs_assert_basis: una linea de
-- pedido o una tarifa de residuo de cliente solo apunta a ITEM_UNIT; un pedido (transporte) o una tarifa de
-- vehiculo de cliente, a VEHICLE_TYPE.
-- La regla "una tarifa vigente por item + tratamiento + unidad" pasa de tarifa_residuo a un trigger diferido
-- (el tratamiento esta en tariff_waste_dimensions).
-- Se quitan las copias de D6.2a y se borran las tablas viejas, comprobando antes que todo este igual.

DO $$
DECLARE
  different INT;
BEGIN
  SELECT (SELECT count(*) FROM "tarifa_residuo" r
          LEFT JOIN "tariffs" t ON t."id" = r."id" AND t."basis" = 'ITEM_UNIT'
          LEFT JOIN "tariff_waste_dimensions" d ON d."tariff_id" = r."id"
          WHERE t."id" IS NULL OR d."tariff_id" IS NULL
             OR (t."name", t."item_type_id", t."measurement_unit_id", t."value", t."status", t."deleted_at", d."treatment_id")
                IS DISTINCT FROM (r."name", r."waste_type_id", r."measurement_unit_id", r."value", r."status", r."deleted_at" AT TIME ZONE 'UTC', r."tratamiento_id"))
       + (SELECT count(*) FROM "tarifa_vehiculo" v
          LEFT JOIN "tariffs" t ON t."id" = v."id" AND t."basis" = 'VEHICLE_TYPE'
          WHERE t."id" IS NULL
             OR (t."name", t."vehicle_type_id", t."value", t."status", t."deleted_at")
                IS DISTINCT FROM (v."name", v."vehicle_type_id", v."value", v."status", v."deleted_at" AT TIME ZONE 'UTC'))
  INTO different;
  IF different > 0 THEN
    RAISE EXCEPTION 'D6.2b no cuadra: % tarifas distintas entre las tablas viejas y tariffs', different;
  END IF;
END $$;

DROP TRIGGER "tarifa_residuo_sync_tariffs" ON "tarifa_residuo";
DROP TRIGGER "tarifa_vehiculo_sync_tariffs" ON "tarifa_vehiculo";
DROP FUNCTION "tarifa_residuo_sync_tariffs"();
DROP FUNCTION "tarifa_vehiculo_sync_tariffs"();

ALTER TABLE "order_lines" DROP CONSTRAINT "order_lines_tarifa_residuo_id_fkey";
ALTER TABLE "order_lines" RENAME COLUMN "tarifa_residuo_id" TO "tariff_id";
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_tariff_id_fkey" FOREIGN KEY ("tariff_id") REFERENCES "tariffs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "orders" DROP CONSTRAINT "orders_tarifa_vehiculo_id_fkey";
ALTER TABLE "orders" RENAME COLUMN "tarifa_vehiculo_id" TO "transport_tariff_id";
ALTER TABLE "orders" ADD CONSTRAINT "orders_transport_tariff_id_fkey" FOREIGN KEY ("transport_tariff_id") REFERENCES "tariffs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "cliente_tarifa_residuo" DROP CONSTRAINT "cliente_tarifa_residuo_tarifa_residuo_id_fkey";
ALTER TABLE "cliente_tarifa_residuo" ADD CONSTRAINT "cliente_tarifa_residuo_tarifa_residuo_id_fkey" FOREIGN KEY ("tarifa_residuo_id") REFERENCES "tariffs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cliente_tarifa_vehiculo" DROP CONSTRAINT "cliente_tarifa_vehiculo_tarifa_vehiculo_id_fkey";
ALTER TABLE "cliente_tarifa_vehiculo" ADD CONSTRAINT "cliente_tarifa_vehiculo_tarifa_vehiculo_id_fkey" FOREIGN KEY ("tarifa_vehiculo_id") REFERENCES "tariffs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cliente_tarifa_version" DROP CONSTRAINT "cliente_tarifa_version_tarifa_residuo_id_fkey";
ALTER TABLE "cliente_tarifa_version" ADD CONSTRAINT "cliente_tarifa_version_tarifa_residuo_id_fkey" FOREIGN KEY ("tarifa_residuo_id") REFERENCES "tariffs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cliente_tarifa_version" DROP CONSTRAINT "cliente_tarifa_version_tarifa_vehiculo_id_fkey";
ALTER TABLE "cliente_tarifa_version" ADD CONSTRAINT "cliente_tarifa_version_tarifa_vehiculo_id_fkey" FOREIGN KEY ("tarifa_vehiculo_id") REFERENCES "tariffs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DROP TABLE "tarifa_residuo";
DROP TABLE "tarifa_vehiculo";

-- Una referencia a una tarifa debe ser del tipo que corresponde.
CREATE FUNCTION "tariffs_assert_basis"() RETURNS trigger AS $$
DECLARE
  tariff UUID;
  expected "TariffBasis" := TG_ARGV[1]::"TariffBasis";
  actual "TariffBasis";
BEGIN
  EXECUTE format('SELECT ($1).%I', TG_ARGV[0]) INTO tariff USING NEW;
  IF tariff IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT "basis" INTO actual FROM "tariffs" WHERE "id" = tariff;
  IF actual IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'La tarifa % no es de tipo % (%.%)', tariff, expected, TG_TABLE_NAME, TG_ARGV[0]
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "order_lines_tariff_basis" BEFORE INSERT OR UPDATE OF "tariff_id" ON "order_lines"
  FOR EACH ROW EXECUTE FUNCTION "tariffs_assert_basis"('tariff_id', 'ITEM_UNIT');
CREATE TRIGGER "orders_transport_tariff_basis" BEFORE INSERT OR UPDATE OF "transport_tariff_id" ON "orders"
  FOR EACH ROW EXECUTE FUNCTION "tariffs_assert_basis"('transport_tariff_id', 'VEHICLE_TYPE');
CREATE TRIGGER "cliente_tarifa_residuo_tariff_basis" BEFORE INSERT OR UPDATE OF "tarifa_residuo_id" ON "cliente_tarifa_residuo"
  FOR EACH ROW EXECUTE FUNCTION "tariffs_assert_basis"('tarifa_residuo_id', 'ITEM_UNIT');
CREATE TRIGGER "cliente_tarifa_vehiculo_tariff_basis" BEFORE INSERT OR UPDATE OF "tarifa_vehiculo_id" ON "cliente_tarifa_vehiculo"
  FOR EACH ROW EXECUTE FUNCTION "tariffs_assert_basis"('tarifa_vehiculo_id', 'VEHICLE_TYPE');
CREATE TRIGGER "cliente_tarifa_version_residuo_basis" BEFORE INSERT OR UPDATE OF "tarifa_residuo_id" ON "cliente_tarifa_version"
  FOR EACH ROW EXECUTE FUNCTION "tariffs_assert_basis"('tarifa_residuo_id', 'ITEM_UNIT');
CREATE TRIGGER "cliente_tarifa_version_vehiculo_basis" BEFORE INSERT OR UPDATE OF "tarifa_vehiculo_id" ON "cliente_tarifa_version"
  FOR EACH ROW EXECUTE FUNCTION "tariffs_assert_basis"('tarifa_vehiculo_id', 'VEHICLE_TYPE');

-- Una sola tarifa vigente por empresa + item + tratamiento + unidad. Diferido: Prisma crea la tarifa y su
-- tratamiento en pasos separados dentro de la misma transaccion.
CREATE FUNCTION "tariffs_assert_unique_item_unit"() RETURNS trigger AS $$
DECLARE
  tariff UUID;
  duplicated INT;
BEGIN
  EXECUTE format('SELECT ($1).%I', TG_ARGV[0]) INTO tariff USING NEW;
  SELECT count(*) INTO duplicated
  FROM "tariffs" t JOIN "tariff_waste_dimensions" d ON d."tariff_id" = t."id",
       "tariffs" o JOIN "tariff_waste_dimensions" od ON od."tariff_id" = o."id"
  WHERE t."id" = tariff AND t."basis" = 'ITEM_UNIT' AND t."deleted_at" IS NULL
    AND o."id" <> t."id" AND o."basis" = 'ITEM_UNIT' AND o."deleted_at" IS NULL
    AND o."organization_id" = t."organization_id" AND o."item_type_id" = t."item_type_id"
    AND o."measurement_unit_id" = t."measurement_unit_id" AND od."treatment_id" = d."treatment_id";
  IF duplicated > 0 THEN
    RAISE EXCEPTION 'Ya existe una tarifa vigente para el mismo item, tratamiento y unidad (%)', tariff
      USING ERRCODE = 'unique_violation';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "tariffs_unique_item_unit" AFTER INSERT OR UPDATE ON "tariffs"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "tariffs_assert_unique_item_unit"('id');
CREATE CONSTRAINT TRIGGER "tariff_waste_dimensions_unique_item_unit" AFTER INSERT OR UPDATE ON "tariff_waste_dimensions"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "tariffs_assert_unique_item_unit"('tariff_id');
