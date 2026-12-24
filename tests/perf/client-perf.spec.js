// Performance test ฝั่งเบราว์เซอร์: ความเร็วโหลดหน้า (Web Vitals), เวลาจัดเวรอัตโนมัติ,
// เวลาวาดตาราง, งานที่ค้างเธรดหลักนาน (long task), หน่วยความจำรั่ว และเครื่องสเปกต่ำ (CPU ช้าลง 4 เท่า)
// ผลรวมทุกข้อเขียนลง reports/perf-summary.json และแนบในรายงาน HTML
import { test, expect } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { openApp, openEntUnitAs, login, USERS } from '../support/demo.js';

// งบประมาณเวลา (ms) — ปรับได้ด้วยตัวแปรแวดล้อม ถ้าเครื่องที่รันช้ากว่าปกติ
const F = Number(process.env.PERF_FACTOR || 1);
const BUDGET = {
  fcp: 1800 * F, lcp: 2500 * F, cls: 0.1,
  loginToSchedule: 3000 * F,
  autoFillMedian: 1500 * F,
  autoFillLargeMedian: 6000 * F,
  autoFillSlowCpu: 8000 * F,
  renderAllMedian: 400 * F,
  tabSwitch: 800 * F,
  heapGrowthMB: 15,
};

const summary = {};
test.afterAll(() => {
  mkdirSync('reports', { recursive: true });
  writeFileSync('reports/perf-summary.json', JSON.stringify({ at: new Date().toISOString(), budget: BUDGET, results: summary }, null, 2));
});

const stats = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, min: +s[0].toFixed(1), median: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), max: +s[s.length - 1].toFixed(1) };
};
async function record(testInfo, name, data) {
  summary[name] = data;
  await testInfo.attach(name, { body: JSON.stringify(data, null, 2), contentType: 'application/json' });
  console.log(`[perf] ${name}:`, JSON.stringify(data));
}

