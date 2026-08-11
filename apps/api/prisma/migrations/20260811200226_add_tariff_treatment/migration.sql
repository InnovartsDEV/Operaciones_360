-- AlterTable
ALTER TABLE "tariffs" ADD COLUMN     "tratamiento_id" TEXT;

-- CreateIndex
CREATE INDEX "tariffs_tratamiento_id_idx" ON "tariffs"("tratamiento_id");

-- AddForeignKey
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_tratamiento_id_fkey" FOREIGN KEY ("tratamiento_id") REFERENCES "tratamientos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
