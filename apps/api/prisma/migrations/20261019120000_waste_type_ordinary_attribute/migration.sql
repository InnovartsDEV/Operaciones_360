UPDATE "parameters" p
SET "description" = CASE
    WHEN NULLIF(btrim(p."description"), '') IS NULL THEN btrim(p."attributes" ->> 'tipo_residuo')
    ELSE p."description" || E'
' || btrim(p."attributes" ->> 'tipo_residuo')
  END
FROM "parameter_types" t
WHERE t."id" = p."parameter_type_id"
  AND t."code" = 'TIPO_RESIDUO'
  AND t."is_system" = true
  AND t."organization_id" IS NULL
  AND NULLIF(btrim(p."attributes" ->> 'tipo_residuo'), '') IS NOT NULL;

UPDATE "parameters" p
SET "attributes" = (p."attributes" - 'tipo_residuo')
  || CASE WHEN p."attributes" ? 'ordinario' THEN '{}'::jsonb ELSE '{"ordinario": false}'::jsonb END
FROM "parameter_types" t
WHERE t."id" = p."parameter_type_id"
  AND t."code" = 'TIPO_RESIDUO'
  AND t."is_system" = true
  AND t."organization_id" IS NULL;

DELETE FROM "parameter_type_attributes" a
USING "parameter_types" t
WHERE t."id" = a."parameter_type_id"
  AND t."code" = 'TIPO_RESIDUO'
  AND t."is_system" = true
  AND t."organization_id" IS NULL
  AND a."name" = 'tipo_residuo';

UPDATE "parameter_type_attributes" a
SET "display_order" = 1
FROM "parameter_types" t
WHERE t."id" = a."parameter_type_id"
  AND t."code" = 'TIPO_RESIDUO'
  AND t."is_system" = true
  AND t."organization_id" IS NULL
  AND a."name" = 'peligroso';

INSERT INTO "parameter_type_attributes" ("parameter_type_id", "name", "label", "type", "required", "display_order")
SELECT t."id", 'ordinario', 'Residuo ordinario', 'BOOLEAN', false, 2
FROM "parameter_types" t
WHERE t."code" = 'TIPO_RESIDUO'
  AND t."is_system" = true
  AND t."organization_id" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "parameter_type_attributes" a
    WHERE a."parameter_type_id" = t."id" AND a."name" = 'ordinario'
  );
