-- AlterTable
ALTER TABLE "fixed_routes" ADD COLUMN     "driver_id" TEXT;

-- AlterTable
ALTER TABLE "scheduled_services" ADD COLUMN     "driver_id" TEXT;

-- CreateTable
CREATE TABLE "fixed_route_crew_members" (
    "id" TEXT NOT NULL,
    "fixed_route_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "document_number" TEXT NOT NULL,
    "role" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fixed_route_crew_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scheduled_service_crew_members" (
    "id" TEXT NOT NULL,
    "scheduled_service_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "document_number" TEXT NOT NULL,
    "role" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheduled_service_crew_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_crew_members" (
    "id" TEXT NOT NULL,
    "driver_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "document_number" TEXT NOT NULL,
    "role" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "driver_crew_members_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fixed_route_crew_members_fixed_route_id_idx" ON "fixed_route_crew_members"("fixed_route_id");

-- CreateIndex
CREATE INDEX "scheduled_service_crew_members_scheduled_service_id_idx" ON "scheduled_service_crew_members"("scheduled_service_id");

-- CreateIndex
CREATE INDEX "driver_crew_members_driver_id_idx" ON "driver_crew_members"("driver_id");

-- CreateIndex
CREATE INDEX "fixed_routes_driver_id_idx" ON "fixed_routes"("driver_id");

-- CreateIndex
CREATE INDEX "scheduled_services_driver_id_idx" ON "scheduled_services"("driver_id");

-- AddForeignKey
ALTER TABLE "fixed_routes" ADD CONSTRAINT "fixed_routes_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_route_crew_members" ADD CONSTRAINT "fixed_route_crew_members_fixed_route_id_fkey" FOREIGN KEY ("fixed_route_id") REFERENCES "fixed_routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_services" ADD CONSTRAINT "scheduled_services_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_service_crew_members" ADD CONSTRAINT "scheduled_service_crew_members_scheduled_service_id_fkey" FOREIGN KEY ("scheduled_service_id") REFERENCES "scheduled_services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_crew_members" ADD CONSTRAINT "driver_crew_members_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
