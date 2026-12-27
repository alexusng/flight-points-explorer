import { defineConfig, devices } from '@playwright/test'

const url = 'http://localhost:4319/points-explorer/'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 15_000,
  reporter: process.env.CI ? [['github'], ['line']] : 'line',
  use: { baseURL: url, channel: 'chrome' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome', viewport: { width: 360, height: 740 } } },
  ],
  webServer: {
    command: 'npx vite preview --base /points-explorer/ --port 4319 --strictPort',
    url,
    reuseExistingServer: false,
  },
})
