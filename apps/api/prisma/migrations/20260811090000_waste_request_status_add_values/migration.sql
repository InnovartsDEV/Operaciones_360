-- Must be its own migration/transaction: Postgres forbids using a new enum
-- value in the same transaction that added it, which the next migration's
-- backfill needs to do.
ALTER TYPE "WasteRequestStatus" ADD VALUE 'BLOQUEADA';
ALTER TYPE "WasteRequestStatus" ADD VALUE 'CERRADA';

CREATE TYPE "WasteRequestClosureReason" AS ENUM ('EJECUTADA', 'RECHAZADA');
