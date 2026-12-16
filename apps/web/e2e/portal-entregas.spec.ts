import { expect, test, type Page } from '@playwright/test';

const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3000/api';
const WEB_URL = process.env.E2E_WEB_URL ?? 'http://localhost:5173';
const PASSWORD = process.env.E2E_PASSWORD ?? 'Estandar#2026x';

type PortalOrganization = { organizationId: string; organizationSlug: string; enabledModules: string[] };

async function signIn(page: Page, email: string): Promise<PortalOrganization[]> {
    const signedIn = await page.request.post(`${API_URL}/auth/sign-in/email`, {
        data: { email, password: PASSWORD },
        headers: { origin: WEB_URL },
    });
    expect(signedIn.ok()).toBe(true);
    const response = await page.request.get(`${API_URL}/customer-portal/organizations`, { headers: { origin: WEB_URL } });
    return ((await response.json()) as { data: PortalOrganization[] }).data;
}

async function openServices(page: Page) {
    const deliveryCalls: { url: string; status: number }[] = [];
    page.on('response', (response) => {
        if (response.url().startsWith(`${API_URL}/customer-portal/`) && response.url().includes('/deliveries'))
            deliveryCalls.push({ url: response.url(), status: response.status() });
    });
    await page.goto('/portal/servicios', { waitUntil: 'networkidle', timeout: 60_000 });
    await expect(page.getByRole('heading', { name: 'Mis servicios' })).toBeVisible({ timeout: 30_000 });
    await page.waitForLoadState('networkidle');
    return deliveryCalls;
}

const cases = [
    { name: 'terew', email: process.env.E2E_PORTAL_TEREW ?? 'qa+portal-terew@local.test', slug: 'terew' },
    { name: 'BIOGER', email: process.env.E2E_PORTAL_BIOGER ?? 'qa+portal-garcia@bioger.test', slug: 'bioger' },
];

for (const { name, email, slug } of cases) {
    test(`${name}: /portal/servicios muestra entregas solo con Portal y Citas de entrega`, async ({ page }) => {
        const organizations = await signIn(page, email);
        const organization = organizations[0];
        expect(organization?.organizationSlug).toBe(slug);
        const deliveriesEnabled =
            organization.enabledModules.includes('CUSTOMER_PORTAL') && organization.enabledModules.includes('RECEIVING');

        const deliveryCalls = await openServices(page);
        const requestButton = page.getByRole('button', { name: 'Solicitar entrega' });
        const recurringTab = page.getByRole('tab', { name: /Entregas recurrentes/ });

        if (deliveriesEnabled) {
            await expect(requestButton).toBeVisible();
            await expect(recurringTab).toBeVisible();
            expect(deliveryCalls.length).toBeGreaterThan(0);
            expect(deliveryCalls.filter((call) => call.status >= 400)).toEqual([]);
        } else {
            await expect(requestButton).toHaveCount(0);
            await expect(recurringTab).toHaveCount(0);
            await expect(page.getByRole('tab', { name: /Solicitudes de entrega/ })).toHaveCount(0);
            expect(deliveryCalls).toEqual([]);
        }
    });
}
