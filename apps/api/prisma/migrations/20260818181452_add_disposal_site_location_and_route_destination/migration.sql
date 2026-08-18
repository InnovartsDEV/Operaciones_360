-- AlterTable
ALTER TABLE "disposal_sites" ADD COLUMN     "lat" DOUBLE PRECISION,
ADD COLUMN     "lng" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "fixed_routes" ADD COLUMN     "disposal_site_id" TEXT;

-- CreateIndex
CREATE INDEX "fixed_routes_disposal_site_id_idx" ON "fixed_routes"("disposal_site_id");

-- AddForeignKey
ALTER TABLE "fixed_routes" ADD CONSTRAINT "fixed_routes_disposal_site_id_fkey" FOREIGN KEY ("disposal_site_id") REFERENCES "disposal_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;
