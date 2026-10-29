ALTER TABLE "route_exclusions" ADD COLUMN "rescheduled_service_id" UUID;

CREATE INDEX "route_exclusions_rescheduled_service_id_idx" ON "route_exclusions"("rescheduled_service_id");

ALTER TABLE "route_exclusions" ADD CONSTRAINT "route_exclusions_rescheduled_service_id_fkey" FOREIGN KEY ("rescheduled_service_id") REFERENCES "scheduled_services"("id") ON DELETE SET NULL ON UPDATE CASCADE;
