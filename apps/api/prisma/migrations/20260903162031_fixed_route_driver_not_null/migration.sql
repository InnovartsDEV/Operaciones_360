/*
  Warnings:

  - Made the column `driver_id` on table `fixed_routes` required. This step will fail if there are existing NULL values in that column.

*/
-- Backfill: assign the earliest driver of the same organization to any
-- fixed_routes row still missing a driver before the column is made required.
UPDATE "fixed_routes" fr
SET "driver_id" = (
  SELECT d."id"
  FROM "drivers" d
  WHERE d."organization_id" = fr."organization_id"
  ORDER BY d."created_at" ASC
  LIMIT 1
)
WHERE fr."driver_id" IS NULL;

-- DropForeignKey
ALTER TABLE "fixed_routes" DROP CONSTRAINT IF EXISTS "fixed_routes_driver_id_fkey";

-- AlterTable
ALTER TABLE "fixed_routes" ALTER COLUMN "driver_id" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "fixed_routes" ADD CONSTRAINT "fixed_routes_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
