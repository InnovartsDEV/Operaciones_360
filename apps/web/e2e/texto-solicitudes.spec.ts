import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3000/api';
const WEB_URL = process.env.E2E_WEB_URL ?? 'http://localhost:5173';
const PASSWORD = process.env.E2E_PASSWORD ?? 'Estandar#2026x';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'qa.estandar@local.test';
const PORTAL_EMAIL = process.env.E2E_PORTAL_EMAIL ?? 'qa+portal-garcia@bioger.test';
const ORG_SLUG = process.env.E2E_ORG_SLUG ?? 'bioger';
const OUT = process.env.TEXTO_OUT ?? '';

test.skip(!OUT, 'Foto del texto visible: TEXTO_OUT=<carpeta> npx playwright test e2e/texto-solicitudes.spec.ts');

type Order = { id: string; folio: string; status: string };

function save(name: string, text: string) {
  mkdirSync(OUT, { recursive: true });
  const clean = text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  writeFileSync(join(OUT, `${name}.txt`), `${clean}\n`);
}

async function signIn(request: APIRequestContext, email: string) {
  const response = await request.post(`${API_URL}/auth/sign-in/email`, {
    data: { email, password: PASSWORD },
    headers: { origin: WEB_URL },
  });
  expect(response.ok(), `iniciar sesión como ${email}`).toBeTruthy();
}

async function settle(page: Page) {
  await page.waitForLoadState('networkidle', { timeout: 60_000 });
  await page.waitForTimeout(600);
}

async function mainText(page: Page) {
  return page.locator('main main').innerText();
}

test('texto visible de solicitudes', async ({ page }) => {
  const request = page.request;
  await signIn(request, ADMIN_EMAIL);
  const organizations =
    ((await (await request.get(`${API_URL}/admin/organizations`, { headers: { origin: WEB_URL } })).json()) as {
      data: { id: string; slug: string }[];
    }).data;
  const org = organizations.find((row) => row.slug === ORG_SLUG)!;
  await request.post(`${API_URL}/auth/organization/set-active`, {
    data: { organizationId: org.id },
    headers: { origin: WEB_URL },
  });
  const list = (await (await request.get(`${API_URL}/orders?limit=200&offset=0`, { headers: { origin: WEB_URL } })).json()) as {
    data: { items: Order[] };
  };
  const byStatus = new Map<string, Order>();
  for (const order of [...list.data.items].sort((a, b) => a.folio.localeCompare(b.folio))) {
    if (!byStatus.has(order.status)) byStatus.set(order.status, order);
  }
  const samples = [...list.data.items]
    .sort((a, b) => a.folio.localeCompare(b.folio))
    .filter((order, index) => byStatus.get(order.status)?.id === order.id || index % 4 === 0)
    .slice(0, 10);

  await page.goto('/orders', { waitUntil: 'networkidle', timeout: 60_000 });
  await expect(page.locator('main main')).toContainText(samples[0].folio, { timeout: 30_000 });
  await settle(page);
  save('lista', await mainText(page));

  await page.getByRole('tab', { name: 'Tablero' }).click();
  await settle(page);
  save('tablero', await mainText(page));

  for (const order of samples) {
    await page.goto(`/orders?solicitud=${order.id}`, { waitUntil: 'networkidle', timeout: 60_000 });
    await settle(page);
    const dialog = page.getByRole('dialog').first();
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(dialog).not.toContainText('Cargando…', { timeout: 30_000 });
    await settle(page);
    save(`detalle-${order.folio}-${order.status}`, await dialog.innerText());
    const actions = dialog.getByRole('button', { name: /^Acciones/ });
    if ((await actions.count()) > 0) {
      await actions.first().click();
      const items = await page.getByRole('menuitem').allInnerTexts();
      save(`acciones-${order.folio}-${order.status}`, items.join('\n'));
      const change = page.getByRole('menuitem', { name: 'Cambiar estado' });
      if ((await change.count()) > 0) {
        await change.click();
        await settle(page);
        const form = page.getByRole('dialog').last();
        const trigger = form.getByRole('combobox').first();
        let options: string[] = [];
        if ((await trigger.count()) > 0) {
          await trigger.click();
          options = await page.getByRole('option').allInnerTexts();
          await page.keyboard.press('Escape');
        }
        save(`estado-${order.folio}-${order.status}`, `${await form.innerText()}\n--- opciones\n${options.join('\n')}`);
      }
      await page.keyboard.press('Escape');
    }
  }

  await page.context().clearCookies();
  await signIn(request, PORTAL_EMAIL);
  await page.goto('/portal', { waitUntil: 'networkidle', timeout: 60_000 });
  await settle(page);
  save('portal-inicio', await page.locator('body').innerText());
  const mine = (await (await request.get(`${API_URL}/customer-portal/waste-requests`, { headers: { origin: WEB_URL } })).json()) as {
    data: Order[] | { items: Order[] };
  };
  const rows = Array.isArray(mine.data) ? mine.data : (mine.data?.items ?? []);
  for (const order of rows.slice(0, 6)) {
    await page.goto(`/portal/${order.id}`, { waitUntil: 'networkidle', timeout: 60_000 });
    await settle(page);
    save(`portal-${order.folio}-${order.status}`, await page.locator('body').innerText());
  }
});
