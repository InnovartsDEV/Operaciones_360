UPDATE "waste_requests" AS wr
SET "status" = 'PENDIENTE_CREACION_SIESA',
    "updated_at" = NOW()
FROM "clients" AS c
WHERE wr."client_id" = c."id"
  AND wr."status" = 'BLOQUEADA'
  AND wr."quote_responded_at" IS NOT NULL
  AND wr."deleted_at" IS NULL
  AND c."siesa_verified" = false;
