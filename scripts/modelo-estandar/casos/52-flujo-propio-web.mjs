// W4b: la web muestra un flujo propio sin cambios de código. Crea en BIOGER un flujo de prueba que no es el de por
// defecto (PRUEBA_W4B_WEB): COTIZADA se llama "Propuesta enviada" para el equipo y "Propuesta por revisar" para el
// cliente, y pide un requisito manual "Visto bueno del gerente" para cerrar. Liga una solicitud COTIZADA a esa versión,
// corre la prueba de Playwright e2e/flujo-propio.spec.ts y devuelve la solicitud a su versión.
// Necesita la API en :3000 y la web en :5173 contra la base de pruebas.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { sql, ORG, ROOT } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const one = (query) => sql(query)[0]?.[0];

const defaultVersion = one(`select v.id from workflow_versions v join workflows w on w.id = v.workflow_id
  where w.organization_id = '${ORG}' and w.is_default and w.entity_type = 'ORDER' and v.status = 'PUBLISHED'`);

sql(`do $$
declare org uuid := '${ORG}'; src uuid := '${defaultVersion}'; wf uuid; ver uuid;
begin
  if exists (select 1 from workflows where organization_id = org and code = 'PRUEBA_W4B_WEB') then return; end if;
  insert into workflows (organization_id, entity_type, code, name, is_default, is_active, updated_at)
    values (org, 'ORDER', 'PRUEBA_W4B_WEB', 'Prueba W4b web (casos)', false, false, now()) returning id into wf;
  insert into workflow_versions (organization_id, workflow_id, version, updated_at) values (org, wf, 1, now()) returning id into ver;
  insert into workflow_states (organization_id, version_id, code, name, client_name, category, color, position, is_initial, is_final)
    select organization_id, ver, code,
      case when code = 'COTIZADA' then 'Propuesta enviada' else name end,
      case when code = 'COTIZADA' then 'Propuesta por revisar' else client_name end,
      category, color, position, is_initial, is_final
    from workflow_states where version_id = src;
  insert into workflow_state_requirements (organization_id, version_id, state_code, code, kind, check_key, params, label, permission, position)
    select organization_id, ver, state_code, code, kind, check_key, params, label, permission, position from workflow_state_requirements where version_id = src;
  insert into workflow_state_requirements (organization_id, version_id, state_code, code, kind, label, permission, position)
    values (org, ver, 'COTIZADA', 'VISTO_BUENO', 'MANUAL', 'Visto bueno del gerente', 'wasteRequest:update', 9);
  insert into workflow_transitions (organization_id, version_id, from_code, action, to_code, label, trigger, permission, priority, requires_reason, allows_loop)
    select organization_id, ver, from_code, action, to_code, label, trigger, permission, priority, requires_reason, allows_loop from workflow_transitions where version_id = src;
  insert into workflow_transition_requirements (organization_id, version_id, transition_id, requirement_id)
    select t2.organization_id, ver, t2.id, r2.id from workflow_transition_requirements tr
      join workflow_transitions t on t.id = tr.transition_id
      join workflow_state_requirements r on r.id = tr.requirement_id
      join workflow_transitions t2 on t2.version_id = ver and t2.from_code is not distinct from t.from_code and t2.action = t.action and t2.priority = t.priority
      join workflow_state_requirements r2 on r2.version_id = ver and r2.state_code = r.state_code and r2.code = r.code
    where tr.version_id = src;
  insert into workflow_transition_requirements (organization_id, version_id, transition_id, requirement_id)
    select org, ver, t.id, r.id from workflow_transitions t
      join workflow_state_requirements r on r.version_id = ver and r.state_code = 'COTIZADA' and r.code = 'VISTO_BUENO'
    where t.version_id = ver and t.from_code = 'COTIZADA' and t.action = 'CLOSE';
  insert into workflow_transition_conditions (organization_id, transition_id, check_key, params, negate, position)
    select c.organization_id, t2.id, c.check_key, c.params, c.negate, c.position from workflow_transition_conditions c
      join workflow_transitions t on t.id = c.transition_id
      join workflow_transitions t2 on t2.version_id = ver and t2.from_code is not distinct from t.from_code and t2.action = t.action and t2.priority = t.priority
    where t.version_id = src;
  update workflow_versions set status = 'PUBLISHED', published_at = now(), updated_at = now() where id = ver;
end $$`);
const testVersion = one(`select v.id from workflow_versions v join workflows w on w.id = v.workflow_id
  where w.organization_id = '${ORG}' and w.code = 'PRUEBA_W4B_WEB' and v.status = 'PUBLISHED'`);
check('Hay un flujo de prueba con la etapa renombrada y un requisito manual', !!testVersion && testVersion !== defaultVersion);

const [order] = sql(`select id, folio from orders where organization_id = '${ORG}' and deleted_at is null and status = 'COTIZADA'
  order by folio limit 1`);
if (!order) {
  check('Hay una solicitud COTIZADA para probar', false);
} else {
  const [id, folio] = order;
  sql(`update orders set workflow_version_id = '${testVersion}' where id = '${id}'`);
  try {
    execFileSync('npx', ['playwright', 'test', 'e2e/flujo-propio.spec.ts', '--reporter=line'], {
      cwd: join(ROOT, 'apps', 'web'),
      env: { ...process.env, FLUJO_ORDER_ID: id, FLUJO_FOLIO: folio },
      stdio: 'inherit',
      shell: true,
    });
    check(`La web muestra el flujo propio en ${folio}`, true);
  } catch {
    check(`La web muestra el flujo propio en ${folio}`, false, 'falló la prueba de Playwright');
  } finally {
    sql(`delete from order_requirement_checks where order_id = '${id}'`);
    sql(`update orders set workflow_version_id = '${defaultVersion}' where id = '${id}'`);
  }
  check('La solicitud volvió a su flujo y sigue COTIZADA', one(`select workflow_version_id::text || ' ' || status from orders where id = '${id}'`) === `${defaultVersion} COTIZADA`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
