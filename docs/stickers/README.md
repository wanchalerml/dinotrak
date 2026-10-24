# DinoTrak — สติกเกอร์ LINE

## ชุดที่ 1 (8 ตัว · 24 ต.ค. 2569 · Kelvin "ทำสติกเกอร์ LINE ชุดแรก 8 ตัว")
- แนวภาพตาม `#dino-art`: ตัวลุค ref-05 + **หน้า ref-02** (ตาดำล้วน ประกาย 2 จุด ปาก ω แก้มชมพู) · รูปร่างตามสายพันธุ์ (`docs/dino/ART-STYLE.md` ข้อ 4.5–4.7)
- ไฟล์อัปโหลด = `line-set-01.zip` (PNG พื้นโปร่งใส RGB ไฟล์ละไม่เกิน 75 KB) · ไฟล์แยกอยู่ใน `line-set-01/`

| ไฟล์ | ขนาด | ไดโนเสาร์ | ข้อความ |
| --- | --- | --- | --- |
| `01.png` | 370×320 | วายุแรปเตอร์ โบกมือ | สวัสดี |
| `02.png` | 370×320 | มินิโมเคอร์เซอร์ ก้มหัว ยิ้มหลับตา | ขอบคุณนะ |
| `03.png` | 370×320 | ภูเวียงเวเนเตอร์ ขยิบตา ยกมือ | โอเค! |
| `04.png` | 370×320 | อีสานโนซอรัส หัวใจลอย | รักนะ |
| `05.png` | 370×320 | ไทรเซอราทอปส์ อ้าปากดีใจ | ไปเดินกัน! |
| `06.png` | 370×320 | วายุแรปเตอร์ หลับ Zzz | ง่วงจัง |
| `07.png` | 370×320 | มินิโมเคอร์เซอร์ กระโดดชูมือ | เย้! |
| `08.png` | 370×320 | ไทรเซอราทอปส์ ยิ้มเหงื่อตก | ขอโทษน้า |
| `main.png` | 240×240 | วายุแรปเตอร์ โบกมือ (ภาพหลักของชุด) | — |
| `tab.png` | 96×74 | หน้ามินิโมเคอร์เซอร์ (ไอคอนแท็บในแชท) | — |

- ขนาดตามข้อกำหนด LINE Creators Market (สติกเกอร์ไม่เกิน 370×320 ด้านเป็นเลขคู่ · ภาพหลัก 240×240 · ไอคอนแท็บ 96×74 · PNG · ≥ 72 dpi · RGB · ไม่เกิน 1 MB) — https://creator.line.me/en/guideline/sticker/ · ระยะขอบ 10 px (ไม่ได้ยืนยันว่า LINE กำหนดตัวเลขนี้)
- ภาพทั้งหมดสร้างจากโค้ด (`docs/dino/preview/refstyle3d.js`) ไม่ใช้ภาพตัวอย่างสต็อก · ตัวอักษร Mitr (SIL OFL 1.1, `tools/fonts/OFL.txt`) ใช้ในงานขายได้
- สร้างใหม่: `cd workers/dino-api && npm ci` (มี three r149) แล้ว `node ../../docs/dino/stickers/tools/run.js 01` (ชุดที่ 2 = `02` · ชุดที่ 3 = `03` · ต้องมี Playwright + Chromium) · แก้ท่า/ข้อความ/ของประกอบที่ `tools/specs-0N.js` · ทำซิปใหม่หลังสร้าง
- **Kelvin ตอบ 24 ต.ค.:** "ชื่อชุดใช้ได้ ใช้ชื่อบริษัท ราคา 30 บาท" → ชื่อชุดตามด้านล่าง · ผู้สร้าง/ลิขสิทธิ์ = HASHBX GLOBAL COMPANY LIMITED (บริษัทเจ้าของ rrevx.com ตาม `docs/handover-android-app.md`) · ราคา 30 บาท
- **Kelvin สั่ง 24 ต.ค.: "ส่งตรวจได้ ขายทุกประเทศ"** → Cowork กดขอตรวจได้ · พื้นที่ขาย = ทุกประเทศ · **การกดเปิดขาย (Release) หลังตรวจผ่าน ยังต้องให้ Kelvin ยืนยันอีกครั้ง** (เผยแพร่สาธารณะ)

