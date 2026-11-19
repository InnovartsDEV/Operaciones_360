import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { accounts, repo, root } from './api.mjs';

const require = createRequire(path.join(repo, 'apps/web/package.json'));
const { chromium } = require('@playwright/test');

export { accounts };

export async function setGlobalRole(who, role) {
  const { execFileSync } = await import('node:child_process');
  const out = execFileSync('node', [path.join(root, 'scripts', 'set-role.cjs'), accounts[who].email, role], { encoding: 'utf8' });
  return JSON.parse(out).previous;
}

export const fixture =(name) => path.join(root, 'fixtures', name);

export const DESKTOP ={ width: 1440, height: 900 };
export const MOBILE = { width: 390, height: 844 };

export async function openFlow(flow, { viewport = DESKTOP, video = true, mobile = false } = {}) {
  const outDir = path.join(root, 'captures', flow);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: process.env.HEADED ? false : true });
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    colorScheme: 'light',
    recordVideo: video ? { dir: outDir, size: viewport } : undefined,
  });
  context.setDefaultTimeout(20000);
  const page = await context.newPage();
  page.on('response', async (r) => {
    if (r.status() >= 400 && !/sockjs|hot-update/.test(r.url())) {
      const body = await r.text().catch(() => '');
      console.log(`  HTTP ${r.status()} ${r.request().method()} ${r.url()} ${body.slice(0, 200)}`);
    }
  });
  const steps = [];
  let n = 0;

  async function box(locator) {
    if (!locator) return null;
    try {
      await locator.first().scrollIntoViewIfNeeded({ timeout: 5000 });
      const b = await locator.first().boundingBox();
      return b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } : null;
    } catch {
      return null;
    }
  }

  async function settle() {
    await page.waitForLoadState('networkidle').catch(() => {});
    await page
      .waitForFunction(
        () => ![...document.querySelectorAll('[data-slot="skeleton"], .animate-pulse')].some((el) => el.getBoundingClientRect().height > 0),
        null,
        { timeout: 20000 },
      )
      .catch(() => {});
    await page.waitForTimeout(600);
  }

  async function shot(name, caption, highlight) {
    await settle();
    const hl = await box(highlight);
    n += 1;
    const file = `${String(n).padStart(2, '0')}-${name}.png`;
    await page.screenshot({ path: path.join(outDir, file) });
    steps.push({ file, caption, highlight: hl, viewport });
    console.log(`  [${flow}] ${file}`);
  }

  async function login(who) {
    const acc = accounts[who];
    const r = await context.request.post(`${accounts.api}/api/auth/sign-in/email`, {
      data: { email: acc.email, password: acc.password },
      headers: { origin: accounts.web },
    });
    if (!r.ok()) throw new Error(`login ${who} ${r.status()}`);
    if (who === 'comercial' || who === 'admin') {
      await context.request.post(`${accounts.api}/api/auth/organization/set-active`, {
        data: { organizationSlug: accounts.orgSlug },
        headers: { origin: accounts.web },
      });
    }
  }

  async function goto(p) {
    await page.goto(accounts.web + p);
    await page.waitForLoadState('networkidle').catch(() => {});
  }

  async function snapshot(label) {
    const yaml = await page.locator('body').ariaSnapshot().catch((e) => `ERR ${e.message}`);
    fs.writeFileSync(path.join(outDir, `aria-${label}.yaml`), yaml);
    return yaml;
  }

  async function close() {
    fs.writeFileSync(path.join(outDir, 'steps.json'), JSON.stringify({ flow, steps }, null, 2));
    const v = page.video();
    await context.close();
    if (v) {
      const src = await v.path();
      fs.renameSync(src, path.join(outDir, 'recording.webm'));
    }
    await browser.close();
  }

  async function fail(err) {
    await page.screenshot({ path: path.join(outDir, 'ERROR.png') }).catch(() => {});
    await snapshot('error');
    await close().catch(() => {});
    throw err;
  }

  return { page, context, shot, settle, login, goto, snapshot, close, fail, outDir };
}

export async function run(flow, opts, body) {
  const f = await openFlow(flow, opts);
  try {
    await body(f);
    await f.close();
  } catch (e) {
    await f.fail(e);
  }
}
