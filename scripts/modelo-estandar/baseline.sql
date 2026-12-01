-- Foto inicial (baseline) del modelo actual, para cuadrar después de cada dominio migrado.
-- Uso:
--   docker compose exec -T postgres-estandar psql -U estandar -d estandar -tA -f /scripts/baseline.sql
-- Cada fila: control | clave | valor. Después de migrar, reconcile.sql debe devolver las mismas filas.

\pset fieldsep '|'

-- 1. Conteos por tabla
select 'count', t, n from (
  select 'clients' t, count(*) n from clients union all
  select 'tipo_residuo', count(*) from tipo_residuo union all
  select 'disposal_sites', count(*) from disposal_sites union all
  select 'generadores', count(*) from generadores union all
  select 'vehicles', count(*) from vehicles union all
  select 'drivers', count(*) from drivers union all
  select 'waste_requests', count(*) from waste_requests union all
  select 'waste_request_items', count(*) from waste_request_items union all
  select 'fixed_routes', count(*) from fixed_routes union all
  select 'fixed_route_stops', count(*) from fixed_route_stops union all
  select 'scheduled_services', count(*) from scheduled_services union all
  select 'scheduled_service_waste_types', count(*) from scheduled_service_waste_types union all
  select 'scheduled_service_discharges', count(*) from scheduled_service_discharges union all
  select 'scheduled_service_result_photos', count(*) from scheduled_service_result_photos union all
  select 'disposal_trips', count(*) from disposal_trips union all
  select 'disposal_trip_entries', count(*) from disposal_trip_entries union all
  select 'client_delivery_windows', count(*) from client_delivery_windows union all
  select 'waste_request_delivery_proposals', count(*) from waste_request_delivery_proposals union all
  select 'waste_request_delivery_proposal_trips', count(*) from waste_request_delivery_proposal_trips union all
  select 'tarifa_residuo', count(*) from tarifa_residuo union all
  select 'tarifa_vehiculo', count(*) from tarifa_vehiculo union all
  select 'cliente_tarifa_version', count(*) from cliente_tarifa_version
) x order by t;

-- 2. Conteos por estado
select 'status.waste_requests', status::text, count(*) from waste_requests group by status order by 2;
select 'status.scheduled_services', status::text, count(*) from scheduled_services group by status order by 2;
select 'source.scheduled_services', source_type::text, count(*) from scheduled_services group by source_type order by 2;
select 'status.disposal_trips', status::text, count(*) from disposal_trips group by status order by 2;
select 'status.delivery_proposals', status::text || ':' || kind::text, count(*) from waste_request_delivery_proposals group by status, kind order by 2;
select 'status.delivery_windows', status::text, count(*) from client_delivery_windows group by status order by 2;

-- 3. Kg netos repartidos por cliente y mes
select 'kg.net_by_client_month', coalesce(e.client_id::text, 'sin_cliente') || ':' || to_char(t.service_date, 'YYYY-MM'),
       round(sum(e.allocated_net_weight), 2)
from disposal_trip_entries e join disposal_trips t on t.id = e.trip_id
group by 2 order by 2;
select 'kg.net_total', 'disposal_trips.net_weight', round(coalesce(sum(net_weight), 0), 2) from disposal_trips;
select 'kg.declared_total', 'disposal_trip_entries.declared_kg', round(coalesce(sum(declared_kg), 0), 2) from disposal_trip_entries;

-- 4. Avance de solicitudes
select 'kg.request_progress', 'requested', round(coalesce(sum(requested_kg), 0), 2) from waste_requests;
select 'kg.request_progress', 'delivered', round(coalesce(sum(delivered_kg), 0), 2) from waste_requests;

-- 5. Consecutivos
select 'counter.max', 'disposal_trips.ticket_number', coalesce(max(ticket_number), 0) from disposal_trips;
select 'counter.max', 'scheduled_services.service_number', count(service_number) from scheduled_services;
select 'counter.max', 'waste_requests.folio', count(distinct folio) from waste_requests;
select 'counter.max', 'delivery_proposals.folio', count(distinct folio) from waste_request_delivery_proposals;