### ข้อมูลชุด (Kelvin อนุมัติ 24 ต.ค.)
- ชื่อชุด (ไทย): ไดโนแทร็ก ลูกไดโนตัวจิ๋ว · (อังกฤษ): DinoTrak Baby Dinos
- คำอธิบาย (ไทย): ลูกไดโนเสาร์ไทยตัวจิ๋วจากเกม DinoTrak ทักทาย ขอบคุณ บอกรักแบบน่ารัก · (อังกฤษ): Tiny Thai baby dinosaurs from the DinoTrak game say hi, thanks and love you.
- Creator name: HASHBX GLOBAL COMPANY LIMITED · Copyright: `© 2026 HASHBX GLOBAL COMPANY LIMITED` · ราคา: 30 บาท

### คำสั่ง Cowork `#dino-line-stickers` (คัดลอกให้ Cowork ทั้งก้อน)
```
งาน: ส่งสติกเกอร์ LINE ชุดแรกของ DinoTrak (8 ตัว) เข้า LINE Creators Market เพื่อขอตรวจ — เปิดใน Chrome (Claude in Chrome)
กติกา: ห้ามพิมพ์รหัสผ่าน/2FA/ข้อมูลบัญชีธนาคารแทน Kelvin (หน้าล็อกอินหรือหน้าข้อมูลรับเงิน = หยุดให้ Kelvin ทำเอง) · ห้ามตั้งราคาเอง กด "ขอตรวจ/Request review" ได้ (Kelvin สั่งแล้ว 24 ต.ค.) แต่ห้ามกด "เปิดขาย/Release" จนกว่า Kelvin สั่งในแชท · ดาวน์โหลดไฟล์จาก github.com/wanchalerml/rrevx เท่านั้น · เมนูไม่ตรงอย่าเดา ถ่ายภาพหน้าจอแล้วถาม · ถ่ายภาพหน้าจอทุกขั้น

1. เปิด https://github.com/wanchalerml/rrevx/blob/main/docs/dino/stickers/line-set-01.zip → ปุ่มดาวน์โหลด (Download raw file) → เก็บไฟล์ line-set-01.zip ไว้ในเครื่อง
2. เปิด https://creator.line.me/ → เข้าสู่ระบบ (ถ้ายังไม่ได้ล็อกอิน ให้ Kelvin ล็อกอินบัญชี LINE เอง) → ถ้าเป็นครั้งแรก ระบบจะขอลงทะเบียนผู้สร้าง: กรอกเฉพาะที่ Kelvin บอก ส่วนข้อมูลรับเงิน/บัญชีธนาคาร ให้ Kelvin กรอกเอง
3. My Page → New Submission → เลือก Stickers (สติกเกอร์ภาพนิ่ง)
4. กรอกข้อมูลชุด:
   - ชื่อชุด ไทย: ไดโนแทร็ก ลูกไดโนตัวจิ๋ว · อังกฤษ: DinoTrak Baby Dinos
   - คำอธิบาย ไทย: ลูกไดโนเสาร์ไทยตัวจิ๋วจากเกม DinoTrak ทักทาย ขอบคุณ บอกรักแบบน่ารัก
     อังกฤษ: Tiny Thai baby dinosaurs from the DinoTrak game say hi, thanks and love you.
   - Creator name: HASHBX GLOBAL COMPANY LIMITED · Copyright: © 2026 HASHBX GLOBAL COMPANY LIMITED
   - ราคา: 30 บาท (ถ้าหน้า LINE ไม่มีตัวเลือก 30 บาทพอดี หรือแสดงเป็นเหรียญ/สกุลอื่น ให้หยุดถาม Kelvin) · พื้นที่ขาย: ทุกประเทศ (All areas)
   - ถ้าระบบให้ลงทะเบียนผู้สร้างเป็นนิติบุคคลและขอเอกสาร/เลขภาษี/บัญชีรับเงิน ให้หยุดให้ Kelvin กรอกเอง
   - Save
5. แท็บ Sticker Images → เลือกจำนวน 8 → Upload ZIP → เลือก line-set-01.zip → ตรวจว่ามีภาพหลัก (main) 1 ภาพ ไอคอนแท็บ (tab) 1 ภาพ สติกเกอร์ 8 ภาพ เรียง 01–08 ตามข้อความ สวัสดี / ขอบคุณนะ / โอเค! / รักนะ / ไปเดินกัน! / ง่วงจัง / เย้! / ขอโทษน้า → ถ่ายภาพหน้าจอหน้าที่เห็นภาพครบ
6. ถ้ามีช่องแท็กหรือข้อความประกอบ: ใส่ตามข้อความบนภาพแต่ละตัว
7. ตรวจหน้าสรุปอีกครั้ง (ชื่อชุด ผู้สร้าง ราคา 30 บาท ทุกประเทศ ภาพครบ 10 ไฟล์) → ถ้าตรงทั้งหมด กด "Request" / "ขอตรวจ" → ถ้ามีหน้ายืนยันเงื่อนไข/สัญญา ให้ถ่ายภาพหน้าจอแล้วให้ Kelvin กดยอมรับเอง
8. รายงานกลับในแชทด้วย #dino-line-stickers พร้อมภาพหน้าจอทุกขั้น และสถานะที่หน้า My Page (เช่น "Waiting for review") · ห้ามกด Release แม้ตรวจผ่านแล้ว
```
- LINE ตรวจหลายวัน · ผ่านแล้วต้องกด Release เอง (ให้ Kelvin ยืนยันก่อนเปิดขายเหมือนการโพสต์สาธารณะ) · ไม่ผ่าน → ส่งเหตุผลเข้าแชทนี้ แก้ภาพใน `tools/specs.js` แล้วสร้างใหม่

