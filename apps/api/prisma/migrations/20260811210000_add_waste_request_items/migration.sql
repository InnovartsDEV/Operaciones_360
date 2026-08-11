-- CreateTable
CREATE TABLE "waste_request_items" (
    "id" TEXT NOT NULL,
    "waste_request_id" TEXT NOT NULL,
    "waste_type_id" TEXT NOT NULL,
    "approximate_quantity" DECIMAL(10,2) NOT NULL,
    "measurement_unit_id" TEXT NOT NULL,
    "tariff_id" TEXT,
    "tariff_value" DECIMAL(14,2),
    "treatment_id" TEXT,
    "disposal_site_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "waste_request_items_pkey" PRIMARY KEY ("id")
);

-- Backfill: un item por solicitud existente desde las columnas heredadas.
INSERT INTO "waste_request_items" (
    "id",
    "waste_request_id",
    "waste_type_id",
    "approximate_quantity",
    "measurement_unit_id",
    "tariff_id",
    "tariff_value",
    "treatment_id",
    "disposal_site_id",
    "created_at",
    "updated_at"
)
SELECT
    gen_random_uuid()::text,
    "id",
    "waste_type_id",
    "approximate_quantity",
    "measurement_unit_id",
    "tariff_id",
    "tariff_value",
    "treatment_id",
    "disposal_site_id",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "waste_requests";

-- CreateIndex
CREATE INDEX "waste_request_items_waste_request_id_idx" ON "waste_request_items"("waste_request_id");

-- CreateIndex
CREATE INDEX "waste_request_items_waste_type_id_idx" ON "waste_request_items"("waste_type_id");

-- CreateIndex
CREATE INDEX "waste_request_items_tariff_id_idx" ON "waste_request_items"("tariff_id");

-- CreateIndex
CREATE INDEX "waste_request_items_treatment_id_idx" ON "waste_request_items"("treatment_id");

-- CreateIndex
CREATE INDEX "waste_request_items_disposal_site_id_idx" ON "waste_request_items"("disposal_site_id");

-- AddForeignKey
ALTER TABLE "waste_request_items" ADD CONSTRAINT "waste_request_items_waste_request_id_fkey" FOREIGN KEY ("waste_request_id") REFERENCES "waste_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_items" ADD CONSTRAINT "waste_request_items_tariff_id_fkey" FOREIGN KEY ("tariff_id") REFERENCES "tariffs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_items" ADD CONSTRAINT "waste_request_items_treatment_id_fkey" FOREIGN KEY ("treatment_id") REFERENCES "tratamientos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_items" ADD CONSTRAINT "waste_request_items_disposal_site_id_fkey" FOREIGN KEY ("disposal_site_id") REFERENCES "disposal_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- DropColumn
ALTER TABLE "waste_requests" DROP COLUMN "waste_type_id";

-- DropColumn
ALTER TABLE "waste_requests" DROP COLUMN "approximate_quantity";

-- DropColumn
ALTER TABLE "waste_requests" DROP COLUMN "measurement_unit_id";

-- DropColumn
ALTER TABLE "waste_requests" DROP COLUMN "tariff_id";

-- DropColumn
ALTER TABLE "waste_requests" DROP COLUMN "tariff_value";

-- DropColumn
ALTER TABLE "waste_requests" DROP COLUMN "treatment_id";

-- DropColumn
ALTER TABLE "waste_requests" DROP COLUMN "disposal_site_id";
