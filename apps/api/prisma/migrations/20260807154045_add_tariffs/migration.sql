-- CreateEnum
CREATE TYPE "TariffStatus" AS ENUM ('ACTIVA', 'INACTIVA', 'VENCIDA');

-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN     "tariff_id" TEXT,
ADD COLUMN     "tariff_value" DECIMAL(14,2);

-- CreateTable
CREATE TABLE "tariffs" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "value" DECIMAL(14,2) NOT NULL,
    "annual_increase_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "status" "TariffStatus" NOT NULL DEFAULT 'ACTIVA',
    "expires_at" DATE,
    "vehicle_type_id" TEXT,
    "value_updated_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tariffs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_tariffs" (
    "id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "tariff_id" TEXT NOT NULL,
    "negotiated_value" DECIMAL(14,2),
    "valid_from" DATE,
    "valid_until" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "client_tariffs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tariffs_organization_id_idx" ON "tariffs"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "tariffs_organization_id_name_key" ON "tariffs"("organization_id", "name");

-- CreateIndex
CREATE INDEX "client_tariffs_tariff_id_idx" ON "client_tariffs"("tariff_id");

-- CreateIndex
CREATE UNIQUE INDEX "client_tariffs_client_id_tariff_id_key" ON "client_tariffs"("client_id", "tariff_id");

-- CreateIndex
CREATE INDEX "waste_requests_tariff_id_idx" ON "waste_requests"("tariff_id");

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_tariff_id_fkey" FOREIGN KEY ("tariff_id") REFERENCES "tariffs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_tariffs" ADD CONSTRAINT "client_tariffs_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_tariffs" ADD CONSTRAINT "client_tariffs_tariff_id_fkey" FOREIGN KEY ("tariff_id") REFERENCES "tariffs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
