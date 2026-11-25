-- Grupo 4: casos sintéticos, clonando filas reales y cambiando solo lo necesario.
-- Solo para la base de pruebas. Cubren formas de datos que la migración debe conservar
-- y que no vale la pena reproducir por el flujo del portal (cotización con PDF, sesión del cliente).
-- Marca: folios 'SIN-*', observaciones / motivos con '[sintético]'.
-- Se puede correr varias veces: borra los sintéticos anteriores antes de crearlos.
\set ON_ERROR_STOP 1
begin;

-- Clona una fila con un id nuevo aplicando un parche JSON. Devuelve el id nuevo.
create or replace function pg_temp.clone_row(tbl text, src uuid, patch jsonb) returns uuid
language plpgsql as $$
declare new_id uuid := uuidv7();
begin
  execute format(
    'insert into %1$I select (jsonb_populate_record(null::%1$I, to_jsonb(t) || $2 || jsonb_build_object(''id'', $3))).* from %1$I t where t.id = $1',
    tbl) using src, patch, new_id;
  return new_id;
end $$;

-- Limpieza de una corrida anterior.
delete from waste_request_delivery_proposal_trip_wastes where trip_id in (
  select t.id from waste_request_delivery_proposal_trips t join waste_request_delivery_proposals p on p.id = t.proposal_id where p.folio like 'SIN-%');
delete from waste_request_delivery_proposal_trips where proposal_id in (select id from waste_request_delivery_proposals where folio like 'SIN-%');
delete from waste_request_delivery_proposals where folio like 'SIN-%';
delete from waste_request_items where waste_request_id in (select id from waste_requests where folio like 'SIN-%');
delete from waste_requests where folio like 'SIN-%';
delete from scheduled_service_waste_types where scheduled_service_id in (select id from scheduled_services where service_number like 'SIN-%');
delete from scheduled_services where service_number like 'SIN-%';

do $$
declare
  base_request uuid := (select id from waste_requests where folio = 'RCH-00067');          -- PROGRAMADA, viva
  base_proposal uuid := (select id from waste_request_delivery_proposals where folio = 'PRG-000004'); -- 2 viajes
  base_window uuid := (select id from client_delivery_windows where status = 'VENCIDA' limit 1);
  base_window_service uuid := (select id from scheduled_services where service_number = 'SRV-000028');
  replace_service uuid := (select id from scheduled_services where label = 'servicio B2 queda CONFIRMADO (prueba estándar)');
  replace_route uuid := (select id from fixed_routes where name = 'Ruta prueba estándar');
  r record; new_req uuid; new_prop uuid; new_trip uuid; new_svc uuid; t record; w record;
  n int := 0;
