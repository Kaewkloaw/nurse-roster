// ตัวช่วยสำหรับทุกเทส: เปิดแอปใน "โหมดทดสอบ" ที่ใช้ฐานข้อมูลในหน่วยความจำ (makeDemoBackend + seedDemo)
// แทน Firebase จริง โดยแก้โค้ดเฉพาะในเบราว์เซอร์ระหว่างเทส ไม่ได้แก้ไฟล์ของแอป
// และบล็อกทุกคำขอไปยัง Google/Firebase เพื่อไม่ให้เทสแตะข้อมูลจริงได้เลย
import { expect } from '@playwright/test';

export const USERS = {
  admin: 'admin@demo.local',
  head: 'head.ent@demo.local',
  nurse: 'nurse.ent@demo.local',
};

const BOOT_LINE = 'B=await makeFirebaseBackend();';
const DEMO_BOOT = 'B=makeDemoBackend();await seedDemo(B);window.__B=B;window.__testReady=true;';

/** ติดตั้ง route ให้ page: บล็อก Firebase/Google API และสลับ boot เป็น demo backend */
export async function useDemoBackend(page) {
  const blocked = [];
  // ฟอนต์ Sarabun (fonts.googleapis.com / fonts.gstatic.com) ยังโหลดได้ นอกนั้นของ Google/Firebase ถูกบล็อกทั้งหมด
  await page.route(/^https?:\/\/((?!fonts\.)[^/]*\.googleapis\.com|www\.gstatic\.com\/firebasejs|[^/]*\.firebaseio\.com|[^/]*\.firebaseapp\.com|[^/]*\.web\.app)\//, (route) => {
    blocked.push(route.request().url());
    return route.abort('blockedbyclient');
  });
  await page.route(/\/js\/app\.js(\?.*)?$/, async (route) => {
    const res = await route.fetch();
    const src = await res.text();
    if (!src.includes(BOOT_LINE)) throw new Error('ไม่พบบรรทัด boot ใน app.js — โค้ด boot() เปลี่ยนไป ต้องปรับ tests/support/demo.js');
    await route.fulfill({ response: res, body: src.replace(BOOT_LINE, DEMO_BOOT) });
  });
  return blocked;
}

/** เปิดหน้าแรกแล้วรอจน seed ข้อมูลตัวอย่างเสร็จ */
export async function openApp(page) {
  const blocked = await useDemoBackend(page);
  await page.goto('/');
  await page.waitForFunction(() => window.__testReady === true, null, { timeout: 20_000 });
  return blocked;
}

/** เข้าสู่ระบบด้วยบัญชีตัวอย่าง (demo backend ไม่ตรวจรหัสผ่าน) */
export async function login(page, email) {
  await page.locator('#liEmail').fill(email);
  await page.locator('#liPw').fill('test-password');
  await page.locator('#liBtn').click();
}

/** ล็อกอินแล้วรอจนเข้าหน้าตารางเวรของแผนก ent-or */
export async function openEntUnitAs(page, who) {
  await openApp(page);
  await login(page, USERS[who]);
  if (who === 'admin') {
    await expect(page.locator('#unitsView')).toBeVisible();
    await page.locator('.fcard[data-unit="ent-or"]').click();
  }
  await expect(page.locator('#appView')).toBeVisible();
  await expect(page.locator('#schedTable')).toBeVisible();
}
