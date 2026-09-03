/*
  Warnings:

  - Added the required column `organization_id` to the `driver_crew_members` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "driver_crew_members" DROP CONSTRAINT "driver_crew_members_driver_id_fkey";

-- AlterTable
ALTER TABLE "driver_crew_members" ADD COLUMN     "organization_id" TEXT NOT NULL,
ALTER COLUMN "driver_id" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "driver_crew_members_organization_id_idx" ON "driver_crew_members"("organization_id");

-- AddForeignKey
ALTER TABLE "driver_crew_members" ADD CONSTRAINT "driver_crew_members_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
