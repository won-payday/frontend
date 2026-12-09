import { defineConfig, devices } from '@playwright/test';

// Windows local runs use a separately started Vite server: Playwright
// must not own its lifecycle because process-tree shutdown can hang.
const manualServer = process.platform === 'win32' && !process.env.CI;

export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
    },
    // 기존 Chromium 전체 회귀는 유지하고 iOS 안내만 WebKit에서도 실행한다.
    ...(process.env.CI || process.env.PAYDAY_WEBKIT_TEST === 'true' ? [{
      name: 'webkit-ios',
      testMatch: '**/ios-install.spec.ts',
      use: { ...devices['iPhone 13'], defaultBrowserType: 'webkit' as const },
    }] : []),
  ],
  webServer: manualServer
    ? undefined
    : {
        command: 'node node_modules/vite/bin/vite.js',
        url: 'http://localhost:5173',
        reuseExistingServer: !process.env.CI,
        timeout: 30000,
      },
});
