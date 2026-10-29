-- CreateEnum
CREATE TYPE "DeliveryProposalKind" AS ENUM ('ENTREGA_SOLICITUD', 'ENTREGA_ADICIONAL', 'ENTREGA_RECURRENTE');

-- CreateEnum
CREATE TYPE "DeliveryProposalStatus" AS ENUM ('PENDIENTE', 'APROBADA', 'RECHAZADA', 'CANCELADA');

-- CreateTable
CREATE TABLE "waste_request_delivery_proposals" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "folio" TEXT NOT NULL,
    "waste_request_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "kind" "DeliveryProposalKind" NOT NULL,
    "status" "DeliveryProposalStatus" NOT NULL DEFAULT 'PENDIENTE',
    "recurring_weekdays" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recurring_from" DATE,
    "recurring_to" DATE,
    "replaces_scheduled_service_id" UUID,
    "replaces_fixed_route_id" UUID,
    "created_fixed_route_id" UUID,
    "observations" TEXT,
    "proposed_by_user_id" TEXT NOT NULL,
    "proposed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_by_member_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "review_adjusted" BOOLEAN NOT NULL DEFAULT false,
    "rejection_reason" TEXT,
    "cancelled_at" TIMESTAMP(3),
    "cancel_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "waste_request_delivery_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_proposal_counters" (
    "organization_id" TEXT NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_proposal_counters_pkey" PRIMARY KEY ("organization_id")
);

-- CreateTable
CREATE TABLE "waste_request_delivery_proposal_trips" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "proposal_id" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 1,
    "vehicle_id" UUID NOT NULL,
    "driver_id" UUID,
    "service_date" DATE,
    "service_time" TEXT,
    "proposed_vehicle_id" UUID NOT NULL,
    "proposed_driver_id" UUID,
    "proposed_date" DATE,
    "proposed_time" TEXT,
    "scheduled_service_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "waste_request_delivery_proposal_trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "waste_request_delivery_proposal_trip_wastes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "trip_id" UUID NOT NULL,
    "waste_type_id" UUID NOT NULL,
    "declared_quantity" DECIMAL(10,2),
    "measurement_unit_id" TEXT,

    CONSTRAINT "waste_request_delivery_proposal_trip_wastes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "waste_request_delivery_proposals_created_fixed_route_id_key" ON "waste_request_delivery_proposals"("created_fixed_route_id");

-- CreateIndex
CREATE INDEX "waste_request_delivery_proposals_organization_id_status_pro_idx" ON "waste_request_delivery_proposals"("organization_id", "status", "proposed_at");

-- CreateIndex
CREATE INDEX "waste_request_delivery_proposals_waste_request_id_status_idx" ON "waste_request_delivery_proposals"("waste_request_id", "status");

