// Comprobación de D5.4d · datos de residuos de lo pesado en weighing_entry_wastes.
// D5.4d-1 creó la tabla; en D5.4d-2 el código ya la lee y escribe y las columnas viejas se borraron.
// Registra por la API real (puerto 3001) la entrada en báscula de un viaje pendiente y revisa que sus
// datos de residuos queden en la tabla nueva y que la API los devuelva igual que antes.
import { login, call, sql, ORG, ADMIN, TARIFA_RESIDUO, TARIFA_VEHICULO, CLIENTE_TARIFA_RESIDUO } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const sqlFails = (query) => {
  try {
    sql(query);
    return false;
  } catch {
    return true;
  }
};

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

const [[oldColumns]] = sql(`select count(*) from information_schema.columns where table_name = 'weighing_entries'
  and column_name in ('generator_id', 'generator_name', 'generator_document', 'origin_id', 'treatment_id', 'disposal_site_id', 'manifest_number')`);
check('weighing_entries ya no tiene columnas de residuos', oldColumns === '0', oldColumns);

const [[entries, wastes]] = sql(`select (select count(*) from weighing_entries), (select count(*) from weighing_entry_wastes)`);
check('Cada entrada de báscula tiene su fila de datos de residuos', entries === wastes && entries !== '0', `${entries} entradas, ${wastes} filas`);

const [[weighingId, stopId, clientId]] = sql(`select w.id, s.id, s.client_id from weighings w
  join trip_stops s on s.vehicle_id = w.vehicle_id and s.service_date = w.service_date and s.status = 'PENDIENTE_INGRESO'
  where w.status = 'PENDIENTE_INGRESO' and w.organization_id = '${ORG}' order by w.created_at limit 1`);
const [[itemId]] = sql(`select c.item_type_id from stop_collections c join trip_stop_results r on r.id = c.trip_stop_result_id
  where r.trip_stop_id = '${stopId}' order by c.consecutive limit 1`);
const [[treatmentId]] = sql(`select t.tratamiento_id from ${CLIENTE_TARIFA_RESIDUO} ctr join ${TARIFA_RESIDUO} t on t.id = ctr.tarifa_residuo_id
  where ctr.client_id = '${clientId}' and t.waste_type_id = '${itemId}' and t.status = 'ACTIVA' limit 1`);
const [[generatorId]] = sql(`select cp.party_id from client_parties cp join parties p on p.id = cp.party_id
  where cp.client_id = '${clientId}' and p.role = 'GENERATOR' order by cp.created_at limit 1`);
const [[scaleId]] = sql(`select id from scales where deleted_at is null and active and organization_id = '${ORG}' order by code limit 1`);

const entry = await call(bioger, 'POST', `weighings/trips/${weighingId}/entry`, {
  scaleId,
  weight: 9800,
  observations: 'Entrada D5.4d-2',
  confirmOverCapacity: true,
  entries: [{ scheduledServiceId: stopId, wasteTypeId: itemId, clientId, generatorId, treatmentId, manifestNumber: 'MAN-D54D-0002' }],
});
check('La báscula registra la entrada por la API', entry.ok, entry.ok ? String(entry.status) : JSON.stringify(entry.body).slice(0, 300));
if (entry.ok) {
  const [[entryId, generator, treatment, site, manifest]] = sql(`select e.id, coalesce(w.generator_id::text, 'ninguno'), w.treatment_id, coalesce(w.disposal_site_id::text, 'ninguna'), coalesce(w.manifest_number, 'ninguno')
    from weighing_entries e join weighing_entry_wastes w on w.weighing_entry_id = e.id
    where e.weighing_id = '${weighingId}' and e.trip_stop_id = '${stopId}' and e.item_type_id = '${itemId}'`);
  check('Sus datos de residuos quedan en weighing_entry_wastes', generator === generatorId && treatment === treatmentId && site !== 'ninguna' && manifest === 'MAN-D54D-0002', `${entryId.slice(-4)} celda ${site.slice(-4)}`);

  const detail = await call(bioger, 'GET', `weighings/trips/${weighingId}/detail`);
  const shown = (detail.data?.trip?.entries ?? detail.data?.entries ?? []).find((e) => e.id === entryId);
  check('El detalle del pesaje devuelve los datos de residuos igual que antes', detail.ok && shown?.manifestNumber === 'MAN-D54D-0002' && shown?.treatmentId === treatmentId && !('wasteProfile' in (shown ?? {})), `${detail.status} ${shown ? Object.keys(shown).length + ' campos' : 'sin entrada'}`);

  const [[anyEntry]] = sql(`select weighing_entry_id from weighing_entry_wastes limit 1`);
  check('Un tratamiento que no existe se rechaza', sqlFails(`update weighing_entry_wastes set treatment_id = gen_random_uuid() where weighing_entry_id = '${anyEntry}'`));
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
