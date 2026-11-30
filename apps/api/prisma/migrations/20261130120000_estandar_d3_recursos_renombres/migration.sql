-- Modelo estandar, D3 (F3.1): recursos con nombres del nucleo. transportation_companies pasa a
-- carriers (con is_own_fleet), sus telefonos y correos a carrier_phones y carrier_emails,
-- driver_crew_members a crew_members y vehicle_assigned a vehicle_assignments. drivers,
-- vehicles, vehicle_technical_sheets y scales conservan el nombre. Se conservan los ids y los
-- instantes pasan a timestamptz (E3).

ALTER TABLE "transportation_companies" RENAME TO "carriers";
ALTER TABLE "carriers" RENAME CONSTRAINT "transportation_companies_pkey" TO "carriers_pkey";
ALTER TABLE "carriers" RENAME CONSTRAINT "transportation_companies_organization_id_fkey" TO "carriers_organization_id_fkey";
ALTER INDEX "transportation_companies_org_id_type_doc_number_doc_key" RENAME TO "carriers_organization_id_document_key";
ALTER INDEX "transportation_companies_organization_id_idx" RENAME TO "carriers_organization_id_idx";
ALTER TABLE "carriers" ADD COLUMN "is_own_fleet" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "carriers"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(3) USING "deleted_at" AT TIME ZONE 'UTC';

ALTER TABLE "transportation_company_phones" RENAME TO "carrier_phones";
ALTER TABLE "carrier_phones" RENAME COLUMN "transportation_company_id" TO "carrier_id";
ALTER TABLE "carrier_phones" RENAME CONSTRAINT "transportation_company_phones_pkey" TO "carrier_phones_pkey";
ALTER TABLE "carrier_phones" RENAME CONSTRAINT "transportation_company_phones_transportation_company_id_fkey" TO "carrier_phones_carrier_id_fkey";
ALTER INDEX "transportation_company_phones_transportation_company_id_idx" RENAME TO "carrier_phones_carrier_id_idx";

ALTER TABLE "transportation_company_emails" RENAME TO "carrier_emails";
ALTER TABLE "carrier_emails" RENAME COLUMN "transportation_company_id" TO "carrier_id";
ALTER TABLE "carrier_emails" RENAME CONSTRAINT "transportation_company_emails_pkey" TO "carrier_emails_pkey";
ALTER TABLE "carrier_emails" RENAME CONSTRAINT "transportation_company_emails_transportation_company_id_fkey" TO "carrier_emails_carrier_id_fkey";
ALTER INDEX "transportation_company_emails_transportation_company_id_idx" RENAME TO "carrier_emails_carrier_id_idx";

ALTER TABLE "driver_crew_members" RENAME TO "crew_members";
ALTER TABLE "crew_members" RENAME CONSTRAINT "driver_crew_members_pkey" TO "crew_members_pkey";
ALTER TABLE "crew_members" RENAME CONSTRAINT "driver_crew_members_driver_id_fkey" TO "crew_members_driver_id_fkey";
ALTER TABLE "crew_members" RENAME CONSTRAINT "driver_crew_members_organization_id_fkey" TO "crew_members_organization_id_fkey";
ALTER INDEX "driver_crew_members_driver_id_idx" RENAME TO "crew_members_driver_id_idx";
ALTER INDEX "driver_crew_members_organization_id_document_number_key" RENAME TO "crew_members_organization_id_document_number_key";
ALTER INDEX "driver_crew_members_organization_id_idx" RENAME TO "crew_members_organization_id_idx";
ALTER TABLE "crew_members"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "vehicle_assigned" RENAME TO "vehicle_assignments";
ALTER TABLE "vehicle_assignments" RENAME CONSTRAINT "vehicle_assigned_pkey" TO "vehicle_assignments_pkey";
ALTER TABLE "vehicle_assignments" RENAME CONSTRAINT "vehicle_assigned_driver_id_fkey" TO "vehicle_assignments_driver_id_fkey";
ALTER TABLE "vehicle_assignments" RENAME CONSTRAINT "vehicle_assigned_vehicle_id_fkey" TO "vehicle_assignments_vehicle_id_fkey";
ALTER TABLE "vehicle_assignments" RENAME CONSTRAINT "vehicle_assigned_organization_id_fkey" TO "vehicle_assignments_organization_id_fkey";
ALTER INDEX "vehicle_assigned_driver_id_idx" RENAME TO "vehicle_assignments_driver_id_idx";
ALTER INDEX "vehicle_assigned_driver_id_vehicle_id_key" RENAME TO "vehicle_assignments_driver_id_vehicle_id_key";
ALTER INDEX "vehicle_assigned_organization_id_idx" RENAME TO "vehicle_assignments_organization_id_idx";
ALTER INDEX "vehicle_assigned_vehicle_id_idx" RENAME TO "vehicle_assignments_vehicle_id_idx";
ALTER TABLE "vehicle_assignments"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(3) USING "deleted_at" AT TIME ZONE 'UTC';

ALTER TABLE "drivers"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(3) USING "deleted_at" AT TIME ZONE 'UTC';

ALTER TABLE "vehicles"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(3) USING "deleted_at" AT TIME ZONE 'UTC';

ALTER TABLE "vehicle_technical_sheets"
  ALTER COLUMN "card_uploaded_at" SET DATA TYPE TIMESTAMPTZ(3) USING "card_uploaded_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "scales"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(3) USING "deleted_at" AT TIME ZONE 'UTC';
