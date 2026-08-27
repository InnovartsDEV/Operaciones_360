-- AlterTable
ALTER TABLE "scheduled_services" ADD COLUMN     "notification_email" TEXT,
ADD COLUMN     "notification_sent_at" TIMESTAMP(3),
ADD COLUMN     "service_number" TEXT;

-- CreateTable
CREATE TABLE "scheduled_service_counters" (
    "organization_id" TEXT NOT NULL,
    "last_value" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scheduled_service_counters_pkey" PRIMARY KEY ("organization_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "scheduled_services_service_number_key" ON "scheduled_services"("service_number");

