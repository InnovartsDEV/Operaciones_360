import { login, call, sql, ORG, ADMIN } from './lib.mjs';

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

const [[naive]] = sql(`select count(*) from information_schema.columns where table_schema = 'public' and data_type = 'timestamp without time zone' and table_name <> '_prisma_migrations'`);
check('Ninguna columna guarda un instante sin zona horaria', naive === '0', naive);
const [[quantities]] = sql(`select count(*) from information_schema.columns where table_schema = 'public' and (column_name in ('declared_quantity', 'approximate_quantity') or (table_name = 'stop_collections' and column_name = 'quantity')) and numeric_precision = 14 and numeric_scale = 4`);
check('Las 6 cantidades usan numeric(14,4)', quantities === '6', quantities);
const [[checks]] = sql(`select count(*) from pg_constraint where contype = 'c' and conname like '%\_time\_check' and convalidated`);
check('Las 10 horas tienen su CHECK', checks === '10', checks);
check('La base rechaza una hora inválida', sqlFails(`update trip_stops set pickup_time = '25:00' where id = (select id from trip_stops limit 1)`));
check('La base rechaza una hora sin cero inicial', sqlFails(`update trip_stops set pickup_time = '9:00' where id = (select id from trip_stops limit 1)`));

const before = Date.now();
const session = await login(ADMIN.email, ADMIN.password, ORG);
const slug = `hora-${before}`;
const area = await call(session, 'POST', 'areas', { code: slug.toUpperCase(), name: slug });
const created = new Date(area.data?.createdAt).getTime();
check('Un registro nuevo guarda el instante real', area.ok && Math.abs(created - before) < 60000, `${area.status} ${area.data?.createdAt}`);
const [[stored]] = sql(`select extract(epoch from created_at) * 1000 from areas where id = '${area.data?.id}'`);
check('La API y la base coinciden en el instante', Math.abs(Number(stored) - created) < 2, `${Number(stored) - created} ms`);
await call(session, 'DELETE', `areas/${area.data?.id}`);
const me = await call(session, 'GET', 'auth/get-session');
check('La sesión sigue vigente', me.ok && new Date(me.body?.session?.expiresAt).getTime() > Date.now(), String(me.status));

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);
