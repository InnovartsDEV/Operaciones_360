-- Modelo estandar, D6.4: historial de tarifas de cliente en ingles y sobre las tablas unicas.
-- cliente_tarifa_generacion -> client_tariff_generations y cliente_tarifa_version -> client_tariff_versions, con los
-- mismos ids. En el historial, tarifa_residuo_id / tarifa_vehiculo_id se juntan en tariff_id y
-- cliente_tarifa_residuo_id / cliente_tarifa_vehiculo_id en client_tariff_id; tipo se borra porque lo dice la basis de
-- la tarifa. Con una sola columna ya no hacen falta los triggers de tipo que pusieron D6.2b y D6.3b en el historial.
-- Decisiones del dueno (2026-12-01): una sola fase (ninguna ruta de la API lee estas tablas), el tratamiento queda
-- como columna del historial (foto congelada, vacia en tarifas que no son de residuos) y los estados
-- GENERADA / PENDIENTE_REVISION no cambian.

ALTER TYPE "ClienteTarifaGeneracionStatus" RENAME TO "ClientTariffGenerationStatus";

CREATE TABLE "client_tariff_generations" (
  "id" UUID NOT NULL DEFAULT uuidv7(),
  "organization_id" UUID NOT NULL,
  "client_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "folio" TEXT NOT NULL,
  "quote_document_id" UUID,
  "contract_document_id" UUID,
  "signed_contract_document_id" UUID,
  "contract_start_date" DATE,
  "contract_end_date" DATE,
  "status" "ClientTariffGenerationStatus" NOT NULL,
  "pending_items" JSONB NOT NULL DEFAULT '[]',
  "source" TEXT NOT NULL,
  "actor_user_id" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "client_tariff_generations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "client_tariff_versions" (
  "id" UUID NOT NULL DEFAULT uuidv7(),
  "generation_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "client_id" UUID NOT NULL,
  "tariff_id" UUID NOT NULL,
  "client_tariff_id" UUID,
  "item_type_id" UUID,
  "treatment_id" UUID,
  "measurement_unit_id" UUID,
  "vehicle_type_id" UUID,
  "list_value" DECIMAL(14,2),
  "negotiated_value" DECIMAL(14,2),
  "agreed_value" DECIMAL(14,2) NOT NULL,
  "valid_from" DATE NOT NULL,
  "valid_until" DATE,
  "superseded_at" TIMESTAMPTZ(3),
  "superseded_by_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "client_tariff_versions_pkey" PRIMARY KEY ("id")
);

INSERT INTO "client_tariff_generations" ("id", "organization_id", "client_id", "order_id", "folio", "quote_document_id",
  "contract_document_id", "signed_contract_document_id", "contract_start_date", "contract_end_date", "status",
  "pending_items", "source", "actor_user_id", "created_at")
SELECT "id", "organization_id", "client_id", "waste_request_id", "folio", "cotizacion_document_id",
  "contrato_document_id", "contrato_firmado_document_id", "contract_start_date", "contract_end_date", "status",
  "pendientes", "source", "actor_user_id", "created_at" AT TIME ZONE 'UTC'
FROM "cliente_tarifa_generacion";

INSERT INTO "client_tariff_versions" ("id", "generation_id", "organization_id", "client_id", "tariff_id",
  "client_tariff_id", "item_type_id", "treatment_id", "measurement_unit_id", "vehicle_type_id", "list_value",
  "negotiated_value", "agreed_value", "valid_from", "valid_until", "superseded_at", "superseded_by_id", "created_at")
SELECT "id", "generacion_id", "organization_id", "client_id", coalesce("tarifa_residuo_id", "tarifa_vehiculo_id"),
  coalesce("cliente_tarifa_residuo_id", "cliente_tarifa_vehiculo_id"), "waste_type_id", "tratamiento_id",
  "measurement_unit_id", "vehicle_type_id", "valor_lista", "valor_negociado", "valor_acordado", "valid_from",
  "valid_until", "superseded_at" AT TIME ZONE 'UTC', "superseded_by_id", "created_at" AT TIME ZONE 'UTC'
FROM "cliente_tarifa_version";

DO $$
DECLARE
  differences INT;
BEGIN
  SELECT (SELECT count(*) FROM "cliente_tarifa_generacion" o FULL JOIN "client_tariff_generations" n ON n."id" = o."id"
          WHERE o."id" IS NULL OR n."id" IS NULL
             OR (n."client_id", n."order_id", n."folio", n."quote_document_id", n."contract_document_id",
                 n."signed_contract_document_id", n."contract_start_date", n."contract_end_date", n."status"::text,
                 n."pending_items", n."source", n."actor_user_id", n."created_at")
                IS DISTINCT FROM
                (o."client_id", o."waste_request_id", o."folio", o."cotizacion_document_id", o."contrato_document_id",
                 o."contrato_firmado_document_id", o."contract_start_date", o."contract_end_date", o."status"::text,
                 o."pendientes", o."source", o."actor_user_id", o."created_at" AT TIME ZONE 'UTC'))
       + (SELECT count(*) FROM "cliente_tarifa_version" o FULL JOIN "client_tariff_versions" n ON n."id" = o."id"
          LEFT JOIN "tariffs" t ON t."id" = n."tariff_id"
          WHERE o."id" IS NULL OR n."id" IS NULL
             OR t."basis" IS DISTINCT FROM (CASE o."tipo" WHEN 'RESIDUO' THEN 'ITEM_UNIT' ELSE 'VEHICLE_TYPE' END)::"TariffBasis"
             OR (n."generation_id", n."client_id", n."tariff_id", n."client_tariff_id", n."item_type_id", n."treatment_id",
                 n."measurement_unit_id", n."vehicle_type_id", n."list_value", n."negotiated_value", n."agreed_value",
                 n."valid_from", n."valid_until", n."superseded_at", n."superseded_by_id", n."created_at")
                IS DISTINCT FROM
                (o."generacion_id", o."client_id", coalesce(o."tarifa_residuo_id", o."tarifa_vehiculo_id"),
                 coalesce(o."cliente_tarifa_residuo_id", o."cliente_tarifa_vehiculo_id"), o."waste_type_id",
                 o."tratamiento_id", o."measurement_unit_id", o."vehicle_type_id", o."valor_lista", o."valor_negociado",
                 o."valor_acordado", o."valid_from", o."valid_until", o."superseded_at" AT TIME ZONE 'UTC',
                 o."superseded_by_id", o."created_at" AT TIME ZONE 'UTC'))
  INTO differences;
  IF differences > 0 THEN
    RAISE EXCEPTION 'D6.4 no cuadra: % filas distintas entre el historial viejo y el nuevo', differences;
  END IF;
