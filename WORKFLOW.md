# AI Workflow
สั่ง AI ว่า "ทำ EP-001/ST-001/TK-001" แล้ว AI จะเดินทีละขั้น และหยุดให้คุณอนุมัติก่อนไปต่อ Epic / Story อนุมัติ 3 ครั้ง (design, plan, review) ส่วน Task / Bug 2 ครั้ง (design พร้อม plan, review)

```mermaid
flowchart LR
  T[ticket] --> A[analysis<br/>Description, Root cause, AC]
  A --> D[design<br/>ทางเลือก]
  D -->|Epic, Story: คุณอนุมัติ| P[plan<br/>งานย่อย]
  P -->|คุณอนุมัติ| B{ประเภท}
  B -->|Epic| S[สร้าง Story]
  B -->|Story| K[สร้าง Task]
  B -->|Task, Bug| C[เขียน test และโค้ด]
  S --> R[review ทุก AC]
  K --> R
  C --> R
  R -->|คุณตรวจรับ| X[DONE]
```

|งาน|โจทย์หลัก|แผนแบ่งเป็น|จบเมื่อ|
|---|---|---|---|
|Epic|เป้าหมาย ขอบเขต ตัวชี้วัด|Story พร้อมแต้มและ Sprint|Story ครบ และ AC ของ Epic ผ่าน|
|Story|ผู้ใช้ทำอะไรได้ API ข้อมูล UI|Task|Task และ Bug ครบ และ AC ของ Story ผ่าน|
|Task|สิ่งที่ขาด โค้ดที่ต้องแก้|SUB พร้อมไฟล์และ test|ทุก AC มีหลักฐาน|
|Bug|วิธีทำซ้ำ Root cause|SUB พร้อมไฟล์และ test|อาการเดิมมี test จับได้|

## คำสั่ง
```bash
npm run work -- status                        # ทุกงานอยู่ขั้นไหน
npm run work -- next BUG-001                  # ขั้นต่อไปและสิ่งที่ยังขาด
npm run work -- approve BUG-001 plan REV      # คุณรันเองใน Terminal
npm run work -- review BUG-001                # เริ่มตรวจผลหลังเขียนโค้ด
```

- เริ่มจาก `tickets/EP-001.md`, `tickets/TK-001.md` หรือ `tickets/BUG-001.md` ส่วน Story ต้องอยู่ใต้ Epic เช่น `tickets/EP-001/ST-001.md`
- ถ้ามี key จาก Jira ให้เขียนไว้ใน ticket เช่น `Jira: APP-12`
- แก้ไฟล์หลังอนุมัติ การอนุมัติตั้งแต่ขั้นนั้นจะใช้ไม่ได้และต้องอนุมัติใหม่
- อนุมัติแผนซ้ำจะสร้างเฉพาะ ticket ลูกที่ยังไม่มี ไม่แก้ใบเดิม ให้ตรวจใบเดิมเอง
- `DONE` คือคุณตรวจรับแล้ว ไม่ได้แปลว่า commit หรือ release แล้ว และระบบไม่รู้ถ้าโค้ดแอปเปลี่ยนหลังจากนั้น
- `work.ts` ตรวจรูปแบบและความครบของ AC เท่านั้น คุณยังต้องตรวจว่าเนื้อหาถูก
- `approve` ต้องรันใน Terminal เพื่อกัน AI อนุมัติงานตัวเองโดยไม่ตั้งใจ ไม่ใช่ระบบสิทธิ์

กติกาที่ AI ใช้อยู่ใน `.agents/skills/ai-workflow/`