### ผล `#dino-line-stickers` ชุดที่ 1 (Cowork 24 ต.ค. 2569 ~22:05)
- **ส่งตรวจแล้ว: Waiting for Review · Sticker ID 48581540** · หน้าชุด https://creator.line.me/my/dDa8kiSKpGk8ZHsc/sticker/48581540
- สมัครผู้สร้างแบบ Corporate (Thailand, HASHBX GLOBAL COMPANY LIMITED) ยืนยันอีเมล support@rrevx.com แล้ว · อัปโหลด `line-set-01.zip` รับครบ 10 ภาพ ลำดับข้อความถูก
- **ราคา: LINE ไม่มี 30 บาท → ตั้ง 31THB+ (Kelvin ยืนยันแล้ว)** · พื้นที่ขาย = ทุกประเทศ (ค่าเริ่มต้น) · Use of AI = "AI was used" · แท็ก: ไม่ได้ใส่ (ต้องเลือกจากรายการของ LINE · LINE ใส่ให้หลังอนุมัติ)
- Kelvin กด Request review เอง · Sales settings = **Start sales manually** → ไม่ขายจนกว่าจะกด Release
- ข้อมูลรับเงิน (Transfer Information) Kelvin กรอกเองที่ Account Settings · ห้าม Cowork กรอกเลขภาษี/เอกสาร/บัญชี
- ถัดไป: รอผลใน Message Center + อีเมล support@rrevx.com · ถูกตีกลับ → ส่งเหตุผลเข้าแชทนี้ แก้แล้วขอตรวจใหม่ · ผ่าน → Kelvin สั่งเปิดขาย (Release) เอง

