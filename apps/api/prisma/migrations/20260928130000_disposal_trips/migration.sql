DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "organization_role" WHERE lower(trim("role")) = 'bascula') THEN
    RAISE EXCEPTION 'Existe un rol personalizado llamado "bascula" que choca con el nuevo rol integrado. Renómbralo antes de aplicar esta migración.';
  END IF;
END $$;

CREATE TYPE "DisposalTripStatus" AS ENUM ('PENDIENTE_INGRESO', 'EN_PLANTA', 'FINALIZADO');

CREATE TABLE "disposal_trips" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "plate" TEXT NOT NULL,
    "driver_id" UUID,
    "disposal_site_id" UUID,
    "service_date" DATE NOT NULL,
    "trip_number" INTEGER NOT NULL,
    "status" "DisposalTripStatus" NOT NULL DEFAULT 'PENDIENTE_INGRESO',
    "entry_scale_id" UUID,
    "entry_weight" DECIMAL(12,2),
    "entry_at" TIMESTAMP(3),
    "entry_by_member_id" TEXT,
    "exit_scale_id" UUID,
    "exit_weight" DECIMAL(12,2),
    "exit_at" TIMESTAMP(3),
    "exit_by_member_id" TEXT,
    "net_weight" DECIMAL(12,2),
    "observations" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "disposal_trips_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "disposal_trip_entries" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "trip_id" UUID NOT NULL,
    "scheduled_service_id" UUID NOT NULL,
    "client_id" TEXT,
    "generator_name" TEXT NOT NULL,
    "generator_document" TEXT,
    "waste_type_id" TEXT NOT NULL,
    "origin_id" TEXT NOT NULL,
    "treatment_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "disposal_trip_entries_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "disposal_trips_organization_id_service_date_idx" ON "disposal_trips"("organization_id", "service_date");

CREATE INDEX "disposal_trips_organization_id_status_idx" ON "disposal_trips"("organization_id", "status");

CREATE INDEX "disposal_trips_vehicle_id_idx" ON "disposal_trips"("vehicle_id");

CREATE INDEX "disposal_trips_driver_id_idx" ON "disposal_trips"("driver_id");

CREATE INDEX "disposal_trips_disposal_site_id_idx" ON "disposal_trips"("disposal_site_id");

CREATE UNIQUE INDEX "disposal_trips_open_vehicle_key" ON "disposal_trips"("organization_id", "vehicle_id") WHERE (status IN ('PENDIENTE_INGRESO', 'EN_PLANTA'));

CREATE UNIQUE INDEX "disposal_trips_organization_id_vehicle_id_service_date_trip_key" ON "disposal_trips"("organization_id", "vehicle_id", "service_date", "trip_number");

CREATE INDEX "disposal_trip_entries_trip_id_idx" ON "disposal_trip_entries"("trip_id");

CREATE INDEX "disposal_trip_entries_organization_id_idx" ON "disposal_trip_entries"("organization_id");

CREATE UNIQUE INDEX "disposal_trip_entries_scheduled_service_id_waste_type_id_key" ON "disposal_trip_entries"("scheduled_service_id", "waste_type_id");

ALTER TABLE "disposal_trips" ADD CONSTRAINT "disposal_trips_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "disposal_trips" ADD CONSTRAINT "disposal_trips_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "disposal_trips" ADD CONSTRAINT "disposal_trips_disposal_site_id_fkey" FOREIGN KEY ("disposal_site_id") REFERENCES "disposal_sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "disposal_trips" ADD CONSTRAINT "disposal_trips_entry_scale_id_fkey" FOREIGN KEY ("entry_scale_id") REFERENCES "scales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "disposal_trips" ADD CONSTRAINT "disposal_trips_exit_scale_id_fkey" FOREIGN KEY ("exit_scale_id") REFERENCES "scales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "disposal_trip_entries" ADD CONSTRAINT "disposal_trip_entries_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "disposal_trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "disposal_trip_entries" ADD CONSTRAINT "disposal_trip_entries_scheduled_service_id_fkey" FOREIGN KEY ("scheduled_service_id") REFERENCES "scheduled_services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

UPDATE "role_permission_overrides"
SET "permission" = (
  jsonb_build_object(
    'member', '[]'::jsonb,
    'parameter', '[]'::jsonb,
    'parameterType', '[]'::jsonb,
    'area', '[]'::jsonb,
    'auditLog', '[]'::jsonb,
    'role', '[]'::jsonb,
    'zone', '[]'::jsonb,
    'disposalSite', '[]'::jsonb,
    'scale', '[]'::jsonb,
    'client', '[]'::jsonb,
    'siesa', '[]'::jsonb,
    'wasteRequest', '[]'::jsonb,
    'tariff', '[]'::jsonb,
    'treatment', '[]'::jsonb,
    'vehicle', '[]'::jsonb,
    'driver', '[]'::jsonb,
    'transportationCompany', '[]'::jsonb,
    'vehicleAssignment', '[]'::jsonb,
    'fixedRoute', '[]'::jsonb,
    'scheduledService', '[]'::jsonb,
    'form', '[]'::jsonb,
    'formSubmission', '[]'::jsonb,
    'reports', '[]'::jsonb,
    'notification', '[]'::jsonb
  ) || "permission"::jsonb
)::text;
