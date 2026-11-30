-- Modelo estandar, D3 (F3.2 y F3.5): los documentos con vencimiento dejan el JSON
-- vehicles.documents y pasan a resource_documents, una fila por documento. Cada documento es
-- de un vehiculo, un conductor o una transportadora, exactamente uno (CHECK). Hoy solo hay
-- documentos de vehiculos; la tabla queda lista para los de conductores y transportadoras.

CREATE TYPE "ResourceDocumentUploader" AS ENUM ('STAFF', 'DRIVER');

CREATE TABLE "resource_documents" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "vehicle_id" UUID,
    "driver_id" UUID,
    "carrier_id" UUID,
    "type" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "expires_at" DATE,
    "uploaded_at" TIMESTAMPTZ(3),
    "uploaded_by" "ResourceDocumentUploader" NOT NULL DEFAULT 'STAFF',
    "uploaded_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "resource_documents_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "resource_documents_owner_check" CHECK (num_nonnulls("vehicle_id", "driver_id", "carrier_id") = 1)
);

CREATE INDEX "resource_documents_organization_id_idx" ON "resource_documents"("organization_id");
CREATE UNIQUE INDEX "resource_documents_vehicle_id_type_key" ON "resource_documents"("vehicle_id", "type");
CREATE UNIQUE INDEX "resource_documents_driver_id_type_key" ON "resource_documents"("driver_id", "type");
CREATE UNIQUE INDEX "resource_documents_carrier_id_type_key" ON "resource_documents"("carrier_id", "type");

ALTER TABLE "resource_documents" ADD CONSTRAINT "resource_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "resource_documents" ADD CONSTRAINT "resource_documents_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "resource_documents" ADD CONSTRAINT "resource_documents_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "resource_documents" ADD CONSTRAINT "resource_documents_carrier_id_fkey" FOREIGN KEY ("carrier_id") REFERENCES "carriers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "resource_documents" ADD CONSTRAINT "resource_documents_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Solo se copian las entradas que el codigo de hoy reconoce (tipo conocido, archivo y fecha
-- AAAA-MM-DD); si hubiera otras, la migracion se detiene antes de perderlas.
DO $$
DECLARE
  total integer;
  validas integer;
BEGIN
  SELECT count(*) INTO total FROM "vehicles" v, jsonb_each(CASE WHEN jsonb_typeof(v."documents") = 'object' THEN v."documents" ELSE '{}'::jsonb END) d;
  SELECT count(*) INTO validas FROM "vehicles" v, jsonb_each(CASE WHEN jsonb_typeof(v."documents") = 'object' THEN v."documents" ELSE '{}'::jsonb END) d
   WHERE d.key IN ('SOAT', 'TECNOMECANICA', 'POLIZA_AMBIENTAL')
     AND jsonb_typeof(d.value) = 'object'
     AND jsonb_typeof(d.value->'storagePath') = 'string'
     AND (d.value->>'expiresAt') ~ '^\d{4}-\d{2}-\d{2}$';
  IF total <> validas THEN
    RAISE EXCEPTION 'vehicles.documents: % entradas, % reconocibles', total, validas;
  END IF;
END $$;

INSERT INTO "resource_documents" (
  "organization_id", "vehicle_id", "type", "storage_path", "file_name", "mime_type",
  "expires_at", "uploaded_at", "uploaded_by", "uploaded_by_user_id", "created_at", "updated_at"
)
SELECT
  v."organization_id",
  v."id",
  d.key,
  d.value->>'storagePath',
  CASE WHEN jsonb_typeof(d.value->'fileName') = 'string' THEN d.value->>'fileName' ELSE d.value->>'storagePath' END,
  CASE WHEN jsonb_typeof(d.value->'mimeType') = 'string' THEN d.value->>'mimeType' ELSE 'application/octet-stream' END,
  (d.value->>'expiresAt')::date,
  CASE WHEN jsonb_typeof(d.value->'uploadedAt') = 'string' THEN nullif(d.value->>'uploadedAt', '')::timestamptz END,
  CASE WHEN d.value->>'uploadedBy' = 'DRIVER' THEN 'DRIVER' ELSE 'STAFF' END::"ResourceDocumentUploader",
  (SELECT u."id" FROM "users" u WHERE u."id"::text = d.value->>'uploadedByUserId'),
  coalesce(CASE WHEN jsonb_typeof(d.value->'uploadedAt') = 'string' THEN nullif(d.value->>'uploadedAt', '')::timestamptz END, v."updated_at"),
  CURRENT_TIMESTAMP
FROM "vehicles" v, jsonb_each(CASE WHEN jsonb_typeof(v."documents") = 'object' THEN v."documents" ELSE '{}'::jsonb END) d;

DO $$
DECLARE
  distintos integer;
BEGIN
  SELECT count(*) INTO distintos FROM (
    SELECT v."id", d.key, d.value->>'storagePath' sp, d.value->>'expiresAt' ex, coalesce(d.value->>'uploadedAt', '') up
      FROM "vehicles" v, jsonb_each(CASE WHEN jsonb_typeof(v."documents") = 'object' THEN v."documents" ELSE '{}'::jsonb END) d
    EXCEPT
    SELECT r."vehicle_id", r."type", r."storage_path", to_char(r."expires_at", 'YYYY-MM-DD'),
           coalesce(to_char(r."uploaded_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), '')
      FROM "resource_documents" r
  ) x;
  IF distintos <> 0 THEN
    RAISE EXCEPTION 'resource_documents no cuadra con vehicles.documents: % diferencias', distintos;
  END IF;
END $$;

ALTER TABLE "vehicles" DROP COLUMN "documents";
