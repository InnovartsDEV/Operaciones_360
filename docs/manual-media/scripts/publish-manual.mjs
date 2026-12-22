import fs from 'node:fs';
import path from 'node:path';
import { repo, root } from './api.mjs';

const docs = path.resolve(root, '..');
const dest = path.join(repo, 'apps', 'web', 'public', 'manual');
const tmp = `${dest}.tmp`;
const fontDir = path.join(repo, 'apps', 'web', 'node_modules', '@fontsource-variable', 'geist', 'files');
const fonts = [
  {
    file: 'geist-latin-wght-normal.woff2',
    range:
      'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
  {
    file: 'geist-latin-ext-wght-normal.woff2',
    range:
      'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  },
];

const fontFace = fonts
  .map(
    (f) =>
      `@font-face{font-family:"Geist";font-style:normal;font-display:swap;font-weight:100 900;src:url(fonts/${f.file}) format("woff2-variations");unicode-range:${f.range}}`,
  )
  .join('\n');

const source = fs.readFileSync(path.join(docs, 'manual-usuario.html'), 'utf8');
const html = source
  .replace(/<link[^>]+href="https:\/\/fonts\.(googleapis|gstatic)\.com[^"]*"[^>]*>\s*/g, '')
  .replace('<style>', `<style>\n${fontFace}\n`);

if (/fonts\.(googleapis|gstatic)\.com/.test(html)) throw new Error('quedó una referencia a Google Fonts');

const refs = [...new Set([...html.matchAll(/(?:src|href|poster)="((?:img|videos)\/[^"#?]+)"/g)].map((m) => m[1]))];
const missing = [
  ...refs.filter((r) => !fs.existsSync(path.join(docs, r))),
  ...fonts.map((f) => f.file).filter((f) => !fs.existsSync(path.join(fontDir, f))).map((f) => `fonts/${f}`),
];
if (missing.length) {
  console.error(`faltan archivos:\n${missing.map((m) => `  - ${m}`).join('\n')}`);
  process.exit(1);
}

fs.rmSync(tmp, { recursive: true, force: true });
for (const sub of ['img', 'videos', 'fonts']) fs.mkdirSync(path.join(tmp, sub), { recursive: true });
fs.writeFileSync(path.join(tmp, 'index.html'), html);
for (const r of refs) fs.copyFileSync(path.join(docs, r), path.join(tmp, r));
for (const f of fonts) fs.copyFileSync(path.join(fontDir, f.file), path.join(tmp, 'fonts', f.file));

fs.rmSync(dest, { recursive: true, force: true });
try {
  fs.renameSync(tmp, dest);
} catch {
  fs.cpSync(tmp, dest, { recursive: true });
  fs.rmSync(tmp, { recursive: true, force: true });
}

const count = (sub) => fs.readdirSync(path.join(dest, sub)).length;
const size = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).reduce((s, e) => {
    const p = path.join(dir, e.name);
    return s + (e.isDirectory() ? size(p) : fs.statSync(p).size);
  }, 0);
console.log(
  `${dest}\n  index.html, ${count('img')} imágenes, ${count('videos')} videos, ${count('fonts')} fuentes · ${(size(dest) / 1048576).toFixed(1)} MB`,
);
