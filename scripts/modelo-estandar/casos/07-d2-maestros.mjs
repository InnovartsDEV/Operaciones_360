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
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
