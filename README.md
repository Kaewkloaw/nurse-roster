<div align="center">
  <h1>🏥 ระบบจัดเวรพยาบาล (Nurse Roster)</h1>
    <p style="text-align: justify; line-height: 1.6;">
      เว็บแอปจัดเวรพยาบาลสำหรับ<strong>ห้องผ่าตัดและหอผู้ป่วย</strong> ใช้งานภาษาไทย แสดงวันที่เป็น พ.ศ.<br>
      ตรวจกฎการจัดเวรอัตโนมัติ จัดเวรแบบกระจายภาระงาน และส่งออกเป็นแบบฟอร์มกระดาษพร้อมพิมพ์ 🩵
    </p>

  [![CI/CD](https://github.com/Kaewkloaw/nurse-roster/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/Kaewkloaw/nurse-roster/actions/workflows/ci-cd.yml)
  ![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
  ![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
  ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
  ![Firebase](https://img.shields.io/badge/Firebase-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)
  ![Firestore](https://img.shields.io/badge/Firestore-FF9100?style=for-the-badge&logo=firebase&logoColor=white)

| 1. ตารางเวร | 2. รายคน & วันไม่ว่าง | 3. รายงานจำนวนเวร | 4. ตั้งค่า & กฎ |
| :---: | :---: | :---: | :---: |
| _ใส่ภาพหน้าจอ_ | _ใส่ภาพหน้าจอ_ | _ใส่ภาพหน้าจอ_ | _ใส่ภาพหน้าจอ_ |
</div>

<div>

## 🌐 เว็บที่ใช้งานจริง

**https://nurseroster-df4d8.web.app/**

| บทบาท | อีเมล |
| :--- | :--- |
| แอดมิน | `nursing.admin@hospital.go.th` |
| หัวหน้าแผนก | `head.ent@hospital.go.th` |
| พยาบาล | `nurse.ent@hospital.go.th` |

> รหัสผ่านขอได้จากผู้ดูแลระบบ (ไม่เก็บไว้ใน repo)

## ✨ ฟีเจอร์หลัก

* 🗓️ **ตารางเวรรายเดือน:** เวรเช้า/บ่าย พร้อมตรวจกฎอัตโนมัติ (เวรติดกัน, เวรบ่ายต่อเช้า, วันหยุด, เพดานต่อเดือน)
* 🤖 **จัดเวรอัตโนมัติ (Auto-fill):** จัดเวรแบบกระจายภาระงานให้เท่าเทียมกัน
* 📏 **เงื่อนไขเวรพื้นฐาน/นักขัตฤกษ์/OT:** เว้นวันว่าง 2 วันเต็มระหว่างเวร, ห้าม OT วันถัดจากเวรและในวันหยุด/นักขัตฤกษ์, ตรวจต่อเนื่องข้ามเดือน
* 🔁 **คิวนักขัตฤกษ์และ OT:** ข้ามคนที่ไม่พร้อมชั่วคราวโดยไม่ตัดสิทธิ์ พร้อมประวัติคิวและเหตุผลการข้าม
* 📊 **ช่วงเวลาจัดตาราง:** เกลี่ยยอดเวรตลอดช่วงที่เลือก (เช่น ม.ค.–มิ.ย.) แสดงเวรพื้นฐาน นักขัตฤกษ์ ยอดรวม และ OT แยกกัน
* 🔒 **ตรวจ ยืนยัน และล็อกตารางรายเดือน:** แจ้งวันที่ บุคลากร ประเภทเวร และเงื่อนไขที่ไม่ผ่าน · แอดมิน/หัวหน้าแผนกล็อก–ปลดล็อกได้ พร้อมบันทึกผู้ทำและเวลา
* 🙋 **แจ้งวันไม่ว่าง:** พยาบาลแจ้งของตัวเองหรือเพื่อนในแผนกได้ หัวหน้าแผนกเห็นแบบเรียลไทม์
* 🖨️ **ส่งออก:** CSV และแบบฟอร์มกระดาษ (PNG) เลียนแบบตารางเวรของโรงพยาบาล
* ↩️ **Undo & ประวัติการแก้ไข:** ย้อนกลับได้ 60 ขั้น และบันทึกการเปลี่ยนแปลงรายเดือน
* 🔐 **สิทธิ์ 3 ระดับ:** แอดมิน / หัวหน้าแผนก / พยาบาล

## 🧩 โครงสร้างโปรเจกต์

```text
nurse-roster/
├── public/
│   ├── index.html          <-- markup (ไม่มี build step)
│   ├── style.css
│   └── js/                 <-- classic scripts โหลดตามลำดับ
│       ├── config.js         ค่า Firebase
│       ├── state.js          ค่าคงที่ state กลาง ฟังก์ชันวันที่
│       ├── rules-engine.js   ช่องเวร กฎ คิวหมุนเวร autoFill
│       ├── preset-2570.js    ข้อมูลตั้งต้นปี 2570
│       ├── backend.js        Firebase backend + in-memory backend (ใช้ในเทส)
│       ├── export.js         ส่งออก CSV / PNG
│       └── app.js            session โหลด/บันทึก และ UI ทั้งหมด
├── tests/                  <-- Playwright (E2E + performance) และ k6 (load test)
├── docs/                  <-- ERD.md (แบบจำลองข้อมูล), DEPLOYMENT.md (CI/CD)
├── scripts/               <-- setup-github-deploy.sh (ตั้งค่า deploy ครั้งแรก)
├── .github/workflows/     <-- CI/CD
├── firestore.rules         <-- สิทธิ์การเข้าถึงข้อมูล (ตัวตัดสินจริง)
├── firebase.json
├── CLAUDE.md               <-- รายละเอียดสถาปัตยกรรม
└── README.md
```

## 🌱 เริ่มต้นใช้งาน

### Step 1: ติดตั้ง Firebase CLI
ต้องมี [Node.js](https://nodejs.org) ก่อน แล้วติดตั้ง
```bash
npm install -g firebase-tools
firebase login
```

### Step 2: Clone โปรเจกต์
```bash
git clone https://github.com/Kaewkloaw/nurse-roster.git
cd nurse-roster
```

### Step 3: รันบนเครื่อง
```bash
firebase serve --only hosting --port 5000
```
เปิด http://localhost:5000

> ⚠️ บน macOS พอร์ต 5000 มักถูก AirPlay Receiver ใช้อยู่ ใช้ `--port 5002` แทนได้
>
> API key อนุญาตเฉพาะ `localhost:5000` และ `localhost:5002` ถ้ารันพอร์ตอื่นจะเข้าสู่ระบบไม่ได้
> (`auth/permission-denied-on-the-service`) ให้เพิ่มพอร์ตนั้นใน Website restrictions ของ API key ที่ Google Cloud Console

## 🧪 การทดสอบ

ชุดทดสอบอยู่ใน [`tests/`](tests/README.md) และ**ไม่แตะข้อมูลจริง** (รันกับ backend ในหน่วยความจำ และบล็อกคำขอไป Firebase)

```bash
cd tests
npm ci && npx playwright install chromium
npm test              # E2E (อัดวิดีโอทุกเทส) + performance
npm run report        # เปิดรายงาน HTML

brew install k6
npm run serve         # terminal 1
npm run load          # terminal 2: load test 50 คนพร้อมกัน (มี smoke / stress / spike ด้วย)
```

## 🚀 Deploy

**อัตโนมัติผ่าน GitHub Actions** (รายละเอียดใน [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md))
- Pull Request → รันเทส + สร้างเว็บ preview ชั่วคราว
- merge เข้า `main` → รันเทส → ผู้ดูแลกดอนุมัติ → deploy หน้าเว็บขึ้น production
- `firestore.rules` deploy ด้วยมือเท่านั้น (Actions → *Deploy Firestore rules*)

**ด้วยมือ (สำรอง)**

```bash
firebase deploy                          # ทั้งหมด
firebase deploy --only hosting           # เฉพาะเว็บ
firebase deploy --only firestore:rules   # เฉพาะ rules
```

## 🗂️ โครงสร้างข้อมูล (Firestore)

```text
roles/{email}                      role: admin | head | nurse, unitId, staffId, canEditRules, name
units/{unitId}                     name, staff[], rules, shifts, paper, holidayOverrides
units/{unitId}/months/{YYYY-MM}    assign{}, log[]
units/{unitId}/leaves/{staffId}    dates{ 'YYYY-MM-DD': true }
```

| สิทธิ์ | ทำอะไรได้ |
| :--- | :--- |
| **แอดมิน** | ทำได้ทุกอย่าง |
| **หัวหน้าแผนก** | แก้ไขแผนกและตารางเวรของตัวเอง แก้กฎ/กะได้เมื่อได้รับสิทธิ์ `canEditRules` |
| **พยาบาล** | ดูตารางเวร และแจ้งวันไม่ว่าง / วันลาของทุกคนในแผนกตัวเอง |

สิทธิ์บังคับใช้ใน `firestore.rules` และซ่อน/ปิด UI ฝั่งไคลเอนต์ให้ตรงกัน ดูรายละเอียดใน [CLAUDE.md](CLAUDE.md)

## 🔒 ข้อมูลส่วนบุคคล

ห้าม commit ไฟล์ CSV/PNG ที่ส่งออกจากระบบ หรือ service account key (ดู `.gitignore`)

</div>
