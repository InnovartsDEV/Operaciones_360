-- Backfill: rows closed-as-rejected under the old encoding become a real
-- RECHAZADA status before the closure_reason column/enum are dropped.
UPDATE "waste_requests"
  SET "status" = 'RECHAZADA'
  WHERE "status" = 'CERRADA' AND "closure_reason" = 'RECHAZADA';

-- Drop the now-fully-redundant closure_reason column and its enum type.
ALTER TABLE "waste_requests" DROP COLUMN "closure_reason";
DROP TYPE "WasteRequestClosureReason";
