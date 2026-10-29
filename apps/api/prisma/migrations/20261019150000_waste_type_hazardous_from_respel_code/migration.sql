UPDATE "parameters" p
SET "attributes" = p."attributes" || '{"peligroso": true}'::jsonb
FROM "parameter_types" t
WHERE t."id" = p."parameter_type_id"
  AND t."code" = 'TIPO_RESIDUO'
  AND t."is_system" = true
  AND t."organization_id" IS NULL
  AND NULLIF(btrim(p."attributes" ->> 'codigo_respel'), '') IS NOT NULL
  AND COALESCE(p."attributes" ->> 'peligroso', 'false') <> 'true';
