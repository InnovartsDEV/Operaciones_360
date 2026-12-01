-- Modelo estandar, D6.3b: el codigo usa client_tariffs.
-- Se comprueba que client_tariffs sea igual a cliente_tarifa_residuo + cliente_tarifa_vehiculo, se quitan las
-- copias de D6.3a, el historial (cliente_tarifa_version) pasa a apuntar a client_tariffs con los mismos ids y se
-- borran las tablas viejas. Las dos columnas del historial conservan su nombre; se juntan y renombran en D6.4.

DO $$
DECLARE
  differences INT;
BEGIN
  SELECT count(*) INTO differences FROM (
      SELECT "id", "client_id", "tarifa_residuo_id" AS "tariff_id", "negotiated_value", "valid_from", "valid_until",
        "created_at" AT TIME ZONE 'UTC' AS "created_at"
      FROM "cliente_tarifa_residuo"
      UNION ALL
      SELECT "id", "client_id", "tarifa_vehiculo_id", "negotiated_value", "valid_from", "valid_until",
        "created_at" AT TIME ZONE 'UTC'
      FROM "cliente_tarifa_vehiculo") o
    FULL JOIN "client_tariffs" ct ON ct."id" = o."id"
    WHERE o."id" IS NULL OR ct."id" IS NULL
       OR (ct."client_id", ct."tariff_id", ct."negotiated_value", ct."valid_from", ct."valid_until", ct."created_at")
          IS DISTINCT FROM (o."client_id", o."tariff_id", o."negotiated_value", o."valid_from", o."valid_until", o."created_at");
  IF differences > 0 THEN
    RAISE EXCEPTION 'D6.3b no cuadra: % asignaciones distintas entre las tablas viejas y client_tariffs', differences;
  END IF;
END $$;

DROP TRIGGER "cliente_tarifa_residuo_sync_client_tariffs" ON "cliente_tarifa_residuo";
DROP TRIGGER "cliente_tarifa_vehiculo_sync_client_tariffs" ON "cliente_tarifa_vehiculo";
DROP FUNCTION "cliente_tarifa_sync_client_tariffs"();

ALTER TABLE "cliente_tarifa_version" DROP CONSTRAINT "cliente_tarifa_version_cliente_tarifa_residuo_id_fkey";
ALTER TABLE "cliente_tarifa_version" DROP CONSTRAINT "cliente_tarifa_version_cliente_tarifa_vehiculo_id_fkey";
ALTER TABLE "cliente_tarifa_version" ADD CONSTRAINT "cliente_tarifa_version_cliente_tarifa_residuo_id_fkey" FOREIGN KEY ("cliente_tarifa_residuo_id") REFERENCES "client_tariffs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "cliente_tarifa_version" ADD CONSTRAINT "cliente_tarifa_version_cliente_tarifa_vehiculo_id_fkey" FOREIGN KEY ("cliente_tarifa_vehiculo_id") REFERENCES "client_tariffs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Antes, cada columna apuntaba a su tabla; ahora la tarifa de la asignacion tiene que ser del tipo de la columna.
CREATE FUNCTION "client_tariffs_assert_basis"() RETURNS trigger AS $$
DECLARE
  assignment UUID;
BEGIN
  EXECUTE format('SELECT ($1).%I', TG_ARGV[0]) INTO assignment USING NEW;
  IF assignment IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "client_tariffs" ct JOIN "tariffs" t ON t."id" = ct."tariff_id"
    WHERE ct."id" = assignment AND t."basis" = TG_ARGV[1]::"TariffBasis") THEN
    RAISE EXCEPTION '%.%: la tarifa de cliente % no es %', TG_TABLE_NAME, TG_ARGV[0], assignment, TG_ARGV[1]
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "cliente_tarifa_version_cliente_residuo_basis"
  BEFORE INSERT OR UPDATE OF "cliente_tarifa_residuo_id" ON "cliente_tarifa_version"
  FOR EACH ROW EXECUTE FUNCTION "client_tariffs_assert_basis"('cliente_tarifa_residuo_id', 'ITEM_UNIT');
CREATE TRIGGER "cliente_tarifa_version_cliente_vehiculo_basis"
  BEFORE INSERT OR UPDATE OF "cliente_tarifa_vehiculo_id" ON "cliente_tarifa_version"
  FOR EACH ROW EXECUTE FUNCTION "client_tariffs_assert_basis"('cliente_tarifa_vehiculo_id', 'VEHICLE_TYPE');

DROP TABLE "cliente_tarifa_residuo";
DROP TABLE "cliente_tarifa_vehiculo";
