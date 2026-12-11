// W1: cada empresa tiene su flujo de solicitudes (copia de la plantilla) y cada solicitud queda ligada a su versión.
import { execFileSync } from 'node:child_process';
import { login, call, sql, ORG, ADMIN, ROOT } from './lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const stamp = Date.now().toString().slice(-6);
const one = (query) => sql(query)[0]?.[0];

function sqlFails(query) {
  try {
    execFileSync(
      'docker',
      ['compose', 'exec', '-T', 'postgres-estandar', 'psql', '-U', 'estandar', '-d', process.env.CASOS_DB ?? 'estandar', '-v', 'ON_ERROR_STOP=1', '-tAc', query],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MSYS_NO_PATHCONV: '1' } },
    );
    return '';
  } catch (error) {
    return String(error.stderr ?? error.message);
  }
}

const defaultVersion = (orgId) => `(select v.id from workflow_versions v join workflows w on w.id = v.workflow_id
  where w.organization_id = '${orgId}' and w.entity_type = 'ORDER' and w.is_default and v.status = 'PUBLISHED')`;
const shape = (orgId) =>
  sql(`select
      (select count(*) from workflow_states where version_id = ${defaultVersion(orgId)}),
      (select count(*) from workflow_state_requirements where version_id = ${defaultVersion(orgId)}),
      (select count(*) from workflow_transitions where version_id = ${defaultVersion(orgId)}),
      (select count(*) from workflow_transition_requirements where version_id = ${defaultVersion(orgId)}),
      (select count(*) from workflow_transition_conditions c join workflow_transitions t on t.id = c.transition_id
        where t.version_id = ${defaultVersion(orgId)})`)[0].join(',');

check(
  'Cada empresa tiene un flujo de solicitudes por defecto con una versión publicada',
  one(`select count(*) from organization o where not exists (
         select 1 from workflows w join workflow_versions v on v.workflow_id = w.id and v.status = 'PUBLISHED'
         where w.organization_id = o.id and w.entity_type = 'ORDER' and w.is_default)`) === '0',
);
check('Ninguna solicitud sin versión de flujo', one(`select count(*) from orders where workflow_version_id is null`) === '0');
check(
  'Ninguna solicitud ligada al flujo de otra empresa',
  one(`select count(*) from orders o join workflow_versions v on v.id = o.workflow_version_id where v.organization_id <> o.organization_id`) === '0',
);
check('BIOGER: 10 etapas, 13 requisitos, 39 salidas, 18 exigencias, 20 condiciones', shape(ORG) === '10,13,39,18,20', shape(ORG));
check(
  'BIOGER: las etapas tienen los códigos de los estados de hoy',
  one(`select string_agg(code, ',' order by code) from workflow_states where version_id = ${defaultVersion(ORG)}`) ===
    'BLOQUEADA,CERRADA,COTIZADA,EN_EJECUCION,PENDIENTE,PENDIENTE_COTIZACION,PENDIENTE_CREACION_SIESA,PROGRAMADA,RECHAZADA,RECHAZADA_CLIENTE',
);

const bioger = await login(ADMIN.email, ADMIN.password, ORG);
const org = await call(bioger, 'POST', 'auth/organization/create', {
  name: `Empresa Prueba Flujo ${stamp}`,
  slug: `prueba-flujo-${stamp}`,
  nit: `802${stamp}`,
});
const newOrgId = org.body?.id;
check('Crear empresa nueva', org.ok && !!newOrgId, org.ok ? '' : JSON.stringify(org.body).slice(0, 200));
if (newOrgId) {
  check('La empresa nueva recibe su flujo al crearse', shape(newOrgId) === '10,13,39,18,20', shape(newOrgId));
  check(
    'El flujo de la empresa nueva es suyo (no comparte filas con BIOGER)',
    one(`select count(*) from workflow_versions v join workflows w on w.id = v.workflow_id
         where w.organization_id = '${newOrgId}' and v.organization_id = '${newOrgId}' and v.status = 'PUBLISHED'`) === '1',
  );
}

const version = one(`select v.id from workflow_versions v join workflows w on w.id = v.workflow_id
                     where w.organization_id = '${ORG}' and w.is_default and v.status = 'PUBLISHED'`);
check('Una versión publicada no deja cambiar sus etapas',
  /no se puede modificar/.test(sqlFails(`update workflow_states set name = 'X' where version_id = '${version}' and code = 'CERRADA'`)));
check('Una versión publicada no deja borrar sus condiciones',
  /no se puede modificar/.test(sqlFails(`delete from workflow_transition_conditions where transition_id in (select id from workflow_transitions where version_id = '${version}')`)));
check('Una versión publicada no vuelve a borrador',
  /solo puede pasar a archivada/.test(sqlFails(`update workflow_versions set status = 'DRAFT' where id = '${version}'`)));
const draft = `begin;
  with w as (select id, organization_id from workflows where organization_id = '${ORG}' and is_default),
  v as (insert into workflow_versions (organization_id, workflow_id, version, updated_at) select organization_id, id, 999, now() from w returning id, organization_id),
  s as (insert into workflow_states (organization_id, version_id, code, name, category, position, is_final)
        select organization_id, id, x.code, x.code, 'OPEN', x.pos, x.fin from v,
        (values ('UNA', 0, false), ('OTRA', 1, false), ('FIN', 2, true)) as x(code, pos, fin) returning version_id)
  select 1;
  insert into workflow_state_requirements (organization_id, version_id, state_code, code, kind, label, permission, position)
  select organization_id, id, 'UNA', 'POLIZA', 'MANUAL', 'Póliza', 'wasteRequest:update', 0 from workflow_versions where workflow_id in (select id from workflows where organization_id = '${ORG}' and is_default) and version = 999;
  insert into workflow_transitions (organization_id, version_id, from_code, action, to_code, label, trigger, priority)
  select organization_id, id, 'OTRA', 'CLOSE', 'FIN', 'Cerrar', 'MANUAL', 1 from workflow_versions where workflow_id in (select id from workflows where organization_id = '${ORG}' and is_default) and version = 999;
  insert into workflow_transition_requirements (organization_id, version_id, transition_id, requirement_id)
  select t.organization_id, t.version_id, t.id, r.id from workflow_transitions t join workflow_state_requirements r on r.version_id = t.version_id
  where t.version_id in (select id from workflow_versions where version = 999 and organization_id = '${ORG}');
  rollback;`;
check('Una salida no puede exigir un requisito de otra etapa', /etapa de origen/.test(sqlFails(draft)), sqlFails(draft).split('\n')[0]);
check('La prueba en borrador no dejó filas', one(`select count(*) from workflow_versions where version = 999`) === '0');

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones en verde`);
process.exit(failed ? 1 : 0);
