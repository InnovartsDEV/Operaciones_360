import fs from 'node:fs';
import path from 'node:path';
import { root } from './api.mjs';

const FLOWS = [
  { id: '01-ingreso', title: 'Entrar a Bioger 360', who: 'Todos los usuarios', color: '#3f6b4a', outro: 'Tu menú muestra solo lo que tu rol puede usar.' },
  { id: '02-cliente-solicitud', title: 'El cliente pide un servicio', who: 'Cliente · portal', color: '#2f5f9e', outro: 'La solicitud queda registrada con su folio.' },
  { id: '03-comercial-cotiza', title: 'Revisar y cotizar', who: 'Comercial', color: '#1f6b34', outro: 'La cotización y el contrato llegan al portal del cliente.' },
  { id: '04-cliente-acepta', title: 'Aceptar la cotización', who: 'Cliente · portal', color: '#2f5f9e', outro: 'Aceptada: ahora falta programar la recolección.' },
  { id: '05-programar', title: 'Programar la recolección', who: 'Operaciones', color: '#1f6b34', outro: 'El servicio queda en la agenda y en el celular del conductor.' },
  { id: '06-conductor', title: 'El día del conductor', who: 'Conductor · celular', color: '#9a6a12', outro: 'La carga va hacia la báscula de la planta.' },
  { id: '07-bascula', title: 'Pesaje en la báscula', who: 'Báscula', color: '#6b3fa0', outro: 'Peso neto = peso lleno − peso vacío.' },
  { id: '08-cierre', title: 'Avance y cierre', who: 'Comercial', color: '#1f6b34', outro: 'El cierre siempre lo hace una persona, con motivo.' },
  { id: '09-cliente-resultado', title: 'Lo que ve el cliente al final', who: 'Cliente · portal', color: '#2f5f9e', outro: 'El cliente consulta sus pesajes cuando quiera.' },
  { id: '00a-autorregistro', kicker: 'Cliente nuevo', title: 'El cliente se registra solo', who: 'Cliente nuevo', color: '#2f5f9e', outro: 'Ya puede pedir su primer servicio.' },
  { id: '00b-invitacion', kicker: 'Cliente nuevo', title: 'El comercial invita al cliente', who: 'Comercial y cliente', color: '#1f6b34', outro: 'Ya puede pedir su primer servicio.' },
  { id: '11-notificaciones-sse', kicker: 'Tiempo real', title: 'Notificaciones en tiempo real', who: 'Comercial y operación', color: '#5d8a1e', outro: 'Los cambios aparecen solos, sin recargar la página.' },
  { id: '12-modelo-estandar', kicker: 'Recorrido', title: 'Operaciones 360 en acción', who: 'Operación y administración', color: '#5d8a1e', outro: 'Una sola plataforma multiempresa, configurable por módulos y flujos.', brand: 'Manual Operaciones 360' },
  { id: '14-acceso-organizaciones', kicker: 'Plataforma', title: 'Organización y acceso', who: 'Superadmin y administración', color: '#5d8a1e', outro: 'Cada empresa opera aislada con sus propios módulos y roles.' },
  { id: '15-administracion-miembros', kicker: 'Administración', title: 'Miembros y roles', who: 'Administración', color: '#1f6b34', outro: 'Invita, asigna roles y controla qué puede hacer cada persona.' },
  { id: '16-ajustes-flujos', kicker: 'Configuración', title: 'Ajustes y flujos', who: 'Administración', color: '#5d8a1e', outro: 'La empresa configura sus consecutivos, tiquetes y etapas a su medida.' },
  { id: '17-clientes-tarifas', kicker: 'Maestros', title: 'Clientes y tarifas', who: 'Comercial y administración', color: '#2f5f9e', outro: 'La ficha del cliente y sus tarifas quedan listas para cotizar.' },
  { id: '18-catalogos', kicker: 'Maestros', title: 'Catálogos y parámetros', who: 'Administración', color: '#5d8a1e', outro: 'Los catálogos alimentan solicitudes, tarifas y tratamientos.' },
  { id: '19-flota-formularios', kicker: 'Maestros', title: 'Flota y formularios', who: 'Administración y operación', color: '#9a6a12', outro: 'Vehículos, tripulación, transportadoras y formularios quedan listos para operar.' },
  { id: '20-solicitudes', kicker: 'Operación', title: 'Solicitudes', who: 'Comercial y operación', color: '#1f6b34', outro: 'Cada solicitud concentra su avance, documentos y etapas en un solo lugar.' },
  { id: '21-programacion-entregas', kicker: 'Operación', title: 'Programación y entregas', who: 'Logística y operación', color: '#2f5f9e', outro: 'La agenda, las rutas fijas y las propuestas de entrega trabajan en conjunto.' },
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const words = (s) => s.split(/\s+/).filter(Boolean).length;
const stepDuration = (caption) => Math.max(4.5, Math.round((1.6 + words(caption) * 0.3) * 10) / 10);

const PALETTE = { ground: '#0f1f15', ink: '#f4f7f2', soft: '#b9c9bd', accent: '#f2a93b', card: '#ffffff' };

function rootHtml(flow, scenes, total) {
  const hosts = scenes
    .map(
      (s) => `      <div id="${s.id}" data-composition-id="${s.id}" data-composition-src="compositions/${s.id}.html" data-start="${s.start}" data-duration="${s.duration}" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>`,
    )
    .join('\n');
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: ${PALETTE.ground}; }
      #root { width: 100%; height: 100%; position: relative; font-family: Inter, sans-serif; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1920" data-height="1080">
${hosts}
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
}