begin
  -- 1. Solicitudes en los estados que faltaban.
  for r in select * from (values
      ('SIN-00001', 'PENDIENTE', null),
      ('SIN-00002', 'RECHAZADA_CLIENTE', '[sintético] El cliente rechazó el valor cotizado.'),
      ('SIN-00003', 'PENDIENTE_CREACION_SIESA', '[sintético] Cliente nuevo: pendiente de validación y creación en Siesa.')
    ) as v(folio, status, reason)
  loop
    new_req := pg_temp.clone_row('waste_requests', base_request, jsonb_build_object(
      'folio', r.folio, 'status', r.status, 'status_reason', r.reason, 'status_changed_at', now(),
      'observations', '[sintético] caso de prueba del modelo estándar'));
    for w in select id from waste_request_items where waste_request_id = base_request loop
      perform pg_temp.clone_row('waste_request_items', w.id, jsonb_build_object('waste_request_id', new_req));
    end loop;
  end loop;

  -- 2. Propuestas: pendiente, rechazada, cancelada, y pendientes que reemplazan servicio / ruta / ventana.
  for r in select * from (values
      ('SIN-PRG-01', 'PENDIENTE', 'ENTREGA_ADICIONAL', null::text, null::uuid, null::uuid, null::uuid),
      ('SIN-PRG-02', 'RECHAZADA', 'ENTREGA_ADICIONAL', 'rejection', null, null, null),
      ('SIN-PRG-03', 'CANCELADA', 'ENTREGA_ADICIONAL', 'cancel', null, null, null),
      ('SIN-PRG-04', 'PENDIENTE', 'ENTREGA_ADICIONAL', null, replace_service, null, null),
      ('SIN-PRG-05', 'PENDIENTE', 'ENTREGA_RECURRENTE', null, null, replace_route, null),
      ('SIN-PRG-06', 'PENDIENTE', 'ENTREGA_SOLICITUD', null, null, null, base_window)
    ) as v(folio, status, kind, why, rep_service, rep_route, rep_window)
  loop
    new_prop := pg_temp.clone_row('waste_request_delivery_proposals', base_proposal, jsonb_build_object(
      'folio', r.folio, 'status', r.status, 'kind', r.kind,
      'created_fixed_route_id', null, 'reviewed_at', null, 'reviewed_by_member_id', null, 'review_adjusted', false,
      'rejection_reason', case when r.why = 'rejection' then '[sintético] Sin vehículo disponible en la fecha.' end,
      'cancelled_at', case when r.why = 'cancel' then now() end,
      'cancel_reason', case when r.why = 'cancel' then '[sintético] El cliente canceló la entrega.' end,
      'replaces_scheduled_service_id', r.rep_service,
      'replaces_fixed_route_id', r.rep_route,
      'replaces_delivery_window_id', r.rep_window,
      'recurring_weekdays', case when r.kind = 'ENTREGA_RECURRENTE' then '["Lun","Jue"]'::jsonb else '[]'::jsonb end,
      'observations', '[sintético] caso de prueba del modelo estándar'));
    for t in select id from waste_request_delivery_proposal_trips where proposal_id = base_proposal loop
      new_trip := pg_temp.clone_row('waste_request_delivery_proposal_trips', t.id, jsonb_build_object(
        'proposal_id', new_prop, 'scheduled_service_id', null, 'delivery_window_id', null));
      for w in select id from waste_request_delivery_proposal_trip_wastes where trip_id = t.id loop
        perform pg_temp.clone_row('waste_request_delivery_proposal_trip_wastes', w.id, jsonb_build_object('trip_id', new_trip));
      end loop;
    end loop;
    n := n + 1;
  end loop;

  -- 3. Servicio de entrega del cliente registrado fuera de su ventana.
  new_svc := pg_temp.clone_row('scheduled_services', base_window_service, jsonb_build_object(
    'service_number', 'SIN-SRV-01', 'outside_window', true, 'status', 'PROGRAMADO',
    'request_sequence', null, 'label', '[sintético] entrega fuera de ventana',
    'confirmed_at', null, 'started_at', null, 'arrived_at', null, 'completed_at', null, 'completed_by_driver_id', null));
  for w in select id from scheduled_service_waste_types where scheduled_service_id = base_window_service loop
    perform pg_temp.clone_row('scheduled_service_waste_types', w.id, jsonb_build_object('scheduled_service_id', new_svc));
  end loop;

  raise notice 'propuestas sintéticas: %', n;
end $$;

-- 4. Kg declarado por el cliente: una entrada histórica pasa de BASCULA a CLIENTE (mismo valor).
update disposal_trip_entries set declared_kg_source = 'CLIENTE'
where id = (select id from disposal_trip_entries where declared_kg_source = 'BASCULA' and declared_kg is not null order by created_at limit 1);

commit;

select 'solicitudes', status, count(*) from waste_requests where folio like 'SIN-%' group by status;
select 'propuestas', status || ':' || kind ||
  case when replaces_scheduled_service_id is not null then ':reemplaza_servicio'
       when replaces_fixed_route_id is not null then ':reemplaza_ruta'
       when replaces_delivery_window_id is not null then ':reemplaza_ventana' else '' end, count(*)
from waste_request_delivery_proposals where folio like 'SIN-%' group by 2;
select 'servicio_fuera_de_ventana', count(*) from scheduled_services where outside_window;
select 'kg_declarado', declared_kg_source, count(*) from disposal_trip_entries group by 2;
