# ERD — ตารางเวรพยาบาล พ.ศ. 2570

## 1. แผนภาพ (เชิงแนวคิด)

```mermaid
erDiagram
    UNIT ||--o{ STAFF : "มีบุคลากร"
    UNIT ||--o{ ROTATION : "มีลำดับหมุนเวร"
    UNIT ||--o{ HOLIDAY : "มีวันหยุด (override)"
    UNIT ||--o{ MONTH_ROSTER : "มีตารางรายเดือน"
    UNIT ||--o{ USER_ROLE : "ผู้ใช้สังกัด"

    ROTATION ||--|{ ROTATION_MEMBER : "ลำดับ"
    STAFF ||--o{ ROTATION_MEMBER : "อยู่ในลำดับ"

    MONTH_ROSTER ||--o{ ASSIGNMENT : "ประกอบด้วย"
    STAFF ||--o{ ASSIGNMENT : "ขึ้นเวร"
    ROTATION |o--o{ ASSIGNMENT : "สร้างจาก"
    HOLIDAY |o--o{ ASSIGNMENT : "เวรวันหยุด"
    HOLIDAY ||--o| HOLIDAY_SHEET : "ตารางภาพรายกรณี"

    STAFF ||--o{ LEAVE : "ลา/ไม่ว่าง"
    STAFF |o--o| USER_ROLE : "บัญชีพยาบาล"

    UNIT {
        string unit_id PK
        string name
    }
    STAFF {
        string staff_id PK
        string unit_id FK
        string prefix "น.ส. / นาง"
        string name
        enum profession "RN | PN"
        enum level "SENIOR | JUNIOR | null (PN)"
        bool regular_duty "ขึ้นเวรประจำ (oc)"
        bool ot_eligible "ขึ้น OT ได้ (ot)"
        bool active
    }
    ROTATION {
        string rotation_id PK
        string unit_id FK
        enum kind "OT_RN | OT_PN | HOL_SENIOR | HOL_JUNIOR | HOL_PN"
        enum cadence "DAILY | PER_HOLIDAY"
        date start_date "2027-01-01"
        int start_seq "ลำดับคนแรก ณ start_date"
    }
    ROTATION_MEMBER {
        string rotation_id PK, FK
        int seq PK "1..n"
        string staff_id FK
    }
    HOLIDAY {
        date date PK
        string unit_id FK "null = ใช้ทุกหน่วย"
        string name
        enum source "FIXED | GOV | OVERRIDE"
        enum duty_mode "ROTATION | CASE_BY_CASE"
    }
    HOLIDAY_SHEET {
        date holiday_date PK, FK
        string image_url "ไฟล์ภาพตารางที่แจ้งภายหลัง"
    }
    MONTH_ROSTER {
        string unit_id PK, FK
        string ym PK "YYYY-MM"
        json log
    }
    ASSIGNMENT {
        string unit_id PK, FK
        date date PK
        enum shift PK "M | A"
        enum position PK "senior | junior | pn | otrn | otpn"
        int idx PK
        string staff_id FK
        bool is_ot
        bool locked
        enum source "ROTATION | AUTO | MANUAL | SHEET"
        string rotation_id FK "nullable"
    }
    LEAVE {
        string staff_id PK, FK
        date date PK
    }
    USER_ROLE {
        string email PK
        enum role "admin | head | nurse"
        string unit_id FK
        string staff_id FK "nurse เท่านั้น"
        bool can_edit_rules
    }
```

## 2. กลุ่มบุคลากร → ค่าใน `STAFF`

| กลุ่ม | profession | level | regular_duty | ot_eligible | จำนวน |
|---|---|---|---|---|---|
| RN Senior (เวรประจำ) | RN | SENIOR | ✓ | ✓ | 5 |
| RN Junior (เวรประจำ) | RN | JUNIOR | ✓ | ✓ | 7 |
| PN (เวรประจำ) | PN | – | ✓ | ✓ | 4 |
| RN เฉพาะ OT (ศศิกาญจน์, อภิญญา, นรติมา) | RN | null | ✗ | ✓ | 3 |
| PN เฉพาะ OT (ปรางค์ทิพย์, จิราภา, กุลณัฐ) | PN | – | ✗ | ✓ | 3 |

ไม่ต้องมีตาราง "กลุ่ม OT" แยก เพราะ `ot_eligible` + ลำดับใน `ROTATION_MEMBER` บอกได้ครบ

## 3. ข้อมูลตั้งต้นของ `ROTATION` (5 ชุด)

