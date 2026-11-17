-- CreateTable
CREATE TABLE "vehicle_technical_sheets" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "license_number" TEXT,
    "plate" TEXT,
    "brand" TEXT,
    "line" TEXT,
    "model_year" INTEGER,
    "engine_displacement_cc" INTEGER,
    "color" TEXT,
    "service_type" TEXT,
    "vehicle_class" TEXT,
    "body_type" TEXT,
    "fuel_type" TEXT,
    "capacity" TEXT,
    "engine_number" TEXT,
    "vin" TEXT,
    "serial_number" TEXT,
    "chassis_number" TEXT,
    "power_hp" INTEGER,
    "doors" INTEGER,
    "owner_name" TEXT,
    "owner_identification" TEXT,
    "registration_date" DATE,
    "issue_date" DATE,
    "transit_authority" TEXT,
    "card_storage_path" TEXT,
    "card_file_name" TEXT,
    "card_mime_type" TEXT,
    "card_uploaded_at" TIMESTAMP(3),
    "extracted_by_ocr" BOOLEAN NOT NULL DEFAULT false,
    "updated_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicle_technical_sheets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_technical_sheets_vehicle_id_key" ON "vehicle_technical_sheets"("vehicle_id");

-- CreateIndex
CREATE INDEX "vehicle_technical_sheets_organization_id_idx" ON "vehicle_technical_sheets"("organization_id");

-- AddForeignKey
ALTER TABLE "vehicle_technical_sheets" ADD CONSTRAINT "vehicle_technical_sheets_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
