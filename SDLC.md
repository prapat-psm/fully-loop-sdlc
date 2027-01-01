# Fully Loop • จาก Requirement ถึงหลักฐานการส่งมอบ
เป้าหมายคือให้ทีมสั่งงานจาก SDLC ไปยัง codebase ที่อนุมัติ แล้วตามกลับจากผลทดสอบถึงผู้ใช้และเหตุผลทางธุรกิจได้ ทุก release ของ Fully Loop ต้องผ่านกระบวนการเดียวกันกับโปรเจกต์ที่รองรับ (Dogfooding)

## ทดลองกับ Nest-blog-auth
ใช้โฟลเดอร์คู่กันในเครื่องเจ้าของ เช่น tutorials/nest-blog-auth-sdlc และ tutorials/nest-blog-auth ตัวแรกแตกจาก Starter ส่วนตัวหลัง clone repo จริงด้วยบัญชีที่ได้รับสิทธิ์ ใช้ Node 24, Git, pnpm และ Codex CLI ตรวจว่า main ในเครื่องเป็น revision ที่ต้องการ งานที่ยังไม่ commit จะไม่ถูกนำไปใช้

จากโฟลเดอร์ SDLC ทำทีละขั้น
```bash
npm ci
npm test
npm run delivery -- link ../nest-blog-auth OWNER/nest-blog-auth nest main
npm run delivery -- preview tickets/DEMO-1.md
```

DEMO-1 เป็นข้อเสนอ GET /health สำหรับฝึก เปลี่ยนเป็นไฟล์ชื่อ KEY-เลข.md ของงานจริงพร้อม AC ก่อนใช้งาน อ่าน origin, base SHA, คำขอและรายการ checks ใน preview แล้วคัดลอก revision ที่ตรงกัน คำสั่งต่อไปใช้โควตา Codex และรันโค้ดของ repo บนเครื่อง
```bash
npm run delivery -- run tickets/DEMO-1.md --approve REVISION_FROM_PREVIEW
```

- ตรวจ origin แบบ GitHub HTTPS หรือ SSH และ branch ในเครื่องก่อนสร้าง codebase.local.json โฟลเดอร์ละหนึ่ง repo ห้ามใช้ config ของคนอื่น
- ใช้เฉพาะ repo และงานที่เชื่อถือได้ ใช้บัญชีที่ไม่มีสิทธิ์ deploy และไม่มีความลับหรือ MCP เขียนงานใน environment โดยเฉพาะ package scripts รันด้วยสิทธิ์เครื่อง Git worktree ใช้ข้อมูล Git ร่วมกับ repo หลัก ไม่ใช่ sandbox ความปลอดภัย
- สร้าง branch sdlc/KEY-N-รหัส และ worktree ที่ delivery/KEY-N/รหัส/code คำสั่งของ Nest คือ pnpm install --frozen-lockfile, build, test และ test:e2e ไม่มี lint --fix เพื่อป้องกันการเปลี่ยนไฟล์จากตัวตรวจ
- อ่าน result.json และ review.md ข้าง code/ โดยดู SHA ต้นทาง ชื่อ branch รายการไฟล์ รหัสจบ และเวลา ตรวจ git status และ git diff ใน code/ รวมถึงเปิดไฟล์ใหม่เอง ผลลัพธ์ REVIEW ต้องให้คนตรวจ FAILED ให้แก้สาเหตุ NO_CHANGE ให้ตรวจว่าทำไปแล้วหรือไม่ เก็บเฉพาะผลสรุป ไม่มี log ดิบหรือการ sync Jira
- ถ้าจะเก็บงาน ให้เลือก stage และ commit ใน worktree หลัง review เท่านั้น ระวังอย่าย้ายโฟลเดอร์ SDLC ที่มี worktree ค้างอยู่ เมื่อจัดเก็บงานเรียบร้อยแล้วจึงใช้ git worktree remove กับ path ที่สะอาด
- สำหรับ Fully Loop ให้ใช้สำเนา SDLC แยกที่ลิงก์กับ repo Core จริงด้วย profile loop (npm ci, typecheck, test) ต้องมี GitHub origin ก่อน ส่วน profile node ใช้ node --test
- Planning และ Delivery เป็นคนละขั้น นำ Story ที่ตรวจแล้วจาก planning/preview.md มาเขียนเป็น ticket โดยเจ้าของอนุมัติเอง แล้วแบ่งงานตาม WORKFLOW.md ไม่รับคำสั่ง shell จากการ์ด

