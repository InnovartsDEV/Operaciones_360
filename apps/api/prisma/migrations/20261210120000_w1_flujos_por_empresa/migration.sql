-- CreateEnum
CREATE TYPE "WorkflowEntityType" AS ENUM ('ORDER');
-- CreateEnum
CREATE TYPE "WorkflowVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
-- CreateEnum
CREATE TYPE "WorkflowStateCategory" AS ENUM ('OPEN', 'BLOCKED', 'QUOTING', 'QUOTED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
-- CreateEnum
CREATE TYPE "WorkflowTrigger" AS ENUM ('MANUAL', 'CLIENT', 'SYSTEM');
-- CreateEnum
CREATE TYPE "WorkflowRequirementKind" AS ENUM ('AUTO', 'MANUAL');
-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "workflow_version_id" UUID;
-- CreateTable
CREATE TABLE "workflows" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "entity_type" "WorkflowEntityType" NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "template_code" TEXT,
    "template_version" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "workflows_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "workflow_versions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "workflow_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "WorkflowVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(3),
    "published_by_user_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "workflow_versions_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "workflow_states" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "client_name" TEXT,
    "category" "WorkflowStateCategory" NOT NULL,
    "color" TEXT,
    "position" SMALLINT NOT NULL,
    "is_initial" BOOLEAN NOT NULL DEFAULT false,
    "is_final" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workflow_states_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "workflow_state_requirements" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "state_code" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "WorkflowRequirementKind" NOT NULL,
    "check_key" TEXT,
    "params" JSONB NOT NULL DEFAULT '{}',
    "label" TEXT NOT NULL,
    "permission" TEXT,
    "position" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workflow_state_requirements_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "workflow_transitions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "from_code" TEXT,
    "action" TEXT NOT NULL,
    "to_code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "trigger" "WorkflowTrigger" NOT NULL,
    "permission" TEXT,
    "priority" SMALLINT NOT NULL,
    "requires_reason" BOOLEAN NOT NULL DEFAULT false,
    "allows_loop" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workflow_transitions_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "workflow_transition_requirements" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "transition_id" UUID NOT NULL,
    "requirement_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workflow_transition_requirements_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "workflow_transition_conditions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "transition_id" UUID NOT NULL,
    "check_key" TEXT NOT NULL,
    "params" JSONB NOT NULL DEFAULT '{}',
    "negate" BOOLEAN NOT NULL DEFAULT false,
    "position" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workflow_transition_conditions_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "order_requirement_checks" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "workflow_version_id" UUID NOT NULL,
    "requirement_id" UUID NOT NULL,
    "stage_entry_change_id" UUID NOT NULL,
    "checked_by_user_id" UUID NOT NULL,
    "checked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "revoked_at" TIMESTAMPTZ(3),
    "revoked_by_user_id" UUID,
    CONSTRAINT "order_requirement_checks_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE UNIQUE INDEX "workflows_organization_id_entity_type_code_key" ON "workflows"("organization_id", "entity_type", "code");
-- CreateIndex
CREATE UNIQUE INDEX "workflows_default_key" ON "workflows"("organization_id", "entity_type") WHERE (is_default);
-- CreateIndex
CREATE INDEX "workflow_versions_organization_id_idx" ON "workflow_versions"("organization_id");
-- CreateIndex
CREATE UNIQUE INDEX "workflow_versions_workflow_id_version_key" ON "workflow_versions"("workflow_id", "version");
-- CreateIndex
CREATE UNIQUE INDEX "workflow_versions_published_key" ON "workflow_versions"("workflow_id") WHERE (status = 'PUBLISHED'::"WorkflowVersionStatus");
-- CreateIndex
CREATE INDEX "workflow_states_organization_id_idx" ON "workflow_states"("organization_id");
-- CreateIndex
CREATE UNIQUE INDEX "workflow_states_version_id_code_key" ON "workflow_states"("version_id", "code");
-- CreateIndex
CREATE UNIQUE INDEX "workflow_states_initial_key" ON "workflow_states"("version_id") WHERE (is_initial);
-- CreateIndex
CREATE INDEX "workflow_state_requirements_organization_id_idx" ON "workflow_state_requirements"("organization_id");
-- CreateIndex
CREATE UNIQUE INDEX "workflow_state_requirements_version_id_state_code_code_key" ON "workflow_state_requirements"("version_id", "state_code", "code");
-- CreateIndex
CREATE UNIQUE INDEX "workflow_state_requirements_id_version_id_key" ON "workflow_state_requirements"("id", "version_id");
-- CreateIndex
CREATE INDEX "workflow_transitions_organization_id_idx" ON "workflow_transitions"("organization_id");
-- CreateIndex
CREATE INDEX "workflow_transitions_version_id_from_code_action_idx" ON "workflow_transitions"("version_id", "from_code", "action");
-- CreateIndex
CREATE UNIQUE INDEX "workflow_transitions_id_version_id_key" ON "workflow_transitions"("id", "version_id");
-- CreateIndex
CREATE INDEX "workflow_transition_requirements_organization_id_idx" ON "workflow_transition_requirements"("organization_id");
-- CreateIndex
CREATE INDEX "workflow_transition_requirements_version_id_idx" ON "workflow_transition_requirements"("version_id");

-- CreateIndex
CREATE INDEX "workflow_transition_requirements_requirement_id_version_id_idx" ON "workflow_transition_requirements"("requirement_id", "version_id");
-- CreateIndex
CREATE UNIQUE INDEX "workflow_transition_requirements_transition_id_requirement__key" ON "workflow_transition_requirements"("transition_id", "requirement_id");
-- CreateIndex
CREATE INDEX "workflow_transition_conditions_organization_id_idx" ON "workflow_transition_conditions"("organization_id");
-- CreateIndex
CREATE UNIQUE INDEX "workflow_transition_conditions_transition_id_position_key" ON "workflow_transition_conditions"("transition_id", "position");
-- CreateIndex
CREATE INDEX "order_requirement_checks_organization_id_idx" ON "order_requirement_checks"("organization_id");
-- CreateIndex
CREATE INDEX "order_requirement_checks_order_id_workflow_version_id_idx" ON "order_requirement_checks"("order_id", "workflow_version_id");
-- CreateIndex
CREATE INDEX "order_requirement_checks_requirement_id_workflow_version_id_idx" ON "order_requirement_checks"("requirement_id", "workflow_version_id");
-- CreateIndex
CREATE INDEX "order_requirement_checks_stage_entry_change_id_idx" ON "order_requirement_checks"("stage_entry_change_id");
-- CreateIndex
CREATE UNIQUE INDEX "order_requirement_checks_active_key" ON "order_requirement_checks"("order_id", "requirement_id", "stage_entry_change_id") WHERE (revoked_at IS NULL);
-- CreateIndex
CREATE INDEX "orders_workflow_version_id_idx" ON "orders"("workflow_version_id");
-- CreateIndex
CREATE UNIQUE INDEX "orders_id_workflow_version_id_key" ON "orders"("id", "workflow_version_id");
-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_workflow_version_id_fkey" FOREIGN KEY ("workflow_version_id") REFERENCES "workflow_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflows" ADD CONSTRAINT "workflows_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_versions" ADD CONSTRAINT "workflow_versions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_versions" ADD CONSTRAINT "workflow_versions_workflow_id_fkey" FOREIGN KEY ("workflow_id") REFERENCES "workflows"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_states" ADD CONSTRAINT "workflow_states_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_states" ADD CONSTRAINT "workflow_states_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "workflow_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_state_requirements" ADD CONSTRAINT "workflow_state_requirements_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_state_requirements" ADD CONSTRAINT "workflow_state_requirements_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "workflow_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_state_requirements" ADD CONSTRAINT "workflow_state_requirements_version_id_state_code_fkey" FOREIGN KEY ("version_id", "state_code") REFERENCES "workflow_states"("version_id", "code") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_transitions" ADD CONSTRAINT "workflow_transitions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_transitions" ADD CONSTRAINT "workflow_transitions_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "workflow_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_transitions" ADD CONSTRAINT "workflow_transitions_version_id_from_code_fkey" FOREIGN KEY ("version_id", "from_code") REFERENCES "workflow_states"("version_id", "code") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_transitions" ADD CONSTRAINT "workflow_transitions_version_id_to_code_fkey" FOREIGN KEY ("version_id", "to_code") REFERENCES "workflow_states"("version_id", "code") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_transition_requirements" ADD CONSTRAINT "workflow_transition_requirements_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_transition_requirements" ADD CONSTRAINT "workflow_transition_requirements_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "workflow_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_transition_requirements" ADD CONSTRAINT "workflow_transition_requirements_transition_id_version_id_fkey" FOREIGN KEY ("transition_id", "version_id") REFERENCES "workflow_transitions"("id", "version_id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_transition_requirements" ADD CONSTRAINT "workflow_transition_requirements_requirement_id_version_id_fkey" FOREIGN KEY ("requirement_id", "version_id") REFERENCES "workflow_state_requirements"("id", "version_id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_transition_conditions" ADD CONSTRAINT "workflow_transition_conditions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "workflow_transition_conditions" ADD CONSTRAINT "workflow_transition_conditions_transition_id_fkey" FOREIGN KEY ("transition_id") REFERENCES "workflow_transitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "order_requirement_checks" ADD CONSTRAINT "order_requirement_checks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "order_requirement_checks" ADD CONSTRAINT "order_requirement_checks_order_id_workflow_version_id_fkey" FOREIGN KEY ("order_id", "workflow_version_id") REFERENCES "orders"("id", "workflow_version_id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "order_requirement_checks" ADD CONSTRAINT "order_requirement_checks_requirement_id_workflow_version_i_fkey" FOREIGN KEY ("requirement_id", "workflow_version_id") REFERENCES "workflow_state_requirements"("id", "version_id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "order_requirement_checks" ADD CONSTRAINT "order_requirement_checks_stage_entry_change_id_fkey" FOREIGN KEY ("stage_entry_change_id") REFERENCES "order_status_changes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "workflow_transitions_exit_key" ON "workflow_transitions"("version_id", "from_code", "action", "priority") NULLS NOT DISTINCT;

ALTER TABLE "workflow_states" ADD CONSTRAINT "workflow_states_code_check" CHECK ("code" ~ '^[A-Z][A-Z0-9_]{1,49}$');
ALTER TABLE "workflow_states" ADD CONSTRAINT "workflow_states_position_check" CHECK ("position" >= 0);
ALTER TABLE "workflow_state_requirements" ADD CONSTRAINT "workflow_state_requirements_code_check" CHECK ("code" ~ '^[A-Z][A-Z0-9_]{1,49}$');
ALTER TABLE "workflow_state_requirements" ADD CONSTRAINT "workflow_state_requirements_kind_check" CHECK (
  ("kind" = 'AUTO' AND "check_key" IS NOT NULL) OR ("kind" = 'MANUAL' AND "check_key" IS NULL AND "permission" IS NOT NULL)
);
ALTER TABLE "workflow_transitions" ADD CONSTRAINT "workflow_transitions_priority_check" CHECK ("priority" >= 1);
ALTER TABLE "workflow_transitions" ADD CONSTRAINT "workflow_transitions_entry_check" CHECK ("from_code" IS NOT NULL OR "trigger" = 'SYSTEM');
ALTER TABLE "workflows" ADD CONSTRAINT "workflows_code_check" CHECK ("code" ~ '^[A-Z][A-Z0-9_]{1,49}$');

CREATE FUNCTION "workflow_version_editable"(target_version uuid) RETURNS boolean AS $$
  SELECT coalesce((SELECT "status" = 'DRAFT' FROM "workflow_versions" WHERE "id" = target_version), true);
$$ LANGUAGE sql STABLE;

CREATE FUNCTION "workflow_children_immutable"() RETURNS trigger AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND NOT "workflow_version_editable"(OLD."version_id") THEN
    RAISE EXCEPTION 'La versión % del flujo está publicada o archivada y no se puede modificar', OLD."version_id"
      USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND NOT "workflow_version_editable"(NEW."version_id") THEN
    RAISE EXCEPTION 'La versión % del flujo está publicada o archivada y no se puede modificar', NEW."version_id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "workflow_conditions_immutable"() RETURNS trigger AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND NOT "workflow_version_editable"(
       (SELECT "version_id" FROM "workflow_transitions" WHERE "id" = OLD."transition_id")) THEN
    RAISE EXCEPTION 'La versión del flujo está publicada o archivada y no se puede modificar'
      USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND NOT "workflow_version_editable"(
       (SELECT "version_id" FROM "workflow_transitions" WHERE "id" = NEW."transition_id")) THEN
    RAISE EXCEPTION 'La versión del flujo está publicada o archivada y no se puede modificar'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "workflow_states_immutable" BEFORE INSERT OR UPDATE OR DELETE ON "workflow_states"
  FOR EACH ROW EXECUTE FUNCTION "workflow_children_immutable"();
CREATE TRIGGER "workflow_state_requirements_immutable" BEFORE INSERT OR UPDATE OR DELETE ON "workflow_state_requirements"
  FOR EACH ROW EXECUTE FUNCTION "workflow_children_immutable"();
CREATE TRIGGER "workflow_transitions_immutable" BEFORE INSERT OR UPDATE OR DELETE ON "workflow_transitions"
  FOR EACH ROW EXECUTE FUNCTION "workflow_children_immutable"();
CREATE TRIGGER "workflow_transition_requirements_immutable" BEFORE INSERT OR UPDATE OR DELETE ON "workflow_transition_requirements"
  FOR EACH ROW EXECUTE FUNCTION "workflow_children_immutable"();
CREATE TRIGGER "workflow_transition_conditions_immutable" BEFORE INSERT OR UPDATE OR DELETE ON "workflow_transition_conditions"
  FOR EACH ROW EXECUTE FUNCTION "workflow_conditions_immutable"();

CREATE FUNCTION "workflow_version_status_guard"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" <> 'DRAFT' THEN
      RAISE EXCEPTION 'Solo se puede borrar una versión en borrador' USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."status" = 'ARCHIVED' THEN
    RAISE EXCEPTION 'Una versión archivada no se modifica' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD."status" = 'PUBLISHED' AND (
       NEW."status" NOT IN ('PUBLISHED', 'ARCHIVED')
       OR NEW."workflow_id" IS DISTINCT FROM OLD."workflow_id"
       OR NEW."version" IS DISTINCT FROM OLD."version"
       OR NEW."published_at" IS DISTINCT FROM OLD."published_at"
       OR NEW."published_by_user_id" IS DISTINCT FROM OLD."published_by_user_id") THEN
    RAISE EXCEPTION 'Una versión publicada solo puede pasar a archivada' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "workflow_versions_status_guard" BEFORE UPDATE OR DELETE ON "workflow_versions"
  FOR EACH ROW EXECUTE FUNCTION "workflow_version_status_guard"();

CREATE FUNCTION "workflow_transition_requirement_origin"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "workflow_transitions" t
    JOIN "workflow_state_requirements" r ON r."id" = NEW."requirement_id" AND r."version_id" = t."version_id"
    WHERE t."id" = NEW."transition_id" AND t."from_code" = r."state_code"
  ) THEN
    RAISE EXCEPTION 'La salida % solo puede exigir requisitos de su etapa de origen', NEW."transition_id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "workflow_transition_requirements_origin" BEFORE INSERT OR UPDATE ON "workflow_transition_requirements"
  FOR EACH ROW EXECUTE FUNCTION "workflow_transition_requirement_origin"();

CREATE FUNCTION "orders_default_workflow_version"() RETURNS trigger AS $$
BEGIN
  IF NEW."workflow_version_id" IS NULL THEN
    SELECT v."id" INTO NEW."workflow_version_id"
    FROM "workflows" w
    JOIN "workflow_versions" v ON v."workflow_id" = w."id" AND v."status" = 'PUBLISHED'
    WHERE w."organization_id" = NEW."organization_id" AND w."entity_type" = 'ORDER' AND w."is_default";
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "orders_default_workflow_version" BEFORE INSERT ON "orders"
  FOR EACH ROW EXECUTE FUNCTION "orders_default_workflow_version"();
