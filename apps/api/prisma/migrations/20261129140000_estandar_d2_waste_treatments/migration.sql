-- Modelo estandar, D2 (F2.7): tratamientos y sus reglas son de la extension de residuos.
-- tratamientos -> waste_treatments; tratamiento_tipo_residuo -> waste_treatment_rules
-- (residuo + tratamiento + celda), con sus columnas en ingles (M4). Solo renombra.

ALTER TABLE "tratamientos" RENAME TO "waste_treatments";
ALTER TABLE "waste_treatments" RENAME CONSTRAINT "tratamientos_pkey" TO "waste_treatments_pkey";
ALTER TABLE "waste_treatments" RENAME CONSTRAINT "tratamientos_organization_id_fkey" TO "waste_treatments_organization_id_fkey";
ALTER INDEX "tratamientos_organization_id_code_key" RENAME TO "waste_treatments_organization_id_code_key";
ALTER INDEX "tratamientos_organization_id_idx" RENAME TO "waste_treatments_organization_id_idx";

ALTER TABLE "waste_treatments"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "deleted_at" SET DATA TYPE TIMESTAMPTZ(3) USING "deleted_at" AT TIME ZONE 'UTC';

ALTER TABLE "tratamiento_tipo_residuo" RENAME TO "waste_treatment_rules";
ALTER TABLE "waste_treatment_rules" RENAME COLUMN "tratamiento_id" TO "treatment_id";
ALTER TABLE "waste_treatment_rules" RENAME COLUMN "waste_type_id" TO "item_type_id";
ALTER TABLE "waste_treatment_rules" RENAME CONSTRAINT "tratamiento_tipo_residuo_pkey" TO "waste_treatment_rules_pkey";
ALTER TABLE "waste_treatment_rules" RENAME CONSTRAINT "tratamiento_tipo_residuo_tratamiento_id_fkey" TO "waste_treatment_rules_treatment_id_fkey";
ALTER TABLE "waste_treatment_rules" RENAME CONSTRAINT "tratamiento_tipo_residuo_waste_type_id_fkey" TO "waste_treatment_rules_item_type_id_fkey";
ALTER TABLE "waste_treatment_rules" RENAME CONSTRAINT "tratamiento_tipo_residuo_disposal_site_id_fkey" TO "waste_treatment_rules_disposal_site_id_fkey";
ALTER INDEX "tratamiento_tipo_residuo_tratamiento_id_waste_type_id_key" RENAME TO "waste_treatment_rules_treatment_id_item_type_id_key";
ALTER INDEX "tratamiento_tipo_residuo_waste_type_id_idx" RENAME TO "waste_treatment_rules_item_type_id_idx";
ALTER INDEX "tratamiento_tipo_residuo_disposal_site_id_idx" RENAME TO "waste_treatment_rules_disposal_site_id_idx";
