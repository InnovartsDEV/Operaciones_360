UPDATE "tipo_residuo" t
SET "default_measurement_unit_id" = p."id"
FROM "parameters" p
JOIN "parameter_types" pt ON pt."id" = p."parameter_type_id"
WHERE t."default_measurement_unit_id" IS NULL
  AND p."organization_id" = t."organization_id"
  AND p."code" = 'KG'
  AND p."deleted_at" IS NULL
  AND pt."code" = 'UNIDAD_MEDIDA';
