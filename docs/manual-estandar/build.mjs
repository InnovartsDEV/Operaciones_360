import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const docs = path.resolve(here, '..');
const sectionsDir = path.join(here, 'sections');
const order = [
  '01-inicio.html',
  '02-administracion.html',
  '03-maestros.html',
  '04-solicitudes-portal.html',
  '05-operacion.html',
  '06-tutoriales.html',
];

const parts = [];
for (const file of order) {
  const full = path.join(sectionsDir, file);
  if (!fs.existsSync(full)) {
    console.warn(`falta ${file}`);
    continue;
  }
  parts.push(fs.readFileSync(full, 'utf8').trim());
}
const body = parts.join('\n\n');
const template = fs.readFileSync(path.join(here, 'template.html'), 'utf8');
const html = template.replace('<!-- SECTIONS -->', body);
if (!html.includes('id="que-es"')) throw new Error('No se ensamblaron las secciones');
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const repeated = ids.filter((id, index) => ids.indexOf(id) !== index);
if (repeated.length) console.warn('IDs repetidos:', [...new Set(repeated)]);
const target = path.join(docs, 'manual-usuario.html');
fs.writeFileSync(target, html);
console.log(`${target}: ${(html.length / 1024).toFixed(1)} KB, ${ids.filter((id) => id.startsWith('section-') || true).length} ids`);
