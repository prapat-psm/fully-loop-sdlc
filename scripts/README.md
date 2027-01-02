# คำสั่งสำหรับ AI และผู้ดูแล template
เจ้าของงานไม่ต้องใช้หน้านี้ AI เป็นคนรัน ทุกคำสั่งรันจากโฟลเดอร์หลักของ SDLC ด้วย Node 24 ขึ้นไป `npm ci` จำเป็นเฉพาะตอน typecheck

## งานใน `work/`
`KEY` ใช้เลขสั้น เช่น `TK-099` หรือเลขเต็ม เช่น `EP-001/ST-001/TK-001`

```bash
npm run work -- status                          # ทุกงานอยู่ขั้นไหน และอัปเดต status.md กับ wiki/
npm run work -- new EP "ชื่องาน"                 # เปิดงานด้วยเลขถัดไป ใช้ EP, EP-001/ST, ST-001/TK, TK หรือ BUG
npm run work -- new TK-099 "ชื่องาน"             # เปิดงานด้วยเลขที่เจ้าของงานกำหนด
npm run work -- next KEY                        # ขั้นต่อไป สิ่งที่ยังขาด และสรุปที่ต้องให้อนุมัติ
npm run work -- approve KEY plan REV "คำตอบ"     # หลังเจ้าของงานเห็นสรุปและตอบตกลงเท่านั้น
npm run work -- start KEY                       # แตก worktree ที่ delivery/KEY/code
npm run work -- done KEY SUB-01 "test 5/5"      # งานย่อยเสร็จพร้อมหลักฐาน และ commit
npm run work -- commit KEY "สิ่งที่แก้"            # commit การแก้ไขหลังทุก SUB เสร็จ
npm run work -- review KEY                      # รัน test และ build ทั้งหมด แล้วเริ่มตรวจผล
npm run work -- bug KEY "อาการ"                  # เปิดบั๊กใต้ Story เดิม
npm run work -- note KEY "สิ่งที่คนต่อไปต้องรู้"    # บันทึกลงประวัติ
npm run work -- handoff KEY                     # สรุปส่งต่อให้ทีม
```

- บรรทัดที่ขึ้นต้นด้วย `⚠` คือโค้ดที่เปลี่ยนหลังตรวจรับ หรืองานลูกที่ไม่ตรงกับแผนแม่ บอกเจ้าของงานก่อนทำต่อ
- ถ้า `status.md` หรือ `wiki/` ชนกันตอน merge ให้รัน `status` เพื่อสร้างใหม่
- อนุมัติแผนซ้ำจะสร้างเฉพาะ ticket ลูกที่ยังไม่มี ไม่แก้ใบเดิม
- Task ที่ขึ้นกับ Task อื่นซึ่งยังไม่ merge จะแตกต่อจาก branch นั้น หลัง merge แบบ squash ให้ลบ branch ในเครื่อง
- เมื่องาน merge แล้ว ลบ worktree ด้วย `git -C APP_PATH worktree remove <path ของ delivery/KEY/code>`

## ผูกกับแอป
```bash
npm run setup -- ../my-app             # อ่าน GitHub origin, branch และชนิดของแอปเอง
npm run setup -- ../my-app next main   # เลือก profile และ branch เอง
npm run doctor                         # ตรวจเครื่องและการติดตั้ง
```

แสดง repo และ branch ที่ได้ให้เจ้าของงานยืนยันก่อนทำต่อ รันซ้ำได้โดยไม่ทับของเดิม

|Profile|ใช้กับ|สิ่งที่รันหลังแก้โค้ด|
|---|---|---|
|`next`|Next.js + vitest + pnpm|`vitest run`, `build`|
|`next-npm`|Next.js + vitest + npm|`vitest run`, `build`|
|`nest`|NestJS + Jest + pnpm|`build`, `test`, `test:e2e`|
|`nest-vitest`|NestJS 12 ขึ้นไป + vitest + pnpm|`build`, `test`, `test:e2e`|
|`loop`|ตัว Fully Loop เอง|`typecheck`, `test`|
|`node`|Node ที่ใช้ `node --test`|`node --test`|

- เพิ่ม profile ได้ที่ตาราง `profiles` ใน `delivery.ts`
- worktree ใหม่ไม่มี `.env.local` ถ้า build ต้องใช้ค่า env ให้ใช้ค่าตัวอย่างที่ไม่ใช่ความลับ
- ไม่มีขั้น lint เพราะสคริปต์ของบางแอปใช้ `--fix` ซึ่งแก้ไฟล์ระหว่างตรวจ

## ให้โปรแกรมเปิด AI อีกตัว (ไม่บังคับ)
ใช้สำหรับงานอัตโนมัติ เช่น ใน CI การใช้งานปกติ AI ที่เปิดอยู่ทำเองได้ทั้งหมด

```bash
npm run agent -- use claude                            # codex, claude, gemini, copilot, grok, qwen
npm run agent -- custom opencode run --auto {prompt}   # CLI อื่น
npm run agent -- test                                  # ตรวจว่าเขียนไฟล์และรันคำสั่งได้
npm run plan                                           # วางแผนจาก brief.md
npm run work -- build KEY                              # เขียนโค้ดจนครบทุก SUB
```

- ทุกตัวในรายการเปิด sandbox ของตัวเองให้ บน Linux, Claude ต้องมี `bubblewrap` กับ `socat`, Grok ต้องมี `bubblewrap` ส่วน Gemini และ Qwen ต้องมี Docker หรือ Podman
- ถ้าเปิดซ้อนใน AI อีกตัว AI ตัวในอาจไม่ได้สิทธิ์เขียนไฟล์
- CLI ที่ตั้งด้วย `custom` ไม่มีการจำกัดสิทธิ์จาก Fully Loop
- ค่าที่เลือกอยู่ใน `agent.local.json` เฉพาะเครื่อง เพิ่ม AI ในรายการได้ที่ `builtin` ใน `agents.ts`

## ดูแล template
```bash
npm ci && npm run typecheck && npm test   # ไม่ใช้โควตา AI
```

- ออกรุ่นใหม่: แก้ `TEMPLATE_VERSION` แล้วติด tag ชื่อเดียวกัน เช่น `v0.2.0`
- เพิ่ม skill: สร้างใน `.agents/skills/NAME/` แล้ว `ln -s ../../.agents/skills/NAME .claude/skills/NAME` และเพิ่มแถวใน `AGENTS.md`
- นำการแก้จาก template เข้าโปรเจกต์ ทำใน branch ใหม่:

```bash
git remote add template https://github.com/OWNER/fully-loop-sdlc.git   # ครั้งแรกครั้งเดียว
git fetch template --tags
git diff v0.1.0 v0.2.0 | git apply -3
```