## ชุดที่ 2 (8 ตัว · 24 ต.ค. 2569 · Kelvin "ทำสติกเกอร์ LINE ชุดที่ 2 อีก 8 ตัว")
- แนวภาพเดียวกับชุดที่ 1 · ไฟล์อัปโหลด = `line-set-02.zip` · ไฟล์แยก `line-set-02/` · ท่า/ข้อความ `tools/specs-02.js` (`node .../run.js 02`)

| ไฟล์ | ขนาด | ไดโนเสาร์ | ข้อความ |
| --- | --- | --- | --- |
| `01.png` | 370×320 | ไทรเซอราทอปส์ ดวงอาทิตย์ | อรุณสวัสดิ์ |
| `02.png` | 370×320 | ภูเวียงเวเนเตอร์ ชูมือ อ้าปาก | สู้ ๆ! |
| `03.png` | 370×320 | มินิโมเคอร์เซอร์ ใบไม้ (กินพืช) | หิวแล้ว |
| `04.png` | 370×320 | อีสานโนซอรัส ดาวระยิบ | ว้าว! |
| `05.png` | 370×320 | วายุแรปเตอร์ กอดตัวเอง หัวใจ | คิดถึงนะ |
| `06.png` | 370×320 | ไทรเซอราทอปส์ หัวเราะน้ำตาเล็ด | 555 |
| `07.png` | 370×320 | อีสานโนซอรัส หลับ พระจันทร์ | ฝันดีนะ |
| `08.png` | 370×320 | ภูเวียงเวเนเตอร์ ยกมือ นาฬิกา | รอแป๊บนะ |
| `main.png` | 240×240 | อีสานโนซอรัส อ้าปากดีใจ | — |
| `tab.png` | 96×74 | หน้าภูเวียงเวเนเตอร์ ยิ้มหลับตา | — |

- **ข้อมูลชุด (Kelvin อนุมัติ 24 ต.ค.):** ชื่อ ไทย "ไดโนแทร็ก ลูกไดโนตัวจิ๋ว 2" · อังกฤษ "DinoTrak Baby Dinos 2" · คำอธิบาย ไทย "ลูกไดโนเสาร์ไทยตัวจิ๋วจากเกม DinoTrak ชุด 2 อรุณสวัสดิ์ ฝันดี สู้ ๆ คิดถึงนะ" · อังกฤษ "More tiny Thai baby dinosaurs from DinoTrak: good morning, good night, fighting, miss you." · ผู้สร้าง/ราคา/พื้นที่ขาย ใช้ตามชุดที่ 1 (HASHBX GLOBAL COMPANY LIMITED · 31THB+ · ทุกประเทศ) ถ้า Kelvin ไม่สั่งต่าง
- **Kelvin สั่ง 24 ต.ค.: "ชุด 2 ส่งตรวจได้"** → ชื่อชุด/ผู้สร้าง/30 บาท/ทุกประเทศ ตามที่เสนอ · Cowork กดขอตรวจได้ · **การเปิดขาย (Release) หลังตรวจผ่านต้องให้ Kelvin ยืนยันอีกครั้ง**

### ผล `#dino-line-stickers-2` ชุดที่ 2 (Cowork 24 ต.ค. 2569 ~22:18)
- **ส่งตรวจแล้ว: Waiting for Review · Sticker ID 48586694** · หน้าชุด https://creator.line.me/my/dDa8kiSKpGk8ZHsc/sticker/48586694
- อัปโหลด `line-set-02.zip` (571,685 bytes) รับครบ 10 ภาพ ลำดับข้อความถูก · 31THB+ · ทุกประเทศ · AI was used · Start sales manually · ไม่ใส่แท็ก · Kelvin กดขอตรวจ/ยอมรับเงื่อนไข และกรอกข้อมูลรับเงินเอง
- ชุดที่ 1: Creator name เคยขึ้นเป็น "DinoTrak.com Cute" แก้เป็น HASHBX GLOBAL COMPANY LIMITED แล้ว
- เครื่องมืออัปโหลดของ Cowork รับไฟล์ได้เฉพาะในโฟลเดอร์ที่ Kelvin เชื่อมไว้ (ตอนนี้ `C:\Users\User\Downloads`) → คำสั่งชุดถัดไปให้ดาวน์โหลด ZIP ลง Downloads
- ถัดไป: รอผลใน Message Center + อีเมล support@rrevx.com · ตีกลับ → แชทนี้แก้ (ขอตรวจใหม่ต้องให้ Kelvin สั่ง) · ผ่าน → ถาม Kelvin ก่อน Release