-- 6. Casos especiales que la migración debe conservar
select 'case', 'client_delivery_services', count(*) from scheduled_services where is_client_delivery;
select 'case', 'services_outside_window', count(*) from scheduled_services where outside_window;
select 'case', 'services_with_window', count(*) from scheduled_services where delivery_window_id is not null;
select 'case', 'proposals_replacing_service', count(*) from waste_request_delivery_proposals where replaces_scheduled_service_id is not null;
select 'case', 'proposals_replacing_route', count(*) from waste_request_delivery_proposals where replaces_fixed_route_id is not null;
select 'case', 'proposals_replacing_window', count(*) from waste_request_delivery_proposals where replaces_delivery_window_id is not null;
select 'case', 'proposals_created_route', count(*) from waste_request_delivery_proposals where created_fixed_route_id is not null;
select 'case', 'proposals_review_adjusted', count(*) from waste_request_delivery_proposals where review_adjusted;
select 'case', 'trips_multi_per_vehicle_day', count(*) from (
  select vehicle_id, service_date from disposal_trips group by 1, 2 having count(*) > 1) x;
select 'case', 'entries_declared_source', coalesce(declared_kg_source::text, 'null') || ':' || count(*) from disposal_trip_entries group by declared_kg_source order by 3;
select 'case', 'trips_unload_source', coalesce(unloaded_source::text, 'null') || ':' || count(*) from disposal_trips group by unloaded_source order by 3;
select 'case', 'client_fleet_vehicles', count(*) from vehicles where client_id is not null;
select 'case', 'client_fleet_drivers', count(*) from drivers where client_id is not null;
select 'case', 'vehicles_with_documents', count(*) from vehicles where documents is not null and documents::text not in ('{}', '[]', 'null');

-- 7. Recursos (D3)
select 'count', 'transportation_companies', count(*) from transportation_companies;
select 'count', 'vehicle_assigned', count(*) from vehicle_assigned;
select 'count', 'driver_crew_members', count(*) from driver_crew_members;
select 'count', 'scales', count(*) from scales;
select 'doc.vehicle', v.plate || ':' || d.key || ':' || (d.value->>'expiresAt') || ':' || (d.value->>'fileName') || ':' || (d.value->>'uploadedBy'), 1 from vehicles v, jsonb_each(v.documents) d order by 2;

-- 8. Pedidos (D4)
select 'count', 'waste_request_documents', count(*) from waste_request_documents;
select 'count', 'waste_request_drafts', count(*) from waste_request_drafts;
select 'count', 'waste_request_generador', count(*) from waste_request_generador;
select 'count', 'waste_request_notification_settings', count(*) from waste_request_notification_settings;
select 'doc.kind', document_kind || ':' || case when waste_request_id is not null then 'request' else 'draft' end, count(*) from waste_request_documents group by 2 order by 2;
select 'order.waste', 'public_utility:' || is_public_utility || ':nuap:' || (nuap_code is not null) || ':contract:' || coalesce(contract_type, '-'), count(*) from waste_requests group by 2 order by 2;
select 'order.line', 'quantity', round(coalesce(sum(approximate_quantity), 0), 2) from waste_request_items;
select 'order.line', 'fulfilled', round(coalesce(sum(delivered_kg), 0), 2) from waste_request_items;
select 'order.line', 'with_treatment', count(*) from waste_request_items where treatment_id is not null;
select 'order.line', 'with_site', count(*) from waste_request_items where disposal_site_id is not null;
select 'order.line', 'value', round(coalesce(sum(line_value), 0), 2) from waste_request_items;
select 'order.status_changed', status::text || ':' || (status_changed_at is not null), count(*) from waste_requests group by 2 order by 2;
