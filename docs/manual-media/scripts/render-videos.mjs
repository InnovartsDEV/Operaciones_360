import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { root } from './api.mjs';

const cli = path.join(os.homedir(), '.claude', 'skills', 'hyperframes', 'scripts', 'plugin-cli.mjs');
const ffmpegDir = path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Packages', 'Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe', 'ffmpeg-9.0.2-full_build', 'bin');
const env = { ...process.env, PATH: `${ffmpegDir}${path.delimiter}${process.env.PATH}` };
const outDir = path.join(root, 'salida');
fs.mkdirSync(outDir, { recursive: true });

const quality = process.env.QUALITY ?? 'delivery';
const only = process.argv.slice(2);
const flows = fs
  .readdirSync(path.join(root, 'videos'))
  .filter((d) => /^\d\d[a-z]?-/.test(d) && (!only.length || only.includes(d)));

for (const flow of flows) {
  const dir = path.join(root, 'videos', flow);
  const out = path.join(outDir, `${flow}.mp4`);
  console.log(`\n=== ${flow}`);
  const t0 = Date.now();
  execFileSync('node', [cli, 'render', '--quality', quality, '-o', out], { cwd: dir, env, stdio: 'inherit' });
  const size = fs.statSync(out).size;
  console.log(`=== ${flow} listo: ${(size / 1e6).toFixed(1)} MB en ${Math.round((Date.now() - t0) / 1000)} s`);
}
console.log('\nRender complete');
