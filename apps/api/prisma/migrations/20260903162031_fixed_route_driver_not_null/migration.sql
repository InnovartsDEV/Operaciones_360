/*
  Warnings:

  - Made the column `driver_id` on table `fixed_routes` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "fixed_routes" DROP CONSTRAINT "fixed_routes_driver_id_fkey";

-- AlterTable
ALTER TABLE "fixed_routes" ALTER COLUMN "driver_id" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "fixed_routes" ADD CONSTRAINT "fixed_routes_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
