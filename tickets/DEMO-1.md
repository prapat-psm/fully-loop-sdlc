# ตัวอย่างสำหรับ Nest-blog-auth • ยังไม่มี Jira Key จริง
## BA / PO
FR-001 ผู้ดูแลต้องตรวจว่า HTTP service ตอบสนองได้ โดยไม่ใช้ข้อมูลผู้ใช้
AC-01 GET /health ตอบ HTTP 200 และ JSON {"status":"ok"} เท่านั้น
AC-02 GET / ยังให้ผลเดิมและไม่แสดงข้อมูลลับ
## SA
ใช้ controller ที่มีอยู่ ไม่มีฐานข้อมูลหรือ dependency ใหม่ ไม่เปลี่ยนการล็อกอิน
## PM
เฉพาะ local branch ห้าม push หรือ deploy หากมี endpoint เดิมให้รายงานข้อขัดแย้ง
## DEV
เพิ่ม endpoint และ test ใน src และ test ตามรูปแบบของ repo
## Tester
ตรวจ AC-01, AC-02 ทั้ง unit และ HTTP e2e รวมถึง build ก่อนส่งให้ PO
