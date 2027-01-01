---
name: story-writer
description: Use when the user asks to detail a Story or split it into Tasks, such as "/story-writer EP-001/ST-001", or to add a new Story to an existing Epic
---
# Story writer

ทำ Story หนึ่งใบให้พร้อมเขียนโค้ด แล้วแตกเป็น Task คุณเป็นคนทำเองใน session นี้ ห้ามเปิด AI ตัวอื่น

1. **มีรหัส Story:** ใช้รหัสนั้น ถ้าไม่ได้ระบุ ให้รัน `npm run work -- status` แล้วเสนอ Story แรกที่ยังไม่เริ่มและไม่ขึ้นกับใบที่ค้าง
2. **เป็น Story ใหม่ใน Epic เดิม:** เพิ่มหัวข้อ `## ST-NNN` ใน `plan.md` ของ Epic แล้วขออนุมัติแผน Epic ใหม่ก่อน ไม่ใช้ `new EP-001/ST` เพราะแต้มจะไม่ถูกนับใน Sprint
3. **ใช้ skill `ai-workflow`** (`.agents/skills/ai-workflow/SKILL.md` และ `story.md`) กับรหัสนี้ อ่าน spec และ design ของ Epic ก่อน เพื่อใช้ชื่อ API และข้อมูลให้ตรงกัน
4. **หยุดให้อนุมัติ** สองครั้ง คือ design และ plan ส่งคำสั่ง `approve` ให้เจ้าของงานรันเองใน Terminal
5. **จบ:** แสดงรายการ Task แล้วแนะนำให้ใช้ skill `ai-workflow` กับ Task แรก เช่น `EP-001/ST-001/TK-001`
