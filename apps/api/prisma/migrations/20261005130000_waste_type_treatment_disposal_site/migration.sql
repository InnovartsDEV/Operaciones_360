-- DropForeignKey
ALTER TABLE "disposal_site_waste_type" DROP CONSTRAINT "disposal_site_waste_type_disposal_site_id_fkey";

-- DropForeignKey
ALTER TABLE "disposal_site_waste_type" DROP CONSTRAINT "disposal_site_waste_type_waste_type_id_fkey";

-- AlterTable
ALTER TABLE "tratamiento_tipo_residuo" ADD COLUMN     "disposal_site_id" UUID;

-- DropTable
DROP TABLE "disposal_site_waste_type";

-- CreateIndex
CREATE INDEX "tratamiento_tipo_residuo_disposal_site_id_idx" ON "tratamiento_tipo_residuo"("disposal_site_id");

-- AddForeignKey
ALTER TABLE "tratamiento_tipo_residuo" ADD CONSTRAINT "tratamiento_tipo_residuo_disposal_site_id_fkey" FOREIGN KEY ("disposal_site_id") REFERENCES "disposal_sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