### คำสั่ง Cowork `#dino-line-stickers-2` (คัดลอกให้ Cowork ทั้งก้อน)
```
งาน: ส่งสติกเกอร์ LINE ชุดที่ 2 ของ DinoTrak (8 ตัว) เข้า LINE Creators Market — เปิดใน Chrome (Claude in Chrome)
กติกา: ห้ามพิมพ์รหัสผ่าน/2FA/ข้อมูลบัญชีธนาคารแทน Kelvin (หน้าล็อกอินหรือหน้าข้อมูลรับเงิน = หยุดให้ Kelvin ทำเอง) · กด "ขอตรวจ/Request review" ได้ (Kelvin สั่ง "ชุด 2 ส่งตรวจได้" 24 ต.ค.) แต่ห้ามกด "เปิดขาย/Release" จนกว่า Kelvin สั่งในแชท · ดาวน์โหลดไฟล์จาก github.com/wanchalerml/rrevx เท่านั้น · เมนูไม่ตรงอย่าเดา ถ่ายภาพหน้าจอแล้วถาม · ถ่ายภาพหน้าจอทุกขั้น

1. เปิด https://github.com/wanchalerml/rrevx/blob/main/docs/dino/stickers/line-set-02.zip → ปุ่มดาวน์โหลด (Download raw file) → เก็บไฟล์ line-set-02.zip
2. เปิด https://creator.line.me/ → เข้าสู่ระบบ (ให้ Kelvin ล็อกอินเองถ้ายังไม่ได้ล็อกอิน) → My Page → New Submission → Stickers (สติกเกอร์ภาพนิ่ง)
3. กรอกข้อมูลชุด:
   - ชื่อชุด ไทย: ไดโนแทร็ก ลูกไดโนตัวจิ๋ว 2 · อังกฤษ: DinoTrak Baby Dinos 2
   - คำอธิบาย ไทย: ลูกไดโนเสาร์ไทยตัวจิ๋วจากเกม DinoTrak ชุด 2 อรุณสวัสดิ์ ฝันดี สู้ ๆ คิดถึงนะ
     อังกฤษ: More tiny Thai baby dinosaurs from DinoTrak: good morning, good night, fighting, miss you.
   - Creator name: HASHBX GLOBAL COMPANY LIMITED · Copyright: © 2026 HASHBX GLOBAL COMPANY LIMITED
   - ราคา: 31THB+ (เท่าชุดที่ 1 · LINE ไม่มี 30 บาท) · พื้นที่ขาย: ทุกประเทศ (All areas) · Use of AI: AI was used (เหมือนชุดที่ 1) · Sales settings: Start sales manually
   - Save
4. แท็บ Sticker Images → จำนวน 8 → Upload ZIP → line-set-02.zip → ตรวจว่ามีภาพหลัก 1 แท็บ 1 สติกเกอร์ 8 เรียงตามข้อความ อรุณสวัสดิ์ / สู้ ๆ! / หิวแล้ว / ว้าว! / คิดถึงนะ / 555 / ฝันดีนะ / รอแป๊บนะ → ถ่ายภาพหน้าจอ
5. แท็บ Tag Settings: ข้ามได้ (LINE ใส่แท็กให้หลังอนุมัติ)
6. ตรวจหน้าสรุปอีกครั้ง (ชื่อชุด ผู้สร้าง ราคา 31THB+ ทุกประเทศ ภาพครบ 10 ไฟล์) → ถ้าตรงทั้งหมด กด "Request" / "ขอตรวจ" → ถ้ามีหน้ายืนยันเงื่อนไข/สัญญา ให้ถ่ายภาพหน้าจอแล้วให้ Kelvin กดยอมรับเอง
7. รายงานกลับในแชทด้วย #dino-line-stickers-2 พร้อมภาพหน้าจอทุกขั้น และสถานะที่หน้า My Page (เช่น "Waiting for review") · ห้ามกด Release แม้ตรวจผ่านแล้ว
```

