-- DropIndex
DROP INDEX "tratamientos_organization_id_code_key";

-- CreateIndex
CREATE UNIQUE INDEX "tratamientos_organization_id_code_key" ON "tratamientos"("organization_id", "code") WHERE ("deleted_at" IS NULL);
