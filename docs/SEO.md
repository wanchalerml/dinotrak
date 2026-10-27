# DinoTrak — SEO (แชท SEO ดูแล · ตั้ง 26 ต.ค. 2569)

## สิ่งที่แชท SEO ทำใน repo นี้ (ขอบเขต: โฟลเดอร์ `web/learn/`, `web/404.html`, `web/sitemap.xml`, `scripts/build-learn.py`)
- `web/learn/**` 18 หน้า: รวม, ไดโนเสาร์ไทย 15 ชนิด (หน้าละชนิด), แหล่งฟอสซิล · สร้างจาก `scripts/build-learn.py` (แก้ข้อมูลในสคริปต์ ห้ามแก้ไฟล์ปลายทาง) → รัน `python3 scripts/build-learn.py` แล้ว `python3 scripts/bust-cache.py`
- ข้อเท็จจริงทุกข้อมาจาก `docs/SPECIES-SOURCES.md` (+ แหล่งที่ระบุท้ายแต่ละหน้า) · เพิ่มสายพันธุ์ใหม่ในเกม → เพิ่มแถวใน `THAI` และอัปเดตเลข "15 ชนิด"
- `web/sitemap.xml` ถูกสร้างโดยสคริปต์เดียวกัน (มีเฉพาะหน้าที่ index ได้ · privacy/terms/stats เป็น noindex จึงไม่อยู่ใน sitemap)
- **`web/llms.txt` (28 ต.ค.)** สร้างโดย `build-learn.py` (`write_llms()`) จากชื่อ/คำอธิบายของทุกหน้าที่ index ได้ — ห้ามแก้ไฟล์ปลายทาง
- **หน้าที่ทำมือใน `web/learn/` (เช่น `/learn/how-to-play/`)** ต้องใส่ path ใน `EXTRA_PAGES` ของ `build-learn.py` ไม่งั้นรันสคริปต์แล้วหายจาก sitemap (28 ต.ค. เจอ how-to-play หลุดแบบนี้) · ชื่อ/คำอธิบายใน llms.txt อ่านจาก `<title>`/description ของหน้านั้นเอง · หน้า `/learn/` มีการ์ดลิงก์ไปวิธีเล่นแล้ว
- `web/404.html`: ก่อนหน้านี้ URL มั่วตอบ 200 + หน้าเกม (soft-404) เพราะ Pages ไม่มี 404.html

## หน้าเกม `web/index.html` — Kelvin อนุมัติ 26 ต.ค. ('อนุมัติทั้งหมด') แชท SEO แก้ข้อ 1–5 แล้ว (index, title, og 1200×630 `web/img/og.png`, VideoGame JSON-LD, `<noscript>`) · ข้อ 6 (ลิงก์ /learn/ ในเมนูเกม) ยังเป็นของแชท dino dev · ข้อ 7 (`/llms.txt`) ทำแล้ว 28 ต.ค.
(เดิมเป็นสเปกส่งแชท dino dev)
1. **`<meta name="robots" content="noindex, nofollow">` ที่หน้าแรกยังอยู่** → Google ไม่เก็บ dinotrak.com · เมื่อ Kelvin ตัดสินใจเปิดให้ค้นเจอ: เปลี่ยนเป็น `index, follow` แล้วเพิ่ม `/` เข้า `scripts/build-learn.py` (ตัวแปร `urls`) · ถ้ายังไม่พร้อม หน้า `/learn/*` ยัง index ได้โดยหน้าเกมเป็น noindex
2. title ตอนนี้ `AaiixZ : DinoTrak (ทดสอบ)` → ตอนเปิด index ใช้ `DinoTrak — เกมตามรอยไดโนเสาร์บนแผนที่จริง | AaiixZ` (ไม่มีคำว่า ทดสอบ แต่ยังบอก "อยู่ระหว่างพัฒนา" ในเนื้อหา)
3. `og:description`, `twitter:card` (summary_large_image) + รูป og 1200×630 (ตอนนี้ใช้ icon-512 → แชร์ใน LINE/FB เป็นสี่เหลี่ยมเล็ก)
4. JSON-LD `VideoGame` (name, description, gamePlatform Web, applicationCategory Game, inLanguage th/en/lo, publisher AaiixZ, url) ในหน้าแรกเมื่อเปิด index
5. เนื้อหาที่ Google อ่านได้ในหน้าแรก (ตอนนี้เป็น SPA ไม่มี `<h1>` ไม่มีข้อความ) → `<noscript>`/บล็อกข้อความซ่อนแบบเข้าถึงได้: เกมคืออะไร เล่นยังไง ปลอดภัยยังไง + ลิงก์ไป `/learn/`
6. ลิงก์ "ความรู้ไดโนเสาร์" (`/learn/`) จากเมนูหรือหน้าเข้าสู่ระบบในเกม (internal link)
7. `/llms.txt` (ยังไม่มี) — SEO จะเพิ่มให้เมื่อเปิด index