const baseStyle = (flow) => `
    #root { position: absolute; inset: 0; overflow: hidden; font-family: Inter, sans-serif; color: ${PALETTE.ink};
      background: radial-gradient(1200px 700px at 80% -10%, ${flow.color}55, transparent 60%), ${PALETTE.ground}; }
    .chip { display: inline-flex; align-items: center; gap: 12px; padding: 10px 22px; border-radius: 999px; background: ${flow.color}; color: #fff; font-weight: 700; font-size: 28px; letter-spacing: .02em; }
`;

function titleScene(id, flow, n) {
  return `<template>
  <style>${baseStyle(flow)}
    #${id}-wrap { position: absolute; left: 192px; top: 300px; width: 1536px; }
    #${id}-kicker { font-size: 30px; color: ${PALETTE.soft}; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; margin-bottom: 26px; }
    #${id}-title { font-size: 108px; font-weight: 900; line-height: 1.02; letter-spacing: -.03em; margin: 28px 0 30px; }
    #${id}-sub { font-size: 36px; color: ${PALETTE.soft}; }
    #${id}-bar { position: absolute; left: 192px; top: 760px; height: 8px; width: 420px; background: ${PALETTE.accent}; border-radius: 4px; transform-origin: left center; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080">
    <div id="${id}-wrap">
      <div id="${id}-kicker">${esc(flow.brand ?? 'Manual Operaciones 360')} · ${esc(flow.kicker ?? `Flujo ${n}`)}</div>
      <div id="${id}-chip" class="chip">${esc(flow.who)}</div>
      <div id="${id}-title">${esc(flow.title)}</div>
      <div id="${id}-sub">${esc(flow.sub)}</div>
    </div>
    <div id="${id}-bar"></div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#${id}-kicker", { opacity: 1, y: 10 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0);
    tl.fromTo("#${id}-chip", { opacity: 1, y: 10 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0);
    tl.fromTo("#${id}-title", { opacity: 1, y: 24 }, { opacity: 1, y: 0, duration: 0.8, ease: "power4.out" }, 0);
    tl.fromTo("#${id}-wrap", { x: 0 }, { x: 24, duration: 5.4, ease: "none" }, 0);
    tl.fromTo("#${id}-sub", { opacity: 0 }, { opacity: 1, duration: 0.6 }, 0.9);
    tl.fromTo("#${id}-bar", { scaleX: 0 }, { scaleX: 1, duration: 0.8, ease: "power3.inOut" }, 1.0);
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
}

function outroScene(id, flow) {
  return `<template>
  <style>${baseStyle(flow)}
    #${id}-line { position: absolute; left: 192px; right: 192px; top: 420px; font-size: 72px; font-weight: 900; line-height: 1.12; letter-spacing: -.02em; }
    #${id}-foot { position: absolute; left: 192px; top: 700px; font-size: 30px; color: ${PALETTE.soft}; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080">
    <div id="${id}-line">${esc(flow.outro)}</div>
    <div id="${id}-foot">${esc(flow.brand ?? 'Manual Operaciones 360')} · ${esc(flow.title)}</div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#${id}-line", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.7, ease: "power4.out" }, 0.2);
    tl.fromTo("#${id}-foot", { opacity: 0 }, { opacity: 1, duration: 0.6 }, 0.8);
    tl.fromTo("#${id}-line", { x: 0 }, { x: 18, duration: 2.6, ease: "none" }, 0.9);
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
}

