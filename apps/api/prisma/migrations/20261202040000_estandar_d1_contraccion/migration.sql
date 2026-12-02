DO $$
DECLARE
  bad record;
BEGIN
  FOR bad IN
    SELECT m.tbl, m.organization_id, m.scope, m.old_value, sc.last_value AS new_value
    FROM (
      SELECT 'folio_counters' AS tbl, organization_id, 'ORDER_FOLIO'::"SequenceScope" AS scope, last_value AS old_value FROM folio_counters
      UNION ALL
      SELECT 'scheduled_service_counters', organization_id, 'SERVICE_NUMBER'::"SequenceScope", last_value FROM scheduled_service_counters
      UNION ALL
      SELECT 'disposal_trip_ticket_counters', organization_id, 'WEIGHING_TICKET'::"SequenceScope", last_number FROM disposal_trip_ticket_counters
      UNION ALL
      SELECT 'delivery_proposal_counters', organization_id, 'PROPOSAL_FOLIO'::"SequenceScope", last_number FROM delivery_proposal_counters
      UNION ALL
      SELECT 'scheduled_service_discharge_counters', organization_id, 'DISCHARGE'::"SequenceScope", last_number FROM scheduled_service_discharge_counters
    ) m
    LEFT JOIN sequence_counters sc
      ON sc.organization_id = m.organization_id AND sc.scope = m.scope AND sc.scope_key = ''
    WHERE sc.id IS NULL OR m.old_value > sc.last_value
  LOOP
    RAISE EXCEPTION 'Contador % de la organizacion % (%): viejo %, sequence_counters %',
      bad.tbl, bad.organization_id, bad.scope, bad.old_value, COALESCE(bad.new_value::text, 'sin fila');
  END LOOP;
END
$$;

DROP TABLE "folio_counters";
DROP TABLE "scheduled_service_counters";
DROP TABLE "disposal_trip_ticket_counters";
DROP TABLE "delivery_proposal_counters";
DROP TABLE "scheduled_service_discharge_counters";

ALTER TABLE "system_settings"
  DROP COLUMN "siesa_last_sync_success_at",
  DROP COLUMN "siesa_last_sync_error_at",
  DROP COLUMN "siesa_last_sync_error";
