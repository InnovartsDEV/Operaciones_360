ALTER TABLE "workflow_states" DISABLE TRIGGER "workflow_states_immutable";
ALTER TABLE "workflow_transitions" DISABLE TRIGGER "workflow_transitions_immutable";

CREATE TEMP TABLE "w4b_versions" AS
SELECT v."id" AS "version_id"
FROM "workflow_versions" v
JOIN "workflows" w ON w."id" = v."workflow_id"
WHERE w."entity_type" = 'ORDER'
  AND w."template_code" = 'SOLICITUDES'
  AND w."template_version" = 1;

UPDATE "workflow_states" s SET "color" = CASE s."code"
    WHEN 'PENDIENTE' THEN 'yellow'
    WHEN 'BLOQUEADA' THEN 'red'
    WHEN 'PENDIENTE_COTIZACION' THEN 'amber'
    WHEN 'COTIZADA' THEN 'sky'
    WHEN 'PROGRAMADA' THEN 'emerald'
    WHEN 'EN_EJECUCION' THEN 'teal'
    WHEN 'PENDIENTE_CREACION_SIESA' THEN 'amber'
    WHEN 'RECHAZADA_CLIENTE' THEN 'yellow'
    WHEN 'CERRADA' THEN 'zinc'
    WHEN 'RECHAZADA' THEN 'rose'
    ELSE s."color"
  END
FROM "w4b_versions" r
WHERE s."version_id" = r."version_id";

UPDATE "workflow_transitions" t SET "label" = CASE
    WHEN t."action" IN ('REVIEW', 'TO_QUOTE', 'REOPEN') AND t."to_code" = 'PENDIENTE_COTIZACION' THEN 'Pendiente de cotizar'
    WHEN t."action" IN ('REVIEW', 'TO_SCHEDULING') AND t."to_code" = 'PROGRAMADA' THEN 'Pendiente de programación'
    WHEN t."action" = 'BLOCK' THEN 'Bloqueada'
    WHEN t."action" = 'CLOSE' THEN 'Cerrada'
    WHEN t."action" = 'REJECT' THEN 'Rechazada'
    WHEN t."action" = 'REQUOTE' THEN 'Renegociar (pendiente de cotizar)'
    WHEN t."action" = 'BACK_TO_QUOTE' THEN 'Volver a cotización'
    ELSE t."label"
  END
FROM "w4b_versions" r
WHERE t."version_id" = r."version_id";

ALTER TABLE "workflow_states" ENABLE TRIGGER "workflow_states_immutable";
ALTER TABLE "workflow_transitions" ENABLE TRIGGER "workflow_transitions_immutable";

DROP TABLE "w4b_versions";
