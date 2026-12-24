import { test, expect } from '@playwright/test';
import { openApp, login, USERS } from '../support/demo.js';

test.describe('เข้าสู่ระบบ', () => {
  test('หน้าเข้าสู่ระบบแสดงครบ และไม่มีคำขอไป Firebase จริง', async ({ page }) => {
    const blocked = await openApp(page);
    await expect(page.locator('#loginView')).toBeVisible();
    await expect(page.locator('#liEmail')).toBeVisible();
    await expect(page.locator('#liPw')).toBeVisible();
    // demo backend ไม่ควรเรียก Firebase เลย ถ้ามีแปลว่ามีคำขอหลุด (ถูกบล็อกไว้แล้ว แต่ควรรู้)
    expect(blocked, 'ไม่ควรมีคำขอไป Firebase/Google API').toEqual([]);
  });

  test('ปุ่มแสดง/ซ่อนรหัสผ่านทำงาน', async ({ page }) => {
    await openApp(page);
    await page.locator('#liPw').fill('secret');
    await expect(page.locator('#liPw')).toHaveAttribute('type', 'password');
    await page.locator('#pwToggle').click();
    await expect(page.locator('#liPw')).toHaveAttribute('type', 'text');
    await page.locator('#pwToggle').click();
    await expect(page.locator('#liPw')).toHaveAttribute('type', 'password');
  });

  test('บัญชีที่ไม่มีสิทธิ์ เข้าระบบไม่ได้และเห็นข้อความแจ้ง', async ({ page }) => {
    await openApp(page);
    await login(page, 'nobody@demo.local');
    await expect(page.locator('#liErr')).toContainText('ไม่พบบัญชี');
    await expect(page.locator('#appView')).toBeHidden();
  });

  test('ลืมรหัสผ่านโดยไม่กรอกอีเมล ต้องเตือนให้กรอกก่อน', async ({ page }) => {
    await openApp(page);
    await page.locator('#forgotBtn').click();
    await expect(page.locator('#liErr')).toContainText('พิมพ์อีเมลก่อน');
  });

  test('แอดมินเข้าระบบแล้วเห็นการ์ดแผนกทั้งหมด และออกจากระบบได้', async ({ page }) => {
    await openApp(page);
    await login(page, USERS.admin);
    await expect(page.locator('#unitsView')).toBeVisible();
    await expect(page.locator('.fcard[data-unit]')).toHaveCount(2);
    await expect(page.locator('#userRole')).toHaveText('แอดมิน');
    await page.locator('#logoutBtn').click();
    await expect(page.locator('#loginView')).toBeVisible();
  });

  test('หัวหน้าแผนกเข้าระบบแล้วไปที่ตารางเวรแผนกตัวเองทันที', async ({ page }) => {
    await openApp(page);
    await login(page, USERS.head);
    await expect(page.locator('#appView')).toBeVisible();
    await expect(page.locator('#deptLabel')).toHaveText('ห้องผ่าตัดโสตฯ');
    await expect(page.locator('#autoBtn')).toBeVisible();
    await expect(page.locator('#backBtn')).toBeHidden();
  });

  test('พยาบาลเข้าระบบแล้วไม่เห็นปุ่มจัดเวรและแท็บตั้งค่า', async ({ page }) => {
    await openApp(page);
    await login(page, USERS.nurse);
    await expect(page.locator('#appView')).toBeVisible();
    await expect(page.locator('#autoBtn')).toBeHidden();
    await expect(page.locator('#clearBtn')).toBeHidden();
    await expect(page.locator('[data-tab="settings"]')).toBeHidden();
    await expect(page.locator('[data-tab="people"]')).toContainText('แจ้งวันไม่ว่าง');
  });
});
