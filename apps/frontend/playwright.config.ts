import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright e2e for the Nexus UI. Requires the backend stack running
 * (Postgres + Redis via `pnpm db:up`) - the webServer entry below starts
 * the mock OpenAI stub, API, worker and the Vite dev server automatically.
 *
 *   pnpm --filter @nexus/frontend test:e2e
 *
 * The full stack is verified in CI with a deterministic mock OpenAI stub
 * (no API key): workspace -> upload -> index -> streamed chat answer.
 */
// Overridable so the suite can run when another dev server owns :5173 or a
// service owns :3000 locally (CI uses the defaults).
const port = Number(process.env.E2E_PORT ?? 5173);
const apiPort = Number(process.env.E2E_API_PORT ?? 3000);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    // The product opens with the compact icon rail; the existing specs assume
    // the expanded sidebar's labels and lists, so seed that device preference
    // for the suite. A dedicated spec clears storage to assert the real default.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: `http://localhost:${port}`,
          localStorage: [{ name: 'nexus.sidebarCollapsed', value: '0' }],
        },
      ],
    },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Deterministic permissions for the voice specs: a fake microphone
        // device and no autoplay gate for the read-aloud player.
        launchOptions: {
          args: [
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            '--autoplay-policy=no-user-gesture-required',
          ],
        },
      },
    },
  ],
  webServer: {
    command: 'bash e2e/e2e-server.sh',
    port,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      // A dedicated database: the suite creates a workspace per run and never
      // deletes it, so sharing the development database eventually breaks
      // strict selectors and pollutes real topics. CI supplies its own URL.
      DATABASE_URL:
        process.env.DATABASE_URL ??
        'postgres://nexus:nexus@localhost:5432/nexus_e2e',
      REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
      UPLOAD_DIR: process.env.UPLOAD_DIR ?? '/tmp/nexus-e2e-uploads',
      VITE_PORT: String(port),
      API_PORT: String(apiPort),
    },
  },
});
