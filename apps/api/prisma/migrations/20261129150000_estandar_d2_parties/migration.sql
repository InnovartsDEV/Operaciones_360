-- Modelo estandar, D2 (F2.3): generadores pasa a parties, las personas o empresas que
-- rodean a un cliente (generador, remitente, destinatario, contacto). Los generadores de hoy
-- quedan con role = GENERATOR. cliente_generador pasa a client_parties (un generador puede
-- ser de varios clientes). Se conservan los ids; las llaves foraneas de las demas tablas
-- siguen apuntando a la misma tabla.

CREATE TYPE "PartyRole" AS ENUM ('GENERATOR', 'SHIPPER', 'CONSIGNEE', 'CONTACT');

ALTER TABLE "generadores" RENAME TO "parties";
ALTER TABLE "parties" RENAME CONSTRAINT "generadores_pkey" TO "parties_pkey";
ALTER TABLE "parties" RENAME CONSTRAINT "generadores_organization_id_fkey" TO "parties_organization_id_fkey";
ALTER TABLE "parties" RENAME CONSTRAINT "generadores_document_type_id_fkey" TO "parties_document_type_id_fkey";
ALTER INDEX "generadores_organization_id_idx" RENAME TO "parties_organization_id_idx";

ALTER TABLE "parties" ADD COLUMN "role" "PartyRole" NOT NULL DEFAULT 'GENERATOR';

-- El documento es unico por empresa y por papel: la misma empresa puede ser generador y destinatario.
DROP INDEX "generadores_organization_id_document_type_id_document_numbe_key";
CREATE UNIQUE INDEX "parties_organization_id_role_document_key"
  ON "parties"("organization_id", "role", "document_type_id", "document_number");

ALTER TABLE "parties"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMPTZ(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "cliente_generador" RENAME TO "client_parties";
ALTER TABLE "client_parties" RENAME COLUMN "generador_id" TO "party_id";
ALTER TABLE "client_parties" RENAME CONSTRAINT "cliente_generador_pkey" TO "client_parties_pkey";
ALTER TABLE "client_parties" RENAME CONSTRAINT "cliente_generador_client_id_fkey" TO "client_parties_client_id_fkey";
ALTER TABLE "client_parties" RENAME CONSTRAINT "cliente_generador_generador_id_fkey" TO "client_parties_party_id_fkey";
ALTER INDEX "cliente_generador_client_id_generador_id_key" RENAME TO "client_parties_client_id_party_id_key";
ALTER INDEX "cliente_generador_generador_id_idx" RENAME TO "client_parties_party_id_idx";

ALTER TABLE "client_parties"
  ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMPTZ(3) USING "created_at" AT TIME ZONE 'UTC';
