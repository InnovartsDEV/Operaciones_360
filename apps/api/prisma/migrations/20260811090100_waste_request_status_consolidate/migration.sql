-- New columns backing the flags that replace the merged/removed statuses.
ALTER TABLE "waste_requests" ADD COLUMN "pendiente_de_programacion" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "waste_requests" ADD COLUMN "closure_reason" "WasteRequestClosureReason";

-- Backfill every row onto the new 6-value model before shrinking the enum.
UPDATE "waste_requests" SET "status" = 'PENDIENTE' WHERE "status" = 'PROGRAMADA';
UPDATE "waste_requests" SET "status" = 'BLOQUEADA'
  WHERE "status" IN ('PENDIENTE_VALIDACION_CARTERA', 'RETENIDA_CARTERA', 'PENDIENTE_VALIDACION_CLIENTE');
UPDATE "waste_requests" SET "status" = 'PROGRAMADA', "pendiente_de_programacion" = true
  WHERE "status" = 'ACEPTADA_CLIENTE';
UPDATE "waste_requests" SET "status" = 'CERRADA', "closure_reason" = 'RECHAZADA'
  WHERE "status" = 'RECHAZADA_CLIENTE';

-- Postgres has no DROP VALUE for enums — recreate the type to shrink it.
CREATE TYPE "WasteRequestStatus_new" AS ENUM (
  'PENDIENTE',
  'BLOQUEADA',
  'PENDIENTE_COTIZACION',
  'COTIZADA',
  'PROGRAMADA',
  'CERRADA'
);
ALTER TABLE "waste_requests"
  ALTER COLUMN "status" TYPE "WasteRequestStatus_new"
  USING ("status"::text::"WasteRequestStatus_new");
DROP TYPE "WasteRequestStatus";
ALTER TYPE "WasteRequestStatus_new" RENAME TO "WasteRequestStatus";
