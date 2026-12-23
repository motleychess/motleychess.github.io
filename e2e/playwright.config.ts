import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Run with: npx playwright test -c e2e
// Builds the site and serves it with `vite preview` on port 4173, the stand-in
// for the published site.
const root = path.resolve(here, '..');

export default defineConfig({
  testDir: here,
  testMatch: /.*\.e2e\.ts$/,
  outputDir: path.join(here, '.results'),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 390, height: 844 },
    trace: 'retain-on-failure',
    // page.route does not see what a service worker answers. Only offline.e2e.ts allows it.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'phone', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: false } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --strictPort',
    cwd: root,
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
