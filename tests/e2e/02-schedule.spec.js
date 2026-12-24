import { test, expect } from '@playwright/test';
import { openEntUnitAs } from '../support/demo.js';

const filledChips = (page) => page.locator('#schedTable button.chip[data-k]:not(.empty)');
const emptyChips = (page) => page.locator('#schedTable button.chip.empty');

test.describe('ตารางเวร (หัวหน้าแผนก)', () => {
  test.beforeEach(async ({ page }) => {
    await openEntUnitAs(page, 'head');
  });

  test('เปิดมาแล้วเห็นตารางเวรเดือนถัดไปที่จัดไว้แล้ว', async ({ page }) => {
    await expect(page.locator('#monthLabel')).not.toBeEmpty();
    expect(await filledChips(page).count()).toBeGreaterThan(20);
    await expect(page.locator('#statusBox .status')).toBeVisible();
  });

  test('ล้างตาราง → จัดเวรอัตโนมัติ → ย้อนกลับ', async ({ page }) => {
    // ล้างตาราง
    await page.locator('#clearBtn').click();
    await expect(page.locator('#modal')).toBeVisible();
    await page.locator('#mFoot button', { hasText: 'ล้างตาราง' }).click();
    await expect(filledChips(page)).toHaveCount(0);
    await expect(page.locator('#statusBox')).toContainText('ยังไม่ได้จัดเวร');

    // จัดเวรอัตโนมัติ (ตารางว่าง จึงไม่มีกล่องยืนยัน)
    await page.locator('#autoBtn').click();
    await expect(page.locator('#toast')).toContainText(/จัด/);
    expect(await filledChips(page).count()).toBeGreaterThan(20);

    // ย้อนกลับ 1 ครั้ง กลับไปเป็นตารางว่าง
    await page.locator('#undoBtn').click();
    await expect(filledChips(page)).toHaveCount(0);
    await expect(page.locator('#toast')).toContainText('ย้อนกลับแล้ว');
  });

  test('จัดเวรใหม่เมื่อมีตารางอยู่แล้ว ต้องถามยืนยันก่อน และกดยกเลิกได้', async ({ page }) => {
    const before = await filledChips(page).allTextContents();
    await page.locator('#autoBtn').click();
    await expect(page.locator('#mTitle')).toHaveText('จัดเวรใหม่ทั้งเดือน?');
    await page.locator('#mFoot button', { hasText: 'ยกเลิก' }).click();
    await expect(page.locator('#modal')).toBeHidden();
    expect(await filledChips(page).allTextContents()).toEqual(before);
  });

  test('แตะช่องเวรแล้วเปลี่ยนคน ช่องนั้นถูกล็อกและบันทึกในประวัติ', async ({ page }) => {
    const chip = filledChips(page).first();
    const key = await chip.getAttribute('data-k');
    await chip.click();
    await expect(page.locator('#modal')).toBeVisible();
    const cand = page.locator('#mBody .cand[data-id]:not(.cur)').first();
    const name = (await cand.locator('.nm').textContent()).replace(/^คุณ/, '').trim().split(' ')[0];
    await cand.click();
    await expect(page.locator('#toast')).toContainText('เปลี่ยนเป็น');
    const after = page.locator(`#schedTable button.chip[data-k="${key}"]`);
    await expect(after).toContainText(name);
    await expect(page.locator('#logList')).toContainText(name);
  });

  test('เลื่อนไปเดือนถัดไปและย้อนกลับได้', async ({ page }) => {
    const label = await page.locator('#monthLabel').textContent();
    await page.locator('#nextM').click();
    await expect(page.locator('#monthLabel')).not.toHaveText(label);
    await page.locator('#prevM').click();
    await expect(page.locator('#monthLabel')).toHaveText(label);
  });

  test('ตรวจและยืนยันตาราง → ล็อก → ปลดล็อก', async ({ page }) => {
    await page.locator('#confirmBtn').click();
    await expect(page.locator('#mTitle')).toContainText('ตรวจและยืนยันตาราง');
    const reason = page.locator('#cfReason');
    if (await reason.count()) {
      // มีรายการไม่ผ่านเงื่อนไข: ปุ่มต้องกดไม่ได้จนกว่าจะใส่เหตุผล
      await expect(page.locator('#cfLock')).toBeDisabled();
      await reason.fill('ทดสอบอัตโนมัติ: บุคลากรไม่พอ');
    }
    await expect(page.locator('#cfLock')).toBeEnabled();
    await page.locator('#cfLock').click();

    await expect(page.locator('#lockBar')).toContainText('ยืนยันและล็อกตาราง');
    await expect(page.locator('#autoBtn')).toBeDisabled();
    await expect(page.locator('#clearBtn')).toBeDisabled();
    await expect(emptyChips(page).first().or(filledChips(page).first())).toBeVisible();

    await page.locator('#unlockBtn').click();
    await expect(page.locator('#ulOk')).toBeDisabled();
    await page.locator('#ulReason').fill('ทดสอบปลดล็อก');
    await page.locator('#ulOk').click();
    await expect(page.locator('#lockBar')).toBeEmpty();
    await expect(page.locator('#autoBtn')).toBeEnabled();
    await expect(page.locator('#logList')).toContainText('ปลดล็อกตาราง');
  });

  test('ทุกแท็บแสดงผลได้ (รายคน รายงาน ตั้งค่า)', async ({ page }) => {
    await page.locator('[data-tab="people"]').click();
    await expect(page.locator('#tab-people')).toBeVisible();
    expect(await page.locator('#peopleTable tr[data-sid]').count()).toBeGreaterThan(10);

    await page.locator('[data-tab="report"]').click();
    await expect(page.locator('#tab-report')).toBeVisible();
    await expect(page.locator('#reportBox')).not.toBeEmpty();

    await page.locator('[data-tab="settings"]').click();
    await expect(page.locator('#tab-settings')).toBeVisible();
    await expect(page.locator('#settingsBox')).not.toBeEmpty();

    await page.locator('[data-tab="schedule"]').click();
    await expect(page.locator('#schedTable')).toBeVisible();
  });

  test('ดาวน์โหลดรูป PNG และ CSV ได้', async ({ page }) => {
    const png = page.waitForEvent('download');
    await page.locator('#pngDailyBtn').click();
    expect((await png).suggestedFilename()).toMatch(/\.png$/i);

    await page.locator('[data-tab="report"]').click();
    const csv = page.waitForEvent('download');
    await page.locator('#csvBtn').click();
    expect((await csv).suggestedFilename()).toMatch(/\.csv$/i);
  });
});

test.describe('พยาบาล', () => {
  test('แจ้งวันไม่ว่างของตัวเอง แล้วยกเลิกได้', async ({ page }) => {
    await openEntUnitAs(page, 'nurse');
    await expect(page.locator('#statusBox')).toContainText('เวรของคุณ');
    // ช่องที่มีชื่อพยาบาลคนนี้ไม่ควรกดแก้ได้
    await expect(page.locator('#schedTable button.chip[data-k]').first()).toBeDisabled();

    await page.locator('[data-tab="people"]').click();
    const row = page.locator('#peopleTable tr.merow');
    await expect(row).toHaveCount(1);
    // เลือกวันที่ยังไม่มีเวรและยังไม่ได้แจ้งลา
    const cell = row.locator('button[data-d]').filter({ hasNotText: /\S/ }).last();
    const iso = await cell.getAttribute('data-d');
    await cell.click();
    const same = row.locator(`button[data-d="${iso}"]`);
    await expect(same).toContainText('ลา');
    await same.click();
    await expect(same).not.toContainText('ลา');
  });
});
