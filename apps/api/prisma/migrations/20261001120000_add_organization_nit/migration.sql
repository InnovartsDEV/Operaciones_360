-- AlterTable
ALTER TABLE "organization" ADD COLUMN "nit" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "organization_nit_key" ON "organization"("nit");
