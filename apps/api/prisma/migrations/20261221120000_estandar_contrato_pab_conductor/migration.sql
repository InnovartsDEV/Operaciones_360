ALTER TABLE "order_contract_vehicles"
  ADD COLUMN "nombres" VARCHAR(120),
  ADD COLUMN "apellidos" VARCHAR(120),
  ADD COLUMN "identificacion" VARCHAR(30),
  ALTER COLUMN "driver" DROP NOT NULL;

WITH source AS (
  SELECT v."id",
         v."driver_document",
         array_remove(
           regexp_split_to_array(btrim(COALESCE(v."driver", '')), '\s+'),
           ''
         ) AS parts
  FROM "order_contract_vehicles" v
  JOIN "orders" o ON o."id" = v."order_id"
  JOIN "organization" org ON org."id" = o."organization_id"
  WHERE org."slug" = 'bioger'
)
UPDATE "order_contract_vehicles" v
SET "nombres" = CASE
      WHEN COALESCE(array_length(s.parts, 1), 0) = 0 THEN ''
      WHEN array_length(s.parts, 1) <= 3 THEN s.parts[1]
      ELSE array_to_string(s.parts[1:array_length(s.parts, 1) - 2], ' ')
    END,
    "apellidos" = CASE
      WHEN COALESCE(array_length(s.parts, 1), 0) <= 1 THEN ''
      WHEN array_length(s.parts, 1) = 2 THEN s.parts[2]
      ELSE array_to_string(
        s.parts[array_length(s.parts, 1) - 1:array_length(s.parts, 1)],
        ' '
      )
    END,
    "identificacion" = COALESCE(s."driver_document", '')
FROM source s
WHERE v."id" = s."id";

UPDATE "order_contract_vehicles" v
SET "vehicle_type" = NULL,
    "driver" = NULL,
    "driver_document" = NULL,
    "arl" = NULL
FROM "orders" o
JOIN "organization" org ON org."id" = o."organization_id"
WHERE v."order_id" = o."id"
  AND org."slug" = 'bioger';

UPDATE "organization_integrations"
SET "config" = jsonb_set(
  ("config" #- '{templates,CONTRACT_FULL_CYCLE}') #- '{templates,CONTRACT_DISPOSAL}',
  '{templates,CONTRACT}',
  COALESCE(
    ("config"->'templates')->'CONTRACT',
    ("config"->'templates')->'CONTRACT_FULL_CYCLE',
    ("config"->'templates')->'CONTRACT_DISPOSAL',
    'null'::jsonb
  ),
  true
)
WHERE "provider" = 'TEMPLATE_ENGINE'
  AND "organization_id" IN (
    SELECT "id" FROM "organization" WHERE "slug" = 'bioger'
  )
  AND jsonb_typeof("config"->'templates') = 'object'
  AND (
    ("config"->'templates') ? 'CONTRACT_FULL_CYCLE'
    OR ("config"->'templates') ? 'CONTRACT_DISPOSAL'
  );
