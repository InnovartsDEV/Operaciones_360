// W5a: editor de flujos. En terew crea un borrador copiando la versión publicada, lo guarda con una etapa renombrada
// y un requisito manual, valida, comprueba que quitar una acción del sistema impide publicar, publica, y revisa que
// las solicitudes vean la etapa nueva, que la versión anterior quede archivada y que una versión publicada no cambie.
import { login, call, sql, ADMIN } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const msg = (r) => JSON.stringify(r.body?.message ?? r.body?.error ?? '').slice(0, 200);

const TEREW = sql(`select id from organization where slug = 'terew'`)[0]?.[0];
const admin = await login(ADMIN.email, ADMIN.password);
await call(admin, 'POST', `admin/organizations/${TEREW}/access`, {});
await call(admin, 'POST', 'auth/organization/set-active', { organizationId: TEREW });

let list = await call(admin, 'GET', 'workflows');
const workflow = list.data?.[0];
check('GET /workflows da el flujo de terew', list.ok && !!workflow, `${list.status}`);
for (const version of workflow?.versions ?? []) {
  if (version.status === 'DRAFT') await call(admin, 'DELETE', `workflows/versions/${version.id}`);
}
list = await call(admin, 'GET', 'workflows');
const published = list.data[0].versions.find((v) => v.status === 'PUBLISHED');

const catalog = await call(admin, 'GET', 'workflows/catalog');
check('El catálogo trae acciones, comprobaciones y permisos', catalog.ok && catalog.data.actions.length > 10 && catalog.data.permissions.includes('workflow:publish'));

const created = await call(admin, 'POST', `workflows/${workflow.id}/draft`, { from: 'PUBLISHED' });
const draft = created.data;
check('Nueva versión copia la publicada como borrador', created.ok && draft.status === 'DRAFT' && draft.version === published.version + 1, `${created.status} ${msg(created)}`);
const again = await call(admin, 'POST', `workflows/${workflow.id}/draft`, { from: 'PUBLISHED' });
check('Solo hay un borrador por flujo (409)', again.status === 409, `${again.status}`);

const definition = structuredClone(draft.definition);
const programada = definition.states.find((s) => s.code === 'PROGRAMADA');
programada.name = 'Lista para despacho';
programada.clientName = 'En preparación';
const cotizada = definition.states.find((s) => s.code === 'COTIZADA');
cotizada.requirements = [
  ...(cotizada.requirements ?? []).filter((r) => r.code !== 'VISTO_BUENO'),
  { code: 'VISTO_BUENO', kind: 'MANUAL', label: 'Visto bueno del gerente', permission: 'wasteRequest:update' },
];
for (const t of definition.transitions) {
  if (t.from === 'COTIZADA' && t.action === 'CLOSE') t.requires = [...(t.requires ?? []).filter((c) => c !== 'VISTO_BUENO'), 'VISTO_BUENO'];
}
const dupe = structuredClone(definition);
dupe.states.find((s) => s.code === 'COTIZADA').requirements.push({ code: 'VISTO_BUENO', kind: 'MANUAL', label: 'Otra vez', permission: 'wasteRequest:update' });
const dupeSave = await call(admin, 'PUT', `workflows/versions/${draft.id}`, { definition: dupe, layout: {} });
check('Guardar con un requisito repetido responde 422, no 500', dupeSave.status === 422, `${dupeSave.status} ${msg(dupeSave)}`);
const layout = Object.fromEntries(definition.states.map((s, i) => [s.code, { x: i * 220, y: 0 }]));
const saved = await call(admin, 'PUT', `workflows/versions/${draft.id}`, { definition, layout });
check(
  'Guardar el borrador reemplaza etapas, requisitos y posiciones',
  saved.ok &&
    saved.data.definition.states.find((s) => s.code === 'PROGRAMADA')?.name === 'Lista para despacho' &&
    saved.data.definition.transitions.some((t) => t.from === 'COTIZADA' && t.action === 'CLOSE' && t.requires.includes('VISTO_BUENO')) &&
    saved.data.layout?.PROGRAMADA?.x === layout.PROGRAMADA.x,
  `${saved.status} ${msg(saved)}`,
);

