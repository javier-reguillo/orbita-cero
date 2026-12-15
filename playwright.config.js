import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4179';

export default defineConfig({
  testDir: './test/browser',
  reporter: 'list',
  use: {
    baseURL,
    channel: process.env.ORBITA_BROWSER_CHANNEL || undefined,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4179 --strictPort --bypass-lock',
    url: baseURL,
  },
});