## ชุดที่ 3 (8 ตัว · 24 ต.ค. 2569 · Kelvin "ทำสติกเกอร์ LINE ชุดที่ 3 อีก 8 ตัว")
- แนวภาพเดียวกัน · ไฟล์อัปโหลด = `line-set-03.zip` · ไฟล์แยก `line-set-03/` · ท่า/ข้อความ `tools/specs-03.js` (`node .../run.js 03`) · ของประกอบใหม่: เครื่องหมาย ? · เครื่องหมายงอน · กระดาษสี · น่องไก่

| ไฟล์ | ขนาด | ไดโนเสาร์ | ข้อความ |
| --- | --- | --- | --- |
| `01.png` | 370×320 | วายุแรปเตอร์ ชูสองมือ กระดาษสี | ยินดีด้วย! |
| `02.png` | 370×320 | มินิโมเคอร์เซอร์ โบกมือ | บ๊ายบาย |
| `03.png` | 370×320 | ไทรเซอราทอปส์ ยิ้มหลับตา หัวใจ | ไม่เป็นไรนะ |
| `04.png` | 370×320 | อีสานโนซอรัส เอียงคอ ? ? | งง? |
| `05.png` | 370×320 | ภูเวียงเวเนเตอร์ น่องไก่ (กินเนื้อ) | กินข้าวยัง? |
| `06.png` | 370×320 | มินิโมเคอร์เซอร์ กอดอก หันหน้าหนี | งอนแล้วนะ |
| `07.png` | 370×320 | ภูเวียงเวเนเตอร์ ตาปรือ เหงื่อตก | เหนื่อยจัง |
| `08.png` | 370×320 | ไทรเซอราทอปส์ อ้าปาก ดาว | เยี่ยมเลย! |
| `main.png` | 240×240 | วายุแรปเตอร์ ชูสองมือ | — |
| `tab.png` | 96×74 | หน้าอีสานโนซอรัส ยิ้มหลับตา | — |

- **ข้อมูลชุด (Kelvin อนุมัติ 24 ต.ค.):** ชื่อ ไทย "ไดโนแทร็ก ลูกไดโนตัวจิ๋ว 3" · อังกฤษ "DinoTrak Baby Dinos 3" · คำอธิบาย ไทย "ลูกไดโนเสาร์ไทยตัวจิ๋วจากเกม DinoTrak ชุด 3 ยินดีด้วย บ๊ายบาย งอนแล้วนะ กินข้าวยัง" · อังกฤษ "Tiny Thai baby dinosaurs from DinoTrak, set 3: congrats, bye-bye, I'm sulking, eaten yet?" · ผู้สร้าง/ราคา/พื้นที่ขาย ตามชุดที่ 1 (HASHBX GLOBAL COMPANY LIMITED · 31THB+ · ทุกประเทศ)
- ส่งตรวจแล้ว (ดูผลด้านล่าง) · เปิดขายต้องให้ Kelvin ยืนยัน

### ผล `#dino-line-stickers-3` ชุดที่ 3 (Cowork 24 ต.ค. 2569 ~22:25)
- **Kelvin สั่ง "ชุด 3 ส่งตรวจได้" (ในแชท Cowork) → ส่งตรวจแล้ว: Waiting for Review · Sticker ID 48587065** · หน้าชุด https://creator.line.me/my/dDa8kiSKpGk8ZHsc/sticker/48587065
- อัปโหลด `line-set-03.zip` (611,646 bytes) รับครบ 10 ภาพ ลำดับข้อความถูก · ชื่อ "ไดโนแทร็ก ลูกไดโนตัวจิ๋ว 3" / "DinoTrak Baby Dinos 3" · 31THB+ · ทุกประเทศ · AI was used · Start sales manually · ไม่ใส่แท็ก · Kelvin ติ๊ก I Agree เอง
- **สถานะทั้ง 3 ชุด (22:25):** 48581540 · 48586694 · 48587065 = Waiting for Review ทั้งหมด · ไม่ขายจนกว่าจะกด Release (ต้องให้ Kelvin สั่ง)

