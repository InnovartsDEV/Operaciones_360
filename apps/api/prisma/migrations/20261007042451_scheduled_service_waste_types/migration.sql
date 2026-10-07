-- CreateTable
CREATE TABLE "scheduled_service_waste_types" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "scheduled_service_id" UUID NOT NULL,
    "waste_type_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheduled_service_waste_types_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "scheduled_service_waste_types_organization_id_idx" ON "scheduled_service_waste_types"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_service_waste_types_scheduled_service_id_waste_ty_key" ON "scheduled_service_waste_types"("scheduled_service_id", "waste_type_id");

-- AddForeignKey
ALTER TABLE "scheduled_service_waste_types" ADD CONSTRAINT "scheduled_service_waste_types_scheduled_service_id_fkey" FOREIGN KEY ("scheduled_service_id") REFERENCES "scheduled_services"("id") ON DELETE CASCADE ON UPDATE CASCADE;
