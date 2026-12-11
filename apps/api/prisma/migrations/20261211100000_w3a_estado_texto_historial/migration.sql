DROP TRIGGER "orders_status_changes_insert" ON "orders";
DROP TRIGGER "orders_status_changes_update" ON "orders";
DROP FUNCTION "order_status_changes_record"();

DROP INDEX "orders_status_idx";
ALTER TABLE "orders" ALTER COLUMN "status" TYPE TEXT USING "status"::text;
ALTER TABLE "orders" ALTER COLUMN "workflow_version_id" SET NOT NULL;
CREATE INDEX "orders_status_idx" ON "orders"("status");

DROP INDEX "orders_workflow_version_id_idx";
CREATE INDEX "orders_workflow_version_id_status_idx" ON "orders"("workflow_version_id", "status");
ALTER TABLE "orders" ADD CONSTRAINT "orders_workflow_version_id_status_fkey"
  FOREIGN KEY ("workflow_version_id", "status") REFERENCES "workflow_states"("version_id", "code")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "order_status_changes" ALTER COLUMN "from_status" TYPE TEXT USING "from_status"::text;
ALTER TABLE "order_status_changes" ALTER COLUMN "to_status" TYPE TEXT USING "to_status"::text;
ALTER TABLE "order_status_changes"
  ADD COLUMN "workflow_version_id" UUID,
  ADD COLUMN "action" TEXT,
  ADD COLUMN "trigger" "WorkflowTrigger",
  ADD COLUMN "idempotency_key" TEXT,
  ADD COLUMN "requirements_snapshot" JSONB;

UPDATE "order_status_changes" c SET "workflow_version_id" = o."workflow_version_id"
FROM "orders" o WHERE o."id" = c."order_id";

ALTER TABLE "order_status_changes" ALTER COLUMN "workflow_version_id" SET NOT NULL;
CREATE INDEX "order_status_changes_workflow_version_id_idx" ON "order_status_changes"("workflow_version_id");
CREATE UNIQUE INDEX "order_status_changes_order_id_idempotency_key_key" ON "order_status_changes"("order_id", "idempotency_key");
ALTER TABLE "order_status_changes" ADD CONSTRAINT "order_status_changes_workflow_version_id_fkey"
  FOREIGN KEY ("workflow_version_id") REFERENCES "workflow_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

DROP TYPE "WasteRequestStatus";
