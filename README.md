ดู SDLC.md สำหรับคำสั่ง delivery และเปลี่ยน OWNER ให้ตรง GitHub ของคุณก่อนเชื่อมโค้ด

# ใช้ Fully Loop กับโปรเจกต์ใหม่
## วิธีที่แนะนำ
ใช้เฉพาะ fully-loop-starter.zip แยกหนึ่งสำเนาต่อโปรเจกต์ เก็บในโฟลเดอร์ข้าง repo แอป เช่น shop-planning และ shop-app เพื่อไม่ทับ package.json, .agents หรือคำสั่งของแอปเดิม ตัววางแผนอ่าน brief.md จึงต้องสรุปข้อจำกัดของแอปลงในไฟล์ด้วย

1. ใช้ Node.js 24 LTS และ Git แตก ZIP เปลี่ยนชื่อโฟลเดอร์ แล้วเปิด Terminal ในโฟลเดอร์นั้น
2. รัน npm ci ตามด้วย npm test และ npm run typecheck โดยไม่ใช้โควตา AI ส่วน npm start ใช้ตัวอย่างจองห้องเท่านั้น
3. คัดลอกด้วย cp -n brief.example.md brief.md แก้ข้อมูลตัวอย่างทั้งหมด ระบุเป้าหมาย ผู้ใช้ ขอบเขต FR-001 และ NFR-001 พร้อมเงื่อนไขที่ตรวจได้ รวมงานหลักไม่เกิน 21 SP ต่อ Sprint ห้ามใส่รหัสลับ ข้อมูลส่วนตัว หรือ token
4. รัน npm run status ถ้าพบ planning/ อยู่แล้วให้อ่านผลก่อน ห้ามเขียนทับ หากต้องการแผนรุ่นใหม่ให้ใช้สำเนาแยก
5. สำหรับ Codex CLI ใช้โปรไฟล์ที่ไม่มีสิทธิ์เขียน Jira ตรวจ codex login status แล้วรัน npm run plan เมื่อพร้อมใช้โควตา คำสั่งนี้ส่ง brief ให้ AI และเขียนผลที่ผ่านการตรวจลง planning/ ในเครื่อง
6. อ่าน planning/preview.md เทียบกับ brief และตรวจ estimates.json, review.md, flow-review.md, verification.md และผล npm run status ด้วยคนอีกครั้ง
7. สำหรับ Claude Code เปิดโฟลเดอร์นี้แล้วสั่งให้อ่าน CLAUDE.md และทำตาม route.md โดยตรง โปรแกรม npm run plan ยังเรียก Codex เท่านั้น การใช้งาน Claude ยังไม่ผ่านการทดลองสด
8. เวลานำเข้า Jira ให้ตรวจไซต์และ project key ใหม่ในบัญชีที่ได้รับสิทธิ์ แยกการค้นหางานซ้ำและการอนุมัติต่อโปรเจกต์ ชุดเริ่มต้นไม่มีตัวส่ง Jira หรือประวัติงานของเจ้าของ การแก้เพียงชื่อคีย์ใน brief ไม่เปลี่ยนปลายทางของตัวส่งเดิม

## GitHub
แนะนำใช้ private template repository สำหรับโค้ดกลาง เปิด Template repository ใน Settings แล้วใช้ Use this template → Create a new repository แบบ Private ต่อโปรเจกต์ ไฟล์ที่สร้างจาก template จะไม่ตามการแก้ไขต้นฉบับอัตโนมัติ ติด tag เวอร์ชันและนำการแก้ไขเข้าผ่าน PR ตรวจ git status --short และ git diff --cached ก่อน push ทุกครั้ง แยก brief, planning, handoff, token และ mapping จาก repo ส่วนกลาง เก็บข้อมูลสำคัญที่ถูก ignore ในที่สำรองส่วนตัว

