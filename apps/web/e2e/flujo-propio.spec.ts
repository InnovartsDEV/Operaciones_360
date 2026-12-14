import { expect, test } from '@playwright/test';

const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3000/api';
const WEB_URL = process.env.E2E_WEB_URL ?? 'http://localhost:5173';
const PASSWORD = process.env.E2E_PASSWORD ?? 'Estandar#2026x';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'qa.estandar@local.test';
const ORG_SLUG = process.env.E2E_ORG_SLUG ?? 'bioger';
const ORDER_ID = process.env.FLUJO_ORDER_ID;

test.skip(!ORDER_ID, 'Lo corre scripts/modelo-estandar/casos/52-flujo-propio-web.mjs');

test('la web muestra la etapa y el requisito manual de un flujo propio', async ({ page }) => {
  const request = page.request;
  await request.post(`${API_URL}/auth/sign-in/email`, {
    data: { email: ADMIN_EMAIL, password: PASSWORD },
    headers: { origin: WEB_URL },
  });
  const organizations = (
    (await (await request.get(`${API_URL}/admin/organizations`, { headers: { origin: WEB_URL } })).json()) as {
      data: { id: string; slug: string }[];
    }
  ).data;
  const org = organizations.find((row) => row.slug === ORG_SLUG)!;
  await request.post(`${API_URL}/auth/organization/set-active`, {
    data: { organizationId: org.id },
    headers: { origin: WEB_URL },
  });

  await page.goto(`/orders?solicitud=${ORDER_ID}`, { waitUntil: 'networkidle', timeout: 60_000 });
  const dialog = page.getByRole('dialog').first();
  await expect(dialog).not.toContainText('Cargando…', { timeout: 30_000 });
  await expect(dialog.getByRole('list', { name: 'Etapas de la solicitud' })).toContainText('Propuesta enviada');
  await expect(dialog).toContainText('Propuesta enviada');

  await dialog.getByRole('button', { name: /Qué falta para avanzar/ }).click();
  const requirement = dialog.getByRole('checkbox', { name: 'Visto bueno del gerente' });
  await expect(requirement).toBeVisible();
  await expect(requirement).not.toBeChecked();
  await expect(dialog.getByRole('button', { name: 'Cerrada' })).toBeDisabled();
  await expect(dialog).toContainText('Falta: visto bueno del gerente');

  await requirement.click();
  await expect(requirement).toBeChecked({ timeout: 15_000 });
  await expect(dialog.getByRole('button', { name: 'Cerrada' })).toBeEnabled({ timeout: 15_000 });

  await dialog.getByRole('button', { name: 'Cerrada' }).click();
  const form = page.getByRole('dialog').last();
  await expect(form).toContainText('actual: Propuesta enviada');
  await expect(form.getByRole('combobox')).toContainText('Cerrada');
  await page.keyboard.press('Escape');

  await page.goto('/orders', { waitUntil: 'networkidle', timeout: 60_000 });
  await expect(page.locator('main main')).toContainText('Propuesta enviada', { timeout: 30_000 });
});
