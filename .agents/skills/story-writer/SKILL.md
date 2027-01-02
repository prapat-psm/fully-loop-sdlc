---
name: story-writer
description: Use when the user asks to detail a Story or split it into Tasks, such as "/story-writer ST-001", or to add a new Story to an existing Epic
---
# Story writer

ทำ Story หนึ่งใบให้พร้อมเขียนโค้ด แล้วแตกเป็น Task คุณทำเองใน session นี้ รันทุกคำสั่งเอง ห้ามเปิด AI ตัวอื่น

1. **มีรหัส Story:** ใช้รหัสนั้น ถ้าไม่ได้ระบุ ให้รัน `npm run work -- status` แล้วเสนอ Story แรกที่ยังไม่เริ่มและไม่ขึ้นกับใบที่ค้าง
2. **เป็น Story ใหม่ใน Epic เดิม:** รัน `npm run work -- new EP-001/ST "ชื่องาน"` ถ้าไม่ตรงกับ AC ของ Epic ให้ถามก่อนว่าจะแก้ Epic หรือเปิด Epic ใหม่
3. **ใช้ skill `ai-workflow`** (`.agents/skills/ai-workflow/SKILL.md` และ `story.md`) กับรหัสนี้ อ่าน spec และ design ของ Epic ก่อน เพื่อไม่ถามซ้ำ และใช้ชื่อ API กับข้อมูลให้ตรงกัน
4. **ขออนุมัติในแชต** สองครั้ง คือ design และ plan ตาม `ai-workflow`
5. **จบ:** แสดงรายการ Task แล้วถามว่าจะเริ่ม Task แรกเลยไหม ถ้าตกลงให้ใช้ skill `ai-workflow` กับ Task นั้นต่อ
