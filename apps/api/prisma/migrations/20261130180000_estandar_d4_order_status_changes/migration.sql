-- Modelo estandar, D4 (F4.4): historial de estados de los pedidos.
-- Arranca con el ultimo cambio conocido de cada pedido (estado actual, motivo, quien y cuando).
-- Desde aqui, un trigger registra cada creacion y cada cambio de estado, sin importar desde que
-- parte del codigo se haga. changed_by_user_id no lleva llave foranea: hay cambios viejos hechos
-- por usuarios que ya no existen (H9).

CREATE TABLE "order_status_changes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "from_status" "WasteRequestStatus",
    "to_status" "WasteRequestStatus" NOT NULL,
    "reason" TEXT,
    "changed_by_user_id" UUID,
    "changed_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_changes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "order_status_changes_order_id_changed_at_idx" ON "order_status_changes"("order_id", "changed_at");
CREATE INDEX "order_status_changes_organization_id_idx" ON "order_status_changes"("organization_id");
ALTER TABLE "order_status_changes" ADD CONSTRAINT "order_status_changes_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_status_changes" ADD CONSTRAINT "order_status_changes_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "order_status_changes" ("organization_id", "order_id", "from_status", "to_status", "reason", "changed_by_user_id", "changed_at")
SELECT o."organization_id", o."id", NULL, o."status", o."status_reason", o."status_changed_by", coalesce(o."status_changed_at", o."submitted_at")
FROM "orders" o;

CREATE FUNCTION "order_status_changes_record"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO "order_status_changes" ("organization_id", "order_id", "from_status", "to_status", "reason", "changed_by_user_id", "changed_at")
    VALUES (NEW."organization_id", NEW."id", NULL, NEW."status", NEW."status_reason", NEW."status_changed_by", coalesce(NEW."status_changed_at", NEW."submitted_at", CURRENT_TIMESTAMP));
  ELSIF NEW."status" IS DISTINCT FROM OLD."status" THEN
    INSERT INTO "order_status_changes" ("organization_id", "order_id", "from_status", "to_status", "reason", "changed_by_user_id", "changed_at")
    VALUES (
      NEW."organization_id", NEW."id", OLD."status", NEW."status", NEW."status_reason", NEW."status_changed_by",
      CASE WHEN NEW."status_changed_at" IS DISTINCT FROM OLD."status_changed_at" AND NEW."status_changed_at" IS NOT NULL
           THEN NEW."status_changed_at" ELSE CURRENT_TIMESTAMP END
    );
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "orders_status_changes_insert"
  AFTER INSERT ON "orders"
  FOR EACH ROW EXECUTE FUNCTION "order_status_changes_record"();

CREATE TRIGGER "orders_status_changes_update"
  AFTER UPDATE OF "status" ON "orders"
  FOR EACH ROW EXECUTE FUNCTION "order_status_changes_record"();
