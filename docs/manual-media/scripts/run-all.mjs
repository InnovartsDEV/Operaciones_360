import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { accounts, root } from './api.mjs';

async function stable() {
  let ok = 0;
  for (let i = 0; i < 120 && ok < 3; i++) {
    const up = await fetch(accounts.api + '/api/auth/ok').then((r) => r.ok, () => false);
    ok = up ? ok + 1 : 0;
    await new Promise((r) => setTimeout(r, 2000));
  }
}

const steps = [
  ['scripts/setup-demo.mjs'],
  ['scripts/te-user.cjs'],
  ['scripts/make-fixtures.mjs'],
  ['scripts/flows/02-cliente-solicitud.mjs'],
  ['scripts/flows/03-comercial-cotiza.mjs'],
  ['scripts/flows/04-cliente-acepta.mjs'],
  ['scripts/flows/05-programar.mjs'],
  ['scripts/flows/06-conductor.mjs'],
  ['scripts/flows/07-bascula.mjs'],
  ['scripts/flows/08-cierre.mjs'],
  ['scripts/flows/09-cliente-resultado.mjs'],
  ['scripts/flows/01-ingreso.mjs'],
  ['scripts/flows/10-pantallas.mjs'],
];

const only = process.argv.slice(2);
for (const [file] of steps) {
  if (only.length && !only.some((o) => file.includes(o))) continue;
  await stable();
  console.log(`\n=== ${file}`);
  execFileSync('node', [path.join(root, file)], { stdio: 'inherit', env: { ...process.env, STOP: 'end', MSYS_NO_PATHCONV: '1' } });
}
console.log('\nlisto');