-- CreateIndex
CREATE INDEX "waste_request_delivery_proposals_client_id_status_idx" ON "waste_request_delivery_proposals"("client_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "waste_request_delivery_proposals_organization_id_folio_key" ON "waste_request_delivery_proposals"("organization_id", "folio");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_proposals_pending_request_key" ON "waste_request_delivery_proposals"("waste_request_id") WHERE ((status = 'PENDIENTE'::"DeliveryProposalStatus") AND (kind = 'ENTREGA_SOLICITUD'::"DeliveryProposalKind") AND (replaces_scheduled_service_id IS NULL));

-- CreateIndex
CREATE UNIQUE INDEX "delivery_proposals_pending_service_key" ON "waste_request_delivery_proposals"("replaces_scheduled_service_id") WHERE (status = 'PENDIENTE'::"DeliveryProposalStatus");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_proposals_pending_route_key" ON "waste_request_delivery_proposals"("replaces_fixed_route_id") WHERE (status = 'PENDIENTE'::"DeliveryProposalStatus");

-- CreateIndex
CREATE UNIQUE INDEX "waste_request_delivery_proposal_trips_scheduled_service_id_key" ON "waste_request_delivery_proposal_trips"("scheduled_service_id");

-- CreateIndex
CREATE INDEX "waste_request_delivery_proposal_trips_vehicle_id_idx" ON "waste_request_delivery_proposal_trips"("vehicle_id");

-- CreateIndex
CREATE INDEX "waste_request_delivery_proposal_trips_driver_id_idx" ON "waste_request_delivery_proposal_trips"("driver_id");

-- CreateIndex
CREATE UNIQUE INDEX "waste_request_delivery_proposal_trips_proposal_id_position_key" ON "waste_request_delivery_proposal_trips"("proposal_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "waste_request_delivery_proposal_trip_wastes_trip_id_waste_t_key" ON "waste_request_delivery_proposal_trip_wastes"("trip_id", "waste_type_id");

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposals" ADD CONSTRAINT "waste_request_delivery_proposals_waste_request_id_fkey" FOREIGN KEY ("waste_request_id") REFERENCES "waste_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposals" ADD CONSTRAINT "waste_request_delivery_proposals_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposals" ADD CONSTRAINT "waste_request_delivery_proposals_replaces_scheduled_servic_fkey" FOREIGN KEY ("replaces_scheduled_service_id") REFERENCES "scheduled_services"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposals" ADD CONSTRAINT "waste_request_delivery_proposals_replaces_fixed_route_id_fkey" FOREIGN KEY ("replaces_fixed_route_id") REFERENCES "fixed_routes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposals" ADD CONSTRAINT "waste_request_delivery_proposals_created_fixed_route_id_fkey" FOREIGN KEY ("created_fixed_route_id") REFERENCES "fixed_routes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposal_trips" ADD CONSTRAINT "waste_request_delivery_proposal_trips_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "waste_request_delivery_proposals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposal_trips" ADD CONSTRAINT "waste_request_delivery_proposal_trips_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposal_trips" ADD CONSTRAINT "waste_request_delivery_proposal_trips_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposal_trips" ADD CONSTRAINT "waste_request_delivery_proposal_trips_scheduled_service_id_fkey" FOREIGN KEY ("scheduled_service_id") REFERENCES "scheduled_services"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposal_trip_wastes" ADD CONSTRAINT "waste_request_delivery_proposal_trip_wastes_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "waste_request_delivery_proposal_trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_delivery_proposal_trip_wastes" ADD CONSTRAINT "waste_request_delivery_proposal_trip_wastes_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "tipo_residuo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: entregas de clientes nuevos que esperaban la revalidación para programarse solas
CREATE TEMP TABLE "_pending_delivery_backfill" AS
SELECT
  wr."id" AS "waste_request_id",
  wr."organization_id",
  wr."client_id",
  wr."delivery_principal_vehicle_id" AS "vehicle_id",
  wr."delivery_driver_id" AS "driver_id",
  wr."delivery_date" AS "service_date",
  wr."delivery_time" AS "service_time",
  COALESCE(
    (SELECT cpa."user_id"::text FROM "client_portal_accounts" cpa
      WHERE cpa."client_id" = wr."client_id"
      ORDER BY cpa."invited_at" ASC LIMIT 1),
    'system'
  ) AS "user_id",
  COALESCE(
    (SELECT c."last_number" FROM "delivery_proposal_counters" c
      WHERE c."organization_id" = wr."organization_id"),
    0
  ) + ROW_NUMBER() OVER (PARTITION BY wr."organization_id" ORDER BY wr."created_at", wr."id") AS "seq",
  uuidv7() AS "proposal_id",
  uuidv7() AS "trip_id"
FROM "waste_requests" wr
WHERE wr."status" = 'BLOQUEADA'
  AND wr."deleted_at" IS NULL
  AND wr."requires_transport" = false
  AND wr."delivery_principal_vehicle_id" IS NOT NULL
  AND wr."delivery_driver_id" IS NOT NULL
  AND wr."delivery_date" IS NOT NULL
  AND wr."delivery_time" IS NOT NULL;

INSERT INTO "waste_request_delivery_proposals" (
  "id", "organization_id", "folio", "waste_request_id", "client_id", "kind", "status",
  "proposed_by_user_id", "proposed_at", "created_at", "updated_at"
)
SELECT
  b."proposal_id", b."organization_id", 'PRG-' || LPAD(b."seq"::text, 6, '0'), b."waste_request_id", b."client_id",
  'ENTREGA_SOLICITUD', 'PENDIENTE', b."user_id", NOW(), NOW(), NOW()
FROM "_pending_delivery_backfill" b;

INSERT INTO "waste_request_delivery_proposal_trips" (
  "id", "proposal_id", "position", "vehicle_id", "driver_id", "service_date", "service_time",
  "proposed_vehicle_id", "proposed_driver_id", "proposed_date", "proposed_time", "created_at", "updated_at"
)
SELECT
  b."trip_id", b."proposal_id", 1, b."vehicle_id", b."driver_id", b."service_date", b."service_time",
  b."vehicle_id", b."driver_id", b."service_date", b."service_time", NOW(), NOW()
FROM "_pending_delivery_backfill" b;

INSERT INTO "waste_request_delivery_proposal_trip_wastes" ("id", "trip_id", "waste_type_id")
SELECT uuidv7(), d."trip_id", d."waste_type_id"
FROM (
  SELECT DISTINCT b."trip_id", i."waste_type_id"
  FROM "_pending_delivery_backfill" b
  JOIN "waste_request_items" i ON i."waste_request_id" = b."waste_request_id"
) d;

INSERT INTO "delivery_proposal_counters" ("organization_id", "last_number", "updated_at")
SELECT b."organization_id", MAX(b."seq"), NOW()
FROM "_pending_delivery_backfill" b
GROUP BY b."organization_id"
ON CONFLICT ("organization_id") DO UPDATE
SET "last_number" = GREATEST("delivery_proposal_counters"."last_number", EXCLUDED."last_number"),
    "updated_at" = NOW();

DROP TABLE "_pending_delivery_backfill";

-- AlterTable
ALTER TABLE "waste_requests" DROP COLUMN "delivery_driver_id",
DROP COLUMN "delivery_time";
