-- AlterTable
ALTER TABLE "areas" ADD COLUMN     "parent_id" TEXT;

-- AlterTable
ALTER TABLE "member" ADD COLUMN     "area_id" TEXT;

-- CreateIndex
CREATE INDEX "areas_parent_id_idx" ON "areas"("parent_id");

-- CreateIndex
CREATE INDEX "member_area_id_idx" ON "member"("area_id");

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "areas" ADD CONSTRAINT "areas_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
