// @ts-check
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PORT || 5055);
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/playwright', open: 'never' }],
    ['json', { outputFile: 'reports/results.json' }],
  ],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: BASE_URL,
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      // เทสการใช้งานจริงทีละขั้น — อัดวิดีโอทุกเทส และชะลอการกดให้ดูวิดีโอรู้เรื่อง
      name: 'e2e',
      testDir: 'e2e',
      outputDir: 'reports/e2e',             // วิดีโอ .webm, screenshot, trace ของแต่ละเทส
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        video: { mode: 'on', size: { width: 1440, height: 900 } },
        screenshot: 'on',
        launchOptions: { slowMo: Number(process.env.SLOWMO ?? 150) },
      },
    },
    {
      // วัดประสิทธิภาพ — ไม่อัดวิดีโอ ไม่ชะลอ เพื่อให้ตัวเลขไม่เพี้ยน
      name: 'perf',
      testDir: 'perf',
      outputDir: 'reports/perf',
      workers: 1,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, video: 'off' },
    },
  ],
  webServer: {
    command: `node support/serve.mjs ${PORT}`,
    url: BASE_URL + '/index.html',
    reuseExistingServer: !process.env.CI,
    timeout: 15_000,
  },
});
