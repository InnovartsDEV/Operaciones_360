-- AlterTable
ALTER TABLE "tariffs" ADD COLUMN     "waste_type_id" TEXT;

-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN     "disposal_site_id" TEXT,
ADD COLUMN     "treatment_id" TEXT;

-- CreateTable
CREATE TABLE "tratamientos" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tratamientos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tratamiento_tipo_residuo" (
    "id" TEXT NOT NULL,
    "tratamiento_id" TEXT NOT NULL,
    "waste_type_id" TEXT NOT NULL,

    CONSTRAINT "tratamiento_tipo_residuo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disposal_site_waste_type" (
    "id" TEXT NOT NULL,
    "waste_type_id" TEXT NOT NULL,
    "disposal_site_id" TEXT NOT NULL,

    CONSTRAINT "disposal_site_waste_type_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tratamientos_organization_id_idx" ON "tratamientos"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "tratamientos_organization_id_code_key" ON "tratamientos"("organization_id", "code");

-- CreateIndex
CREATE INDEX "tratamiento_tipo_residuo_waste_type_id_idx" ON "tratamiento_tipo_residuo"("waste_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "tratamiento_tipo_residuo_tratamiento_id_waste_type_id_key" ON "tratamiento_tipo_residuo"("tratamiento_id", "waste_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "disposal_site_waste_type_waste_type_id_key" ON "disposal_site_waste_type"("waste_type_id");

-- CreateIndex
CREATE INDEX "disposal_site_waste_type_disposal_site_id_idx" ON "disposal_site_waste_type"("disposal_site_id");

-- CreateIndex
CREATE INDEX "tariffs_waste_type_id_idx" ON "tariffs"("waste_type_id");

-- CreateIndex
CREATE INDEX "waste_requests_treatment_id_idx" ON "waste_requests"("treatment_id");

-- CreateIndex
CREATE INDEX "waste_requests_disposal_site_id_idx" ON "waste_requests"("disposal_site_id");

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_treatment_id_fkey" FOREIGN KEY ("treatment_id") REFERENCES "tratamientos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_disposal_site_id_fkey" FOREIGN KEY ("disposal_site_id") REFERENCES "disposal_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "parameters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tratamiento_tipo_residuo" ADD CONSTRAINT "tratamiento_tipo_residuo_tratamiento_id_fkey" FOREIGN KEY ("tratamiento_id") REFERENCES "tratamientos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tratamiento_tipo_residuo" ADD CONSTRAINT "tratamiento_tipo_residuo_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "parameters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disposal_site_waste_type" ADD CONSTRAINT "disposal_site_waste_type_disposal_site_id_fkey" FOREIGN KEY ("disposal_site_id") REFERENCES "disposal_sites"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disposal_site_waste_type" ADD CONSTRAINT "disposal_site_waste_type_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "parameters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