END $$;

DROP TABLE "cliente_tarifa_version";
DROP TABLE "cliente_tarifa_generacion";
DROP TYPE "ClienteTarifaTipo";
DROP FUNCTION "client_tariffs_assert_basis"();

CREATE UNIQUE INDEX "client_tariff_generations_order_id_key" ON "client_tariff_generations"("order_id");
CREATE INDEX "client_tariff_generations_organization_id_status_idx" ON "client_tariff_generations"("organization_id", "status");
CREATE INDEX "client_tariff_generations_client_id_idx" ON "client_tariff_generations"("client_id");
CREATE INDEX "client_tariff_versions_organization_id_idx" ON "client_tariff_versions"("organization_id");
CREATE INDEX "client_tariff_versions_generation_id_idx" ON "client_tariff_versions"("generation_id");
CREATE INDEX "client_tariff_versions_client_id_tariff_id_idx" ON "client_tariff_versions"("client_id", "tariff_id");
CREATE INDEX "client_tariff_versions_client_tariff_id_idx" ON "client_tariff_versions"("client_tariff_id");
CREATE INDEX "client_tariff_versions_superseded_by_id_idx" ON "client_tariff_versions"("superseded_by_id");

ALTER TABLE "client_tariff_generations" ADD CONSTRAINT "client_tariff_generations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_tariff_generations" ADD CONSTRAINT "client_tariff_generations_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_tariff_generations" ADD CONSTRAINT "client_tariff_generations_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_tariff_generations" ADD CONSTRAINT "client_tariff_generations_quote_document_id_fkey" FOREIGN KEY ("quote_document_id") REFERENCES "order_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "client_tariff_generations" ADD CONSTRAINT "client_tariff_generations_contract_document_id_fkey" FOREIGN KEY ("contract_document_id") REFERENCES "order_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "client_tariff_generations" ADD CONSTRAINT "client_tariff_generations_signed_contract_document_id_fkey" FOREIGN KEY ("signed_contract_document_id") REFERENCES "order_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "client_tariff_versions" ADD CONSTRAINT "client_tariff_versions_generation_id_fkey" FOREIGN KEY ("generation_id") REFERENCES "client_tariff_generations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_tariff_versions" ADD CONSTRAINT "client_tariff_versions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_tariff_versions" ADD CONSTRAINT "client_tariff_versions_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_tariff_versions" ADD CONSTRAINT "client_tariff_versions_tariff_id_fkey" FOREIGN KEY ("tariff_id") REFERENCES "tariffs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_tariff_versions" ADD CONSTRAINT "client_tariff_versions_client_tariff_id_fkey" FOREIGN KEY ("client_tariff_id") REFERENCES "client_tariffs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "client_tariff_versions" ADD CONSTRAINT "client_tariff_versions_superseded_by_id_fkey" FOREIGN KEY ("superseded_by_id") REFERENCES "client_tariff_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- La asignacion enlazada tiene que ser del mismo cliente y la misma tarifa que la version.
CREATE FUNCTION "client_tariff_versions_assert_assignment"() RETURNS trigger AS $$
BEGIN
  IF NEW."client_tariff_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "client_tariffs" ct
    WHERE ct."id" = NEW."client_tariff_id" AND ct."client_id" = NEW."client_id" AND ct."tariff_id" = NEW."tariff_id") THEN
    RAISE EXCEPTION 'client_tariff_versions %: la asignacion % no es del mismo cliente y tarifa', NEW."id", NEW."client_tariff_id"
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "client_tariff_versions_assert_assignment"
  BEFORE INSERT OR UPDATE OF "client_id", "tariff_id", "client_tariff_id" ON "client_tariff_versions"
  FOR EACH ROW EXECUTE FUNCTION "client_tariff_versions_assert_assignment"();

DO $$
DECLARE
  mismatched INT;
BEGIN
  SELECT count(*) INTO mismatched FROM "client_tariff_versions" v
    LEFT JOIN "client_tariffs" ct ON ct."id" = v."client_tariff_id"
    WHERE v."client_tariff_id" IS NOT NULL AND (ct."client_id", ct."tariff_id") IS DISTINCT FROM (v."client_id", v."tariff_id");
  IF mismatched > 0 THEN
    RAISE EXCEPTION 'D6.4: % versiones enlazadas a una asignacion de otro cliente o tarifa', mismatched;
  END IF;
END $$;
