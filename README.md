# Fully Loop: template SDLC สำหรับทุกโปรเจกต์
สั่งงานผ่าน AI ตั้งแต่ความต้องการจนถึงโค้ดที่ตรวจรับแล้ว คุณคุยและอนุมัติในแชต AI เป็นคนรันทุกคำสั่ง

ใช้ repo นี้เป็นต้นแบบ แล้วสร้างสำเนา **หนึ่งชุดต่อหนึ่งแอป** วางไว้ข้าง repo แอป

```text
projects/
├─ my-app/        # แอปจริง เช่น Next.js
└─ my-app-sdlc/   # สำเนาจาก template นี้
```

## เริ่มโปรเจกต์ใหม่
เครื่องต้องมี Node.js 24, Git และ AI ตัวใดก็ได้ที่อ่านไฟล์และรันคำสั่งได้ เช่น Claude Code, Codex, Gemini, Grok หรือ Qwen Code

1. บน GitHub กด **Use this template → Create a new repository** เลือก **Private**
2. เปิด AI ในโฟลเดอร์ `projects/` แล้วบอกว่า "clone OWNER/my-app-sdlc มาวางข้าง my-app"
3. เปิด AI ในโฟลเดอร์ `my-app-sdlc/` แล้วบอกว่า "ผูกกับ ../my-app" ตรวจ repo และ branch ที่ AI แสดง

## ใช้งาน
```text
/epic-writer สร้างระบบ auth user และเก็บ point จากการซื้อได้
/story-writer ST-001
/ai-workflow TK-099 การสร้างระบบ user
```

|AI|วิธีเรียก|
|---|---|
|Claude Code, Grok, Qwen Code|`/epic-writer ...`|
|Codex|`$epic-writer ...`|
|Gemini และ AI อื่น|"ใช้ skill epic-writer สร้าง ..."|

AI จะถามทีละข้อ คิดกรณีปกติ กรณีผิดพลาด และ edge case แล้วแสดงแผนงานย่อยทั้งหมดให้อนุมัติก่อนเขียนโค้ด ดูตัวอย่างบทสนทนาใน [WORKFLOW.md](WORKFLOW.md)

ถ้าต้องการแผนทั้งโปรเจกต์ก่อน ให้บอกว่า "วางแผนจาก brief" AI จะถามความต้องการและสร้าง Epic, Story, Test และลำดับ Sprint ใน `planning/`

## ในโฟลเดอร์นี้
|ที่|คืออะไร|
|---|---|
|`work/`, `wiki/`|เอกสารและสถานะของทุกงาน AI commit ให้ ห้ามใส่ความลับ|
|`.agents/skills/`|วิธีทำงานของ AI ทุกตัว|
|`scripts/`|โปรแกรมและเทสต์ทั้งหมด พร้อม[รายการคำสั่งสำหรับ AI](scripts/README.md)|
|`AGENTS.md`|กติกาที่ AI ทุกตัวต้องอ่าน `CLAUDE.md` กับ `GEMINI.md` แค่ชี้มาที่นี่|
|[SDLC.md](SDLC.md)|บทบาทของแต่ละคนและเกณฑ์จบ|
|[ROADMAP.md](ROADMAP.md)|สิ่งที่ยังขาด|

- `brief.md`, `planning/`, `delivery/` และการเชื่อมแอปไม่ขึ้น repo จึงต้องสำรองเอง
- บน Windows ให้เปิด `git config core.symlinks true` ก่อน clone เพราะ `.claude/skills/` เป็น symlink
- สำเนาไม่อัปเดตตาม template เอง บอก AI ว่า "อัปเดตจาก template" ตามขั้นตอนใน `scripts/README.md`
