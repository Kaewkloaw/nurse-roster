// Load test ด้วย k6: จำลองผู้ใช้หลายคนเปิดเว็บพร้อมกัน (โหลด index.html + CSS + JS ทุกไฟล์แบบเบราว์เซอร์)
//
// รัน:   k6 run -e SCENARIO=load load/k6-hosting.js
// ตัวแปร: BASE_URL (ค่าเริ่มต้น http://127.0.0.1:5055 = support/serve.mjs)
//         SCENARIO = smoke | load | stress | spike | soak
//
// ⚠️ ห้ามยิงใส่เว็บจริง (*.web.app / *.firebaseapp.com) โดยไม่ตั้งใจ — สคริปต์จะไม่ยอมรัน
//    เว้นแต่ตั้ง ALLOW_PROD=1 เพราะ Firebase Hosting คิดค่าแบนด์วิดท์ และการยิงหนัก ๆ
//    อาจถูกมองว่าเป็นการโจมตี ทั้งนี้เทสนี้ไม่ยิง Firestore/Auth เลย
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:5055').replace(/\/$/, '');
const SCENARIO = __ENV.SCENARIO || 'smoke';
const HOST = (BASE_URL.match(/^https?:\/\/([^/:?#]+)/i) || [])[1] || '';
const IS_PROD = /\.(web\.app|firebaseapp\.com)$/i.test(HOST);
if (IS_PROD && __ENV.ALLOW_PROD !== '1') {
  throw new Error(`BASE_URL ${BASE_URL} คือเว็บจริง — ตั้ง ALLOW_PROD=1 ถ้าตั้งใจ (แนะนำแค่ SCENARIO=smoke)`);
}

const PROFILES = {
  // ตรวจว่าใช้ได้: 1 คน 30 วินาที
  smoke: { executor: 'constant-vus', vus: 1, duration: '30s' },
  // โหลดปกติ: ทั้งโรงพยาบาลเปิดพร้อมกันช่วงประกาศตาราง (~50 คน)
  load: { executor: 'ramping-vus', startVUs: 0, stages: [
    { duration: '30s', target: 50 }, { duration: '1m', target: 50 }, { duration: '20s', target: 0 }] },
  // หาเพดาน: เพิ่มเรื่อย ๆ ถึง 300 คน
  stress: { executor: 'ramping-vus', startVUs: 0, stages: [
    { duration: '30s', target: 100 }, { duration: '30s', target: 200 }, { duration: '30s', target: 300 },
    { duration: '1m', target: 300 }, { duration: '30s', target: 0 }] },
  // พุ่งทันที: 0 → 250 คนใน 5 วินาที
  spike: { executor: 'ramping-vus', startVUs: 0, stages: [
    { duration: '10s', target: 5 }, { duration: '5s', target: 250 }, { duration: '30s', target: 250 },
    { duration: '5s', target: 5 }, { duration: '20s', target: 5 }] },
  // ใช้งานยาว: 20 คน 15 นาที (หาอาการช้าลงเรื่อย ๆ / หน่วยความจำรั่วของเซิร์ฟเวอร์)
  soak: { executor: 'constant-vus', vus: 20, duration: '15m' },
};
if (!PROFILES[SCENARIO]) throw new Error('SCENARIO ต้องเป็น ' + Object.keys(PROFILES).join(' | '));

const pageLoad = new Trend('page_full_load', true);
const assetErrors = new Rate('asset_errors');

export const options = {
  scenarios: { [SCENARIO]: PROFILES[SCENARIO] },
  thresholds: {
    http_req_failed: ['rate<0.01'],                          // error < 1%
    http_req_duration: ['p(95)<500', 'p(99)<1500'],           // ต่อคำขอ
    'http_req_duration{name:index}': ['p(95)<400'],
    page_full_load: ['p(95)<2000'],                           // ทั้งหน้า (html + ไฟล์ทั้งหมด)
    asset_errors: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

// อ่านรายการไฟล์ที่หน้าเว็บโหลดจริงจาก index.html ครั้งเดียวตอนเริ่ม
export function setup() {
  const res = http.get(`${BASE_URL}/`);
  if (res.status !== 200) throw new Error(`เปิด ${BASE_URL}/ ไม่ได้ (status ${res.status}) — เปิดเซิร์ฟเวอร์ก่อน: npm run serve`);
  const assets = [];
  const re = /(?:src|href)="((?:js\/|style)[^"]+)"/g;
  let m;
  while ((m = re.exec(res.body))) assets.push(m[1]);
  if (!assets.length) throw new Error('ไม่พบไฟล์ CSS/JS ใน index.html');
  return { assets };
}

export default function ({ assets }) {
  group('เปิดหน้าเว็บครั้งแรก', () => {
    const t0 = Date.now();
    const index = http.get(`${BASE_URL}/`, { tags: { name: 'index' } });
    check(index, {
      'index 200': (r) => r.status === 200,
      'index เป็น HTML ของแอป': (r) => typeof r.body === 'string' && r.body.includes('loginForm'),
    });
    // เบราว์เซอร์โหลดไฟล์ย่อยพร้อมกันหลายไฟล์ — ใช้ http.batch เลียนแบบ
    const rs = http.batch(assets.map((a) => ['GET', `${BASE_URL}/${a}`, null, { tags: { name: 'asset' } }]));
    rs.forEach((r) => {
      assetErrors.add(r.status !== 200);
      check(r, { 'asset 200': (x) => x.status === 200 });
    });
    pageLoad.add(Date.now() - t0);
  });
  // ผู้ใช้จริงไม่ได้รีเฟรชรัว ๆ: พัก 1–3 วินาที
  sleep(1 + Math.random() * 2);
}

export function handleSummary(data) {
  const v = (m, k) => (data.metrics[m] && data.metrics[m].values[k] != null ? data.metrics[m].values[k] : NaN);
  const line = [
    `\nสรุป k6 [${SCENARIO}] ${BASE_URL}`,
    `  คำขอทั้งหมด        ${v('http_reqs', 'count')}  (${v('http_reqs', 'rate').toFixed(1)}/วินาที)`,
    `  error              ${(v('http_req_failed', 'rate') * 100).toFixed(2)}%`,
    `  ต่อคำขอ p95 / p99   ${v('http_req_duration', 'p(95)').toFixed(1)} / ${v('http_req_duration', 'p(99)').toFixed(1)} ms`,
    `  ทั้งหน้า p95        ${v('page_full_load', 'p(95)').toFixed(1)} ms`,
    `  ผู้ใช้พร้อมกันสูงสุด  ${v('vus_max', 'max')}`,
    '',
  ].join('\n');
  return {
    stdout: line,
    [`reports/k6-${SCENARIO}.json`]: JSON.stringify(data, null, 2),
  };
}
