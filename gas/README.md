# ตั้งค่า Google Apps Script (เก็บ API key ปลอดภัย ไม่ลง Git)

1. เปิด https://script.google.com → โปรเจกต์ใหม่ → วางโค้ดจาก `Code.gs` ทั้งไฟล์
2. Project Settings → **Script properties** เพิ่ม:
   - `APP_TOKEN` = รหัสผ่านที่คุณตั้งเอง (ยาวๆ เดายาก)
   - `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY` (ใส่เท่าที่มี)
3. Deploy → New deployment → ประเภท **Web app** → Execute as: *Me* · Who has access: *Anyone*
4. คัดลอก Web app URL ไปใส่ในหน้าเว็บ (ปุ่ม ⚙ การเชื่อมต่อ AI) พร้อมรหัส `APP_TOKEN`
   — ค่านี้เก็บในเบราว์เซอร์ของคุณเท่านั้น ไม่อยู่ในโค้ดและไม่ขึ้น Git

ถ้าเปลี่ยนโค้ด ต้อง Deploy → Manage deployments → New version อีกครั้ง
