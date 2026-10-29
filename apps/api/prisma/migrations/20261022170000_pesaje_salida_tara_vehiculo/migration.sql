CREATE TYPE "NetWeightMethod" AS ENUM ('ENTRADA_SALIDA', 'ENTRADA_TARA');

ALTER TABLE "vehicles" RENAME COLUMN "requires_weighing" TO "requires_exit_weighing";
ALTER TABLE "vehicles" ADD COLUMN "tare_weight" DECIMAL(12,2);

ALTER TABLE "disposal_trips" ADD COLUMN "tare_weight" DECIMAL(12,2);
ALTER TABLE "disposal_trips" ADD COLUMN "net_weight_method" "NetWeightMethod";

UPDATE "disposal_trips" SET "net_weight_method" = 'ENTRADA_SALIDA' WHERE "net_weight" IS NOT NULL;
