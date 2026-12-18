import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:4176', channel: 'chrome', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'mobile-360', use: { ...devices['Pixel 5'], viewport: { width: 360, height: 780 }, channel: 'chrome' } },
  ],
  webServer: { command: 'npm run preview', url: 'http://localhost:4176', reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
