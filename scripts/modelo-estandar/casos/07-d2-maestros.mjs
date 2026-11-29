// Comprobación de D2 · maestros, contra la API real (puerto 3001).
// Escribe por la API y revisa en la base que cada dato quede en su tabla del núcleo o de la extensión.
import { login, call, sql, ORG, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const stamp = Date.now().toString().slice(-6);

const bioger = await login(ADMIN.email, ADMIN.password, ORG);

// --- F2.1 · item_types + item_type_waste_profiles -----------------------------
const created = await call(bioger, 'POST', 'waste-types', {
  code: `PRB-${stamp}`,
  name: `Residuo prueba D2 ${stamp}`,
  codigoRespel: 'Y1',
  peligroso: true,
  ordinario: false,
});
check('BIOGER crea un tipo de residuo con RESPEL', created.ok, created.ok ? '' : JSON.stringify(created.body).slice(0, 200));
if (created.ok) {
  const id = created.data.id;
  check(
    'La API devuelve los datos RESPEL igual que antes',
    created.data.codigoRespel === 'Y1' && created.data.peligroso === true && created.data.ordinario === false,
    JSON.stringify({ codigoRespel: created.data.codigoRespel, peligroso: created.data.peligroso, ordinario: created.data.ordinario }),
  );
  const [[respel, hazardous]] = sql(`select respel_code, hazardous from item_type_waste_profiles where item_type_id = '${id}'`);
  check('El RESPEL queda en item_type_waste_profiles', respel === 'Y1' && hazardous === 't', `${respel} ${hazardous}`);

  const updated = await call(bioger, 'PATCH', `waste-types/${id}`, { codigoRespel: null, peligroso: false, ordinario: true });
  check('BIOGER edita los datos RESPEL', updated.ok && updated.data.ordinario === true && updated.data.codigoRespel === null, JSON.stringify(updated.body).slice(0, 200));
  const [[respel2, hazardous2, ordinary2]] = sql(`select coalesce(respel_code, '-'), hazardous, ordinary from item_type_waste_profiles where item_type_id = '${id}'`);
  check('El perfil se actualiza', respel2 === '-' && hazardous2 === 'f' && ordinary2 === 't', `${respel2} ${hazardous2} ${ordinary2}`);

  const renamed = await call(bioger, 'PATCH', `waste-types/${id}`, {
    name: `Residuo prueba D2 ${stamp} editado`,
    codigoRespel: null,
    peligroso: false,
    ordinario: true,
  });
  check('Editar el nombre con el formulario completo conserva el perfil', renamed.ok && renamed.data.ordinario === true, JSON.stringify(renamed.data?.ordinario));

  const found = await call(bioger, 'GET', `waste-types?search=${encodeURIComponent(`prueba D2 ${stamp}`)}`);
  const row = found.data?.items?.find?.((item) => item.id === id) ?? found.data?.find?.((item) => item.id === id);
  check('La búsqueda lo encuentra con sus datos RESPEL', !!row && row.ordinario === true, JSON.stringify(row ?? found.data).slice(0, 200));

  const removed = await call(bioger, 'DELETE', `waste-types/${id}`);
  check('BIOGER borra el tipo de prueba', removed.ok, String(removed.status));
}

// --- F2.7 · waste_treatments -----------------------------------------------------
const treatments = await call(bioger, 'GET', 'treatments');
const treatmentList = treatments.data?.items ?? treatments.data;
check('BIOGER lista sus tratamientos', treatments.ok && Array.isArray(treatmentList) && treatmentList.length > 0, String(treatmentList?.length));
const [[ruleCount]] = sql(`select count(*) from waste_treatment_rules r join waste_treatments t on t.id = r.treatment_id where t.organization_id = '${ORG}'`);
check('Las reglas residuo + tratamiento siguen unidas a sus tratamientos', Number(ruleCount) > 0, ruleCount);

// --- F2.3 · parties + client_parties ---------------------------------------------
const [[clientId]] = sql(`select id from clients where organization_id = '${ORG}' and deleted_at is null order by code limit 1`);
const docTypes = await call(bioger, 'GET', `clients/${clientId}/generators/document-types`);
const docType = (docTypes.data ?? [])[0];
check('Hay tipos de documento para generadores', !!docType, JSON.stringify(docTypes.body).slice(0, 120));
if (docType) {
  const gen = await call(bioger, 'POST', `clients/${clientId}/generators`, {
    name: `Generador prueba D2 ${stamp}`,
    documentTypeId: docType.id,
    documentNumber: `77${stamp}`,
  });
  check('BIOGER agrega un generador al cliente', gen.ok, gen.ok ? '' : JSON.stringify(gen.body).slice(0, 200));
  if (gen.ok) {
    const genId = gen.data.id ?? gen.data?.generator?.id;
    const [[role]] = sql(`select role from parties where id = '${genId}'`);
    check('El generador queda en parties con role GENERATOR', role === 'GENERATOR', role);
    const [[linked]] = sql(`select count(*) from client_parties where client_id = '${clientId}' and party_id = '${genId}'`);
    check('Y queda vinculado al cliente en client_parties', linked === '1', linked);
    const list = await call(bioger, 'GET', `clients/${clientId}/generators`);
    const items = list.data?.items ?? list.data;
    check('La lista de generadores del cliente lo incluye', Array.isArray(items) && items.some((item) => item.id === genId), String(items?.length));
    const again = await call(bioger, 'POST', `clients/${clientId}/generators`, {
      name: `Generador prueba D2 ${stamp}`,
      documentTypeId: docType.id,
      documentNumber: `77${stamp}`,
    });
    const [[same]] = sql(`select count(*) from parties where document_number = '77${stamp}'`);
    check('El mismo documento no crea un segundo generador', same === '1', `${again.status} ${same}`);
    const removed = await call(bioger, 'DELETE', `clients/${clientId}/generators/${genId}`);
    check('BIOGER quita el generador de prueba', removed.ok, String(removed.status));
  }
}

// --- F2.4 · clients + client_waste_profiles + H8 ---------------------------------
const sharedDocument = `9${stamp}11`;
const bClient = await call(bioger, 'POST', 'clients', {
  code: `D2C-${stamp}`,
  name: `Cliente prueba D2 ${stamp}`,
  document: sharedDocument,
  domiciliary: true,
  isHospital: true,
  environmentalAuthorityNum: 'CVC-D2',
  tolerance: 7,
  deparment: 'Valle del Cauca',
});
check('BIOGER crea un cliente con datos de residuos', bClient.ok, bClient.ok ? '' : JSON.stringify(bClient.body).slice(0, 200));
if (bClient.ok) {
  const c = bClient.data;
  check(
    'La API devuelve los datos de residuos, la tolerancia y el departamento igual que antes',
    c.domiciliary === true && c.isHospital === true && c.environmentalAuthorityNum === 'CVC-D2' && Number(c.tolerance) === 7 && c.deparment === 'Valle del Cauca',
    JSON.stringify({ d: c.domiciliary, h: c.isHospital, e: c.environmentalAuthorityNum, t: c.tolerance, dep: c.deparment }),
  );
  const [[dom, hosp, env]] = sql(`select domiciliary, is_hospital, environmental_authority_num from client_waste_profiles where client_id = '${c.id}'`);
  check('Los datos de residuos quedan en client_waste_profiles', dom === 't' && hosp === 't' && env === 'CVC-D2', `${dom} ${hosp} ${env}`);
  const [[tol, dep]] = sql(`select tolerance_pct, department from clients where id = '${c.id}'`);
  check('La tolerancia y el departamento quedan en las columnas nuevas', Number(tol) === 7 && dep === 'Valle del Cauca', `${tol} ${dep}`);

  const edited = await call(bioger, 'PATCH', `clients/${c.id}`, { domiciliary: false, isShip: true });
  const [[dom2, ship2]] = sql(`select domiciliary, is_ship from client_waste_profiles where client_id = '${c.id}'`);
  check('Editar los datos de residuos actualiza el perfil', edited.ok && dom2 === 'f' && ship2 === 't', `${edited.status} ${dom2} ${ship2}`);

  const dup = await call(bioger, 'POST', 'clients', { code: `D2D-${stamp}`, name: 'Duplicado', document: sharedDocument });
  check('En la misma empresa el documento sigue sin poder repetirse', !dup.ok, String(dup.status));
}

// --- F2.2 · locations ---------------------------------------------------------------
const site = await call(bioger, 'POST', 'disposal-sites', { code: `CEL-${stamp}`, name: `Celda prueba D2 ${stamp}` });
check('BIOGER crea una celda', site.ok, site.ok ? '' : JSON.stringify(site.body).slice(0, 200));
if (site.ok) {
  const [[kind]] = sql(`select kind from locations where id = '${site.data.id}'`);
  check('La celda queda en locations como FACILITY', kind === 'FACILITY', kind);
  check('La respuesta no trae campos nuevos', !('kind' in site.data) && !('clientId' in site.data), Object.keys(site.data).join(','));
  const list = await call(bioger, 'GET', 'disposal-sites');
  check('La lista de celdas la incluye', Array.isArray(list.data) && list.data.some((item) => item.id === site.data.id), String(list.data?.length));
  const removed = await call(bioger, 'DELETE', `disposal-sites/${site.data.id}`);
  check('BIOGER borra la celda de prueba', removed.ok, String(removed.status));
}

// --- Empresa sin residuos: tipo de carga sin perfil ---------------------------
const org = await call(bioger, 'POST', 'auth/organization/create', {
  name: `Empresa Prueba D2 ${stamp}`,
  slug: `prueba-d2-${stamp}`,
  nit: `802${stamp}`,
});
check('Crear organización nueva', org.ok, org.ok ? '' : JSON.stringify(org.body).slice(0, 200));
if (org.ok) {
  const nueva = await login(ADMIN.email, ADMIN.password, org.body.id);
  const pallet = await call(nueva, 'POST', 'waste-types', { code: `PAL-${stamp}`, name: 'Pallet' });
  check('La empresa nueva crea un tipo de carga', pallet.ok, pallet.ok ? '' : JSON.stringify(pallet.body).slice(0, 200));
  if (pallet.ok) {
    const [[count]] = sql(`select count(*) from item_type_waste_profiles where item_type_id = '${pallet.data.id}'`);
    check('Sin datos de residuos no se crea perfil de residuos', count === '0', count);
    check('La API lo devuelve sin RESPEL', pallet.data.codigoRespel === null && pallet.data.peligroso === false && pallet.data.ordinario === false);
  }
  const nClient = await call(nueva, 'POST', 'clients', { code: `D2N-${stamp}`, name: 'Cliente otra empresa', document: sharedDocument });
  check('H8: otra empresa registra un cliente con el mismo documento', nClient.ok, nClient.ok ? '' : `${nClient.status} ${JSON.stringify(nClient.body).slice(0, 160)}`);
  if (nClient.ok) {
    const [[count]] = sql(`select count(*) from client_waste_profiles where client_id = '${nClient.data.id}'`);
    check('Su cliente no tiene perfil de residuos', count === '0', count);
    check('La API lo devuelve con los valores de siempre', nClient.data.domiciliary === false && nClient.data.validationType === 1, JSON.stringify({ d: nClient.data.domiciliary, v: nClient.data.validationType }));
  }
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
