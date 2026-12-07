UPDATE "organization"
SET "metadata" = jsonb_set(
  CASE WHEN "metadata" ~ '^\s*\{' THEN "metadata"::jsonb ELSE '{}'::jsonb END,
  '{ticketHeader}',
  jsonb_build_object(
    'legalName', 'BIOGER S.A.S. E.S.P.',
    'taxId', 'NIT 806.006.669-8',
    'facilityName', 'PARQUE AMBIENTAL BIOGER',
    'address', 'Parque Ambiental BIOGER, Corregimiento de Pasacaballos Zona Rural Dolores Km. 18-720',
    'phone', 'Tel : 314 239 8224'
  )
)::text
WHERE "slug" = 'bioger'
  AND NOT (CASE WHEN "metadata" ~ '^\s*\{' THEN "metadata"::jsonb ELSE '{}'::jsonb END ? 'ticketHeader');
