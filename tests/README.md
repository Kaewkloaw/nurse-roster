# ชุดทดสอบระบบจัดเวรพยาบาล

| ชุด | เครื่องมือ | ทดสอบอะไร |
|---|---|---|
| `e2e/` | Playwright 1.66.1 | ใช้งานจริงทีละขั้น (เข้าสู่ระบบ 3 บทบาท, จัดเวรอัตโนมัติ, แก้ช่องเวร, ล็อก/ปลดล็อก, แจ้งลา, ส่งออก PNG/CSV) **อัดวิดีโอทุกเทส** |
| `perf/` | Playwright + Chrome DevTools Protocol | FCP/LCP/CLS, เวลาเข้าสู่ระบบจนเห็นตาราง, เวลา `autoFill` (แผนกปกติ, แผนกใหญ่ 3 เท่า, CPU ช้า 4 เท่า), เวลา `renderAll`, long task ตอนสลับแท็บ, หน่วยความจำรั่ว |
| `load/` | k6 | ผู้ใช้หลายคนเปิดเว็บพร้อมกัน: smoke / load / stress / spike / soak |

## ความปลอดภัยของข้อมูล

เทส Playwright **ไม่แตะ Firebase จริง**:
- `support/demo.js` แก้บรรทัด `boot()` ใน `app.js` ระหว่างเทสเท่านั้น (ในเบราว์เซอร์ ไม่ได้แก้ไฟล์) ให้ใช้ `makeDemoBackend()` + `seedDemo()` ที่เก็บข้อมูลในหน่วยความจำ
- บล็อกทุกคำขอไป `*.googleapis.com`, Firebase SDK, `*.web.app` (ยกเว้นฟอนต์) และเทสแรกตรวจว่าไม่มีคำขอหลุดไป
- ถ้าโค้ด `boot()` เปลี่ยนจนหาบรรทัดไม่เจอ เทสจะล้มทันทีแทนที่จะไปต่อกับ Firebase จริง

k6 ยิงเฉพาะเว็บเซิร์ฟเวอร์ไฟล์นิ่ง ค่าเริ่มต้นคือเซิร์ฟเวอร์ในเครื่อง (`support/serve.mjs`) และจะไม่ยอมยิง `*.web.app` / `*.firebaseapp.com` เว้นแต่ตั้ง `ALLOW_PROD=1`

> สิ่งที่ยังไม่ได้ทดสอบ: Firestore/Auth จริงและ `firestore.rules` — ต้องใช้ Firebase Emulator (ต้องติดตั้ง Java 21+) ไม่ควรยิง load test ใส่ Firestore/Auth จริง เพราะเสียค่าใช้จ่ายและติด rate limit

## ติดตั้งครั้งแรก

```bash
cd tests
npm ci
npx playwright install chromium
brew install k6          # สำหรับ load test
```

## รัน

```bash
npm test                 # e2e + perf ทั้งหมด
npm run test:e2e         # e2e อย่างเดียว (อัดวิดีโอ)
npm run test:perf        # performance อย่างเดียว
npm run report           # เปิดรายงาน HTML (ดูวิดีโอ/trace/ตัวเลข perf ได้ในนี้)

npm run serve            # เปิดเซิร์ฟเวอร์ :5055 ไว้ใน terminal หนึ่ง แล้วรัน k6 อีก terminal
npm run load:smoke       # 1 คน 30 วิ
npm run load             # 50 คนพร้อมกัน ~2 นาที
npm run load:stress      # ไต่ถึง 300 คน
npm run load:spike       # พุ่ง 0 → 250 คนใน 5 วิ
```

ตัวเลือกเพิ่ม:
- `SLOWMO=0 npm run test:e2e` ไม่ชะลอการกด (ค่าเริ่ม 150 ms เพื่อให้วิดีโอดูรู้เรื่อง)
- `PERF_FACTOR=2 npm run test:perf` ขยายงบเวลา 2 เท่า สำหรับเครื่องช้า
- `k6 run -e BASE_URL=http://localhost:5002 -e SCENARIO=load load/k6-hosting.js` ยิงเซิร์ฟเวอร์อื่น

## ผลลัพธ์อยู่ที่ `tests/reports/`

- `playwright/index.html` — รายงาน HTML พร้อมวิดีโอ ภาพหน้าจอ และ trace
- `e2e/<ชื่อเทส>/video.webm` — วิดีโอแต่ละเทส
- `perf-summary.json` — ตัวเลข performance ทั้งหมดเทียบกับงบ
- `k6-<scenario>.json` — ผล load test แบบละเอียด
