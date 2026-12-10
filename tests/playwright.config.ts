import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  outputDir: '../artifacts/test-results',
  reporter: [['list'], ['html', { outputFolder: 'artifacts/playwright-report', open: 'never' }]],
  use: {
    baseURL: process.env.APP_URL || 'http://127.0.0.1:4173/CodeAlpha_LanguageTranslator/',
    viewport: { width: 1440, height: 960 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'on',
  },
  webServer: {
    cwd: process.cwd(),
    command: (process.platform === 'win32' ? 'npx.cmd' : 'npx') + ' vite preview --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173/CodeAlpha_LanguageTranslator/',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
