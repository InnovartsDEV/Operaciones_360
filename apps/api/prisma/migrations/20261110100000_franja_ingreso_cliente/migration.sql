-- CreateEnum
CREATE TYPE "DeliveryWindowStatus" AS ENUM ('ACTIVA', 'COMPLETADA', 'VENCIDA', 'CANCELADA');

-- DropIndex
DROP INDEX "delivery_proposals_pending_request_key";

-- AlterTable
ALTER TABLE "scheduled_services" ADD COLUMN     "delivery_window_id" UUID,
ADD COLUMN     "outside_window" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "waste_request_delivery_proposal_trips" ADD COLUMN     "delivery_window_id" UUID,
ADD COLUMN     "proposed_window_end_date" DATE,
ADD COLUMN     "proposed_window_end_time" TEXT,
ADD COLUMN     "window_end_date" DATE,
ADD COLUMN     "window_end_time" TEXT;

-- AlterTable
ALTER TABLE "waste_request_delivery_proposals" ADD COLUMN     "replaces_delivery_window_id" UUID;

-- CreateTable
CREATE TABLE "client_delivery_windows" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "external_request_id" UUID NOT NULL,
    "label" TEXT,
    "client_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "status" "DeliveryWindowStatus" NOT NULL DEFAULT 'ACTIVA',
    "closed_at" TIMESTAMP(3),
    "closed_reason" TEXT,
    "closed_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "client_delivery_windows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_delivery_window_wastes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "window_id" UUID NOT NULL,
    "waste_type_id" UUID NOT NULL,
    "declared_quantity" DECIMAL(10,2),
    "measurement_unit_id" TEXT,

    CONSTRAINT "client_delivery_window_wastes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "client_delivery_windows_organization_id_vehicle_id_status_idx" ON "client_delivery_windows"("organization_id", "vehicle_id", "status");

-- CreateIndex
CREATE INDEX "client_delivery_windows_external_request_id_status_idx" ON "client_delivery_windows"("external_request_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "client_delivery_window_wastes_window_id_waste_type_id_key" ON "client_delivery_window_wastes"("window_id", "waste_type_id");

-- CreateIndex
CREATE INDEX "scheduled_services_delivery_window_id_idx" ON "scheduled_services"("delivery_window_id");

-- CreateIndex
CREATE UNIQUE INDEX "waste_request_delivery_proposal_trips_delivery_window_id_key" ON "waste_request_delivery_proposal_trips"("delivery_window_id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_proposals_pending_request_key" ON "waste_request_delivery_proposals"("waste_request_id") WHERE ((status = 'PENDIENTE'::"DeliveryProposalStatus") AND (kind = 'ENTREGA_SOLICITUD'::"DeliveryProposalKind") AND (replaces_scheduled_service_id IS NULL) AND (replaces_delivery_window_id IS NULL));

-- CreateIndex
CREATE UNIQUE INDEX "delivery_proposals_pending_window_key" ON "waste_request_delivery_proposals"("replaces_delivery_window_id") WHERE (status = 'PENDIENTE'::"DeliveryProposalStatus");

-- AddForeignKey
ALTER TABLE "client_delivery_windows" ADD CONSTRAINT "client_delivery_windows_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_delivery_windows" ADD CONSTRAINT "client_delivery_windows_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_delivery_window_wastes" ADD CONSTRAINT "client_delivery_window_wastes_window_id_fkey" FOREIGN KEY ("window_id") REFERENCES "client_delivery_windows"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_delivery_window_wastes" ADD CONSTRAINT "client_delivery_window_wastes_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "tipo_residuo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposals" ADD CONSTRAINT "waste_request_delivery_proposals_replaces_delivery_window__fkey" FOREIGN KEY ("replaces_delivery_window_id") REFERENCES "client_delivery_windows"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposal_trips" ADD CONSTRAINT "waste_request_delivery_proposal_trips_delivery_window_id_fkey" FOREIGN KEY ("delivery_window_id") REFERENCES "client_delivery_windows"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_services" ADD CONSTRAINT "scheduled_services_delivery_window_id_fkey" FOREIGN KEY ("delivery_window_id") REFERENCES "client_delivery_windows"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddCheckConstraint
ALTER TABLE "client_delivery_windows" ADD CONSTRAINT "client_delivery_windows_dates_check" CHECK ("end_date" >= "start_date");
ALTER TABLE "client_delivery_windows" ADD CONSTRAINT "client_delivery_windows_times_check" CHECK ("end_time" > "start_time");
