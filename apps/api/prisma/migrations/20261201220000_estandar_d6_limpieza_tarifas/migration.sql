-- Modelo estandar, D6.1: limpieza antes de juntar las tarifas.
-- tariffs y client_tariffs son un diseno viejo de tarifas genericas que quedo sin uso (la app usa
-- tarifa_residuo y tarifa_vehiculo); tarifa_migracion_pendiente tampoco se usa. Las tres estan vacias,
-- igual que order_lines.tariff_id. Se borran para dejar libre el nombre tariffs a la tabla unica de D6.2.
-- Decision del dueno (2026-12-01). Si alguna tuviera datos, la migracion se detiene.

DO $$
DECLARE
  rows_left INT;
BEGIN
  SELECT (SELECT count(*) FROM "tariffs")
       + (SELECT count(*) FROM "client_tariffs")
       + (SELECT count(*) FROM "tarifa_migracion_pendiente")
       + (SELECT count(*) FROM "order_lines" WHERE "tariff_id" IS NOT NULL)
  INTO rows_left;
  IF rows_left > 0 THEN
    RAISE EXCEPTION 'D6.1 no cuadra: % filas en tablas que se iban a borrar vacias', rows_left;
  END IF;
END $$;

ALTER TABLE "order_lines" DROP CONSTRAINT "order_lines_tariff_id_fkey";
DROP INDEX "order_lines_tariff_id_idx";
ALTER TABLE "order_lines" DROP COLUMN "tariff_id";

DROP TABLE "client_tariffs";
DROP TABLE "tariffs";
DROP TABLE "tarifa_migracion_pendiente";
