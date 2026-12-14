import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3000/api';
const WEB_URL = process.env.E2E_WEB_URL ?? 'http://localhost:5173';
const PASSWORD = process.env.E2E_PASSWORD ?? 'Estandar#2026x';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'qa.estandar@local.test';
const ORG_SLUG = process.env.E2E_ORG_SLUG ?? 'bioger';
const NO_WASTE_ORG_SLUG = process.env.E2E_NO_WASTE_ORG_SLUG ?? 'terew';
const PORTAL_EMAIL = process.env.E2E_PORTAL_EMAIL ?? 'qa+portal-garcia@bioger.test';
const DRIVER_EMAIL = process.env.E2E_DRIVER_EMAIL ?? 'conductor.a@local.test';
const NO_WASTE_PORTAL_EMAIL = process.env.E2E_NO_WASTE_PORTAL_EMAIL ?? 'qa+portal-terew@local.test';
const WASTE_WORDS = /residuo|parque ambiental/i;

const ADMIN_PAGES = [
  '/areas',
  '/assistant',
  '/audit-log',
  '/axle-configurations',
  '/clients',
  '/delivery-proposals',
  '/disposal-sites',
  '/disposal-sites/new',
  '/drivers',
  '/fixed-routes',
  '/forms',
  '/items',
  '/members',
  '/notifications',
  '/orders',
  '/orders/new',
  '/orders/settings',
  '/organizations',
  '/parameters',
  '/reports',
  '/roles',
  '/route-schedule',
  '/scales',
  '/scales?tab=scales',
  '/scales?tab=weighing',
  '/settings/security',
  '/system-settings',
  '/tariffs',
  '/transportation-companies',
  '/treatments',
  '/users',
  '/vehicles',
  '/workflows',
  '/zones',
];

const PUBLIC_PAGES = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/verify-2fa',
  '/accept-invitation',
  '/portal/registro',
  `/portal/registro/${ORG_SLUG}`,
];

const PORTAL_PAGES = [
  '/portal',
  '/portal/certificados',
  '/portal/flota',
  '/portal/generadores',
  '/portal/informes',
  '/portal/servicios',
  '/portal/solicitudes/nueva',
];

const DRIVER_PAGES = [
  '/conductor/hoy',
  '/conductor/historial',
  '/conductor/notificaciones',
  '/conductor/perfil',
  '/conductor/rutas',
  '/conductor/soporte',
  '/conductor/vehiculo',
];

type Envelope<T> = { data?: T };

