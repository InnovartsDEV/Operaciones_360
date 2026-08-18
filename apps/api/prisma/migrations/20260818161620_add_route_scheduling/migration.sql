-- CreateTable
CREATE TABLE "vehicles" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "plate" TEXT NOT NULL,
    "name" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fixed_routes" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "name" TEXT,
    "weekdays" TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fixed_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fixed_route_stops" (
    "id" TEXT NOT NULL,
    "fixed_route_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fixed_route_stops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route_exclusions" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "fixed_route_stop_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "route_exclusions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scheduled_services" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "fixed_route_id" TEXT NOT NULL,
    "fixed_route_stop_id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "service_date" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheduled_services_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vehicles_organization_id_idx" ON "vehicles"("organization_id");

-- CreateIndex
CREATE INDEX "fixed_routes_organization_id_idx" ON "fixed_routes"("organization_id");

-- CreateIndex
CREATE INDEX "fixed_routes_vehicle_id_idx" ON "fixed_routes"("vehicle_id");

-- CreateIndex
CREATE INDEX "fixed_route_stops_client_id_idx" ON "fixed_route_stops"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_route_stops_fixed_route_id_client_id_key" ON "fixed_route_stops"("fixed_route_id", "client_id");

-- CreateIndex
CREATE INDEX "route_exclusions_organization_id_idx" ON "route_exclusions"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "route_exclusions_fixed_route_stop_id_date_key" ON "route_exclusions"("fixed_route_stop_id", "date");

-- CreateIndex
CREATE INDEX "scheduled_services_organization_id_idx" ON "scheduled_services"("organization_id");

-- CreateIndex
CREATE INDEX "scheduled_services_service_date_idx" ON "scheduled_services"("service_date");

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_services_fixed_route_stop_id_service_date_key" ON "scheduled_services"("fixed_route_stop_id", "service_date");

-- AddForeignKey
ALTER TABLE "fixed_routes" ADD CONSTRAINT "fixed_routes_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixed_route_stops" ADD CONSTRAINT "fixed_route_stops_fixed_route_id_fkey" FOREIGN KEY ("fixed_route_id") REFERENCES "fixed_routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_exclusions" ADD CONSTRAINT "route_exclusions_fixed_route_stop_id_fkey" FOREIGN KEY ("fixed_route_stop_id") REFERENCES "fixed_route_stops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_services" ADD CONSTRAINT "scheduled_services_fixed_route_stop_id_fkey" FOREIGN KEY ("fixed_route_stop_id") REFERENCES "fixed_route_stops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
