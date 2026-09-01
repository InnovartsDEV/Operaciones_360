-- CreateEnum
CREATE TYPE "ScheduledServiceExecutionResult" AS ENUM ('EJECUTADO', 'PARCIAL', 'NO_EJECUTADO');

-- CreateTable
CREATE TABLE "scheduled_service_results" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "scheduled_service_id" TEXT NOT NULL,
    "execution_result" "ScheduledServiceExecutionResult" NOT NULL,
    "services_attended_count" INTEGER NOT NULL DEFAULT 0,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by_member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scheduled_service_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scheduled_service_discharges" (
    "id" TEXT NOT NULL,
    "scheduled_service_result_id" TEXT NOT NULL,
    "waste_type_id" TEXT NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheduled_service_discharges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_service_results_scheduled_service_id_key" ON "scheduled_service_results"("scheduled_service_id");

-- CreateIndex
CREATE INDEX "scheduled_service_results_organization_id_idx" ON "scheduled_service_results"("organization_id");

-- CreateIndex
CREATE INDEX "scheduled_service_discharges_scheduled_service_result_id_idx" ON "scheduled_service_discharges"("scheduled_service_result_id");

-- AddForeignKey
ALTER TABLE "scheduled_service_results" ADD CONSTRAINT "scheduled_service_results_scheduled_service_id_fkey" FOREIGN KEY ("scheduled_service_id") REFERENCES "scheduled_services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_service_discharges" ADD CONSTRAINT "scheduled_service_discharges_scheduled_service_result_id_fkey" FOREIGN KEY ("scheduled_service_result_id") REFERENCES "scheduled_service_results"("id") ON DELETE CASCADE ON UPDATE CASCADE;
