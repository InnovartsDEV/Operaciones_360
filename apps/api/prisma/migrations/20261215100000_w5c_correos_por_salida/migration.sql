-- CreateEnum
CREATE TYPE "WorkflowEffectStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SKIPPED');

-- CreateTable
CREATE TABLE "workflow_transition_effects" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "transition_id" UUID NOT NULL,
    "effect_key" TEXT NOT NULL,
    "params" JSONB NOT NULL DEFAULT '{}',
    "position" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workflow_transition_effects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_effect_outbox" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "status_change_id" UUID NOT NULL,
    "effect_key" TEXT NOT NULL,
    "params" JSONB NOT NULL DEFAULT '{}',
    "status" "WorkflowEffectStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "recipients" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workflow_effect_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "workflow_transition_effects_organization_id_idx" ON "workflow_transition_effects"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_transition_effects_transition_id_position_key" ON "workflow_transition_effects"("transition_id", "position");

-- CreateIndex
CREATE INDEX "workflow_effect_outbox_status_next_attempt_at_idx" ON "workflow_effect_outbox"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "workflow_effect_outbox_order_id_idx" ON "workflow_effect_outbox"("order_id");

-- CreateIndex
CREATE INDEX "workflow_effect_outbox_organization_id_idx" ON "workflow_effect_outbox"("organization_id");

-- AddForeignKey
ALTER TABLE "workflow_transition_effects" ADD CONSTRAINT "workflow_transition_effects_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_transition_effects" ADD CONSTRAINT "workflow_transition_effects_transition_id_fkey" FOREIGN KEY ("transition_id") REFERENCES "workflow_transitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_effect_outbox" ADD CONSTRAINT "workflow_effect_outbox_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_effect_outbox" ADD CONSTRAINT "workflow_effect_outbox_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_effect_outbox" ADD CONSTRAINT "workflow_effect_outbox_status_change_id_fkey" FOREIGN KEY ("status_change_id") REFERENCES "order_status_changes"("id") ON DELETE CASCADE ON UPDATE CASCADE;


CREATE TRIGGER "workflow_transition_effects_immutable" BEFORE INSERT OR UPDATE OR DELETE ON "workflow_transition_effects"
  FOR EACH ROW EXECUTE FUNCTION "workflow_conditions_immutable"();
