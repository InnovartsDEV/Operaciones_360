import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './api.mjs';

const docs = path.resolve(root, '..');
const out = path.join(root, 'entrega');
const name = 'Manual Operations360 - Modelo Estandar';
const dir = path.join(out, name);
const zip = path.join(out, `${name}.zip`);

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(dir, 'archivos', 'img'), { recursive: true });
fs.mkdirSync(path.join(dir, 'archivos', 'videos'), { recursive: true });

const html = fs
  .readFileSync(path.join(docs, 'manual-usuario.html'), 'utf8')
  .replace(/(src|href|poster)="(img|videos)\//g, '$1="archivos/$2/');
fs.writeFileSync(path.join(dir, 'ABRIR MANUAL.html'), html);

for (const sub of ['img', 'videos']) {
  for (const f of fs.readdirSync(path.join(docs, sub))) {
    fs.copyFileSync(path.join(docs, sub, f), path.join(dir, 'archivos', sub, f));
  }
}

const missing = [...html.matchAll(/(?:src|href|poster)="(archivos\/[^"]+)"/g)]
  .map((m) => m[1])
  .filter((p) => !fs.existsSync(path.join(dir, p)));
if (missing.length) throw new Error(`faltan archivos: ${missing.join(', ')}`);

execFileSync('powershell.exe', [
  '-NoProfile',
  '-Command',
  `Compress-Archive -Path '${dir}' -DestinationPath '${zip}' -CompressionLevel Optimal`,
], { stdio: 'inherit' });

console.log(`${zip} ${(fs.statSync(zip).size / 1048576).toFixed(1)} MB`);
