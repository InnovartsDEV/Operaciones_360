import { defineConfig } from '@playwright/test';

const WEB_URL = process.env.E2E_WEB_URL ?? 'http://localhost:5173';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 15 * 60_000,
  reporter: [['list']],
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'pnpm exec vite --port 5173 --strictPort',
    url: WEB_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
