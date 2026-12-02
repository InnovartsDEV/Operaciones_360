ALTER TABLE "configuracion_ejes" RENAME TO "axle_configurations";

ALTER TABLE "axle_configurations" RENAME COLUMN "designacion" TO "designation";
ALTER TABLE "axle_configurations" RENAME COLUMN "numero_ejes" TO "axle_count";
ALTER TABLE "axle_configurations" RENAME COLUMN "peso_maximo_kg" TO "max_weight_kg";
ALTER TABLE "axle_configurations" RENAME COLUMN "tolerancia_positiva_pct" TO "positive_tolerance_pct";

ALTER TABLE "axle_configurations" RENAME CONSTRAINT "configuracion_ejes_pkey" TO "axle_configurations_pkey";
ALTER TABLE "axle_configurations" RENAME CONSTRAINT "configuracion_ejes_vehicle_type_id_fkey" TO "axle_configurations_vehicle_type_id_fkey";
ALTER TABLE "axle_configurations" RENAME CONSTRAINT "configuracion_ejes_organization_id_fkey" TO "axle_configurations_organization_id_fkey";
ALTER INDEX "configuracion_ejes_organization_id_idx" RENAME TO "axle_configurations_organization_id_idx";
ALTER INDEX "configuracion_ejes_vehicle_type_id_idx" RENAME TO "axle_configurations_vehicle_type_id_idx";
ALTER INDEX "configuracion_ejes_vehicle_type_id_designacion_key" RENAME TO "axle_configurations_vehicle_type_id_designation_key";

ALTER TABLE "axle_configurations"
  ALTER COLUMN "created_at" TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "deleted_at" TYPE TIMESTAMPTZ(3) USING "deleted_at" AT TIME ZONE 'UTC';