test.describe('Performance ฝั่งเบราว์เซอร์', () => {
  test('โหลดหน้าแรก: FCP / LCP / CLS / ขนาดไฟล์', async ({ page }, testInfo) => {
    await page.addInitScript(() => {
      window.__lcp = 0; window.__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await openApp(page);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);
    const m = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const fcp = performance.getEntriesByName('first-contentful-paint')[0];
      const res = performance.getEntriesByType('resource');
      return {
        ttfb: +nav.responseStart.toFixed(1),
        domContentLoaded: +nav.domContentLoadedEventEnd.toFixed(1),
        load: +nav.loadEventEnd.toFixed(1),
        fcp: fcp ? +fcp.startTime.toFixed(1) : null,
        lcp: +window.__lcp.toFixed(1),
        cls: +window.__cls.toFixed(4),
        requests: res.length + 1,
        transferKB: +((res.reduce((s, r) => s + (r.transferSize || 0), 0) + nav.transferSize) / 1024).toFixed(1),
      };
    });
    await record(testInfo, 'page-load', m);
    expect.soft(m.fcp, 'First Contentful Paint').toBeLessThan(BUDGET.fcp);
    expect.soft(m.lcp, 'Largest Contentful Paint').toBeLessThan(BUDGET.lcp);
    expect.soft(m.cls, 'Cumulative Layout Shift').toBeLessThan(BUDGET.cls);
  });

  test('เวลาตั้งแต่กดเข้าสู่ระบบจนเห็นตารางเวร', async ({ page }, testInfo) => {
    await openApp(page);
    const t0 = Date.now();
    await login(page, USERS.head);
    await expect(page.locator('#schedTable button.chip').first()).toBeVisible();
    const ms = Date.now() - t0;
    await record(testInfo, 'login-to-schedule', { ms });
    expect(ms).toBeLessThan(BUDGET.loginToSchedule);
  });

  test('จัดเวรอัตโนมัติ (แผนกจริง ~30 คน) ทำซ้ำ 7 รอบ', async ({ page }, testInfo) => {
    await openEntUnitAs(page, 'head');
    const times = await page.evaluate(() => {
      const out = [];
      for (let i = 0; i < 7; i++) {
        const t = performance.now(); autoFill('all'); out.push(performance.now() - t);
      }
      return out;
    });
    const s = { staff: await page.evaluate(() => state.staff.length), ...stats(times) };
    await record(testInfo, 'autofill-normal', s);
    expect(s.median).toBeLessThan(BUDGET.autoFillMedian);
  });

  test('จัดเวรอัตโนมัติ แผนกใหญ่ 3 เท่า (~90 คน)', async ({ page }, testInfo) => {
    await openEntUnitAs(page, 'head');
    const r = await page.evaluate(() => {
      const base = state.staff.map((s) => ({ ...s }));
      for (const k of [2, 3]) base.forEach((s) => state.staff.push({ ...s, id: s.id + '_x' + k, name: s.name + ' ' + k }));
      const out = [];
      for (let i = 0; i < 3; i++) { const t = performance.now(); autoFill('all'); out.push(performance.now() - t); }
      return { staff: state.staff.length, times: out };
    });
    const s = { staff: r.staff, ...stats(r.times) };
    await record(testInfo, 'autofill-large', s);
    expect(s.median).toBeLessThan(BUDGET.autoFillLargeMedian);
  });

  test('เครื่องสเปกต่ำ (CPU ช้าลง 4 เท่า): จัดเวรและวาดตาราง', async ({ page }, testInfo) => {
    await openEntUnitAs(page, 'head');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const r = await page.evaluate(() => {
      const t = performance.now(); autoFill('all'); const a = performance.now() - t;
      const t2 = performance.now(); renderAll(); const b = performance.now() - t2;
      return { autoFillMs: +a.toFixed(1), renderAllMs: +b.toFixed(1) };
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await record(testInfo, 'slow-cpu-4x', r);
    expect(r.autoFillMs).toBeLessThan(BUDGET.autoFillSlowCpu);
  });

  test('เวลาวาดตารางใหม่ทั้งหน้า (renderAll) 15 รอบ', async ({ page }, testInfo) => {
    await openEntUnitAs(page, 'head');
    const times = await page.evaluate(() => {
      const out = [];
      for (let i = 0; i < 15; i++) { const t = performance.now(); renderAll(); out.push(performance.now() - t); }
      return out;
    });
    const s = stats(times);
    await record(testInfo, 'render-all', s);
    expect(s.median).toBeLessThan(BUDGET.renderAllMedian);
  });

  test('สลับแท็บ: เวลาตอบสนองและงานที่ค้างเธรดหลักนาน (long task)', async ({ page }, testInfo) => {
    await page.addInitScript(() => {
      window.__long = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(e.duration); }).observe({ type: 'longtask', buffered: true });
    });
    await openEntUnitAs(page, 'head');
    await page.evaluate(() => { window.__long = []; });
    const res = {};
    for (const tab of ['people', 'report', 'settings', 'schedule']) {
      const t0 = Date.now();
      await page.locator(`[data-tab="${tab}"]`).click();
      await expect(page.locator(`#tab-${tab}`)).toBeVisible();
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      res[tab] = Date.now() - t0;
    }
    const long = await page.evaluate(() => window.__long);
    const data = { tabMs: res, longTasks: long.length, longestTaskMs: long.length ? +Math.max(...long).toFixed(1) : 0 };
    await record(testInfo, 'tab-switch', data);
    for (const [tab, ms] of Object.entries(res)) expect.soft(ms, `แท็บ ${tab}`).toBeLessThan(BUDGET.tabSwitch);
  });

  test('หน่วยความจำรั่ว: เปลี่ยนเดือนไป-กลับ 20 รอบ', async ({ page }, testInfo) => {
    await openEntUnitAs(page, 'head');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.enable');
    const heap = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize } = await cdp.send('Runtime.getHeapUsage');
      return usedSize / 1024 / 1024;
    };
    const before = await heap();
    for (let i = 0; i < 10; i++) {
      await page.locator('#nextM').click();
      await page.locator('#prevM').click();
    }
    await expect(page.locator('#schedTable button.chip').first()).toBeVisible();
    const after = await heap();
    const data = { beforeMB: +before.toFixed(2), afterMB: +after.toFixed(2), growthMB: +(after - before).toFixed(2), nodes: await page.evaluate(() => document.getElementsByTagName('*').length) };
    await record(testInfo, 'memory', data);
    expect(data.growthMB).toBeLessThan(BUDGET.heapGrowthMB);
  });
});