| kind | cadence | สมาชิก (seq) | start_seq ณ 2027-01-01 |
|---|---|---|---|
| OT_RN | DAILY | 15 คนตามข้อ 3 (พิมพ์พจี … นรติมา) | 1 (พิมพ์พจี) |
| OT_PN | DAILY | กิตติมา, ปรางค์ทิพย์, จิราภา, กุลณัฐ, ช่อทิพย์, จีราวัลย์, วราภรณ์ | 1 (กิตติมา) |
| HOL_SENIOR | PER_HOLIDAY | พิมพ์พจี, วันวิสา, วิภา, สุดา, รัชนก | 1 (พิมพ์พจี) |
| HOL_JUNIOR | PER_HOLIDAY | ชุติกาญจน์, นงลักษณ์, กาญญารัตน์, ปัญญาพร, พรญาณี, อติกานต์, ธันยพร | 5 (พรญาณี) |
| HOL_PN | PER_HOLIDAY | ช่อทิพย์, จีราวัลย์, วราภรณ์, กิตติมา | 1 (ช่อทิพย์) |

**สูตรหาคนเวร**

- DAILY: `seq = ((start_seq - 1 + daysBetween(start_date, d)) mod n) + 1`
  เช่น 2027-01-16 → OT RN วนกลับมาที่พิมพ์พจี (15 วันครบรอบ), OT PN 2027-01-08 → กิตติมา
- PER_HOLIDAY: `seq = ((start_seq - 1 + k) mod n) + 1` โดย k = ลำดับของวันหยุดที่ `duty_mode = ROTATION` นับจาก start_date (1–3 ม.ค. = k 0,1,2)
  วันหยุดถัดไป (k=3) → สุดา / ชุติกาญจน์ / กิตติมา

ตรวจกับตารางข้อ 5: k=0 พิมพ์พจี/พรญาณี/ช่อทิพย์, k=1 วันวิสา/อติกานต์/จีราวัลย์, k=2 วิภา/ธันยพร/วราภรณ์ ✓

## 4. วันหยุดรายกรณี

วันหยุดที่ `duty_mode = CASE_BY_CASE` จะไม่เลื่อนลำดับ HOL_* (k ไม่นับ) และเวรมาจากตารางภาพ → บันทึกเป็น `ASSIGNMENT.source = SHEET` พร้อม `HOLIDAY_SHEET.image_url` เก็บหลักฐาน (คอลัมน์ในภาพ: วัน, ว/ด/ป, นักขัตฤกษ์, พยาบาล, ผู้ช่วยพยาบาล)

## 5. การแมปลง Firestore ปัจจุบัน

| Entity | ที่เก็บ | สิ่งที่ต้องเพิ่ม |
|---|---|---|
| UNIT, STAFF | `units/{unitId}` → `staff[]` | `pos` (senior/junior/pn) ใช้แทน profession+level ได้; RN เฉพาะ OT ต้องมี pos ใหม่หรือ `level:null` (ปัจจุบันบังคับ pos) |
| ROTATION, ROTATION_MEMBER | **ใหม่** `units/{unitId}.rotations` (map ตาม kind) `{cadence, startDate, startSeq, members:[staffId…]}` | ต้องเพิ่มทั้งสอง backend (`makeFirebaseBackend` / `makeDemoBackend`) และ `firestore.rules` (ใครแก้ได้ — น่าจะผูกกับ `canEditRules`) |
| HOLIDAY | `FIXED_HOL` + `units/{unitId}.holidayOverrides` | เพิ่ม `dutyMode` ต่อวัน, ปฏิทินวันหยุดราชการปี 2570 (วันหยุดทางจันทรคติเปลี่ยนทุกปี) |
| HOLIDAY_SHEET | **ใหม่** Firebase Storage + path ใน override | ถ้าไม่ต้องการเก็บภาพ ข้ามได้ |
| MONTH_ROSTER, ASSIGNMENT | `units/{unitId}/months/{YYYY-MM}.assign` key `iso|shift|pos|idx` | เพิ่ม `src` และ `rot` ใน value (`{id, ot, locked, src, rot}`) |
| LEAVE | `units/{unitId}/leaves/{staffId}.dates` | – |
| USER_ROLE | `roles/{email}` | – |

## 6. คำถามที่ต้องยืนยันกับหน่วยงาน

1. คนที่ถึงคิว OT แต่ลา/ติดเวรประจำวันนั้น — **ข้ามไปคนถัดไป** (คิวเลื่อนทั้งแถว) หรือ **สลับตัว** (คิวเดิมไม่เปลี่ยน)?
2. OT หมุนทุกวันรวมเสาร์-อาทิตย์และนักขัตฤกษ์ด้วยใช่ไหม และวันหยุดมี OT กี่คน (rules ปัจจุบัน `needOff.otrn = 0`)?
3. เวรนักขัตฤกษ์หลัง 3 ม.ค. — เรียงตามลำดับต่อ หรือรอตารางภาพรายกรณี? (ข้อความต้นฉบับระบุทั้งสองแบบ) โมเดลนี้รองรับทั้งคู่ผ่าน `duty_mode`
4. เวรวันหยุดเป็นเวรเช้าหรือบ่าย (M/A) และ 1 วันมีกี่เวร?