## ใครทำอะไร และเมื่อไรจึงจบ
|บทบาท|สิ่งที่ทำ|หลักฐานก่อนส่งต่อ|
|---|---|---|
|BA|สัมภาษณ์ผู้ใช้ แยกกฎกับสมมติฐาน|FR/NFR และกรณีปกติ/ผิดพลาดที่ตรวจได้|
|SA|วิเคราะห์ repo และผลกระทบ|API, ข้อมูล, สิทธิ์, แผนภาพและแผนย้อนกลับ|
|PO|เลือกคุณค่าที่ต้องส่งก่อน|อนุมัติขอบเขตและ AC ก่อนพัฒนา ตรวจรับจาก demo|
|PM|จัดงบ ความเสี่ยงและ dependency|เจ้าของงาน กำหนดส่ง และผลรวมไม่เกิน 21 SP|
|DEV|พัฒนาใน worktree แยก|diff, test, commit และ PR หลังอนุมัติ|
|Tester|ทดสอบอิสระตาม AC|ผลผ่าน/ไม่ผ่านต่อ AC, ขั้นตอนทำซ้ำและผล retest|

จบการพัฒนาเมื่อ Task ครบและผลทดสอบผ่าน จบการส่งมอบเมื่อ PO ตรวจรับและแนบ revision, PR, ผล CI, release และแผน rollback แล้ว หากพบปัญหาหลังปล่อย ให้เปิด Bug ใต้ Story เดิม ยืนยันการแก้ และส่งบทเรียนกลับ backlog กรณีไม่ต้อง deploy ให้บันทึกเหตุผล แยก Done ใน Jira ออกจาก Released

## แผนก่อนประกาศ v1.0 • ยังไม่สร้างการ์ด
1. Sprint 2 เหลือ 15 SP จากแผนเดิม 6/21 • เชื่อม repo และตรวจ revision 5, เก็บหลักฐาน 5, ทดลอง Nest จริง 5 จบเมื่อมีรอบผ่านและรอบ fail พร้อมหลักฐานตรวจได้ ต้นแบบอยู่ใน ZIP นี้
2. Sprint 3 • 18 SP • แบบฟอร์มและสิทธิ์ตามบทบาท 5, เชื่อม FR → AC → Test → Bug 5, การตรวจรับ/ส่งกลับและ audit trail 5, รายงาน PM 3 จบเมื่อทั้งหกบทบาททดลองงานเดียวได้โดยไม่ต้องใช้ Terminal ทุกคน
3. Sprint 4 • 18 SP • GitHub PR + CI 5, Jira write-back แยกโปรเจกต์และป้องกันส่งซ้ำ 5, staging + rollback 5, บันทึกผลและ feedback 3 จบเมื่อเปลี่ยน revision แล้ว approval เก่าใช้ไม่ได้และ rollback ได้
4. Sprint 5 • 13 SP • ใช้ระบบพัฒนาตัวเอง 5, ทดสอบรับมอบบน Nest 5, คู่มือติดตั้งและ tag v1.0 อีก 3 จบเมื่อทั้งสอง repo ทำครบวงจรได้ มีผู้ตรวจรับและไม่มีข้อมูลข้ามโปรเจกต์

นับจำนวนรายการที่ตามจาก Requirement ถึงหลักฐานได้ เป้าหมาย 100% ของงานส่งมอบ และ 0 ครั้งที่เขียนผิด repo หรือสร้าง Ticket ซ้ำ เก็บเวลาจริงและจำนวนรอบแก้ก่อนประมาณ velocity รอบถัดไป หยุดขยายฟีเจอร์เมื่อผ่านเกณฑ์รุ่นแรก
