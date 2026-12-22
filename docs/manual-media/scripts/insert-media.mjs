import fs from 'node:fs';
import path from 'node:path';

const docs = process.argv[2];
const file = path.join(docs, 'manual-usuario.html');
let html = fs.readFileSync(file, 'utf8');
const caps = path.join(docs, 'manual-media', 'captures');

html = html.replace(/\n?<div class="howto"[^>]*>[\s\S]*?<\/div>\n?/g, '\n');
html = html.replace(/\n?\s*<figure class="refshot">[\s\S]*?<\/figure>/g, '');
html = html.replace(/\n?<dialog id="lb"[\s\S]*?<\/script>\n?/g, '\n');
html = html.replace(/\n\/\* media \*\/[\s\S]*?\/\* \/media \*\/\n/g, '\n');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const steps = (flow) => JSON.parse(fs.readFileSync(path.join(caps, flow, 'steps.json'), 'utf8')).steps;
const img = (flow, f) => `img/${flow}--${f.replace('.png', '')}.webp`;

const block = (flow, title, video = true) => {
  const list = steps(flow);
  const mobile = flow.startsWith('06');
  const [w, h] = mobile ? [390, 844] : [1400, 875];
  const items = list
    .map((s, i) => `  <li><a class="zoom" href="${img(flow, s.file)}"><img loading="lazy" src="${img(flow, s.file)}" width="${w}" height="${h}" alt="Paso ${i + 1}: ${esc(s.caption)}"></a><p>${esc(s.caption)}</p></li>`)
    .join('\n');
  const vid = video
    ? `<figure class="vid"><video controls preload="none" playsinline poster="${img(flow, list[0].file)}" src="videos/${flow}.mp4"></video><figcaption>Video: ${esc(title)}</figcaption></figure>\n`
    : '';
  return `<div class="howto" id="v-${flow}">\n<h3>Así se ve: ${esc(title)}</h3>\n${vid}<ol class="shots${mobile ? ' m' : ''}">\n${items}\n</ol>\n</div>\n`;
};

const flows = [
  ['clientes', [['00a-autorregistro', 'el cliente se registra solo'], ['00b-invitacion', 'el comercial invita al cliente']]],
  ['ingreso', [['01-ingreso', 'entrar al sistema']]],
  ['solicitud', [['02-cliente-solicitud', 'el cliente crea su solicitud']]],
  ['cotizacion', [['03-comercial-cotiza', 'el comercial cotiza'], ['04-cliente-acepta', 'el cliente firma y acepta']]],
  ['programacion', [['05-programar', 'programar la recolección']]],
  ['conductor', [['06-conductor', 'el conductor en el celular']]],
  ['bascula', [['07-bascula', 'pesaje en báscula']]],
  ['cierre', [['08-cierre', 'avance y cierre']]],
  ['portal', [['09-cliente-resultado', 'el cliente consulta el resultado']]],
  ['notificaciones-tiempo-real', [['11-notificaciones-sse', 'notificaciones en tiempo real']]],
];

for (const [id, list] of flows) {
  const re = new RegExp(`(<section id="${id}">[\\s\\S]*?)(</section>)`);
  if (!re.test(html)) throw new Error(`sin sección ${id}`);
  const have = list.filter(([f]) => fs.existsSync(path.join(caps, f, 'steps.json')));
  if (have.length) html = html.replace(re, (_, body, end) => body + have.map(([f, t]) => block(f, t)).join('') + end);
}

