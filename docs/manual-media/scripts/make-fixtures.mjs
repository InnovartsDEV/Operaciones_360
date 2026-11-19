import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { repo, root } from './api.mjs';

const require = createRequire(path.join(repo, 'apps/web/package.json'));
const { chromium } = require('@playwright/test');

const dir = path.join(root, 'fixtures');
fs.mkdirSync(dir, { recursive: true });

const docs = {
  'RUT-Industrias-Verdes.pdf': ['Registro Único Tributario', 'DOCUMENTO DE DEMOSTRACIÓN', 'Industrias Verdes del Valle S.A.S.', 'NIT 901.555.777-3'],
  'Contrato-firmado.pdf': ['Contrato de prestación de servicios', 'COPIA FIRMADA · DEMOSTRACIÓN', 'Industrias Verdes del Valle S.A.S.', 'Firma: Jorge Enrique Salazar'],
};

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, lines] of Object.entries(docs)) {
  await page.setContent(`<div style="font-family:Arial;padding:60px"><h1>${lines[0]}</h1><h3 style="color:#b00">${lines[1]}</h3>${lines.slice(2).map((l) => `<p style="font-size:18px">${l}</p>`).join('')}</div>`);
  await page.pdf({ path: path.join(dir, file), format: 'A4' });
}
await page.setViewportSize({ width: 800, height: 600 });
await page.setContent(`<body style="margin:0;width:800px;height:600px;background:linear-gradient(#cfd8dc 0 55%,#8d8a80 55%);font-family:Arial;position:relative;overflow:hidden">
${[0, 1, 2, 3].map((i) => `<div style="position:absolute;left:${70 + i * 170}px;top:${230 - (i % 2) * 20}px;width:150px;height:190px;background:#f3f1ea;border:3px solid #b9b39f;border-radius:18px 18px 8px 8px;box-shadow:0 12px 0 rgba(0,0,0,.18)"><div style="margin:18px auto 0;width:110px;height:8px;background:#b9b39f;border-radius:4px"></div><div style="text-align:center;margin-top:60px;font-weight:bold;color:#1b5e20;font-size:28px">PET</div></div>`).join('')}
<div style="position:absolute;left:24px;bottom:22px;background:rgba(0,0,0,.6);color:#fff;padding:8px 14px;border-radius:8px;font-size:20px">Evidencia de recolección · DEMO</div></body>`);
fs.writeFileSync(path.join(dir, 'evidencia.png'), await page.screenshot());
await browser.close();
console.log('fixtures ok');
