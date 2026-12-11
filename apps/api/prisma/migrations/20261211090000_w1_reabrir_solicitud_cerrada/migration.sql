ALTER TABLE "workflow_states" DISABLE TRIGGER "workflow_states_immutable";
ALTER TABLE "workflow_state_requirements" DISABLE TRIGGER "workflow_state_requirements_immutable";
ALTER TABLE "workflow_transitions" DISABLE TRIGGER "workflow_transitions_immutable";
ALTER TABLE "workflow_transition_requirements" DISABLE TRIGGER "workflow_transition_requirements_immutable";
ALTER TABLE "workflow_transition_conditions" DISABLE TRIGGER "workflow_transition_conditions_immutable";

CREATE TEMP TABLE "reabrir_versions" AS
SELECT v."id" AS "version_id", v."organization_id"
FROM "workflow_versions" v
JOIN "workflows" w ON w."id" = v."workflow_id"
WHERE w."entity_type" = 'ORDER'
  AND w."template_code" = 'SOLICITUDES'
  AND w."template_version" = 1
  AND NOT EXISTS (
    SELECT 1 FROM "workflow_transitions" t
    WHERE t."version_id" = v."id" AND t."from_code" = 'CERRADA' AND t."action" = 'REOPEN'
  );

UPDATE "workflow_states" s SET "is_final" = false
FROM "reabrir_versions" r
WHERE s."version_id" = r."version_id" AND s."code" = 'CERRADA';

INSERT INTO "workflow_state_requirements"
  ("organization_id", "version_id", "state_code", "code", "kind", "check_key", "label", "position")
SELECT r."organization_id", r."version_id", 'CERRADA', 'SIN_SERVICIOS', 'AUTO', 'sin-servicios-activos',
       'Ningún servicio sin cancelar', 0
FROM "reabrir_versions" r;

INSERT INTO "workflow_transitions"
  ("organization_id", "version_id", "from_code", "action", "to_code", "label", "trigger", "permission",
   "priority", "requires_reason", "allows_loop")
SELECT r."organization_id", r."version_id", 'CERRADA', 'REOPEN', 'PENDIENTE_COTIZACION', 'Reabrir', 'MANUAL',
       'wasteRequest:reopen', 1, true, true
FROM "reabrir_versions" r;

INSERT INTO "workflow_transition_requirements" ("organization_id", "version_id", "transition_id", "requirement_id")
SELECT r."organization_id", r."version_id", t."id", q."id"
FROM "reabrir_versions" r
JOIN "workflow_transitions" t ON t."version_id" = r."version_id" AND t."from_code" = 'CERRADA' AND t."action" = 'REOPEN'
JOIN "workflow_state_requirements" q ON q."version_id" = r."version_id" AND q."state_code" = 'CERRADA' AND q."code" = 'SIN_SERVICIOS';

INSERT INTO "workflow_transition_conditions" ("organization_id", "transition_id", "check_key", "params", "position")
SELECT r."organization_id", t."id", 'modulo-activo', '{"module": "QUOTES"}'::jsonb, 0
FROM "reabrir_versions" r
JOIN "workflow_transitions" t ON t."version_id" = r."version_id" AND t."from_code" = 'CERRADA' AND t."action" = 'REOPEN';

ALTER TABLE "workflow_states" ENABLE TRIGGER "workflow_states_immutable";
ALTER TABLE "workflow_state_requirements" ENABLE TRIGGER "workflow_state_requirements_immutable";
ALTER TABLE "workflow_transitions" ENABLE TRIGGER "workflow_transitions_immutable";
ALTER TABLE "workflow_transition_requirements" ENABLE TRIGGER "workflow_transition_requirements_immutable";
ALTER TABLE "workflow_transition_conditions" ENABLE TRIGGER "workflow_transition_conditions_immutable";

DROP TABLE "reabrir_versions";