const ref = fs.existsSync(path.join(caps, '10-pantallas', 'steps.json')) ? steps('10-pantallas') : [];
const byName = Object.fromEntries(ref.map((s) => [s.file.replace(/^\d+-|\.png$/g, ''), s]));
const anchors = [
  ['clientes', '<h3>Lista de clientes'],
  ['tarifas', '<h3>Tarifas de residuo'],
  ['notificaciones', '<h3>Notificaciones'],
  ['vehiculos', '<h3>Vehículos'],
  ['conductores', '<h3>Conductores'],
  ['empresas', '<h3>Empresas de transporte'],
  ['formularios', '<h3>Formularios'],
  ['basculas', '<h3>Básculas <'],
  ['roles', '<h3>Roles'],
  ['residuos', '<h3>Residuos'],
  ['ejes', '<h3>Configuración de ejes'],
  ['celdas', '<h3>Celdas de disposición'],
  ['zonas', '<h3>Áreas y Zonas'],
  ['areas', '<h3>Áreas y Zonas'],
  ['parametros', '<h3>Parámetros <span'],
  ['tratamientos', '<h3>Tratamientos'],
];
for (const [name, h3] of ref.length ? anchors : []) {
  const s = byName[name];
  if (!s) throw new Error(`sin captura ${name}`);
  const at = html.indexOf(h3);
  if (at < 0) throw new Error(`sin ancla ${h3}`);
  const eol = html.indexOf('\n', at);
  const fig = `\n    <figure class="refshot"><a class="zoom" href="${img('10-pantallas', s.file)}"><img loading="lazy" src="${img('10-pantallas', s.file)}" width="1400" height="875" alt="${esc(s.caption)}"></a><figcaption>${esc(s.caption)}</figcaption></figure>`;
  html = html.slice(0, eol) + fig + html.slice(eol);
}

const css = `
/* media */
.howto{margin-top:30px;padding-top:22px;border-top:1px solid var(--line)}
.howto h3{margin:0 0 14px}
.vid{margin:0 0 22px}
.vid video{display:block;width:100%;height:auto;aspect-ratio:16/9;border-radius:12px;border:1px solid var(--line);background:#000}
.vid figcaption,.refshot figcaption{margin-top:8px;font-size:13px;color:var(--fg-soft)}
.shots{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 20px;counter-reset:k}
.shots.m{grid-template-columns:repeat(4,minmax(0,1fr))}
.shots li{counter-increment:k;margin:0;min-width:0}
.zoom{display:block;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--muted);cursor:zoom-in}
.zoom img{display:block;width:100%;height:auto}
.zoom:hover{border-color:var(--accent-2)}
.zoom:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.shots p{margin:10px 0 0;font-size:14px;line-height:1.45;display:flex;gap:10px;max-width:none}
.shots p::before{content:counter(k);flex:none;width:22px;height:22px;border-radius:50%;background:var(--accent);color:var(--bg);font-size:12px;font-weight:700;display:grid;place-items:center;margin-top:-1px}
.refshot{margin:12px 0 16px;max-width:900px}
#lb{border:0;padding:0;background:transparent;max-width:min(96vw,1600px);max-height:94vh}
#lb::backdrop{background:oklch(0.15 0.01 160 / .82)}
#lb img{display:block;max-width:min(96vw,1600px);max-height:88vh;width:auto;height:auto;border-radius:10px}
#lb p{margin:10px 0 0;color:#fff;font-size:14px;text-align:center}
@media (max-width:720px){.shots{grid-template-columns:minmax(0,1fr)}.shots.m{grid-template-columns:repeat(2,minmax(0,1fr))}}
/* /media */
`;
html = html.replace('</style>', css + '</style>');

const lb = `<dialog id="lb" aria-label="Imagen ampliada"><img alt=""><p></p></dialog>
<script>
(()=>{const d=document.getElementById('lb'),im=d.querySelector('img'),p=d.querySelector('p');
document.addEventListener('click',e=>{const a=e.target.closest('a.zoom');if(a){e.preventDefault();const i=a.querySelector('img');im.src=a.href;im.alt=i.alt;const c=a.parentElement.querySelector('p,figcaption');p.textContent=c?c.textContent:'';d.showModal();return}if(e.target.closest('#lb'))d.close()});
document.querySelectorAll('video').forEach(v=>v.addEventListener('play',()=>document.querySelectorAll('video').forEach(o=>o!==v&&o.pause())));})();
</script>
`;
html = html.replace(/<\/body>|$/, (m) => lb + m);

fs.writeFileSync(file, html);
console.log('ok', html.length);