const marked = structuredClone(definition);
marked.states.find((s) => s.code === 'BLOQUEADA').mainPath = true;
marked.states.find((s) => s.code === 'EN_EJECUCION').mainPath = false;
const markedSave = await call(admin, 'PUT', `workflows/versions/${draft.id}`, { definition: marked, layout });
const markedState = (code) => markedSave.data?.definition.states.find((s) => s.code === code);
check(
  'El camino principal manual se guarda con la etapa (sí, no y automático)',
  markedSave.ok &&
    markedState('BLOQUEADA')?.mainPath === true &&
    markedState('EN_EJECUCION')?.mainPath === false &&
    markedState('COTIZADA')?.mainPath === undefined,
  `${markedSave.status} ${JSON.stringify(['BLOQUEADA', 'EN_EJECUCION', 'COTIZADA'].map((c) => markedState(c)?.mainPath))}`,
);
await call(admin, 'PUT', `workflows/versions/${draft.id}`, { definition, layout });

const bad = structuredClone(definition);
bad.transitions.push({ from: 'COTIZADA', action: 'CLOSE', to: 'CERRADA', label: 'Cerrada', trigger: 'MANUAL', priority: 1 });
const badSave = await call(admin, 'PUT', `workflows/versions/${draft.id}`, { definition: bad, layout });
check('Guardar con una prioridad repetida responde 422', badSave.status === 422, `${badSave.status} ${msg(badSave)}`);

const validOk = await call(admin, 'POST', `workflows/versions/${draft.id}/validate`, {});
check('El borrador es válido', validOk.ok && validOk.data.valid === true, JSON.stringify(validOk.data?.issues ?? msg(validOk)).slice(0, 200));

const noQuote = structuredClone(definition);
noQuote.transitions = noQuote.transitions.filter((t) => t.action !== 'QUOTE_SEND');
await call(admin, 'PUT', `workflows/versions/${draft.id}`, { definition: noQuote, layout });
const missing = await call(admin, 'POST', `workflows/versions/${draft.id}/validate`, {});
check('Quitar "Enviar cotización" (la dispara el sistema) es un problema', missing.ok && missing.data.issues.some((i) => i.code === 'missing-code-action'), JSON.stringify(missing.data?.issues).slice(0, 160));
const blocked = await call(admin, 'POST', `workflows/versions/${draft.id}/publish`, {});
check('No se publica con problemas (422)', blocked.status === 422, `${blocked.status} ${msg(blocked)}`);

await call(admin, 'PUT', `workflows/versions/${draft.id}`, { definition, layout });
const pub = await call(admin, 'POST', `workflows/versions/${draft.id}/publish`, {});
check('Publicar el borrador', pub.ok && pub.data.status === 'PUBLISHED', `${pub.status} ${msg(pub)}`);
list = await call(admin, 'GET', 'workflows');
const old = list.data[0].versions.find((v) => v.id === published.id);
check('La versión anterior queda archivada', old?.status === 'ARCHIVED', old?.status);

const stages = await call(admin, 'GET', 'orders/workflow');
check(
  'Las solicitudes ven la versión nueva',
  stages.ok && stages.data.workflowVersionId === draft.id && stages.data.states.find((s) => s.code === 'PROGRAMADA')?.name === 'Lista para despacho',
  `${stages.status}`,
);

const edit = await call(admin, 'PUT', `workflows/versions/${draft.id}`, { definition, layout });
check('Una versión publicada no se edita (409)', edit.status === 409, `${edit.status}`);
let layoutBlocked = false;
try {
  sql(`update workflow_versions set layout = '{}'::jsonb where id = '${draft.id}'`);
} catch {
  layoutBlocked = true;
}
check('La base no deja cambiar las posiciones de una versión publicada', layoutBlocked);

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
