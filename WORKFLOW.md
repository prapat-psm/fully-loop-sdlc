# AI Workflow
สั่ง AI ว่า "ทำ EP-001/ST-001/TK-001" แล้ว AI จะเดินทีละขั้น และหยุดให้คุณอนุมัติก่อนไปต่อ Epic / Story อนุมัติ 3 ครั้ง (design พร้อม diagram, plan, review) ส่วน Task / Bug 2 ครั้ง (plan พร้อม design, review)

```mermaid
flowchart LR
  T[ticket] --> A[spec<br/>Objective, Root cause, AC]
  A --> D[design + diagram<br/>ทางเลือก]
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

## หนึ่งงาน หนึ่งโฟลเดอร์
```text
work/EP-001/
├─ ticket.md      # โจทย์
├─ spec.md        # Objective, AC
├─ design.md      # ทางเลือกและทางที่เลือก
├─ diagram.md     # แผนภาพ mermaid
├─ plan.md        # แบ่งเป็น Story
├─ review.md      # หลักฐานต่อ AC และเอกสารที่อัปเดต
├─ status.md      # สถานะ ขั้นต่อไป ประวัติ (สร้างอัตโนมัติ)
└─ ST-001/
   ├─ ...         # ไฟล์ชุดเดียวกัน แผนแบ่งเป็น Task
   ├─ TK-001/     # ไฟล์ชุดเดียวกัน แผนแบ่งเป็น SUB
   └─ BUG-001/    # บั๊กที่พบระหว่างทาง
wiki/README.md    # ตารางทุกงาน
wiki/knowledge.md # Objective, Root cause และแนวทางของงานที่อนุมัติแล้ว
```

## คำสั่ง
```bash
npm run work -- status                             # ทุกงานอยู่ขั้นไหน และอัปเดต status.md กับ wiki/
npm run work -- next BUG-001                       # ขั้นต่อไปและสิ่งที่ยังขาด
npm run work -- approve BUG-001 plan REV           # คุณรันเองใน Terminal
npm run work -- done BUG-001 SUB-01 "test 5/5"     # งานย่อยเสร็จพร้อมหลักฐาน
npm run work -- bug EP-001/ST-001/TK-001 "อาการ"    # เปิดบั๊กใต้ Story เดิม
npm run work -- note BUG-001 "สิ่งที่คนต่อไปต้องรู้"   # บันทึกลงประวัติ
npm run work -- review BUG-001                     # เริ่มตรวจผลเมื่อทุก SUB เสร็จ
npm run work -- handoff BUG-001                    # สรุปส่งต่อให้ทีม
```

- เริ่มจาก `work/EP-001/ticket.md`, `work/TK-001/ticket.md` หรือ `work/BUG-001/ticket.md` ส่วน Story ต้องอยู่ใต้ Epic
- ถ้ามี key จาก Jira ให้เขียนไว้ใน ticket เช่น `Jira: APP-12`
- commit `work/` และ `wiki/` ใน repo SDLC นี้ทุกครั้งที่ commit โค้ดแอป เพื่อให้เอกสารตรงกับโค้ด ห้ามใส่ความลับ ถ้า `status.md` หรือ `wiki/` ชนกันตอน merge ให้รัน `status` เพื่อสร้างใหม่
- ถ้าเคยใช้ v0.1.0 ให้ย้าย `tickets/KEY.md` เป็น `work/KEY/ticket.md` และ `analysis.md` เป็น `spec.md` แล้วอนุมัติใหม่
- แก้ไฟล์หลังอนุมัติ การอนุมัติตั้งแต่ขั้นนั้นจะใช้ไม่ได้และต้องอนุมัติใหม่
- อนุมัติแผนซ้ำจะสร้างเฉพาะ ticket ลูกที่ยังไม่มี ไม่แก้ใบเดิม ให้ตรวจใบเดิมเอง
- `DONE` คือคุณตรวจรับแล้ว ไม่ได้แปลว่า commit หรือ release แล้ว และระบบไม่รู้ถ้าโค้ดแอปเปลี่ยนหลังจากนั้น
- `work.ts` ตรวจรูปแบบและความครบของ AC เท่านั้น คุณยังต้องตรวจว่าเนื้อหาถูก
- `approve` ต้องรันใน Terminal เพื่อกัน AI อนุมัติงานตัวเองโดยไม่ตั้งใจ ไม่ใช่ระบบสิทธิ์

กติกาที่ AI ใช้อยู่ใน `.agents/skills/ai-workflow/`
