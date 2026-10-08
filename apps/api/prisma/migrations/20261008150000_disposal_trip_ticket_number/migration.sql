-- AlterTable
ALTER TABLE "disposal_trips" ADD COLUMN "ticket_number" INTEGER;

-- CreateTable
CREATE TABLE "disposal_trip_ticket_counters" (
    "organization_id" TEXT NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "disposal_trip_ticket_counters_pkey" PRIMARY KEY ("organization_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "disposal_trips_organization_id_ticket_number_key" ON "disposal_trips"("organization_id", "ticket_number");
