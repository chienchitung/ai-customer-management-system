import { defineConfig } from '@playwright/test';

// Two dev servers: local mode (browser storage) and cloud mode against a fake Supabase URL.
// AI, ComPDF and Supabase are always mocked in the tests, so no keys are needed or spent.
export const LOCAL_URL = 'http://localhost:4310';
export const CLOUD_URL = 'http://localhost:4311';

const server = (url: string, env: Record<string, string>) => ({
  command: `npx vite --port ${new URL(url).port} --strictPort`,
  url,
  env: { GEMINI_API_KEY: '', COMPDF_API_KEY: '', ...env },
  reuseExistingServer: false,
});

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: LOCAL_URL,
    locale: 'zh-TW',
    viewport: { width: 1440, height: 900 },
    trace: process.env.CI ? 'on-first-retry' : 'off',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: [
    server(LOCAL_URL, { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', VITE_GOOGLE_CLIENT_ID: 'test.apps.googleusercontent.com' }),
    server(CLOUD_URL, { VITE_SUPABASE_URL: 'https://fake.supabase.co', VITE_SUPABASE_ANON_KEY: 'anon' }),
  ],
});
