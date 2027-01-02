---
name: flow-generator
description: ใช้เมื่อต้องสร้างหรือแก้ flowchart ของระบบจาก flow.json และพิสูจน์ว่าทุกเส้นทางมีกรณีทดสอบ
---

# Flow Generator

แก้เฉพาะ `flow.json` ส่วน `flow.md` ให้โปรแกรมสร้าง ห้ามแก้ด้วยมือ ดู type `Flow` ใน `scripts/workflow.ts`

## รูปแบบ flow.json

```json
{
  "start": "submit",
  "nodes": {
    "submit": ["ส่งคำขอ", {"valid": "saved", "invalid": "rejected"}],
    "saved": ["บันทึกแล้ว", {}],
    "rejected": ["ปฏิเสธคำขอ", {}]
  },
  "cases": {
    "success": [["valid"], "saved"],
    "fail-invalid": [["invalid"], "rejected"]
  }
}
```

- `nodes` คือ `รหัส: [ข้อความ, {การกระทำ: รหัสถัดไป}]` จุดจบใช้ `{}`
- `cases` คือ `ชื่อ: [ลำดับการกระทำ, จุดจบที่คาด]`

ใส่เฉพาะ FR และกรณีผิดพลาดที่เปลี่ยนเส้นทางของผู้ใช้ NFR ที่ต้องวัดผล เช่น ความเร็ว ให้อยู่ใน `tests.md`

## กฎที่ render() ตรวจ

- รหัส node ใช้ a-z, A-Z, 0-9, `_` ขึ้นต้นด้วยตัวอักษร และห้ามใช้ `end`
- ข้อความห้ามว่างและห้ามมี `"`, `<`, `>` หรือขึ้นบรรทัดใหม่ ชื่อการกระทำใช้ตัวอักษรอังกฤษ ตัวเลข `_` และ `-`
- ห้ามมีวงวน การลองใหม่ให้จบที่จุดจบ แล้วอธิบายการลองใหม่ในข้อความ
- ทุก node ต้องไปถึงได้จาก `start` และทุกเส้นต้องมี case ผ่านอย่างน้อยหนึ่งครั้ง
- ชื่อ case ขึ้นต้นด้วย `success` หรือ `fail` และต้องมีทั้งสองแบบ
- จุดจบหนึ่งจุดเป็นได้แบบเดียว ห้ามให้ทั้ง success และ fail จบที่เดียวกัน

## คำสั่ง

```bash
node scripts/main.ts flow build planning/flow.json planning/flow.md
node scripts/main.ts flow check planning/flow.json planning/flow.md
```

ต้องได้ `Flow PASS` จาก check หลังการแก้ครั้งสุดท้าย ถ้าไม่ผ่านให้แก้ `flow.json` แล้ว build ใหม่
