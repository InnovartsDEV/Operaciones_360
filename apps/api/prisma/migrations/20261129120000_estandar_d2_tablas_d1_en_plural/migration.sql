-- Modelo estandar, D2 (F2.0): las tablas creadas en D1 pasan a plural (decision E1)
-- y sus instantes a timestamptz (decision E3). Solo renombra: mismas filas y mismos ids.

ALTER TABLE "organization_module" RENAME TO "organization_modules";
ALTER TABLE "organization_modules" RENAME CONSTRAINT "organization_module_pkey" TO "organization_modules_pkey";
ALTER TABLE "organization_modules" RENAME CONSTRAINT "organization_module_organization_id_fkey" TO "organization_modules_organization_id_fkey";
ALTER INDEX "organization_module_organization_id_module_key" RENAME TO "organization_modules_organization_id_module_key";

ALTER TABLE "organization_integration" RENAME TO "organization_integrations";
ALTER TABLE "organization_integrations" RENAME CONSTRAINT "organization_integration_pkey" TO "organization_integrations_pkey";
ALTER TABLE "organization_integrations" RENAME CONSTRAINT "organization_integration_organization_id_fkey" TO "organization_integrations_organization_id_fkey";
ALTER INDEX "organization_integration_organization_id_provider_key" RENAME TO "organization_integrations_organization_id_provider_key";

ALTER TABLE "sequence_counter" RENAME TO "sequence_counters";
ALTER TABLE "sequence_counters" RENAME CONSTRAINT "sequence_counter_pkey" TO "sequence_counters_pkey";
ALTER TABLE "sequence_counters" RENAME CONSTRAINT "sequence_counter_organization_id_fkey" TO "sequence_counters_organization_id_fkey";
ALTER INDEX "sequence_counter_organization_id_scope_scope_key_key" RENAME TO "sequence_counters_organization_id_scope_scope_key_key";

-- Los valores guardados estan en UTC: se interpretan como UTC al cambiar de tipo.
ALTER TABLE "organization_modules"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "organization_integrations"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "last_sync_success_at" SET DATA TYPE TIMESTAMPTZ(3) USING "last_sync_success_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "last_sync_error_at" SET DATA TYPE TIMESTAMPTZ(3) USING "last_sync_error_at" AT TIME ZONE 'UTC';

ALTER TABLE "sequence_counters"
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';
