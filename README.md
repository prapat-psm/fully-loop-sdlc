# Fully Loop: template SDLC สำหรับทุกโปรเจกต์
ใช้ repo นี้เป็นต้นแบบ แล้วสร้างสำเนา **หนึ่งชุดต่อหนึ่งแอป** วางไว้ข้าง repo แอป ไม่ใส่ไว้ข้างใน เพื่อไม่ทับ `package.json` หรือ `.agents` ของแอป

```text
work/
├─ shop-app/        # แอปจริง เช่น Next.js
└─ shop-planning/   # สำเนาจาก template นี้
```

## เริ่มโปรเจกต์ใหม่
ต้องมี Node.js 24 และ Git ส่วน Codex CLI ใช้เฉพาะ `npm run plan` และ `npm run delivery -- run`

1. บน GitHub กด **Use this template → Create a new repository** เลือก **Private**
2. Clone มาวางข้างแอป แล้วรัน

```bash
cd shop-planning
npm ci
npm run setup -- ../shop-app
```

`setup` อ่าน GitHub origin, branch หลัก และชนิดของแอปให้เอง แล้วสร้าง `codebase.local.json` กับ `brief.md` และตั้งชื่อ package ตามโฟลเดอร์ รันซ้ำได้โดยไม่ทับ brief หรือการเชื่อมเดิม **ตรวจ repo และ branch ที่แสดงก่อนทำต่อเสมอ**

ถ้าตรวจชนิดไม่ได้หรือต้องการเลือกเอง: `npm run setup -- ../shop-app next main`

|Profile|ใช้กับ|สิ่งที่รันหลัง AI แก้โค้ด|
|---|---|---|
|`next`|Next.js + vitest + pnpm|`vitest run`, `build`|
|`next-npm`|Next.js + vitest + npm|`vitest run`, `build`|
|`nest`|NestJS + pnpm|`build`, `test`, `test:e2e`|
|`loop`|ตัว Fully Loop เอง|`typecheck`, `test`|
|`node`|Node ที่ใช้ `node --test`|`node --test`|

เพิ่ม profile ใหม่ได้ที่ตาราง `profiles` ใน `delivery.ts`

ข้อควรรู้ของ Next.js
- งานรันใน git worktree ใหม่ ซึ่งไม่มี `.env.local` ถ้า `next build` ต้องใช้ค่า env ให้ตั้งค่าตัวอย่างที่ไม่ใช่ความลับใน shell ก่อน
- ไม่มีขั้น lint เพราะสคริปต์ของบางแอปใช้ `--fix` ซึ่งแก้ไฟล์ระหว่างตรวจ

## วางแผนและส่งมอบ
1. แก้ `brief.md` ให้ครบ: เป้าหมาย ผู้ใช้ ขอบเขต FR-001, NFR-001 และเงื่อนไขที่ตรวจได้ ไม่เกิน 21 SP ต่อ Sprint ห้ามใส่รหัสลับ ข้อมูลส่วนตัว หรือ token
2. รัน `npm run status` ถ้ามี `planning/` อยู่แล้วให้อ่านก่อน ห้ามเขียนทับ
3. รัน `npm run plan` คำสั่งนี้ส่ง brief ให้ Codex และใช้โควตา ใช้โปรไฟล์ที่ไม่มีสิทธิ์เขียน Jira สำหรับ Claude Code ให้เปิดโฟลเดอร์นี้แล้วสั่งให้ทำตาม `CLAUDE.md` แทน (ยังไม่ผ่านการทดลองสด)
4. คนตรวจ `planning/preview.md` เทียบกับ brief แล้วคัดลอก Epic ที่อนุมัติเป็น `tickets/EP-001.md` หรือ Story เป็น `tickets/EP-001/ST-001.md`
5. สั่ง AI ว่า "ทำ EP-001" แล้วอนุมัติทีละขั้นตาม [WORKFLOW.md](WORKFLOW.md)
6. ส่งมอบโค้ดของ Task ด้วย `npm run delivery` ตามขั้นตอนใน [SDLC.md](SDLC.md)

ชุดนี้ไม่มีตัวส่งงานเข้า Jira

## รับการแก้ไขจาก template
สำเนาไม่อัปเดตตาม template เอง ดูรุ่นปัจจุบันใน `TEMPLATE_VERSION` แล้วนำเฉพาะส่วนต่างระหว่าง tag เข้ามาใน branch ใหม่

```bash
git switch -c update-template
git remote add template https://github.com/OWNER/fully-loop-sdlc.git   # ครั้งแรกครั้งเดียว
git fetch template --tags
git diff v0.1.0 v0.2.0 | git apply -3
npm ci && npm test
```

## ดูแล template
- แก้ใน branch แล้วเปิด PR ให้ CI รัน typecheck และ test
- ออกรุ่นใหม่: แก้ `TEMPLATE_VERSION` แล้วติด tag ชื่อเดียวกัน เช่น `v0.2.0`
- `.gitignore` กัน brief, planning, delivery และการเชื่อมแอปไม่ให้ขึ้น repo จึงต้องสำรองไฟล์เหล่านี้เอง ตรวจ `git diff --cached` ก่อน push ทุกครั้ง
- รัน `npm test` กับ `npm run typecheck` ได้โดยไม่ใช้โควตา AI ส่วน `npm start` ใช้ข้อมูลตัวอย่างจองห้องเท่านั้น