function rowsOf(data: unknown): { id: string }[] {
  if (Array.isArray(data)) return data as { id: string }[];
  const items = (data as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? (items as { id: string }[]) : [];
}

async function apiGet<T>(request: APIRequestContext, path: string): Promise<T | undefined> {
  const response = await request.get(`${API_URL}${path}`, { headers: { origin: WEB_URL } });
  if (!response.ok()) return undefined;
  return ((await response.json()) as Envelope<T>).data;
}

async function signIn(request: APIRequestContext, email: string) {
  const response = await request.post(`${API_URL}/auth/sign-in/email`, {
    data: { email, password: PASSWORD },
    headers: { origin: WEB_URL },
  });
  expect(response.ok(), `iniciar sesión como ${email}`).toBeTruthy();
}

async function setActiveOrganization(request: APIRequestContext, organizationId: string) {
  const response = await request.post(`${API_URL}/auth/organization/set-active`, {
    data: { organizationId },
    headers: { origin: WEB_URL },
  });
  expect(response.ok(), 'activar la organización').toBeTruthy();
}

async function organizationId(request: APIRequestContext, slug: string, support: boolean) {
  const organizations =
    (await apiGet<{ id: string; slug: string }[]>(request, '/admin/organizations')) ?? [];
  const organization = organizations.find((row) => row.slug === slug);
  expect(organization, `la organización ${slug} existe`).toBeTruthy();
  if (support) {
    const access = await request.post(
      `${API_URL}/admin/organizations/${organization!.id}/access`,
      { data: {}, headers: { origin: WEB_URL } },
    );
    expect(access.ok(), `acceso de soporte a ${slug}`).toBeTruthy();
  }
  return organization!.id;
}

async function expectPageOpens(page: Page, path: string, signedIn = true) {
  const problems: string[] = [];
  const onConsole = (message: { type(): string; text(): string }) => {
    if (message.type() === 'error') problems.push(`consola: ${message.text().slice(0, 200)}`);
  };
  const onResponse = (response: { url(): string; status(): number }) => {
    if (response.url().startsWith(API_URL) && response.status() >= 500) {
      problems.push(`${response.status()} ${response.url().replace(API_URL, '')}`);
    }
  };
  page.on('console', onConsole);
  page.on('response', onResponse);
  await page.goto(path, { waitUntil: 'networkidle', timeout: 60_000 });
  const errorScreen = await page.getByText(/Something went wrong|Algo salió mal/i).count();
  if (errorScreen > 0) problems.push('pantalla de error');
  page.off('console', onConsole);
  page.off('response', onResponse);
  if (signedIn) {
    expect(new URL(page.url()).pathname, `${path} no redirige al inicio de sesión`).not.toBe(
      '/login',
    );
  }
  expect(problems, `${path} abre sin errores`).toEqual([]);
}

async function expectNoWasteWords(page: Page, where: string, text: string) {
  const hits = text.split(String.fromCharCode(10)).filter((line) => WASTE_WORDS.test(line));
  expect(hits, `${where} sin textos de residuos`).toEqual([]);
}

async function ensureRow(request: APIRequestContext, path: string, body: object) {
  if (rowsOf(await apiGet(request, path)).length > 0) return;
  const response = await request.post(`${API_URL}${path}`, {
    data: body,
    headers: { origin: WEB_URL },
  });
  expect(response.ok(), `crear un registro de prueba en ${path}`).toBeTruthy();
}

async function expectRowMenu(
  page: Page,
  path: string,
  visible: string[],
  hidden: string[],
  options: { sequence?: string[]; open?: { item: string; dialog: RegExp } } = {},
) {
  await page.goto(path, { waitUntil: 'networkidle', timeout: 60_000 });
  await page.getByRole('button', { name: /^Acciones/ }).first().click({ timeout: 30_000 });
  for (const name of visible) {
    await expect(page.getByRole('menuitem', { name }), `${path}: ${name} en el menú`).toBeVisible();
  }
  for (const name of hidden) {
    await expect(page.getByRole('menuitem', { name }), `${path}: ${name} fuera del menú`).toHaveCount(0);
  }
  if (options.sequence) {
    const labels = (await page.getByRole('menuitem').allInnerTexts()).map((label) => label.trim());
    const positions = options.sequence.map((name) => labels.indexOf(name));
    expect(positions, `${path}: orden ${options.sequence.join(' < ')} en ${labels.join(', ')}`).toEqual(
      [...positions].sort((a, b) => a - b),
    );
  }
  if (options.open) {
    await page.getByRole('menuitem', { name: options.open.item }).click();
    await expect(page.getByRole('dialog'), `${path}: ${options.open.item} abre su diálogo`).toContainText(
      options.open.dialog,
    );
  }
  await page.keyboard.press('Escape');
}

async function adminDetailPages(request: APIRequestContext) {
  const pages: string[] = [];
  const order = rowsOf(await apiGet(request, '/orders?limit=1&offset=0'))[0];
  if (order) pages.push(`/orders/${order.id}/edit`, `/orders?solicitud=${order.id}`);
  const route = rowsOf(await apiGet(request, '/route-templates'))[0];
  if (route) pages.push(`/fixed-routes/${route.id}/edit`);
  const site = rowsOf(await apiGet(request, '/disposal-sites'))[0];
  if (site) pages.push(`/disposal-sites/${site.id}/edit`);
  const form = rowsOf(await apiGet(request, '/forms'))[0];
  if (form) {
    pages.push(`/forms/${form.id}/builder`, `/forms/${form.id}/fill`, `/forms/${form.id}/submissions`);
  }
  return pages;
}

test.describe('pantallas sin sesión', () => {
  test('cada pantalla abre sin errores', async ({ page }) => {
    for (const path of PUBLIC_PAGES) {
      await test.step(path, () => expectPageOpens(page, path, false));
    }
  });
});

test.describe('admin de la organización con todos los servicios', () => {
  test('cada pantalla abre sin errores', async ({ page }) => {
    await signIn(page.request, ADMIN_EMAIL);
    await setActiveOrganization(page.request, await organizationId(page.request, ORG_SLUG, false));
    for (const path of [...ADMIN_PAGES, ...(await adminDetailPages(page.request))]) {
      await test.step(path, () => expectPageOpens(page, path));
    }
    await test.step('menús con Residuos y Siesa', async () => {
      await expectRowMenu(page, '/clients', ['Generadores', 'Estado de cuenta'], [], {
        sequence: ['Estado de cuenta', 'Flota', 'Generadores', 'Editar'],
        open: { item: 'Generadores', dialog: /Generadores de/ },
      });
      await expectRowMenu(page, '/disposal-sites', ['Residuos y tratamientos'], [], {
        sequence: ['Residuos y tratamientos', 'Editar'],
        open: { item: 'Residuos y tratamientos', dialog: /tratamiento/i },
      });
      await expectRowMenu(page, '/clients', ['Estado de cuenta'], [], {
        open: { item: 'Estado de cuenta', dialog: /Estado de cuenta de/ },
      });
      await expect(page.getByRole('button', { name: 'Sincronizar con Siesa' })).toBeVisible();
      await expectRowMenu(page, '/organizations', ['Integraciones'], [], {
        sequence: ['Configurar', 'Integraciones'],
        open: { item: 'Integraciones', dialog: /Integraciones de/ },
      });
    });
  });
});

test.describe('admin de una organización sin Residuos', () => {
  test('cada pantalla abre sin errores', async ({ page }) => {
    await signIn(page.request, ADMIN_EMAIL);
    await setActiveOrganization(
      page.request,
      await organizationId(page.request, NO_WASTE_ORG_SLUG, true),
    );
    for (const path of [...ADMIN_PAGES, ...(await adminDetailPages(page.request))]) {
      await test.step(path, () => expectPageOpens(page, path));
    }
    await test.step('menús sin Residuos', async () => {
      await ensureRow(page.request, '/clients', {
        code: 'HUMO-01',
        name: 'Cliente de prueba de humo',
        document: 'NIT',
        documentNumber: '900000001',
      });
      await ensureRow(page.request, '/disposal-sites', { code: 'HUMO-01', name: 'Lugar de prueba de humo' });
      await expectRowMenu(page, '/clients', ['Estado de cuenta'], ['Generadores']);
      await expectRowMenu(page, '/disposal-sites', [], ['Residuos y tratamientos']);
      await page.goto('/clients', { waitUntil: 'networkidle', timeout: 60_000 });
      await expect(page.getByRole('button', { name: 'Sincronizar con Siesa' })).toBeVisible();
      await page.getByRole('button', { name: /^Acciones/ }).first().click({ timeout: 30_000 });
      await page.getByRole('menuitem', { name: 'Tarifas' }).click();
      await expect(page.getByRole('dialog')).toContainText('Tarifas de producto');
      await expectNoWasteWords(page, 'tarifas por cliente', await page.getByRole('dialog').innerText());
      await page.keyboard.press('Escape');
      await page.goto('/assistant', { waitUntil: 'networkidle', timeout: 60_000 });
      await expectNoWasteWords(page, '/assistant', await page.locator('body').innerText());
    });
  });
});

test.describe('portal del cliente', () => {
  test('cada pantalla abre sin errores', async ({ page }) => {
    await signIn(page.request, PORTAL_EMAIL);
    const order = rowsOf(await apiGet(page.request, '/customer-portal/waste-requests'))[0];
    const service =
      rowsOf(await apiGet(page.request, '/customer-portal/services?tab=activos'))[0] ??
      rowsOf(await apiGet(page.request, '/customer-portal/services?tab=realizados'))[0];
    const organization = (
      (await apiGet<{ organizationId: string }[]>(page.request, '/customer-portal/organizations')) ?? []
    )[0];
    const to = new Date();
    const from = new Date(to.getTime() - 364 * 24 * 60 * 60 * 1000);
    const day = (date: Date) => date.toISOString().slice(0, 10);
    const weighing = organization
      ? (
          await apiGet<{ rows: { tripId: string }[] }>(
            page.request,
            `/customer-portal/organizations/${organization.organizationId}/reports/weighings?from=${day(from)}&to=${day(to)}`,
          )
        )?.rows[0]
      : undefined;
    const details = [
      ...(order ? [`/portal/${order.id}`] : []),
      ...(service ? [`/portal/servicios/${service.id}`] : []),
      ...(weighing ? [`/portal/pesajes/${weighing.tripId}`] : []),
    ];
    for (const path of [...PORTAL_PAGES, ...details]) {
      await test.step(path, () => expectPageOpens(page, path));
    }
  });
});

test.describe('portal del cliente sin Residuos', () => {
  test('cada pantalla abre sin errores ni textos de residuos', async ({ page }) => {
    const response = await page.request.post(`${API_URL}/auth/sign-in/email`, {
      data: { email: NO_WASTE_PORTAL_EMAIL, password: PASSWORD },
      headers: { origin: WEB_URL },
    });
    expect(
      response.ok(),
      `iniciar sesión como ${NO_WASTE_PORTAL_EMAIL} (usuario de portal de terew, ver TRASPASO item 77)`,
    ).toBeTruthy();
    const wasteOnly = ['/portal/generadores', '/portal/informes'];
    for (const path of PORTAL_PAGES.filter((path) => !wasteOnly.includes(path))) {
      await test.step(path, async () => {
        if (path === '/portal/servicios') {
          await page.goto(path, { waitUntil: 'networkidle', timeout: 60_000 });
        } else {
          await expectPageOpens(page, path);
        }
        await expectNoWasteWords(page, path, await page.locator('body').innerText());
      });
    }
    await expect(page.getByRole('link', { name: 'Mis generadores' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Informes' })).toHaveCount(0);
  });
});

test.describe('portal del conductor', () => {
  test('cada pantalla abre sin errores', async ({ page }) => {
    await signIn(page.request, DRIVER_EMAIL);
    const route = rowsOf(await apiGet(page.request, '/driver-portal/routes'))[0];
    const service =
      rowsOf(await apiGet(page.request, '/driver-portal/services/today'))[0] ??
      rowsOf(await apiGet(page.request, '/driver-portal/services/upcoming'))[0];
    const details = [
      ...(route ? [`/conductor/rutas/${route.id}`] : []),
      ...(service ? [`/conductor/servicios/${service.id}`] : []),
    ];
    expect(details.length, 'el conductor tiene una ruta o un servicio para abrir').toBeGreaterThan(0);
    for (const path of [...DRIVER_PAGES, ...details]) {
      await test.step(path, () => expectPageOpens(page, path));
    }
  });
});