### คำสั่ง Cowork `#dino-line-stickers-3` (คัดลอกให้ Cowork ทั้งก้อน)
```
งาน: ส่งสติกเกอร์ LINE ชุดที่ 3 ของ DinoTrak (8 ตัว) เข้า LINE Creators Market — เปิดใน Chrome (Claude in Chrome)
กติกา: ห้ามพิมพ์รหัสผ่าน/2FA/ข้อมูลบัญชีธนาคารแทน Kelvin (หน้าล็อกอินหรือหน้าข้อมูลรับเงิน = หยุดให้ Kelvin ทำเอง) · ห้ามกด "ขอตรวจ/Request review" และ "เปิดขาย/Release" จนกว่า Kelvin สั่งในแชทว่าชุดที่ 3 ส่งตรวจได้ · ดาวน์โหลดไฟล์จาก github.com/wanchalerml/rrevx เท่านั้น · เมนูไม่ตรงอย่าเดา ถ่ายภาพหน้าจอแล้วถาม · ถ่ายภาพหน้าจอทุกขั้น

1. เปิด https://github.com/wanchalerml/rrevx/blob/main/docs/dino/stickers/line-set-03.zip → ปุ่มดาวน์โหลด (Download raw file) → เก็บไฟล์ line-set-03.zip ไว้ในโฟลเดอร์ Downloads (โฟลเดอร์ที่เครื่องมืออัปโหลดเข้าถึงได้)
2. เปิด https://creator.line.me/ → เข้าสู่ระบบ (ให้ Kelvin ล็อกอินเองถ้ายังไม่ได้ล็อกอิน) → My Page → New Submission → Stickers (สติกเกอร์ภาพนิ่ง)
3. กรอกข้อมูลชุด:
   - ชื่อชุด ไทย: ไดโนแทร็ก ลูกไดโนตัวจิ๋ว 3 · อังกฤษ: DinoTrak Baby Dinos 3
   - คำอธิบาย ไทย: ลูกไดโนเสาร์ไทยตัวจิ๋วจากเกม DinoTrak ชุด 3 ยินดีด้วย บ๊ายบาย งอนแล้วนะ กินข้าวยัง
     อังกฤษ: Tiny Thai baby dinosaurs from DinoTrak, set 3: congrats, bye-bye, I'm sulking, eaten yet?
   - Creator name: HASHBX GLOBAL COMPANY LIMITED · Copyright: © 2026 HASHBX GLOBAL COMPANY LIMITED
   - ราคา: 31THB+ (เท่าชุดที่ 1) · พื้นที่ขาย: ทุกประเทศ (All areas) · Use of AI: AI was used · Sales settings: Start sales manually
   - Save
4. แท็บ Sticker Images → จำนวน 8 → Upload ZIP → line-set-03.zip → ตรวจว่ามีภาพหลัก 1 แท็บ 1 สติกเกอร์ 8 เรียงตามข้อความ ยินดีด้วย! / บ๊ายบาย / ไม่เป็นไรนะ / งง? / กินข้าวยัง? / งอนแล้วนะ / เหนื่อยจัง / เยี่ยมเลย! → ถ่ายภาพหน้าจอ
5. แท็บ Tag Settings: ข้ามได้ (LINE ใส่แท็กให้หลังอนุมัติ)
6. หยุดก่อนกด "Request" / "ขอตรวจ" → รายงานกลับในแชทด้วย #dino-line-stickers-3 พร้อมภาพหน้าจอทุกขั้น
```
