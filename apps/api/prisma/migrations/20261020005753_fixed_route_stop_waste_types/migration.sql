-- CreateTable
CREATE TABLE "fixed_route_stop_waste_types" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "fixed_route_stop_id" UUID NOT NULL,
    "waste_type_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fixed_route_stop_waste_types_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fixed_route_stop_waste_types_organization_id_idx" ON "fixed_route_stop_waste_types"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_route_stop_waste_types_fixed_route_stop_id_waste_type_key" ON "fixed_route_stop_waste_types"("fixed_route_stop_id", "waste_type_id");

-- AddForeignKey
ALTER TABLE "fixed_route_stop_waste_types" ADD CONSTRAINT "fixed_route_stop_waste_types_fixed_route_stop_id_fkey" FOREIGN KEY ("fixed_route_stop_id") REFERENCES "fixed_route_stops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
