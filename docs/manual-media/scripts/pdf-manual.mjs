import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const docs = path.resolve(here, '..', '..');
const source = path.join(docs, 'manual-usuario.html');
const output = path.join(docs, 'manual-usuario.pdf');
const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);
const chrome = chromeCandidates.find((candidate) => fs.existsSync(candidate));
if (!chrome) throw new Error('No se encontró Chrome ni Edge para generar el PDF.');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'manual-pdf-'));
try {
  execFileSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-pdf-header-footer',
      '--allow-file-access-from-files',
      `--user-data-dir=${profile}`,
      `--print-to-pdf=${output}`,
      pathToFileURL(source).href,
    ],
    { stdio: 'pipe', timeout: 120000 },
  );
} finally {
  fs.rmSync(profile, { recursive: true, force: true });
}
const size = fs.statSync(output).size;
console.log(`${output} ${(size / 1048576).toFixed(2)} MB`);