function stepScene(id, flow, step, index, count, asset, duration) {
  const mobile = step.viewport.width < 600;
  const vw = step.viewport.width;
  const vh = step.viewport.height;
  const hl = step.highlight;
  let frame;
  let caption;
  let zoom = 1;
  let origin = '50% 50%';
  let hlBox = '';
  if (!mobile) {
    const scale = 0.86;
    const w = Math.round(vw * scale);
    const h = Math.round(vh * scale);
    frame = { left: Math.round((1920 - w) / 2), top: 112, w, h, scale };
    caption = `left: ${frame.left}px; width: ${w}px; top: ${frame.top + h + 22}px;`;
    if (hl && hl.w > 0 && hl.h > 0) {
      const area = (hl.w * hl.h) / (vw * vh);
      const cx = Math.min(Math.max(hl.x + hl.w / 2, 0), vw);
      const cy = Math.min(Math.max(hl.y + hl.h / 2, 0), vh);
      zoom = area < 0.08 ? 1.35 : area < 0.25 ? 1.18 : 1.06;
      origin = `${((cx / vw) * 100).toFixed(1)}% ${((cy / vh) * 100).toFixed(1)}%`;
      hlBox = `left: ${Math.round(hl.x * scale) - 8}px; top: ${Math.round(hl.y * scale) - 8}px; width: ${Math.round(hl.w * scale) + 16}px; height: ${Math.round(hl.h * scale) + 16}px;`;
    }
  } else {
    const h = 900;
    const scale = h / vh;
    const w = Math.round(vw * scale);
    frame = { left: 330, top: 120, w, h, scale };
    caption = `left: ${330 + w + 110}px; width: ${1920 - (330 + w + 110) - 200}px; top: 430px;`;
    if (hl && hl.w > 0 && hl.h > 0) {
      hlBox = `left: ${Math.round(hl.x * scale) - 6}px; top: ${Math.round(hl.y * scale) - 6}px; width: ${Math.round(hl.w * scale) + 12}px; height: ${Math.round(hl.h * scale) + 12}px;`;
    }
  }
  return `<template>
  <style>${baseStyle(flow)}
    #${id}-head { position: absolute; left: ${mobile ? 330 : frame.left}px; top: 34px; display: flex; align-items: center; gap: 22px; }
    #${id}-step { font-size: 28px; color: ${PALETTE.soft}; font-weight: 700; }
    #${id}-ttl { font-size: 28px; color: ${PALETTE.ink}; font-weight: 700; }
    #${id}-frame { position: absolute; left: ${frame.left}px; top: ${frame.top}px; width: ${frame.w}px; height: ${frame.h}px; border-radius: ${mobile ? 44 : 18}px; overflow: hidden; box-shadow: 0 30px 80px rgba(0,0,0,.45); background: #fff; ${mobile ? 'outline: 10px solid #1d2a22;' : ''} }
    #${id}-zoom { position: absolute; inset: 0; transform-origin: ${origin}; }
    #${id}-img { position: absolute; left: 0; top: 0; width: ${frame.w}px; height: ${frame.h}px; }
    #${id}-hl { position: absolute; ${hlBox || 'display:none;'} border: 5px solid ${PALETTE.accent}; border-radius: 14px; box-shadow: 0 0 0 9999px rgba(10,20,14,.28); }
    #${id}-cap { position: absolute; ${caption} font-size: ${mobile ? 46 : 38}px; line-height: 1.28; font-weight: 700; color: ${PALETTE.ink}; }
    #${id}-num { display: inline-flex; width: 60px; height: 60px; border-radius: 50%; background: ${PALETTE.accent}; color: #1b1205; font-weight: 900; font-size: 30px; align-items: center; justify-content: center; margin-bottom: 22px; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080">
    <div id="${id}-head"><span id="${id}-chip" class="chip">${esc(flow.who)}</span><span id="${id}-ttl">${esc(flow.title)}</span><span id="${id}-step">Paso ${index} de ${count}</span></div>
    <div id="${id}-frame">
      <div id="${id}-zoom">
        <img id="${id}-img" src="assets/${asset}" alt="" />
        <div id="${id}-hl" data-layout-ignore></div>
      </div>
    </div>
    <div id="${id}-cap">${mobile ? `<div id="${id}-num">${index}</div><br />` : ''}${esc(step.caption)}</div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.fromTo("#${id}-frame", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0);
    tl.fromTo("#${id}-head", { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0.05);
    tl.fromTo("#${id}-cap", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0.35);
    tl.fromTo("#${id}-zoom", { scale: 1 }, { scale: ${zoom}, duration: 1.4, ease: "power2.inOut" }, 0.9);
    tl.fromTo("#${id}-hl", { opacity: 0, scale: 1.12 }, { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(2)" }, 1.6);
    tl.fromTo("#${id}-frame", { x: 0 }, { x: ${mobile ? 0 : -14}, duration: ${Math.max(0.5, duration - 2.3).toFixed(2)}, ease: "none" }, 2.3);
    tl.fromTo("#${id}-cap", { x: 0 }, { x: 10, duration: ${Math.max(0.5, duration - 2.3).toFixed(2)}, ease: "none" }, 2.3);
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
}

const SUBS = {
  '01-ingreso': 'Iniciar sesión, conocer el menú y la seguridad de la cuenta.',
  '02-cliente-solicitud': 'El asistente de 4 pasos del portal del cliente.',
  '03-comercial-cotiza': 'Desbloquear, generar la cotización y enviarla.',
  '04-cliente-acepta': 'Firmar el contrato y aceptar desde el portal.',
  '05-programar': 'Asignar fecha, hora, vehículo y conductor.',
  '06-conductor': 'Del celular a la recolección registrada.',
  '07-bascula': 'Pesaje lleno, descarga, pesaje vacío y tiquete.',
  '08-cierre': 'Seguir los kilos entregados y cerrar la solicitud.',
  '09-cliente-resultado': 'Línea de tiempo, servicios e informe de pesajes.',
  '00a-autorregistro': 'Registro en el portal, verificación del correo y primera entrada.',
  '00b-invitacion': 'Crear el cliente, darle acceso y que cree su contraseña.',
  '11-notificaciones-sse': 'La campana, el toast y la bandeja se actualizan solos con cada cambio del cliente.',
  '12-modelo-estandar': 'Organización, flujos configurables y ajustes por empresa.',
  '14-acceso-organizaciones': 'Organizaciones, registro de usuarios y modo soporte entre empresas.',
  '15-administracion-miembros': 'Invitaciones, roles personalizados y matriz de permisos.',
  '16-ajustes-flujos': 'Ajustes de empresa y editor de flujos versionados.',
  '17-clientes-tarifas': 'Ficha del cliente, cartera, portal y tarifas asignadas.',
  '18-catalogos': 'Residuos o Productos, Tratamientos y Celdas de disposición o Lugares.',
  '19-flota-formularios': 'Vehículos, conductores, transportadoras y formularios versionados.',
  '20-solicitudes': 'Lista, asistente de creación y detalle con historial de etapas.',
  '21-programacion-entregas': 'Programación semanal, rutas fijas y notificaciones de entrega en vivo.',
};

const only = process.argv.slice(2);
const template = path.join(root, 'videos', '_plantilla');
for (const [n, flow] of FLOWS.entries()) {
  if (only.length && !only.includes(flow.id)) continue;
  flow.sub = SUBS[flow.id];
  const capDir = path.join(root, 'captures', flow.id);
  const { steps } = JSON.parse(fs.readFileSync(path.join(capDir, 'steps.json'), 'utf8'));
  const dir = path.join(root, 'videos', flow.id);
  fs.rmSync(path.join(dir, 'compositions'), { recursive: true, force: true });
  fs.rmSync(path.join(dir, 'assets'), { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'compositions'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  for (const f of ['hyperframes.json', 'meta.json']) {
    if (fs.existsSync(path.join(template, f)) && !fs.existsSync(path.join(dir, f))) fs.copyFileSync(path.join(template, f), path.join(dir, f));
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(template, 'package.json'), 'utf8'));
  pkg.name = `manual-${flow.id}`;
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkg, null, 2));

  const scenes = [];
  let t = 0;
  const add = (id, duration, html) => {
    fs.writeFileSync(path.join(dir, 'compositions', `${id}.html`), html);
    scenes.push({ id, start: Math.round(t * 10) / 10, duration });
    t += duration;
  };
  const slug = flow.id.replace(/^\d+-/, '').replace(/[^a-z]/g, '');
  add(`${slug}intro`, 5.5, titleScene(`${slug}intro`, flow, n + 1));
  steps.forEach((step, i) => {
    fs.copyFileSync(path.join(capDir, step.file), path.join(dir, 'assets', step.file));
    const id = `${slug}p${String(i + 1).padStart(2, '0')}`;
    const d = stepDuration(step.caption);
    add(id, d, stepScene(id, flow, step, i + 1, steps.length, step.file, d));
  });
  add(`${slug}fin`, 3.5, outroScene(`${slug}fin`, flow));
  const total = Math.round(t * 10) / 10;
  fs.writeFileSync(path.join(dir, 'index.html'), rootHtml(flow, scenes, total));
  console.log(`${flow.id}: ${steps.length} pasos, ${total}s`);
}
