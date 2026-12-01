# ส่งต่องาน: DinoTrak (ชื่อเดิม Dinosaur Play) — เกมเดินสำรวจโลกจริง ขุดฟอสซิล ปลุกชีพไดโนเสาร์

เริ่ม 23 ต.ค. 2569 · แผนงาน (ภาพรวม + เส้นเวลา) = https://claude.ai/artifact/J1p5xsK2QLSuqxcD5XNSpc · เอกสารเต็ม = `docs/dino/` (GDD, ROADMAP, RISKS, QUESTIONS)

## 2j) 🤖 MCP-4 DinoTrak ให้ Claude อ่านได้ (KOOL 2 ธ.ค. 2569 `#mcp-all-dino` · rrevx `docs/cowork/mcp-all-platforms.md`) — DT-205 · migration 0035 · Worker p32 + Worker ใหม่ `dinotrak-mcp`
- **โครง:** `worker/mcp/` = Worker `dinotrak-mcp` (`mcp.dinotrak.com`, ไฟล์เดียว ~26 KiB, gzip 7 KiB, ไม่มี secret) → service binding `API` → game API `/v1/mcp/*` (`worker/src/mcp.ts`) ตัดสินทุกอย่าง · หน้ายินยอม + "การเชื่อมต่อ AI" + คู่มือ = `web/connect.html` (+ `connect.js`, ใช้ session เกมใน localStorage `dt_session`)
- **สวิตช์:** `config.mcp_enabled` = `'0'` หลัง migrate (ปิด: /mcp, /register, /authorize ตอบ 503) · เปิด: `POST /v1/admin/mcp {"enabled":true}` (Kelvin ล็อกอิน ADMIN_IDS) หรือ `npx wrangler d1 execute rrevx-dino --remote --command "update config set value='1' where key='mcp_enabled'"` · ค่าแคช 30 วิ/isolate
- **Deploy (ยังไม่ได้ทำ — รอ "deploy ได้"):** Run workflow `api.yml` ด้วย `deploy = true` + `deploy_mcp = true` (`only = MCP-4` ได้) → migrate 0035 → deploy game API (p32) → deploy `dinotrak-mcp` + custom domain `mcp.dinotrak.com` (wrangler สร้าง DNS เองถ้า token มีสิทธิ์ Workers Routes/DNS ของโซน dinotrak.com; ไม่มีสิทธิ์ = ขั้นนั้นล้ม → Kelvin/Cowork: Cloudflare › Workers › dinotrak-mcp › Settings › Domains › Add `mcp.dinotrak.com`) · หน้า `connect.html` ขึ้นเองกับ Pages เมื่อ merge เข้า main
- **ทดสอบจาก Claude.ai (KOOL):** เปิดสวิตช์ → Claude › Settings › Connectors › Add custom connector `https://mcp.dinotrak.com/mcp` → ลอง 3 เครื่องมือสาธารณะ → Connect → หน้ายินยอม (บัญชี 20+) → `my_progress` → ยกเลิกที่ connect.html · ถ้า Claude.ai ไม่ขึ้นปุ่ม Connect เพราะ /mcp ตอบได้โดยไม่ล็อกอิน ให้ตั้ง var `REQUIRE_TOKEN = "1"` ใน `worker/mcp/wrangler.toml` (ทุกคำขอต้อง token แบบ Bisedd) แล้ว deploy ใหม่
- **ยังไม่ได้ทดสอบจริง:** ทั้งหมดผ่านแค่ wrangler dev + SDK client + Chromium ในเครื่อง · ยังไม่เคยเชื่อมจาก Claude.ai จริง · custom domain ยังไม่ได้สร้าง · รอ Kelvin: Q33 (อายุ) + ร่าง /privacy `docs/MCP-PRIVACY-DRAFT.md`
- **ห้าม:** เพิ่มเครื่องมือที่เขียน/ซื้อ/อ่านตำแหน่ง · log token/argument/คำตอบ (เทสต์ `MCP-4 no token…` จับ)

## 2i) 📱 #ux-all แถว 7 — dinotrak.com ใช้ได้ดีทุกอุปกรณ์ (KOOL 11 พ.ย.) — DT-204 · หน้าเว็บอย่างเดียว · รายงาน `#ux-dino-ready`
- สเปก = repo rrevx `docs/cowork/ux-all-platforms.md` (เกณฑ์กลาง 1–9) · ตรวจซ้ำ: `cd worker && UX_AUDIT=1 ONLY='UX audit' npm test` (UX_TAG=before/after · ผล `/tmp/dino_ui/ux-audit-<tag>.json` + ภาพ 384/1280)
- ก่อนแก้ (จอสัมผัส 360): แผนที่ ส่วนกดได้ < 44 px 48/60 · 15 ชิ้นล้นขอบขวา · ช่องกรอก < 16 px 1–2 · ตัว < 12 px 19 จุด · ร้าน 11/12 · เพื่อน 13/14 · ตัวละคร 61/62
- หลังแก้: ทุกหน้าที่ตรวจ 0 / 0 / 0 / 0 ที่ 360, 384, 768 (จอสัมผัส) · 1280 (เมาส์) ไม่บังคับ 44 px ตามเกณฑ์ ข้อ 2 · ไม่มีหน้าไหนเลื่อนแนวนอนทั้งก่อนและหลัง
- ข้อ 5 (ปุ่มหลัก sticky): เกมไม่มีฟอร์มยาว · ข้อ 6: หน้าต่างเต็มจอ หัวติดบนพร้อม ✕ เลื่อนได้ · ข้อ 7: เนื้อหาในหน้าต่างกว้างสุด ~760 px กลางจอ แผนที่เต็มจอ
- **#ux-dino-2 (KOOL 11 พ.ย. เก็บตก):** เครดิตแผนที่ 10 → 12 px (`look.css`) · partner.html (ไม่โหลด look.css) `#pt-lang` 13.3 → 16 px + จอสัมผัส ลิงก์ท้ายหน้า/ตัวเลือกภาษา ≥ 44 px (style ในหน้า) · ตรวจด้วย ux-audit แบบ Node (สคริปต์ Python ของ rrevx ใช้ไม่ได้ในแชท: ไม่มี playwright ของ Python) partner 360/768: เล็ก 3/4 → 0/4 · ช่อง < 16 1 → 0
- **ยังไม่ได้ตรวจ:** ฉากฝึกไดโน (มินิเกม 9 แบบ) · ขุดฟอสซิล · รอยแยกใหญ่ · AR · อารีน่า · หน้า /partner · /stats · /learn/how-to-play · บนมือถือจริง

## 2h) 🧾 ประวัติการซื้อในร้าน (Kelvin 7 พ.ย. "ทำปุ่มประวัติการซื้อด้วย") — DT-202 · Worker p30 + migration 0034
- **DT-203 (Kelvin "ขึ้นหน้าละ 10 รายการ มีเลขเลือกหน้าได้"):** `?page=N` 10 ต่อหน้า + ‹ 1 … 4 [5] 6 … 12 › · Worker p31 **ขึ้นจริง 11 พ.ย. (Kelvin "deploy ได้": หน้าเว็บมากับ push #ux-all `2bcd836` · Worker p31 deploy แบบเร็วจาก main)**
- ร้าน → "🧾 ประวัติการซื้อ" (ใต้แพ็กเติมอำพัน) · `GET /v1/shop/history` · เลขใบจาก Bisedd เก็บใน `purchases.receipt_no`
- ตอนนี้ RREVX ใน Bisedd ตั้ง "ออกเลขภายหลัง" (TAXDOC-2) → รายการจ่ายแล้วจะขึ้น "ใบกำกับกำลังออก" จนกว่าจะกดออกเลขในเมนู เอกสารรอออกเลข ของ Bisedd แล้วเปิดประวัติใหม่ เลขจะขึ้นเอง
- เทสต์ DT-202 (เซิร์ฟเวอร์) + DT-50/54/193 UI (ปุ่ม) · ยังไม่ได้ดูบนมือถือจริง
- **ขึ้นจริง 7 พ.ย. (Kelvin "deploy ได้"):** Worker p30 + migration 0034 (deploy แบบเร็วจาก branch `dt-202-history`) แล้ว push หน้าเว็บเข้า main

## 2g) 🎮 แนะนำเกมอื่นของ AaiixZ ในหน้าต่างของเกม (Kelvin 7 พ.ย. "หน้านี้และหน้าอื่นๆแนะนำเกมส์อื่นๆใน aaiixz ด้วย") — DT-201 · หน้าเว็บอย่างเดียว
- `web/aaiixz.js` + `<div class="dt-axp" data-aaiixz data-noapp>` ท้าย 6 หน้าต่าง (เพื่อน ร้าน สวนไดโน กระเป๋า ภารกิจ ชมรม) · การ์ดสลับ 3 เกม → aaiixz.com แท็บใหม่ `?from=promo-dino`
- **เพิ่ม/เปลี่ยนเกมของค่าย = แก้ `GAMES` ใน `web/aaiixz.js` (repo นี้) และ `aaiixz-site/promo.js` (repo rrevx)** · ไอคอนใช้ของ aaiixz.com/img
- เทสต์ `DT-201 UI` (aaiixz.com ถูกแทนด้วยภาพเปล่าในเทสต์) · ยังไม่ได้ดูบนมือถือจริง

## 2f) 🧾 ชื่อรายการบนใบเสร็จ/หน้า QR ตัดวงเล็บ (Kelvin 7 พ.ย. 18:44 ผ่านแชทเลขา "อำพัน 60 ก้อน · DinoTrak (ใช้ในเกมเท่านั้น · ไม่มีการสุ่ม) #เอาข้อความในวงเล็บออก") — DT-200 · Worker
- `worker/src/shop.ts` บรรทัด line_items ของ Bisedd (`method === 'promptpay'`): `${name} (ใช้ในเกมเท่านั้น · ไม่มีการสุ่ม)` → `${name}` = **"อำพัน 60 ก้อน · DinoTrak"** (ชื่อนี้ขึ้นบนหน้า /pay และใบกำกับภาษีอย่างย่อของ RREVX/HASHBX ที่ Bisedd ออก)
- ถ้าช่องทาง Stripe (บัตร) มีวงเล็บแบบเดียวกันในชื่อ/คำอธิบายสินค้า → ตัดเหมือนกัน · ข้อความเดียวกันในหน้าร้านในเกม (ก่อนกดซื้อ) **คงไว้** — Kelvin ให้ย้ายข้อความ "ใช้ในเกมเท่านั้น/ไม่มีการสุ่ม/แลกคืนเป็นเงินไม่ได้" ไปอยู่หน้าซื้อก่อนจ่ายและข้อกำหนดการใช้งาน ไม่ใช่บนใบเสร็จ
- ลบคีย์คำแปลที่ไม่ใช้แล้ว `"{0} (ใช้ในเกมเท่านั้น · ไม่มีการสุ่ม)"` ใน `web/lang-en.js` / `web/lang-lo.js` ถ้าไม่มีที่อื่นใช้ · ใบที่ออกไปแล้วไม่ต้องออกใหม่
- ✅ ทำแล้ว (แชท dino): Bisedd = `name` · Stripe ตัด `product_data[description]` ด้วย (ข้อความเดียวกันขึ้นบนใบเสร็จบัตร) · ลบคีย์ `{0} (ใช้ในเกมเท่านั้น · ไม่มีการสุ่ม)` + `ใช้ในเกม DinoTrak เท่านั้น · ไม่มีการสุ่ม · แลกคืนเป็นเงินไม่ได้` · เทสต์ DT-193 ตรวจชื่อตรงตัว + บัตรไม่มีคำอธิบาย · Worker p28 (ขึ้นจริง 18:54) · **p29:** ลิงก์ที่ยังเปิดแต่ชื่อเก่า (มีวงเล็บ) ไม่ถูกใช้ซ้ำ (DT-199 เทียบ `line_items.data[0].description`) — มีลิงก์ ฿35 ชื่อเก่าค้างจาก 18:49
- `npm test` (ข้อที่ตรวจ line_items) → deploy Worker (`api.yml` deploy = true) → `/v1/health` version ใหม่ → กดซื้อทดสอบ 1 ครั้งดูหน้า /pay ว่าเห็น "อำพัน 60 ก้อน · DinoTrak" → รายงาน `#dino-item-name`

## 2e) 🔁 กดซื้อซ้ำ = ลิงก์พร้อมเพย์เดิม + ข้อความร้านที่ถูกต้อง (Kelvin 7 พ.ย. 17:55 "แก้ไข") — DT-199 · Worker p27 **ขึ้นจริง 7 พ.ย. 18:23 (deploy แบบเร็ว 2.5 นาที)**
- **deploy แบบเร็ว** (Kelvin "นานไป มีไวกว่านี้มั้ย"): Run workflow `api.yml` ใส่ `deploy = true` + `only = <regex ชื่อเทสต์>` เช่น `DT-193|DT-199|DT-50` → รันเฉพาะเทสต์ที่ตรง (~2.5 นาที แทน ~30) · ตามด้วยรอบเทสต์เต็ม (`deploy = false`, ไม่ใส่ only)
- สาเหตุ: 7 พ.ย. 16:27–17:55 (เวลาไทย) Kelvin สร้างลิงก์ ฿35 12 รายการ จ่ายจริง 5 รายการ (ทุกใบได้ใบกำกับ + webhook `handled: paid` ครบ) · ลิงก์ที่ไม่จ่ายค้าง 6 ใน 1 ชม. → Worker กันที่ 6 (`too_many_pending` 429) → หน้าเว็บไม่รู้จักรหัสนี้ เลยแสดง "เชื่อมต่อรอยแยกไม่ได้ ลองใหม่อีกครั้ง"
- Kelvin ยืนยัน 7 พ.ย.: ซื้อ 5 ครั้งเป็นการทดสอบตั้งใจ **ไม่ต้องคืนเงิน**
- แก้: Worker ใช้ลิงก์เดิมของแพ็กเดียวกันที่ยังเปิด (ถาม Bisedd ก่อน) · จ่ายแล้วแต่ webhook ยังไม่มา = เติมทันที · หน้าเว็บมีข้อความของร้านเอง · เทสต์ DT-199 + DT-193 (ปรับ 2 จุดให้ใช้แพ็กอื่น)

## 2d) 🛒 ปุ่มซื้ออำพันล็อกค้างหลังกลับจากหน้า QR (Kelvin 6 พ.ย. 22:46 "กดซื้อไม่ได้") — DT-196 · หน้าเว็บอย่างเดียว
- สาเหตุ: กดซื้อ ฿35 แล้ว Worker สร้าง checkout ใน Bisedd ได้จริง (payment_request `19ee0b0f…` pay_link + QR ลูก `d1085fe6…` 15:45 UTC สถานะ pending) → Kelvin กดย้อนกลับจากหน้า QR → เบราว์เซอร์คืนหน้าเกมจาก bfcache ที่ `sh.busy` ยังเป็น true ปุ่มเลยเทาหมด
- ขึ้นจริง: หน้าเว็บ `dino.js?v=9895dbe5` (6 พ.ย. ~22:52) · Worker run 81 (d16584b: DT-43 รายงานจุดอันตรายซ่อนรอยแยกคร่อมขอบช่อง + บอทซ้อม 70%) สำเร็จ 23:16 ยัง p26 · Kelvin ยังไม่ได้จ่ายจริง (QR ฿35 รอบแรก pending ไม่จ่าย)
- DT-197 (Kelvin 23:23 "นานมากกว่าจะขึ้นหน้าชำระเงิน"): ปุ่ม "⏳ กำลังเปิด…" + กล่องรอใต้แพ็ก + preconnect · เวลาที่วัดได้: pay-api สร้าง session 1.7 วิ (15:45) / 3.8 วิ (16:23, cold start) · ครั้งที่ 2 Kelvin ไปถึงหน้า Bisedd แล้ว (session `03d9e61e…` 16:23:25, กด "ชำระทันที" ได้ QR `9a982f00…` 16:24:46, ยังไม่จ่าย)
- หน้า Bisedd แบบ pay_link ต้องกด "ชำระทันที" อีกครั้งก่อนเห็น QR (ออกแบบของ Bisedd PP-QR2 FR-341) — ถ้าอยากให้ QR ขึ้นทันที ต้องให้แชท Bisedd เพิ่มตัวเลือกใน pay-api (ไม่ได้แก้จากแชทนี้)
- ✅ **ซื้อจริงด้วยพร้อมเพย์สำเร็จครั้งแรก (Kelvin 6 พ.ย. 23:25):** อำพัน 60 ก้อน ฿35 · Bisedd session `03d9e61e…` paid 16:25:17 UTC (ธนาคารจับยอด bank_txn 30) · ใบกำกับภาษีอย่างย่อ **ABB2611-00004** (RREVX/HASHBX, PDF แล้ว) · webhook `payment.succeeded` ถึง dino-api 16:26:03 ตอบ `handled: paid` · endpoint listing-pay ของ rrevx ได้ event เดียวกันแล้วทิ้งถูกต้อง (`not_listing_tokens`) · หลังจากนั้นมี session ใหม่ `eb8f2066…` 16:25:39 ค้าง pending (หมดอายุเอง)
- DT-198 ลูกศรเกมปัดแบบน่ารัก + เอฟเฟกต์ (Kelvin 23:27) — หน้าเว็บอย่างเดียว
- แก้: `backFromPay()` ใน `web/dino.js` (pageshow persisted / visibilitychange) ปลดล็อก + ข้อความให้กดใหม่ + refreshShop · เทสต์ `DT-196 UI` · การไปหน้าจ่ายใช้ `__dtGo` (เทสต์เท่านั้น) · Stripe/Bisedd ไม่เปลี่ยน

## 2c) 🎮 เกมฝึกไดโนใหม่ 6 แบบ ตัดเกมกดค้างออก (Kelvin 6 พ.ย. ภาพหน้าจอ "เปลี่ยนเกมส์นี้ออก หาเกมส์อื่นใส่แทน และเพิ่มเกมส์มาใหม่อีก 5 รูปแบบ ที่เล่นง่าย สนุกและเพลินๆ อยากเล่นซ้ำ") — DT-195 · Worker p26 **ขึ้นจริง 6 พ.ย. 22:42 (run 80)**
- เกมทั้งหมด 9: heart · target · swipe · **feed** 🍖 (แทน hold) · **drum** 🥁 · **stars** ⭐ · **bubble** 🫧 · **color** 🎨 · **pet** 🤚 · `worker/src/calm.ts` `GAMES` · หน้าเกม `web/dino.js` `CGAME` + `PADS`/`PADN` (เกมปุ่มเลือก `#dt-pads`, `picked()`, `st.pick` จาก `hnum(attempt#beat)`) · CSS `web/look.css` หัวข้อ DT-195
- แก้ระหว่างทำ: จังหวะติดกันซ้อนกัน (ห่าง ≥ 0.35 วิ แต่สัญญาณเริ่มก่อน 0.7 วิ) → ไฟกลองของแต่ละจังหวะเป็นชิ้นของตัวเอง (`.dt-glow`) · จับคู่สีใช้สีของวงแหวนเอง (ไม่เปลี่ยนสีวงกลาง) · เทสต์ DT-174 UI เล่นครบ 9 เกมใน 5 รอบ (รอบละรอยแยกใหม่ เพราะรอยแยกในเทสต์อยู่ 1 นาที) + กดผิดปุ่ม · หน้าวิธีเล่น (`web/learn/how-to-play/`) เอาภาพ/ข้อความกดค้างออก ใส่ข้อความเกมใหม่ (ยังไม่มีภาพตัวอย่างของเกมใหม่)
- แก้เพิ่ม (6 พ.ย., เทสต์ CI ล้มสลับไปมา): **DT-43 รายงานอันตราย** รอยแยกที่อยู่เลยขอบเซลล์ของตัวเองไม่หายจากผู้รายงาน → ซ่อนด้วยเซลล์ของตำแหน่งที่มันยืนด้วย (`player.ts` rifts filter) · **ดูตัวอย่างรอยแยกยักษ์ (DEV)** บอทตีโดน 70 % ทุกครั้งพอดี (เดิมสุ่มทีละจังหวะ ด่านสั้นบางทีไม่ผ่าน)
- หน้าเกมรุ่นเก่าที่ยังเปิดค้าง ได้ชื่อเกมใหม่จากเซิร์ฟเวอร์ = สุ่มเกมเดิมที่มันรู้จักแทน (ไม่พัง) · ยังไม่ได้ลองบนมือถือจริง

## 2b) 🦖×10 ไดโนเสาร์ปรากฏมากขึ้น 10 เท่า ทุกเลเวล (Kelvin 6 พ.ย. "เพิ่มการปรากฏไดโนเสาร์มากขึ้น 10 เท่า สำหรับทุก level") — DT-194 · Worker p25 **ขึ้นจริง 6 พ.ย. 17:45 (run 78)**
- `worker/src/rifts.ts` `cfg().chance` ค่าเริ่มต้น 0.08 → 0.8 (ไม่มี RIFT_CHANCE ใน wrangler.toml · เทสต์ตั้ง 0.5 เอง ไม่เปลี่ยน) · กลางวันในรัศมี ~650 ม. ~73 ตัว (เดิม ~7) · กลางคืน ×0.3 · ห้าง/ตลาด ×3 = ทุกเซลล์ · เลเวล 1–15 ยังได้ตัวเพิ่มของตัวเองในรัศมี 100 ม. (DT-184, เซลล์ใกล้ ๆ ได้ทุกเซลล์) · หน้าเว็บวาด 3 มิติ ≤ 8 ตัว ป้าย ≤ 12 (ไม่หนักขึ้น)
- ยังไม่ได้ลองบนมือถือจริง · ถ้าแน่นเกินไป ลดได้ด้วย `RIFT_CHANCE` (wrangler.toml [vars]) โดยไม่ต้องแก้โค้ด

## 2a) 📱 พร้อมเพย์ QR เข้าบัญชีบริษัท ผ่าน Bisedd + 💳 บัตรผ่าน Stripe (Kelvin 5 พ.ย. "รับบัตรผ่าน stripe รับ qr payment ผ่าน promptpay บริษัท ออกบิลผ่าน bisedd.com") — DT-193 · Worker p24 **ขึ้นจริง 5 พ.ย. 19:42 (run 75 · หน้าเว็บ e223cc7) · ปุ่มพร้อมเพย์ขึ้นเมื่อใส่คีย์ #dino-promptpay**
- Kelvin เลือก (5 พ.ย.): พร้อมเพย์เข้าบัญชีธนาคารบริษัทตรง · ใช้ระบบ checkout ของ bisedd.com เช็กยอดและออกใบเสร็จ · พร้อมเพย์ = เลขผู้เสียภาษีบริษัท (แฮชบีเอ็กซ์ 0205553018658) · บัตร = Stripe บัญชี RRevX เดิม
- ทำแบบเดียวกับ Token ตลาดรถของ rrevx (`supabase/functions/listing-pay` ใน repo rrevx · คู่มือ https://api.bisedd.com/docs.md) · ผู้ขาย = องค์กร Bisedd **RREVX** (บจก. แฮชบีเอ็กซ์ โกลบอล, จด VAT, ใบกำกับภาษีอย่างย่อ) · Pay API ขององค์กรนี้เปิดแล้ว (แชทตลาดรถ 5 พ.ย.)
- Worker: `worker/src/shop.ts` `checkout` (method promptpay → Bisedd session, ≤6 ค้างต่อชม.) · `verify` ถาม Bisedd ตาม `purchases.provider` · `biseddWebhook` (`/v1/bisedd/webhook`: payment.succeeded / payment.expired / credit_note.issued; ขายอื่นขององค์กรเดียวกัน เช่น Token ตลาดรถ = ข้าม) · `GET /v1/shop` ส่ง `methods {card, promptpay}` · migration **0033** · secrets `BISEDD_PAY_KEY` + `BISEDD_WEBHOOK_SECRET` จาก GitHub secrets `DINO_BISEDD_PAY_KEY` / `DINO_BISEDD_WEBHOOK_SECRET` (api.yml) · `BISEDD_TEST_CREDIT=1` = คีย์ทดสอบก็ได้อำพัน (ใช้ตอนทดสอบเท่านั้น)
- หน้าเว็บ: ปุ่มเลือก 📱 พร้อมเพย์ QR (ค่าเริ่มต้น) / 💳 บัตร เหนือแพ็กอำพัน (แสดงเมื่อเปิดทั้งสองทาง) · ข้อความใต้แพ็กบอกว่าพร้อมเพย์เข้าบัญชีแฮชบีเอ็กซ์ ใบเสร็จออกโดย Bisedd
- เทสต์: DT-193 (API: เปิด session, webhook ลายเซ็นผิด 400, ซ้ำได้ครั้งเดียว, verify, ยอดไม่ตรงไม่ให้, หมดเวลา, ใบลดหนี้ดึงคืน, ขายอื่นข้าม, วงเงินเด็ก) + DT-50/54/193 UI (จ่ายพร้อมเพย์บน Bisedd ปลอม + บัตรบน Stripe ปลอม) · ยังไม่ได้ทดสอบกับ Bisedd จริง/เงินจริง
- **ยังไม่มี (ต้องให้แชท Bisedd ทำ): ใบเสร็จของยอดบัตร Stripe** — Bisedd ออกใบอัตโนมัติเฉพาะบัญชี Stripe ที่เชื่อมแบบลูกค้า แต่บัญชี RRevX เป็นบัญชีแม่ของ Bisedd (Kelvin เลือกใช้บัญชีเดิม 5 พ.ย.) → ต้องเพิ่มช่องทางใน Bisedd ให้ออกใบจากยอดขายในบัญชีแม่ (แบบที่ billing-webhook ออกใบค่าแพ็ก Token ของ Bisedd เอง) · ระหว่างนี้ใบเสร็จบัตร = อีเมลใบเสร็จของ Stripe
- **6 พ.ย. 22:42: คีย์ Bisedd เข้า Worker แล้ว (run 80 หลัง #dino-secrets 21:30) → ปุ่ม 📱 พร้อมเพย์เปิดสำหรับบัญชี Kelvin (shop_open = admin) · Stripe ยังไม่มีคีย์ (#dino-stripe ยังไม่ทำ) → บัตรยังปิด · รอ Kelvin ลองซื้อ 60 อำพัน ฿35**
- **6 พ.ย.: Kelvin แจ้งว่า #dino-promptpay เสร็จ แต่ deploy run 77 + 78 อ่าน GitHub secrets `DINO_BISEDD_PAY_KEY` / `DINO_BISEDD_WEBHOOK_SECRET` ไม่เจอ ("not set") และ `DINO_STRIPE_*` ก็ไม่มี (ยังไม่เคยทำ #dino-stripe) → ร้านยังจ่ายเงินไม่ได้ทั้งสองทาง · ให้ Kelvin ตรวจว่าใส่เป็น Repository secrets ของ repo dinotrak (ไม่ใช่ Environment secrets / repo rrevx) แล้วบอกแชทให้ deploy ใหม่**
- **รอ Kelvin `#dino-promptpay`** (คำสั่ง Cowork ด้านล่าง) · ขั้นตั้งพร้อมเพย์ + ตัวเช็กเงินเข้าขององค์กร RREVX ใช้ร่วมกับ `#bisedd-hashbx` ของแชทตลาดรถ (ทำครั้งเดียวพอ)
  ```
  งาน: เปิดรับพร้อมเพย์ QR ในร้านเกม DinoTrak ผ่าน Bisedd (รายงานกลับด้วย #dino-promptpay)
  กติกา: ใช้ Claude in Chrome · ห้ามพิมพ์รหัสผ่าน/2FA แทน Kelvin · คีย์ sk_test_/sk_live_ และ whsec_ แสดงครั้งเดียว — ให้ Kelvin คัดลอก/วางเอง ห้ามพิมพ์ลงแชท ห้ามจดลงไฟล์ · ห้ามจ่ายเงินแทน Kelvin · เมนูไม่ตรงอย่าเดา ให้ถาม
  1) Chrome เปิด https://app.bisedd.com → เลือกองค์กร "RREVX" (บริษัท แฮชบีเอ็กซ์ โกลบอล จำกัด)
  2) ตั้งค่า › PromptPay: ถ้ายังไม่ได้ทำใน #bisedd-hashbx → Kelvin กรอกพร้อมเพย์ของบริษัท (เลขผู้เสียภาษีบริษัท) + ติดตั้งตัวเช็กเงินเข้าตามขั้นในหน้า (ถ้าทำแล้ว ข้ามข้อนี้ ถ่ายภาพหน้าให้เห็นว่าตั้งแล้ว)
  3) ตั้งค่า › API → สร้างคีย์ "ใช้จริง" (sk_live_) ชื่อ "dinotrak-shop" → Kelvin คัดลอกเก็บชั่วคราว
  4) ตั้งค่า › API › Webhook → เพิ่ม endpoint โหมดใช้จริง: https://dino-api.rrevx.com/v1/bisedd/webhook · event: payment.succeeded, payment.expired, credit_note.issued · คำอธิบาย "DinoTrak ร้านอำพัน" → Kelvin คัดลอก signing secret (whsec_…)
  5) เปิด https://github.com/wanchalerml/dinotrak/settings/secrets/actions → New repository secret: DINO_BISEDD_PAY_KEY = คีย์ข้อ 3 · DINO_BISEDD_WEBHOOK_SECRET = secret ข้อ 4 (Kelvin วางเอง)
  6) GitHub › Actions › "DinoTrak API" › Run workflow (deploy = true) → รอเขียว ~35 นาที (หรือบอกแชท dino ให้ run)
  7) Bisedd › Webhook endpoint ใหม่ → "ส่ง event ทดสอบ" → ประวัติต้องได้ 200 (ถ่ายภาพ)
  8) https://dinotrak.com → ล็อกอินบัญชี Kelvin → 🔶 ร้าน → 📱 พร้อมเพย์ QR → อำพัน 60 ก้อน (฿35) → หน้า Bisedd ต้องขึ้นชื่อผู้รับเป็นแฮชบีเอ็กซ์ → "ชำระทันที" → Kelvin สแกนจ่ายเอง
  9) รอกลับ dinotrak.com (หรือรีเฟรช 2–3 นาที) → อำพันต้องเพิ่ม 60 · Bisedd องค์กร RREVX › ขาย ต้องมีใบกำกับภาษีอย่างย่อใบใหม่ (ถ่ายภาพ)
  10) รายงาน "#dino-promptpay" + ภาพทั้งหมด + เวลาที่โอน
  ```
- ร้านยังเปิดขายเฉพาะบัญชี Kelvin (`shop_open = admin`) จนผู้เล่นใน 7 วันครบ 1,000 (เดิม)

## 1z) ✕ ปุ่มปิดหายบน iPhone (Kelvin 2 พ.ย. ภาพหน้าจอหน้าคู่หู "แก้ปุ่มปิดหาย") — DT-192 **ขึ้นจริง 2 พ.ย. (หน้าเว็บ 16fcbaf)**
- สาเหตุ: หน้าต่างเต็มจอ (`.dt-dialog`) แถบหัวใช้ `margin-top` ติดลบ + `position: sticky; top` ติดลบ — Chromium ชดเชย margin ให้ แต่ WebKit (iPhone) ไม่ → เลื่อนลงแล้วแถบหัวและปุ่ม ✕ ไปอยู่ใต้ขอบจอบน · เนื้อหายังเลื่อนซ้ายขวาได้ (ตัวหนังสือหลุดขอบซ้าย)
- แก้ `web/look.css`: `.dt-dialog:has(> .dt-rifthead) { padding-top: 0 }` + แถบหัว `top: 0` margin ไม่ติดลบ + `overflow-x: hidden` · มีผลทุกหน้าต่าง · วัดใน Chromium จำลองขอบจอ iPhone (safe-area 47 px): ✕ อยู่ในจอหลังเลื่อน · เทสต์ UI 52 ข้อผ่าน · ยังไม่ได้ลองบน iPhone จริง

## 1y) 📱 iPhone: ไอคอนหน้าจอโฮมที่เพิ่มจาก Chrome เปิดใน Chrome (Kelvin 2 พ.ย. "Iphone เปิดด้วย chrome ติดตั้งหน้าจอ home แล้วให้เรียก ใช้chrome") — DT-191 **ขึ้นจริง 2 พ.ย. (หน้าเว็บ f7955c9)**
- ข้อจำกัด iOS: ไอคอนบนหน้าจอโฮมเปิดเป็นหน้าต่างเต็มจอของ WebKit เสมอ (ไม่ว่าจะเพิ่มจาก Safari หรือ Chrome) — เว็บสั่งให้ไอคอนเปิด Chrome ตรง ๆ ไม่ได้
- ทางที่ทำ: `web/index.html` (สคริปต์ต่อจาก `<link rel="manifest">`) · Chrome iOS เปลี่ยน manifest เป็น `web/dino-chrome.webmanifest` (start_url `/?source=pwa&via=chrome`) → เปิดจากไอคอนนั้น = `googlechromes://dinotrak.com/…&source=pwa-chrome` (iOS อาจถามก่อนว่า "เปิดใน Chrome?") · ครั้งเดียวต่อการเปิด (sessionStorage `dt_to_chrome`) · ไม่มี Chrome หรือกดยกเลิก = เล่นในหน้าต่างเดิม · `web/pwa.js` คำแนะนำติดตั้งใน Chrome iOS
- **ผู้ที่เพิ่มไอคอนจาก Chrome ไว้ก่อนแล้ว ต้องลบไอคอนเดิมแล้วเพิ่มใหม่** (ไอคอนเก่าจำ start_url เดิม `/?source=pwa`) · test DT-191 UI · ยังไม่ได้ลองบน iPhone จริง (ไม่แน่ใจ 100% ว่า Chrome iOS ใช้ start_url จาก manifest ตอนเพิ่มลงหน้าจอโฮม — ถ้าไม่ใช้ ต้องหาทางอื่น)

## 1x) ⬆ ลูกศรเกมปัดขนาดเท่ากัน (Kelvin 2 พ.ย. 01:38 ภาพหน้าจอ "แก้ให้ลูกศรในเกมส์ขนาดใหญ่เท่ากัน") — DT-190 **ขึ้นจริง 2 พ.ย. (หน้าเว็บ 584dc78)**
- สาเหตุ: ลูกศร ⬆➡⬇⬅ เป็นตัวอักษร/อีโมจิ Android วาดแต่ละทิศคนละแบบ ขนาดไม่เท่ากัน
- แก้: `ARROW_SVG` (ลูกศรขาวขอบเข้ม) ใน `web/dino.js` + `.dt-arrow > i` 92×92 หมุนตามทิศ `.d-right/.d-down/.d-left` ใน `web/look.css` · ข้อความ "ผิดทาง" ใช้ ↑→↓← · test DT-174 UI ตรวจความกว้างทุกลูกศรเท่ากัน · ยังไม่ได้ลองบนมือถือจริง

## 1w) 🌈 ไดโนสไตล์น่ารัก สีสด คมชัด (Kelvin 1 พ.ย. "ปรับสไตล์ไดโน ให้น่ารักๆ สีสันแนวโปเกม่อน มีความคมชัด รายละเอียดตัวการ์ตูน เป็น 3D" · "ผ่านแล้วขึ้นเว็บได้เลย") — DT-189 **ขึ้นจริง 1 พ.ย. (หน้าเว็บ 9bba29d)**
- `web/dino3d.js` (`POP = true`): `pop()` สีตัว/ลาย/ครีบสดอิ่ม ความสว่าง 0.40–0.66 (แทน `deep()` ของ DT-188) · `lift()` ด้านบนสว่างในสีเดิม · ด่างสีน้ำลดเหลือ 0.06 · เงา 2 ขั้น `Toon.grad('pop')` (คู่หู HQ `pop3`) · หัว ×1.38 · ตาดำเงาแบบคู่หู (ref-02) ทุกตัว ตาโตขึ้น · เส้นขอบ 1.8 px สี `shade(main, 0.66)` · ข้อต่อหางซ้อนกันมากขึ้น
- `web/art.js`: ไอคอน 2D ใช้สูตรสีเดียวกัน (`popHex`/`popc`, `DinoArt.color()` ด้วย) · `cfg()` ยังส่งสีต้นฉบับให้ dino3d แปลงเอง (ไม่แปลงซ้ำ)
- ภาพเทียบ 8 สายพันธุ์ (3D เชื่อง / 3D ดุ / ไอคอน) ส่งให้ Kelvin ในแชท · เทสต์ UI + 3D 65 ข้อ: ผ่าน 64 + DT-22/23/25 (เซิร์ฟเวอร์ จังหวะหัวใจ) ล้มตอนรันพร้อมกันเพราะเครื่องช้า รันเดี่ยวผ่าน · ยังไม่ได้ลองบนมือถือจริง

## 1v) 🎨 สีไดโน 3 มิติเข้มขึ้นตามไอคอน (Kelvin 1 พ.ย. "ปรับสีไดโนให้เข้มขึ้นตามไอคอน") — DT-188 **ขึ้นจริง 1 พ.ย. (หน้าเว็บ 5261ae6)**
- สาเหตุ: สีใน `art.js` เป็นพาสเทล (เช่น กินรีมิมัส #a6d8c6) ไอคอนมีเส้นขอบดำหนาเลยดูเข้ม แต่ใน 3 มิติ ด้านบนตัวไล่ขาว 38% + ไฟ + ขอบสว่าง → ซีดเกือบขาว (ฉากฝึกมองจากมุมสูง เห็นด้านบนมาก)
- แก้ `web/dino3d.js`: `deep()` กดสีตัว/ลาย/ครีบ (สีที่สว่างมากถูกกดมากกว่า) · ไล่ขาวด้านบน 0.38 → 0.2 · ท้องครีม ตา เขา คงเดิม · มีผลทั้งแผนที่ บันทึก ฉากฝึก
- เทียบภาพในฉากฝึกกับไอคอน (Chromium): กินรีมิมัส ทีเร็กซ์ ไทรเซราท็อปส์ สยามไทรันนัส เทอราโนดอน สีใกล้ไอคอน (สีส้มยังสดกว่าไอคอนเล็กน้อย) · เทสต์ 3 มิติ/ฉากฝึก 29 ข้อผ่าน · ยังไม่ได้ลองบนมือถือจริง

## 1u) 📐 ไดโนล้นจอในฉากฝึก (Kelvin 1 พ.ย. 20:56 ภาพหน้าจอมือถือจอยาว "ปรับไดโน ไม่ให้ล้นจอ") — DT-187 **ขึ้นจริง 1 พ.ย. 21:18 (หน้าเว็บ 9977b45)**
- สาเหตุ: กล้องฉากฝึก 3 มิติใช้มุมแนวตั้ง 40° ตายตัว → จอแคบ (สัดส่วน ~0.37) เห็นแนวนอนแค่ ~15° ตัวยาวล้นซ้ายขวา และตัวลอยไปอยู่ใต้แถบชื่อด้านบน
- แก้ (`web/train3d.js` `size()`): มุมแนวตั้งกว้างขึ้นตามสัดส่วนจอ (ความยาวตัว ≤ ~85% ความกว้าง; ไม่ถอยกล้องเพราะหิน/ต้นไม้ข้างหลังจะบัง) · จอนอน 50° · อนุภาคปรับขนาดตาม
- วัดจริงด้วย Chromium (จุดยอดทุกชิ้นของตัว ตลอดกล้องหมุน 20 วิ, kinnareemimus/tyrannosaurus/brachiosaurus): 367×1005/384×830/390×844/412×915 กว้างสุด 85–86% · ตัวอยู่ช่วง 25–55% จากบนจอ · 800×600 45%
- ยังไม่ได้ลองบนมือถือจริง

## 1t) 🐾 ตามรอยเท้าง่ายขึ้น (Kelvin 1 พ.ย. ภาพหน้าจอ "ตามรอยเท้าเล่นยังงัย ปรับให้เล่นง่ายขึ้น ไม่ต้องเดินเยอะ เพราะบางทีรอยเท้าข้ามออกไปอีกซอย หรืออยู่ในสถานที่เข้าไม่ได้") — DT-186 · Worker p23 **ขึ้นจริง 1 พ.ย. 20:07 (run 74, หน้าเว็บ b9cc2fa)**
- เดิม (DT-27): ตัวหายากโชว์แค่รอยเท้า 4 รอย (240/180/120/60 ม. จากตัว) ต้องเข้าใกล้ตัวจริง ≤ 120 ม. ถึงเห็น และ ≤ 40 ม. ถึงฝึกได้ → ตัวอยู่อีกซอย/ในที่เข้าไม่ได้ = จบ
- ใหม่: เข้าใกล้รอยเท้า**รอยไหนก็ได้** ≤ 60 ม. (`TRACK_TOUCH_M`) = เห็นตัว · ถ้ายังไกลเกินฝึก มัน**เดินออกมาหา** = จุดนัด 12 ม. จากผู้เล่นไปทางตัว (`fd:<id>` ใน Player DO เก็บจนรอยแยกปิด เฉพาะคนนั้น) → ตัวโชว์และฝึกได้ที่จุดนัด · ข้อความ "🐾 มันตามรอยเท้าออกมาหาคุณแล้ว ฝึกได้ตรงนี้เลย"
- การ์ดรอยเท้าบอก "รอยเท้าใกล้สุด X ม. · เดินอีก Y ม." · ถึงรอยแล้วหน้าเว็บขอรายการใหม่ทันที (ไม่ต้องรอ 20 วิ)
- เทสต์ DT-27/186 (เซิร์ฟเวอร์ + UI)

## 1s) 🐢 ฝึกไดโนกระตุก/หน่วง (Kelvin 1 พ.ย. มือถือจริง "แก้ไขเวลาฝึกสัตว์เครื่องกระตุกและหน่วง") — DT-185 **ขึ้นจริง 1 พ.ย. (หน้าเว็บ)**
- วัดด้วยเทสต์ชั่วคราว (CPU ช้าลง 4 เท่า + GPU จำลอง): ก่อนแก้ ~5 fps ค้าง > 50 ms 4 ครั้งใน 4 วิ (นานสุด 0.74 วิ) → หลังแก้ 1–2 ครั้ง (นานสุด 0.14–0.34 วิ)
- ต้นเหตุ + แก้: ① แผนที่ถูกวาดทั้งจอทุก 0.5 วิ ระหว่างมีหน้าต่างเปิด (world3d.js) → ไม่วาดเลย แค่ดูว่าปิดหรือยัง ② แผนที่ + ของประดับฮาโลวีน/ฟ้า ยังขยับอยู่หลังฉาก → `body.dt-training` ซ่อน + หยุด ③ ฉากเต็มจอวาดที่ 2–3x → ไม่เกิน 1.25x มือถือไม่ลบรอยหยัก + ตัวแบบเบา ④ shader ของเอฟเฟกต์คอมไพล์ตอนแตะโดนครั้งแรก (ค้างครึ่งวินาทีกลางเกม) → คอมไพล์ตอนสร้างฉาก ⑤ เบลอหลังแถบบอส + เอฟเฟกต์ 2 มิติซ้ำกับ 3 มิติ (ประกาย แฟลช สั่นทั้งจอ คอนเฟตตี) → เอาออกตอนอยู่ในฉาก 3 มิติ
- ยังต้องลองบนมือถือจริงอีกครั้ง

## 1r) 🐣 เลเวล 1–15: ไดโนเสาร์รอบตัว 100 ม. มากขึ้น 5 เท่า (Kelvin 1 พ.ย. "เพิ่มเป็น 5 เท่า รัศมี 100 เมตร ให้ถึงเลเวล 15") — DT-184 · Worker p22 **ขึ้นจริง 1 พ.ย. 19:13 (run 73)**
- ต่อจาก DT-176 (เดิม 3 เท่า 50 ม. เลเวล 1–10): `BEGIN_NEAR_BOOST` 5 · `BEGIN_NEAR_M` 100 (ค้นเซลล์ 2 วงรอบตัวเมื่อ > 60 ม.) · `BEGIN_NEAR_TO` = 15 ใน player.ts
- เฉพาะ "ไดโนเสาร์รอบตัว" ที่ถึงเลเวล 15 · ด่านง่ายลง/ลองได้เพิ่ม (DT-131/178) ยังเป็นเลเวล 1–10 เหมือนเดิม
- เทสต์ DT-176/184 (เลเวล 12 ยังได้ · เลเวลเกิน 15 ไม่ได้ · ภายใน 100 ม.)

## 1q) 🎮 ฝึกไดโนเป็นฉาก 3 มิติเต็มจอ (Kelvin 1 พ.ย. "มินิเกมส์ฝึกไดโน ตอนเจอไดโนให้แต่ละ(ด่าน)เป็นเกมส์ 3D ที่มีแอฟเฟคยิ่งใหญ่อลังการ ตื่นเต้นเร้าใจ ภาพสวยงามเหมือนเกมส์ใน Roblox") — DT-183
- `web/train3d.js` (`DinoTrain3D.stage`) ฉากเต็มจอหลังปุ่มเกม (หัวใจ/เป้า/กดค้าง/ปัด อยู่บนชั้น HTML เหมือนเดิม — เซิร์ฟเวอร์ตัดสินจากเวลาแตะเท่านั้น ฉากไม่มีผลต่อคะแนน)
- ฉาก: ฟ้าไล่สีเปลี่ยนทุกด่าน (ม่วงส้ม → พายุแดง → น้ำเงินไฟฟ้า → ทอง → มรกต) · รอยแยกเวลาหมุนวนหลังตัว · แท่นหิน + วงแหวนรูนเต้นตามจังหวะ · หิน ต้นไม้ คริสตัลลอย หิ่งห้อย
- เอฟเฟกต์: แตะโดน = ลูกพลังพุ่งเข้าตัว + ประกาย + คลื่นวงแหวน (PERFECT ใหญ่กว่า สีทอง) · คอมโบทุก 5 = เสาแสง 4 ต้นรอบแท่น · พลาด = คลื่นแดง ฝุ่น กล้องสั่น · ด่านใหม่ = กล้องโฉบ ฟ้าแลบ รอยแยกพลุ่ง · เคลียร์ด่าน = ดาวพุ่ง + เสาแสงเขียว · ฝึกสำเร็จ = พลุบนฟ้า หัวใจลอย วงแหวนรุ้ง ฟ้าทอง มันมาซบกล้อง · ไม่สำเร็จ = มันวิ่งกลับเข้ารอยแยก
- ประหยัดแบต / หน่วยความจำ ≤ 2 GB = อนุภาคน้อยลง ไม่มีหิ่งห้อย ความละเอียด 1x · ~30 fps · 3D ปิด/โหลดไม่ได้ = เวทีเล็กแบบเดิม (ล้ม = รายงาน `train3d: …`)
- บทเรียน: แสงวาบ/เสาแสงที่ครอบตัวทำให้ตัวการ์ตูนขาวโพลน → แสงวาบแค่แต้มสี เสาแสงอยู่ขอบแท่น · อย่าใส่ `//` กลางบรรทัดโค้ดบรรทัดเดียว (วันนี้กลืนโค้ด 3 ครั้ง)
- เทสต์ DT-183 UI (ภาพ p21-arena-*.png) · ยังไม่ได้ลองบนมือถือจริง (ความลื่น/แบตบนเครื่องรุ่นเล็ก)

## 1p) 🦖 "จับสัตว์" → "ฝึกไดโน" · "สวนสัตว์" → "สวนไดโน" (Kelvin 1 พ.ย. 2569) — DT-182
- เปลี่ยนทุกที่ที่ผู้เล่นเห็น (หน้าเกม คู่มือ นโยบาย ข้อความจากเซิร์ฟเวอร์) + คีย์ภาษาใน `lang-en.js`/`lang-lo.js` · EN: catch → train, Zoo → Dino Park · LO: ຈັບ → ຝຶກ, ສວນສັດ → ສວນໄດໂນ
- คำที่ไม่ใช่การจับไดโนเสาร์คงไว้: จับภาพหน้าจอ, จับตำแหน่ง (GPS), จับคู่, จับจังหวะ, จับสัญญาณ, จับฉลาก · โค้ด/id (`calm`, `dt-dex`, `/v1/dex`) ไม่เปลี่ยน
- สคริปต์ที่ใช้ (ทำซ้ำได้): ดู commit message · ภาพหน้าจอในคู่มือ (`web/learn/how-to-play/*.webp`) ยังเป็นคำเก่าจนกว่าจะถ่ายใหม่

## 0z) 🚨 `#dino-ads-fix` คนจากโฆษณาไม่ได้เล่น — แก้ก่อนยิงโฆษณาอีก (Kelvin เห็นด้วย 31 ต.ค. 2569 22:42 · เลขา KOOL ส่ง · ทำก่อนงานอื่น · เป้าเสร็จก่อนวันไดโน 5 พ.ย.)
**ผลโฆษณา 31 ต.ค. (Android เท่านั้น · ตัวเลขจาก /stats "วันนี้"):** TikTok ฿302 → ผู้เข้าชม 179 → กดเริ่ม 0 · ล็อกอิน 0 · Meta ~฿82 → 13 → ล็อกอิน+จบการสอน 1 · KOOL ปิดทั้ง 2 ช่องแล้ว จะเปิดใหม่หลังงานนี้ผ่านเท่านั้น
1. **ปุ่ม Google โหลดไม่ได้บน Android 40% วันนี้** (78/194 · 7 วัน 190/810 = 23% · เดิม 18%) → หาสาเหตุ (gsignin.js/โดเมน rrevx.com, เน็ตช้า, ในแอป, timeout?) แล้วแก้ หรือถ้าปุ่ม Google ล้ม ให้ขึ้นอีเมล (รหัส 6 หลัก) เด่นทันที
2. **error ใหม่ `Uncaught TypeError: Cannot read properties of null (reading 'addEventListener')` ที่ `/dino.js` 8 ครั้ง (ล่าสุด 31 ต.ค. 21:32)** + "Script error. (browser)" 19 ครั้ง · เปิดหน้าไม่มีข้อผิดพลาด 31 ต.ค. = 41.7% (เป้า 99.5%) → หา element ที่หาไม่เจอแล้วแก้
3. **"เห็นปุ่มเล่น" ต่ำ:** เบราว์เซอร์ปกติ · android 770 คน → เห็นปุ่มเล่น 161 (21%) · อยู่ 15 วิ 21 (3%) → หน้าโหลดไม่เสร็จหรือปุ่มอยู่นอกจอ? ตรวจบนจอ Android ทั่วไป (360×640–412×800) + เน็ต 3G ช้า (Playwright throttle) ให้ปุ่ม "▶ เล่นเลย" ขึ้นภายใน 3 วิ
4. TikTok 179 คน กดเริ่ม 0 → ต่อจาก `#dino-tiktok-play` (1b) ดูตาราง "เปิดจาก" ว่าติดขั้นไหน
- **ผ่าน =** เทสต์ใหม่ครอบข้อ 1–3 + deploy + ตัวเลข /stats วันถัดไป: ปุ่ม Google โหลดไม่ได้ < 10% · ไม่มี error dino.js ข้อ 2 · เห็นปุ่มเล่น ≥ 60% · แล้วแจ้งแชทเลขาในหน้างานค้างทุกแชท (secretary-44) ว่ายิงโฆษณาต่อได้
- ห้ามแตะงบ/แคมเปญโฆษณา · ห้ามโพสต์
- **ผลตรวจ 31 ต.ค. (d1-report run 41216806552, ตัวเลขจาก D1 ตรง):** ทั้งวัน 31 ต.ค. TikTok ads (Android) = 164 คน → **เห็นปุ่มเล่น 151 (92%)** → อยู่ครบ 15 วิ 16 (10%) → กดเล่น 4 · ปุ่ม Google ล้ม 78 · ทุกคน `app` = ว่าง (ไม่รู้ว่าอยู่ในแอป TikTok: UA ไม่มี TikTok/musical_ly/BytedanceWebview/"; wv)")
  - ข้อ 3 "เห็นปุ่มเล่น 21%" = ค่า 7 วัน แต่ขั้น `ready` เพิ่งเริ่มนับ 30 ต.ค. (วันก่อนหน้า = 0 ทุกแถว) → วันที่ 31 จริง ๆ 92% · ปัญหาจริงคือ **90% ออกภายใน 15 วิ** (ข้อ 4: ติดขั้น "อยู่ต่อ/กดเล่น" ไม่ใช่ "หน้าไม่ขึ้น")
  - ข้อ 2 error ไม่มีเลขบรรทัด: เซิร์ฟเวอร์ตัด `?v=hash:บรรทัด` ทิ้งทั้งก้อน → หาจุดไม่ได้ (ตรวจทุก `$('id')` ใน dino.js มีใน index.html ครบ) · สันนิษฐาน: แอปเก็บหน้าเก่าไว้ + สคริปต์ใหม่ (ปุ่มที่เพิ่ม 29–30 ต.ค. ไม่มีในหน้าเก่า)
- **ขึ้นจริง 31 ต.ค.: หน้าเว็บ 17:2x UTC (`dino.js?v=3726eaac` มีคลิป + ปุ่มเร็ว) · Worker p20 17:17 UTC (run 41221420252, /v1/health = p20)**
- **แก้แล้ว (DT-180, Worker p20, หน้าเว็บ) — เทสต์ "DT-180 UI #dino-ads-fix":**
  1. **ปุ่ม "เล่นเลย" ขึ้นจาก HTML ทันที** (index.html สคริปต์สั้นก่อน gauth.js: ยังไม่เคยเข้าสู่ระบบ = โชว์การ์ด + ปิดหน้าโหลด) · แตะก่อนสคริปต์เสร็จ = ปุ่มกะพริบรอ แล้วเปิดเกมตัวอย่างเอง · เทสต์ 360×640 Android + 3G ช้า (400 ms/คำขอ, 50 KB/s, gzip เหมือน Cloudflare): **~2.5 วิ** (เดิม ~21 วิ)
  2. **ปุ่ม Google ล้ม/ช้าเกิน 4 วิ = "✉️ เข้าสู่ระบบด้วยอีเมล" เป็นปุ่มใหญ่เหนือปุ่ม Google ทันที** (เดิมลิงก์เล็กข้างล่าง) · ล้มแล้วส่งเหตุผล + ชื่อแอปใน UA (ไม่มีรุ่นเครื่อง/เลขเวอร์ชัน) เข้าบันทึก error: `gis: gis_blocked|gis_timeout|gis_missing · wv v4 inapp …` → ดูใน /stats ข้อผิดพลาด แล้วเพิ่มชื่อแอปที่เจอ
  3. **นับ WebView ของ Android เป็น "ในแอป"**: ชื่อ TikTok แบบอื่น (`trill_`, `aweme`, `ByteLocale`, `TTWebView`) + ลายเซ็น `Version/4.0 Chrome/` (เว้นเบราว์เซอร์จริง Samsung/Mi/Huawei/Oppo/Vivo/UC/Opera/Edge/Firefox/Brave…) → ไม่วางปุ่ม Google (Google ไม่ให้ล็อกอินใน WebView) ใช้อีเมล + "เปิดใน Chrome" · เซิร์ฟเวอร์นับเป็น app `other`/`tiktok` เหมือนกัน
  4. **error "null" ตอนเริ่มเกม = โหลดหน้าใหม่จากเซิร์ฟเวอร์ 1 ครั้ง** (`?fresh=`) + บันทึก id ที่หาไม่เจอ (`… #dt-xxx (boot)`) · **เซิร์ฟเวอร์เก็บ `/dino.js:บรรทัด:คอลัมน์` แล้ว** (เดิมตัดทิ้ง)
  - `d1-report.yml` เพิ่มตาราง "play funnel by day / source / app" (ready/stay/demo/nogis/emailcode) — Run workflow ได้ทุกเมื่อ (อ่านอย่างเดียว ~40 วิ)
- **ยังไม่ผ่านเกณฑ์จนกว่าจะมีตัวเลขวันถัดไป** (โฆษณาปิดอยู่ = คนน้อย): ปุ่ม Google ล้ม < 10% · ไม่มี error dino.js ข้อ 2 · เห็นปุ่มเล่น ≥ 60% → แล้วค่อยแจ้งแชทเลขา (ผ่านรายการ dino-107 ในหน้างานค้าง ไม่แก้ secretary-44 ของแชทอื่น)
- **ผลโฆษณาทดสอบหลังแก้ (เลขา KOOL 1 พ.ย. 2569 · Android · /stats "วันนี้" + Ads Manager):** ปุ่ม Google ล้ม **0** (31 ต.ค. 78) ✅ · เห็นปุ่มเล่น 91–95% ✅ · แอป TikTok ถูกนับเป็น `TikTok · android` แล้ว ✅ · TikTok ~฿75 → 66 คน → อยู่ 15 วิ 6% · เล่นตัวอย่าง 2% · ล็อกอิน 0 · Meta ฿66.58 → IG→ออกมาเบราว์เซอร์ 7 คน: อยู่ 15 วิ 71% · เล่นตัวอย่าง 57% · ยินยอม 1 · **สรุป: ข้อ 1–3 ผ่าน · ที่เหลือ = คนดู TikTok ไม่สนใจ (ไม่ใช่บั๊ก)** · KOOL ปิดโฆษณาแล้ว เสนอ Kelvin เลิก TikTok ads · ยังไม่ได้เช็ก error dino.js ข้อ 2 รายวัน
- **Kelvin เลือก (ข) 31 ต.ค. → ทำแล้ว (DT-181):** คลิปเล่นจริง 10 วิ ลอยมุมซ้ายบนของแผนที่บนจอแรก (คนที่ยังไม่เข้าสู่ระบบ) · ปุ่ม "เล่นเลย" อยู่ที่เดิม ไม่ต้องรอคลิปจบ (ยังขึ้นใน ~2.5 วิบน 3G) · ไม่มีเสียง วนซ้ำ · โหลดวิดีโอหลังหน้าเสร็จ · ประหยัดเน็ต/2G/ลดการเคลื่อนไหว = ภาพนิ่ง · แตะคลิป = ลองจับ (เหมือนปุ่มเล่น) · ✕ = ปิดทั้งวัน · เข้าสู่ระบบแล้วไม่เห็น
  - ไฟล์ `web/media/play10.mp4` (144 KB, 270×480, H.264) + `play10.jpg` (ภาพนิ่ง) ตัดจากคลิป `01-calm` ธีมฮาโลวีน (อัดในแชทด้วย `CLIPS=1 CLIP_ONLY=01-calm CLIP_THEME=halloween CLIP_TILES=<maptiles>`) ช่วง 28.5–33.5 + 41–46 วิ: แตะหัวใจ PERFECT → ด่านสุดท้าย คอมโบ → จับได้แล้ว · อยากเปลี่ยนคลิป = ตัดใหม่ด้วย ffmpeg ชื่อเดิม
  - วัดผล: เทียบ `stay` (อยู่ครบ 15 วิ) และ `demo` (กดเล่น/แตะคลิป) ของคนจากโฆษณาก่อน/หลัง ใน d1-report "play funnel" (ก่อนแก้ 31 ต.ค. TikTok: stay 10%, demo 2.4%)

> ✅ แก้ `web/` + `worker/` พร้อมกันแต่ไม่อยากให้ GitHub รันเทสต์ = ใช้ **`[skip actions]`** (GitHub ข้าม, Pages ยัง build)
> ⚠️ **`[skip ci]` ใน commit message = Cloudflare Pages ไม่ build ด้วย** (31 ต.ค.: DT-180/181 ไม่ขึ้นจริงจนกว่าจะ push commit ที่ไม่มีคำนี้) → แก้ `web/` ต้องมี commit ที่ไม่มี `[skip ci]` อย่างน้อย 1 อันใน push · กันเทสต์ GitHub ใช้ไม่ได้ทางนี้ (api.yml รันเฉพาะเมื่อแก้ `worker/**` อยู่แล้ว) · แก้แค่เอกสาร = `[CF-Pages-Skip]`

## 0) ย้ายมา repo ของเกมเอง (25 ต.ค. 2569 · Kelvin "เลือกข้อ ง สร้าง repo ได้เลย ทำต่อเลย")

repo นี้ (`wanchalerml/dinotrak`) = แหล่งจริงของเกมตั้งแต่ 25 ต.ค. · เดิมอยู่ใน repo rrevx (`site/dino` → `web/`, `workers/dino-api` → `worker/`, `docs/dino` + `docs/handover-dino.md` → `docs/`) · ส่วนอ้างอิงในเอกสารด้านล่างที่ยังเขียน `site/dino/…` / `workers/dino-api/…` = ไฟล์เดียวกันในโฟลเดอร์ใหม่ · แผน/เหตุผล = `docs/SPLIT-PLAN.md`

**ที่เปลี่ยนตอนย้าย**
- เกมอยู่ที่รากโดเมน (`/` แทน `/dino/`) · ไฟล์กลางของ rrevx ที่ใช้ คัดลอกมาไว้ใน `web/` (`pwa.js`, `appgeo.js`, `vendor/pmtiles-4.5.0.js`) · `web/sw.js` ใหม่ของเกม · `scripts/bust-cache.py` ของเกม
- **ล็อกอิน Google ตรง ไม่ใช้ Supabase:** `web/gauth.js` (ปุ่ม Google + สำรองแบบ redirect `#id_token`) → `POST /v1/auth/google` (ตรวจลายเซ็น Google RS256, aud = `GOOGLE_CLIENT_IDS`, nonce) → session `dt1.<payload>.<hmac>` 60 วัน (กุญแจ `config.session_key` สร้างเองใน D1) · `POST /v1/auth/refresh` ต่ออายุ / แลก token Supabase เป็น dt1 · migration **0018** (`accounts`, `account_links`) · Worker **p11**
- **ผู้เล่นเดิมของครบ:** ทุกครั้งที่หน้าเก่า (rrevx.com/dino) เรียกเซิร์ฟเวอร์ด้วย token Supabase → จำ HMAC(อีเมล) → รหัสผู้เล่น · ล็อกอิน Google ที่ dinotrak.app ด้วยอีเมลเดียวกัน (ยืนยันแล้ว) = รหัสผู้เล่นเดิม · Kelvin (แอดมิน) ได้รหัสเดิม `ADMIN_IDS` ใช้ต่อได้
- เทสต์ใหม่ "Split: …" 3 ข้อ (API ล็อกอิน Google/session/ปลอม, จับคู่บัญชี, UI กลับจาก Google) · Google ปลอมในเทสต์ = กุญแจ RSA + `GOOGLE_JWKS_URL`
- CI `api.yml` รันเมื่อแก้ `worker/**` เท่านั้น (ประหยัดนาที) · `zones.yml` อ่าน `rrevx-places` ผ่าน `worker/zones/places/wrangler.toml`

**ลำดับเปิดใช้ (ยังไม่เสร็จ)**
1. ✅ โค้ดย้ายแล้ว + เทสต์ในเครื่อง · ✅ push เข้า repo แล้ว 25 ต.ค. (Kelvin สร้าง repo ผ่าน `#dino-repo`)
2. ✅ `#dino-oauth` (25 ต.ค.): โปรเจกต์ Google Cloud `dinotrak` · Client "DinoTrak web" `1059567098768-c9oo9sclnrbuspvtgmg8rvurrnkhmkr7.apps.googleusercontent.com` (สาธารณะ) ใส่ `web/gauth.js` + `worker/wrangler.toml` แล้ว · consent screen External / In production ไม่มีโลโก้ · Client secret ไม่ได้เก็บ (เกมไม่ใช้)
3. ✅ `#dino-secrets` + `#dino-token-fix` (25 ต.ค.): token "DinoTrak Pages deploy" มีสิทธิ์ Pages + Workers + D1 + Analytics แล้ว · **p11 deploy แล้ว 25 ต.ค. 13:06** (run 40167112864: migration 0018 + 0019, `/v1/health` p11, `/v1/auth/google` ตอบ, CORS dinotrak.app) · workflow dino-* ของ repo rrevx ลบแล้ว (rrevx `d8c6a07`) → Worker deploy จาก repo นี้ที่เดียว
4. ✅ `#dino-pages-1` + `#dino-pages-2` (25 ต.ค.): Pages โปรเจกต์ `dinotrak` (Git ตรง, output `web`, dinotrak.pages.dev) · dinotrak.app + www = เกมจาก repo นี้ (push main = ขึ้นเอง) · dinotrak.com (+www) → 301 dinotrak.app คง path/query · ตรวจด้วย net.http_get แล้ว · `/privacy.html` → `/privacy` (Pages ตัด .html เอง ใช้ได้ทั้งคู่)
4b. ✅ **ย้ายบัญชีใช้ได้จริง** (25 ต.ค. 19:33 ภาพหน้าจอ Kelvin): ล็อกอิน Google ที่ dinotrak.app ได้รหัสผู้เล่นเดิม `184311e7` เลเวล 3 ของครบ
5. ⏳ หน้าเก่า rrevx.com/dino: ✅ แถบ "ย้ายไป dinotrak.app" ขึ้นแล้ว 25 ต.ค. (rrevx `.dt-moved`) · (ผู้เล่นเดิมเปิดหน้าเก่า 1 ครั้งหลัง p11 = เซิร์ฟเวอร์จำอีเมล → ล็อกอินที่ใหม่ได้รหัสเดิม) แล้วค่อย 301 ไป dinotrak.app (แก้ใน repo rrevx)
6. ✅ นโยบายความเป็นส่วนตัวฉบับ **2026-10-25** (25 ต.ค.): เข้าสู่ระบบด้วย Google ตรง (รหัสบัญชี Google ↔ รหัสผู้เล่น) · บัตรผ่าน session ในเบราว์เซอร์ 60 วัน · ค่าแฮชอีเมลช่วงย้ายบ้าน (ลบเมื่อลบข้อมูลเกม — `wipe` ลบ `account_links` แล้ว) · Supabase เฉพาะผู้เล่นหน้าเก่า · ผู้ให้บริการ HASHBX GLOBAL · `CONSENT_VER` = 2026-10-25 (ทุกคนยืนยันใหม่) · **deploy แล้ว 25 ต.ค. 20:41** (run 40197461628; ก่อนหน้านั้นล้ม 2 รอบที่เทสต์ UI ช้าบน runner: DT-30/31/32 แก้ race ของรายการร่องรอย `10cf3bd`, DT-50/54 รอร้าน 20 วิ `fcade93`) · หน้าเก่า rrevx.com/dino/privacy.html → ส่งต่อมาที่นี่ · ⏳ ทนาย (dino-07)
7. ⏳ หลัง 4 สัปดาห์: เลิกรับ token Supabase (ลบ `supabaseUser`, `SUPABASE_*`) · ลบ `site/dino`, `workers/dino-api`, dino workflows ออกจาก repo rrevx

### คำสั่ง Cowork (คัดลอกวางได้ทั้งก้อน · เปิดใน Chrome / Claude in Chrome)
กติกาทุกงาน: ห้ามพิมพ์รหัสผ่าน/2FA/บัตรแทน Kelvin (ให้ Kelvin ล็อกอินเอง) · ห้ามจ่ายเงิน/เปิดใช้ billing · เมนูไม่ตรงอย่าเดา ให้หยุดถาม · ถ่ายภาพหน้าจอทุกขั้น · ห้ามคัดลอก/ถ่ายภาพ secret (Client secret, API token) ลงแชท

**`#dino-repo` — repo เปล่า** (GitHub App ของ Claude สร้าง repo เองไม่ได้ 403)
1. https://github.com/new → Owner `wanchalerml` · Name `dinotrak` · **Private** · ไม่ติ๊ก README/.gitignore/license → Create repository
2. https://github.com/settings/installations → Claude → Configure → Repository access: ถ้า "Only select repositories" ให้เพิ่ม `wanchalerml/dinotrak` → Save
3. รายงาน `#dino-repo` + ภาพหน้า repo

**`#dino-oauth` — ปุ่ม Google ชื่อ DinoTrak**
1. https://console.cloud.google.com → ตัวเลือกโปรเจกต์ด้านบน → New project → ชื่อ `DinoTrak` → Create (ไม่ต้องผูก billing ถ้าถาม ให้หยุดถาม Kelvin)
2. เมนู Google Auth Platform (หรือ APIs & Services → OAuth consent screen) → Get started → App name `DinoTrak` · User support email = อีเมลของ Kelvin → Audience: **External** → Contact email → Create
3. Branding: Application home page `https://dinotrak.app` · Privacy policy `https://dinotrak.app/privacy.html` · Authorized domains: `dinotrak.app` · **ยังไม่ต้องใส่โลโก้** (ใส่โลโก้ = ต้องรอ Google ตรวจหลายวัน) → Save
4. Audience → Publish app (In production) → ยืนยัน (ขอแค่ชื่อ/อีเมล/รูปโปรไฟล์ ไม่ต้องรอตรวจ)
5. Clients → Create client → Web application · Name `DinoTrak web` · Authorized JavaScript origins: `https://dinotrak.app` และ `https://www.dinotrak.app` · Authorized redirect URIs: `https://dinotrak.app/` และ `https://www.dinotrak.app/` → Create
6. คัดลอกเฉพาะ **Client ID** (ลงท้าย `.apps.googleusercontent.com` — ค่าสาธารณะ) ส่งในแชท · **ห้ามคัดลอก Client secret** (เกมไม่ใช้)
7. รายงาน `#dino-oauth` + Client ID + ภาพหน้า Branding/Clients

**`#dino-secrets` — ให้ repo ใหม่ deploy เซิร์ฟเวอร์ได้**
1. https://dash.cloudflare.com/profile/api-tokens → Create Token → แม่แบบ "Edit Cloudflare Workers" → เพิ่มสิทธิ์ Account: **D1 Edit** และ **Account Analytics Read** · Account Resources: บัญชีเดียวกับ rrevx · Zone Resources: All zones (หรือ rrevx.com + dinotrak.app) → Continue → Create Token
2. **Kelvin คัดลอก token เอง** (Cowork ห้ามอ่าน/ถ่ายภาพ) → https://github.com/wanchalerml/dinotrak/settings/secrets/actions → New repository secret → Name `CLOUDFLARE_API_TOKEN` → Kelvin วางเอง → Add secret
3. (ทีหลัง ตอนเปิดร้าน) `DINO_STRIPE_SECRET_KEY` / `DINO_STRIPE_WEBHOOK_SECRET` แบบเดียวกัน
4. รายงาน `#dino-secrets` (บอกแค่ว่าเพิ่มแล้ว ไม่ต้องส่งค่า)

**`#dino-token-fix` — เพิ่มสิทธิ์ token ให้ deploy เซิร์ฟเวอร์เกมได้** (token เดิมทำได้แค่ Pages)
1. https://dash.cloudflare.com/profile/api-tokens → แถว "DinoTrak Pages deploy" → ⋯ → **Edit** (ไม่ต้องสร้างใหม่ ค่า token เดิมใช้ต่อได้)
2. Permissions เพิ่มให้ครบ (คงของเดิม Account · Cloudflare Pages · Edit ไว้):
   - Account · **Workers Scripts** · Edit
   - Account · **D1** · Edit
   - Account · **Account Settings** · Read
   - Account · **Account Analytics** · Read
   - Zone · **Workers Routes** · Edit
   - Zone · **DNS** · Edit
   - User · **User Details** · Read · และ User · **Memberships** · Read
3. Zone Resources: Include → Specific zone → **rrevx.com** และเพิ่มอีกแถว **dinotrak.app** (ถ้าเลือกได้ทีละโซน) — ห้ามเลือกโซนอื่น
4. Continue to summary → ถ่ายภาพหน้าสรุปสิทธิ์ → **หยุดถาม Kelvin ก่อนกด Update token**
5. ไม่ต้องคัดลอก token ใหม่ (Edit ไม่เปลี่ยนค่า) · ถ้า Cloudflare แสดงค่า token ใหม่ ให้ Kelvin วางทับ secret `CLOUDFLARE_API_TOKEN` ใน https://github.com/wanchalerml/dinotrak/settings/secrets/actions เอง
6. รายงาน `#dino-token-fix` + ภาพหน้าสรุป

**`#dino-pages-1` — สร้างโปรเจกต์ Pages (ไม่แตะโดเมน)**
1. https://dash.cloudflare.com → Workers & Pages → Create → Pages → Connect to Git → GitHub → ถ้าขอสิทธิ์ ให้ Kelvin อนุญาต repo `wanchalerml/dinotrak` → เลือก repo
2. Project name `dinotrak` · Production branch `main` · Framework preset: None · **Build command: เว้นว่าง** · **Build output directory: `web`** → Save and Deploy → รอ Success → ภาพลิงก์ `….pages.dev`
3. เปิด `….pages.dev`, `/privacy.html`, `/terms.html` → เห็นหน้าเกม/หน้านโยบาย → ภาพ (ล็อกอินบน pages.dev ไม่ได้ = ปกติ Google อนุญาตเฉพาะ dinotrak.app)
4. รายงาน `#dino-pages-1` + ลิงก์ + ภาพ

**`#dino-pages-2` — ย้ายโดเมนมาที่ Pages** (ทำหลัง `#dino-pages-1` · เซิร์ฟเวอร์ p11 ขึ้นแล้ว)
1. Websites → **dinotrak.app** → Rules → Redirect Rules → **ปิด (Disable)** กฎที่ส่งไป rrevx.com/dino (ไม่ต้องลบ) → ภาพ
2. Workers & Pages → `dinotrak` → Custom domains → Set up a custom domain → `dinotrak.app` → ถ้าบอกว่ามี DNS record เดิมชน ให้ภาพแล้ว**หยุดถาม Kelvin** → ทำซ้ำกับ `www.dinotrak.app` → รอสถานะ Active → ภาพ
3. Websites → **dinotrak.com** → Rules → Redirect Rules → แก้กฎเดิม (ที่ส่งไป rrevx.com/dino) ให้ปลายทางเป็น Dynamic `concat("https://dinotrak.app", http.request.uri.path)` · 301 · ติ๊ก Preserve query string → ภาพก่อนกด Save → **หยุดถาม Kelvin** → Save
4. เปิดใน Chrome (หน้าต่างไม่ระบุตัวตนก็ได้): https://dinotrak.app → หน้าเกม + ปุ่ม "Sign in with Google" · https://www.dinotrak.app · https://dinotrak.com → ต้องไปจบที่ dinotrak.app · https://dinotrak.app/privacy.html → ภาพทุกหน้า
5. Kelvin ลองกด Sign in with Google ที่ dinotrak.app เอง (Cowork ไม่กรอกรหัส) → ควรเห็นชื่อ DinoTrak ในหน้าเลือกบัญชี แล้วกลับมาเข้าเกม → ภาพ
6. รายงาน `#dino-pages-2` + ภาพ · มีปัญหา/เมนูไม่ตรง หยุดถาม

## 0r) ▶️ งานต่อจากเลขา `#dino-next` (Kelvin อนุมัติ 27 ต.ค. 2569 05:58 · รายละเอียดเต็ม = repo rrevx `docs/handover-dino.md` หัวข้อ `#dino-next`)
- ✅ `#dino-ar-test` ผ่าน (Kelvin ทดสอบมือถือจริง แจ้งเลขา 27 ต.ค. 05:58) → P12 ผ่าน · ปิด dino-75
1. `#dino-first60` (เป้า 2 พ.ย.: เปิดหน้า → เริ่มเล่น ≥ 40% · จบการสอน ≥ 60%) + `#dino-link-com` (lang-en/lo key .app, shop.ts success_url, weather UA, README/CLAUDE.md) — push เดียว
2. ตั้งวันไดโนครั้งแรก เสาร์ 7 พ.ย. ห้าแยกลาดพร้าว รัศมี 1 กม. 10:00–18:00 ตัวหายาก ×3 รอยแยก ×2 · ลองด้วยโหมด DEV · ไม่ประกาศเอง · แจ้งเลขา `#dino-day-ready`
3. **`#dino-partner-portal` หลังบ้านร้านพาร์ตเนอร์** (Kelvin 27 ต.ค. 06:00 · สเปกเต็ม repo rrevx `docs/handover-dino.md` หัวข้อเดียวกัน · DT-146…149): `dinotrak.com/partner` · แอดมินสร้างรหัสเชิญใน /stats (ใช้ครั้งเดียว 7 วัน) → เจ้าของร้านล็อกอิน Google + ใส่รหัส → ผูกร้าน (≤ 3 บัญชี, 20p) · เห็นเฉพาะร้านตัวเอง: แพ็กเกจ/วันหมดอายุ · คนเข้าร้านไม่ซ้ำ วันนี้/7/30 วัน/ทั้งแพ็กเกจ · กราฟรายวัน · ช่วงเวลาที่คนมา (`partner_hours` ใหม่, ช่อง < 3 = "<3") · CSV · รอบแรกดูอย่างเดียว ขอแก้ผ่านกล่องแจ้งปัญหา · หมดอายุดูย้อนหลัง 90 วัน · privacy เพิ่มบรรทัด "ร้านเห็นเฉพาะจำนวนรวม" · Cowork `#dino-partner-test`
4. ✅ (ทำแล้ว ปิดอยู่ → หัวข้อ 0u) เริ่ม P13 Arena (`docs/AR-PVP-PLAN.md` ข้อ 2) ปิดด้วย config จนกว่า privacy/ยินยอมใหม่ + Kelvin ลอง 2 เครื่อง (`#dino-arena-test`)

## 1o) ⏱️ เวลาแต่ละด่านลดครึ่ง (Kelvin 30 ต.ค. "ลดเวลาในแต่ละด่านลงครึ่งนึง") — DT-179 · Worker p19 **ขึ้นจริง 30 ต.ค. 14:01 (run 69, /v1/health = p19)**
- `CALM_MS` ค่าเริ่มต้น 50 วิ → **25 วิ** ทุกผู้เล่น (พักระหว่างด่าน 4 วิเท่าเดิม) · จับตัวง่าย 2 ด่าน ≈ 1 นาที · ตัวกลาง 3–4 ด่าน ≈ 1½–2 นาที · ตัวหายาก 5–6 ด่าน ≈ 2½–3 นาที (เดิม 1¾ / 2¾–3¾ / 4½–5½ นาที)
- ด่านสอน (15 วิ) และการขุดไม่เปลี่ยน · ยังไม่ได้ลองบนมือถือจริง

## 1n) 🐣 เลเวล 1–10 แต่ละด่านง่ายลง (Kelvin 30 ต.ค. "ปรับความยากของแต่ละด่านลดลง สำหรับ 10 Level แรก") — DT-178 · Worker p19 **ขึ้นจริง 30 ต.ค. 14:01 (run 69)** · runs 66–68 ล้มที่เทสต์หน้าเว็บที่ไม่เสถียรบน CI (ปุ่ม Google, แตะแผนที่โดนไดโนเสาร์ 3 มิติ) แก้เทสต์แล้ว · backlog dino-106
- เดิม (DT-131) ช่วยแค่จำนวนด่าน (≤ 2) แต่ละด่านยากเท่าคนทั่วไปและด่าน 2 เร่งหัวใจ +12%
- ตอนนี้ (`calm.ts` `makePhased(..., ease)` + `player.ts` `BEGIN`): หัวใจช้าลงสูงสุด 25% · แกว่งน้อยลงครึ่งหนึ่ง · ด่านถัดไปไม่เร่ง · ช่วงจังหวะ +120 ms · คะแนนผ่านลด 0.15 (ต่ำสุด 0.3) · ใช้สัดส่วนช่วยเดิม: เต็มที่เลเวล 1–5 แล้วลดลงจนหมดที่ 11
- ใช้ได้ทั้ง 4 เกม (หัวใจ/เป้า/กดค้าง/ปัด) เพราะทุกเกมตัดสินจากจังหวะเดียวกัน · **Kelvin ลองบนมือถือจริง 30 ต.ค.: "จับง่ายขึ้นจริง"** (รวมด่านละ 25 วิ DT-179)

## 1m) 🦴 รูปฟอสซิลไม่แสดงในหน้าขุด (Kelvin 30 ต.ค. ภาพหน้าจอ "เช็ครูปฟอสซิลไม่แสดง") — DT-177
- ต้นเหตุ: ช่องกระดูกใช้อีโมจิ 🦴 เป็นตัวอักษร เครื่องที่ไม่มีอีโมจินี้เห็นแค่ช่องสีอ่อน
- แก้ (`web/dino.js` `boneArt`, `web/look.css`): ใส่ภาพกระดูก `ART.icon('bone')` (3 มิติเมื่อเปิด 3D, ไม่งั้น SVG) หมุนตามแนวกระดูกข้างเคียง · ทุบซ้ำจนร้าวยังเห็นภาพ · ขุดครบ = ภาพไดโนเสาร์ปรากฏเหนือโครงกระดูก
- เทสต์ DT-28 UI ตรวจว่าทุกช่องกระดูกมีภาพ + ไดโนเสาร์ปรากฏ · แก้แค่หน้าเว็บ (Pages) ไม่ต้อง deploy Worker · ยังไม่ได้ดูบนมือถือจริง

## 1l) 🚀 Worker p18 ขึ้นจริง 30 ต.ค. 2569 06:24 (run 65) — DT-172…176 + migration 0032
- Kelvin เติมนาที GitHub Actions 30 ต.ค. · รอบ 62 ถูกตัดที่ 30 นาที (timeout) · รอบ 63/64 เทสต์หน้าเว็บ 3–5 ข้อหมดเวลาบน CI (ชุดละไม่ซ้ำกัน, ในเครื่องผ่าน) → ขยายเวลารอ + **บน CI เทสต์ชื่อมี "UI" ที่ล้ม ลองซ้ำ 1 ครั้ง (log RETRY)** · รอบ 65 ผ่าน → migrations (0031 สติกเกอร์, 0032 bonds) + deploy · `/v1/health` = p18 · ตรวจ 401/CORS/species 35 ผ่าน
- ขึ้นจริงแล้ว: 💞 ความผูกพัน (สวนสัตว์ → แตะตัว) · ท่าขี่/ออร่าให้คนอื่นเห็น · เซิร์ฟเวอร์สุ่มเกมแต่ละด่าน · เลเวล 1–10 รอยแยกส่วนตัว 50 ม. ×3 · ข้อความ "จับสัตว์" จากเซิร์ฟเวอร์ · ตัวเลข "เห็นปุ่มเล่น/อยู่ 15 วิ" (p17) · ⏳ ทั้งหมดยังไม่ได้ลองบนมือถือจริง (dino-104)
- deploy ครั้งหน้า: push ที่แก้แค่ worker/docs ใส่ `[skip ci]` แล้วสั่ง Run workflow (deploy = true) ครั้งเดียว ไม่ต้องรันเทสต์ซ้ำ 2 รอบ

## 1k) 🐣 เลเวล 1–10: ไดโนเสาร์ในรัศมี 50 ม. บ่อยขึ้น 3 เท่า (Kelvin 30 ต.ค. 03:54 ภาพหน้าจอ "10 Level แรกให้ไดโนเสาร์มาเกิดในรัศมี50m บ่อยขึ้น3เท่า") — DT-176
- รอยแยกเป็นของโลกเดียวกัน (ทุกคนที่จุดเดียวกันเห็นชุดเดียวกัน) → เพิ่ม **รอยแยกของตัวเอง** ให้ผู้เล่นเลเวล 1–10: ในเซลล์รอบตัว (ภายใน 50 ม.) โอกาสเปิด (3 − 1)× ของปกติ → รวมกับของที่ทุกคนเห็น ≈ 3 เท่า · กติกาเดียวกับรอยแยกปกติ (ที่ห้ามเกิด กลางคืน อากาศ ยุค วันไดโน) · สร้างจากรหัสผู้เล่น (คนอื่นไม่เห็น ไม่ซ้ำกัน) · id `b~<เซลล์>.<ช่วงเวลา>` · เซิร์ฟเวอร์สร้างซ้ำจาก id ตอนเริ่มจับ (ไม่เชื่อหน้าเกม) · เลยเลเวล 10 = หายไป จับไม่ได้ (404)
- ค่า: `BEGIN_NEAR_M` (50) · `BEGIN_NEAR_BOOST` (3) ใน wrangler vars (ไม่ตั้ง = ค่าเริ่มต้น) · เทสต์ใช้ 1 แล้วเปิดรายคนด้วย `/v1/test/boost` · รายการยังแสดงใกล้สุด 40 จุดเหมือนเดิม
- เทสต์ DT-176 · ⏳ ยังไม่ได้ลองเดินจริง (ต้อง deploy Worker)
- CI: `api.yml` timeout 30 → 80 นาที (เทสต์ 143 ข้อใช้ ~45 นาที · deploy 30 ต.ค. 03:17 ถูกตัดที่ 30 นาที ไม่ได้ขึ้น)

## 1j) 🧊 ตัวละครหายเพราะ 3D ปิดไปเอง (Kelvin 30 ต.ค. 03:05 ภาพหน้าจอ "ตัวละครหาย" — ปุ่มขึ้น "3D ปิด" · ต่อมา "ตัวละครมาแล้ว") — DT-175
- ต้นเหตุที่เป็นไปได้: โหลด three.js จาก unpkg ไม่ได้ (สัญญาณอ่อน/CDN ช้า) หรือโค้ดตัวละคร/คู่หูพังจุดเดียว → เดิม **ปิด 3D ทั้งรอบโดยไม่บอก** · จำลองเงื่อนไข prod ในเครื่อง (เซิร์ฟเวอร์เก่า + ขี่) ไม่พัง
- แก้: three.js 2 แหล่ง (unpkg → jsdelivr ไฟล์/SRI เดียวกัน, ค้าง 20 วิ = แหล่งถัดไป) · โหลดไม่ได้ = ปุ่ม "🧊 3D กำลังลองโหลดใหม่…" + ข้อความ ลองใหม่ 15/45/120 วิ แล้วค่อยปิดพร้อมบอก · โค้ดตัวละคร/รอยแยก/ซูมพัง = ส่งรายงาน (/stats ข้อผิดพลาด ขึ้นต้น "3d ") แล้วทำส่วนอื่นต่อ · ขี่พัง = เดินข้างแทน
- เทสต์ DT-175 UI (unpkg ล่ม → jsdelivr ตัวละครขึ้น · ล่มทั้งคู่ → บอกว่ากำลังลองใหม่)

## 1i) 🎲 `#สุ่มเกมด่าน` จับสัตว์แต่ละด่านเป็นเกมต่างกัน (Kelvin 29 ต.ค. "ตอนนี้ minigame จับสัตว์ทั้ง 6 ด่าน เป็นเกมส์เดียวกันหมดหรือหลากหลายเกมส์สุ่มด่านกัน" → `#สุ่มเกมด่าน`) — DT-174
- 4 เกม: 💓 **แตะหัวใจ** (เดิม) · 🎯 **แตะเป้า** (เป้าโผล่ที่สุ่ม วงแหวนหดลงบนเป้า) · ✊ **กดค้างแล้วปล่อย** (ปล่อยนิ้วตอนวงแหวนหดพอดี) · 👆 **ปัดตามลูกศร** (ปัดผิดทาง = "ผิดทาง" ไม่นับ)
- **ด่านแรกเป็นแตะหัวใจเสมอ** (ที่การสอนสอน) · ด่าน 2 ขึ้นไปสุ่ม ไม่ซ้ำด่านติดกัน · ชื่อเกมแสดงเป็นป้ายใต้แถบบอส + ป้ายตอนเริ่มด่าน + "ด่านถัดไป" ระหว่างพัก · คำแนะนำเปลี่ยนตามเกม · คีย์บอร์ด: Space/Enter (กดค้าง = ค้าง Space) ลูกศร = ปัด
- **เซิร์ฟเวอร์ตัดสินเหมือนเดิม**: ทุกเกม = 1 การกระทำต่อ 1 จังหวะ ส่งเวลาไปให้ `scoreTaps` → ความยาก/คะแนน/กันโกงเท่าเดิม · เซิร์ฟเวอร์สุ่มเกมใส่ `phases[k].game` (`pickGames` ใน calm.ts · `CALM_GAMES` = บังคับรายการ ใช้ในเทสต์) · **ก่อน deploy Worker: หน้าเกมสุ่มเองจากรหัสรอบ → ใช้ได้ทันทีหลังหน้าเว็บขึ้น**
- **คู่มือการเล่น** (Kelvin 29 ต.ค. "ทำคู่มือการเล่นพร้อมตัวอย่าง"): หัวข้อใหม่ "เกมตอนจับสัตว์ 4 แบบ (สุ่มทุกด่าน)" ใน dinotrak.com/learn/how-to-play/#games · วิธีเล่นทีละเกม + **ภาพเคลื่อนไหวตัวอย่างเกมละ 1 ภาพ** (วงแหวนหด → นิ้วทำท่า → PERFECT) จากหน้าจอจับสัตว์จริง หยุดเวลาแล้วจัดท่าทีละเฟรม (เทสต์ `DT-174 guide` → `ex-<เกม>-0…4.png` → `guide.py` รวมเป็น WebP เคลื่อนไหว ~40 KB/ภาพ) · ธีมปกติ (ไม่ใช่ฮาโลวีน)
- เทสต์ DT-174 (สุ่ม: ด่านแรกหัวใจ ไม่ซ้ำ ครบ 4 เกม) + DT-174 UI (เล่นครบ 4 เกมจนจับได้ · ปัดผิดทาง · ชื่อเกม/เป้า/ลูกศรขึ้นถูกด่าน) · ⏳ ยังไม่ได้ลองบนมือถือจริง (ความยากของปัด/กดค้างบนจอจริง)

## 1h) 🏇 ขี่ไดโนเสาร์ + 💞 ความผูกพัน/ออร่า (Kelvin 29 ต.ค. "มีให้เลือกเดินข้างและขี่ไดโนเสาร์" · "ลูบหัวและเล่นกับไดโนเสาร์ให้ความรักทุกวัน จะเพิ่ม level ความผูกพัน ไดโนเสาร์จะมีออร่ามากขึ้น และผู้เล่นคนอื่นๆก็เห็นด้วย") — DT-172/173
- **เดินข้าง/ขี่ (DT-172):** สวนสัตว์ → ตัวที่เป็นคู่หู → ปุ่ม "🚶 เดินข้างฉัน" / "🏇 ขี่ไดโนเสาร์" · ขี่ = ตัวเราซ่อน (ยังเดินตาม GPS) ตัวละครชุดเดียวกันนั่งคร่อมหลังคู่หู (ลูกของสะโพก → กระโดด/นั่ง/หมุนไปด้วย) ขาแบะงอ มือจับไปข้างหน้า โยกตามก้าว · จุดนั่ง = ยิงลำแสงลงหาผิวหลังเหนือสะโพก (`Dino3D.seat`) · ไดโนเสาร์ย่อ/ขยายให้หลังสูง ≈ 0.95 ม. เทียบคนขี่ (ตัวเล็ก ×3 สูงสุด ตัวใหญ่เหลือ 0.35) · จำในเครื่อง `dino_ride` + `avatar.ride = '1'` บนเซิร์ฟเวอร์ (ต้องมีคู่หู) → เพื่อน/คนแถวนี้เห็นท่าขี่
- **ความผูกพัน (DT-173):** ลูบหัว (แตะตัวในหน้าต่างสวนสัตว์) + "🎾 เล่นด้วย" วันละครั้งต่อสายพันธุ์ (วันตามเวลาไทย) = วันละ ≤ 2 แต้ม ไม่ลดลง · เลเวล 1–5 ที่แต้ม 0/3/7/14/24 (ทุกวัน: เลเวล 2 วันที่ 2 · เลเวล 5 วันที่ 12) · **ออร่า:** 2 แสงนวลชมพูที่พื้น · 3 มิ้นต์ + เสาแสง + ประกายลอย · 4 ทอง · 5 รุ้งเปลี่ยนสี (additive ไม่บังตัว) · โชว์อย่างเดียว ไม่มีผลต่อเกม · D1 `bonds` (migration **0032**) · `POST /v1/me/bond {species, act: pet|play}` · `/v1/me` ส่ง `bonds` + `today` · `/v1/nearby` ส่ง `bond` ของคู่หู · ลบข้อมูลเกม = ลบ bonds ด้วย
- **คู่หูของคนอื่นบนแผนที่ (ใหม่):** เพื่อน/คนแถวนี้ที่เปิดให้เห็น = เห็นคู่หูของเขา (เดินข้างหรือขี่ + ออร่าตามเลเวล) ไม่เกิน 4 ตัว
- **ต้อง deploy Worker ก่อน (migration 0032)** — ก่อน deploy: ปุ่มขี่ใช้ได้เฉพาะเครื่องตัวเอง (คนอื่นไม่เห็น) · ส่วนความผูกพันซ่อนอยู่ ไม่มีออร่า · deploy ติดนาที GitHub Actions หมด
- เทสต์ DT-172/173 (เซิร์ฟเวอร์) + DT-98/99 (เพื่อนเห็นเลเวล + ท่าขี่) + DT-172/173 UI (ลูบ+เล่น → เลเวล 2 → ออร่า · ขี่ → ตัวเราซ่อน คนขี่อยู่บนสะโพก → รีโหลดยังขี่ → กลับเดินข้าง) · ⏳ ยังไม่ได้ลองบนมือถือจริง

## 1g) 🎒 คำอธิบายไอเทมในกระเป๋า + คู่มือ + "สงบ" → "จับ" (Kelvin 29 ต.ค.)
- กระเป๋า: ใต้ชื่อไอเทมมีคำอธิบายสั้น (`ITEM_HOW`) · คู่มือการเล่น (learn) หัวข้อใหม่ "ไอเทม: อาหาร แปรง ค้อน" · คำว่า "สงบ" ในเกมทั้งหมด → "จับ" (ปุ่ม จับสัตว์, จับได้แล้ว ฯลฯ คงคำว่า "ความสงบ"/"สงบใจ") · ข้อความจากเซิร์ฟเวอร์เปลี่ยนหลัง deploy Worker

## 1f) 🦕 "สมุดแทร็กเกอร์" → "สวนสัตว์" (Kelvin 29 ต.ค. ภาพหน้าจอสมุด "เปลี่ยนเป็น สวนสัตว์") + ห้าง ×3
- ชื่อทุกที่ในเกม (ปุ่มบนแถบ หัวหน้าต่าง ข้อความหลังสงบ/ขุด/ไข่ฟัก การสอน อารีน่า AR นโยบายความเป็นส่วนตัว) "สมุดแทร็กเกอร์/สมุด" → **"สวนสัตว์"** · ไอคอน 📖 → 🦕 · ในหน้าต่าง: "ในสวนแล้ว 3 จาก 35 สายพันธุ์" · "#1 ยังไม่มีในสวน" · "ในสวน 6 ตัว (ขุด 3)" · อังกฤษ = "Dino Zoo" · ลาว = "ສວນສັດ" · id ในโค้ด (`dt-dex…`, `/v1/dex`) เหมือนเดิม · ✅ **Kelvin ลองบนมือถือจริง 29 ต.ค.: ชื่อสวนสัตว์ขึ้นแล้ว**
- **ห้าง ×3 (Kelvin 29 ต.ค. "ตั้งค่าให้ในห้างทุกที่เกิดไดโนเพิ่มขึ้น 3 เท่า"): มีอยู่แล้วตั้งแต่ P2b (24 ต.ค.)** — เซลล์ "ย่านชุมชน" = OSM `shop=mall|department_store`, `amenity=marketplace`, `landuse=retail` + วงรอบห้าง/ตลาด (ไทย + ลาว, โหลด `zone_*` 23 ต.ค., รายเดือนวันที่ 6) → โอกาสเปิดรอยแยก × `HOT_BOOST` = **3** (ทั้งวัน กลางคืนก็ ×3 ไม่ลดเหลือ 0.3) · ห้างที่ OSM ไม่ได้ติดป้ายเป็นห้าง = ไม่ได้ ×3 · เปลี่ยนตัวคูณ = `HOT_BOOST` ใน wrangler.toml (ต้อง deploy Worker)

## 1e) 📷 AR วางบนพื้นหาพื้นง่ายขึ้น (Kelvin 29 ต.ค. ภาพหน้าจอในร้าน "ตำแหน่งวางพื้นไม่ขึ้น บางทีขึ้นยาก") — DT-171
- ต้นเหตุ: WebXR hit-test หาเฉพาะ "ระนาบ" ตามแนวกลางจอตรงไปข้างหน้า → ถือมือถือตั้งตรง (มองไปข้างหน้า) แทบไม่เจอ · หลุดเสี้ยววิ = วงหาย แตะแล้วขึ้น "ยังไม่เห็นพื้น" · ไม่มีทางสำรอง · คำแนะนำทับแถบสถานะ
- แก้ (`ar.js` `xrFloor`): หาทั้งระนาบ + จุดพื้นผิว (`entityTypes: plane, point`) · 2 แนว: กลางจอ + เอียงลง 30° · รับเฉพาะผิวหันขึ้นหรือต่ำกว่ามือถือ > 0.4 ม. (ไม่เอาผนัง) · วงค้าง 1.2 วิเมื่อหลุด · **หาไม่เจอ 3 วิ = วงสีส้ม "พื้นโดยประมาณ"** (ต่ำกว่ามือถือ 1.35 ม. หรือระดับพื้นที่เคยเจอ ตามแนวที่มอง · มองขนานพื้น = 2 ม. ข้างหน้า) แตะวางได้เลย · เจอพื้นจริง = วงสีฟ้า · คำแนะนำเว้นบน 40 px มีพื้นหลัง
- เทสต์ DT-121 (เฟรมปลอม: ยังไม่เจอ → ส้มที่ −1.35 → เจอจริงฟ้าที่ −1.1 → ค้าง → ส้มใช้ −1.1) · ✅ **Kelvin ลองบนมือถือจริง 29 ต.ค.: วางบนพื้นได้แล้ว**

## 1d) 🌦️ ฟ้าจริงบนหน้าหลัก: อากาศจริง + กลางวัน/กลางคืน (Kelvin 29 ต.ค. "ดึงสภาพอากาศจริงของผู้เล่นและกลางวันกลางคืนมาไว้ในหน้าหลักด้วย") — DT-170
- `web/sky.js` (`window.DinoSky`): **กลางวัน/เช้าตรู่/ใกล้ค่ำ/กลางคืน** จากมุมดวงอาทิตย์จริงที่ตำแหน่งผู้เล่น (สูตรย่อ NOAA คำนวณในเครื่อง ไม่ส่งตำแหน่งไปไหน · ≥ 8° = กลางวัน · < −4° = กลางคืน · ระหว่างนั้นดูว่าขึ้นหรือตก) อัปเดตทุกนาที · ก่อนล็อกอินใช้ตำแหน่งเริ่มต้น (ห้าแยกลาดพร้าว) จนกว่าได้ GPS
- **อากาศ:** ใช้อากาศจริงที่มีอยู่แล้ว (DT-104, MET Norway ช่อง ~50 กม. ต่อชั่วโมง มากับ `/v1/rifts`) → ฝน = เม็ดฝนตกบนแผนที่ (เหนือหมุด ใต้แผง) · เมฆมาก = ฟ้าหม่น · แดด (กลางวัน) = แสงจ้ามุมขวาบน · ก่อนล็อกอินยังไม่มีอากาศ (ต้องรู้ตำแหน่งที่เซิร์ฟเวอร์) — เพิ่ม endpoint สาธารณะได้เมื่อ deploy Worker ได้
- สีฟ้า: ชั้น `.dt-sky` (multiply) แทรกใน canvas container ของแผนที่ → ทาเฉพาะแผนที่ + ตัว 3 มิติ ไม่ทาหมุด/ปุ่ม · กลางคืนน้ำเงินเข้ม · ใกล้ค่ำส้ม · เช้าตรู่ชมพู
- ป้ายมุมซ้ายบน `#dt-skyhud`: "🌙 กลางคืนที่นี่" + "🌧️ ฝนตก 27°C" · แตะ = ผลต่อไดโนเสาร์ (wxNote ของเซิร์ฟเวอร์) + เครดิต MET Norway · ประหยัดแบต/ลดการเคลื่อนไหว = ฝนไม่ขยับ
- **ไดโนเสาร์เรืองแสงตอนกลางคืน (Kelvin 29 ต.ค. ภาพหน้าจอ 00:47 "โหมดกลางคืนให้ไดโนเสาร์เรืองแสง"):** กลางคืน/ใกล้ค่ำ ชั้นมืด `.dt-sky` เว้นวงรอบตัวไดโนเสาร์ 3 มิติทุกตัว (CSS mask ตามตำแหน่งบนจอ ~10 ครั้ง/วิ รวมตัวที่เดินเตร่) → ตัวสว่างกว่าแผนที่ + ชั้น `.dt-glow` (screen) แสงเรืองตามความหายาก (ธรรมดา ฟ้าเขียว · ไม่บ่อย ทอง · หายาก ม่วง) เต้นช้า ๆ (ประหยัดแบต/ลดการเคลื่อนไหว = ไม่เต้น) · กลางวันไม่มี · `nightGlow()` ใน dino.js + `DinoSky.glowAt`
- ทดสอบ/ถ่ายภาพ: `?clock=2026-10-29T22:00:00+07:00` บังคับเวลา · เทสต์ DT-170 (กลางวัน/ใกล้ค่ำ/เช้าตรู่/กลางคืน + ฝนจาก test hook) · ✅ **Kelvin ลองบนมือถือจริง 29 ต.ค.: ป้ายอากาศ + กลางคืนขึ้นแล้ว** (ฝนตกจริงบนแผนที่ยังไม่ได้เห็น)

## 1c) 🦖 ไดโนเสาร์ 3 มิติขยับได้ตอนซูมออก (Kelvin 29 ต.ค. ภาพหน้าจอ "ไดโนเสาร์ภาพนิ่งตอนซูม out ให้ใช้รูปไดโนเสาร์เคลื่อนไหวเหมือนตอนซูม in") — DT-169
- เดิม: ตัว 3 มิติขึ้นเฉพาะเมื่อตัวจริงยาว ≥ 28 px บนจอ (ตัวเล็กต้องซูม ~20–21) ต่ำกว่านั้นเป็นภาพการ์ตูนบนหมุด
- ตอนนี้: ตัว 3 มิติ (เดินเตร่ หายใจ ส่ายหาง อารมณ์ดุ/อาละวาด/เชื่อง) **ตั้งแต่ซูม 15** · ซูมออก = ขยายให้ยาวบนจอ ~46 px (`RIFT_PX` ใน dino.js, เท่าภาพเดิม) · ซูมเข้าจนตัวจริงใหญ่กว่านั้น = ขนาดจริงเหมือนเดิม · วงรอยแยก/พรสายรุ้ง 3 มิติใต้ตัวขยายแบบเดียวกัน · วงบนหมุด (CSS) ซ่อนเมื่อเป็น 3 มิติ (เดิมทับตัว) · แตะตัว 3 มิติ = เลือกรอยแยก (DT-165) ใช้ขนาดที่ขยายแล้ว
- ต่ำกว่าซูม 15 (มองทั้งเมือง) ยังเป็นภาพการ์ตูน · ไดโนเสาร์ตัวอย่างบนหน้าแรกก่อนล็อกอินยังเป็นภาพการ์ตูน (ยังไม่มีฉาก 3 มิติก่อนล็อกอิน)
- เทสต์ DT-67/68 (ซูม 16 = ตัว 3 มิติ ขยาย ×k วงอยู่ใต้ ภาพการ์ตูนซ่อน) · ✅ **Kelvin ลองบนมือถือจริง 29 ต.ค.: ซูมออกแล้วไดโนเสาร์ขยับได้** (เครื่องรุ่นเก่าที่มีหลายตัวพร้อมกันยังไม่ได้ลอง: สูงสุด 8 ตัวเท่าเดิม)

## 1b) 📱 `#dino-tiktok-play` คนเปิดจาก TikTok ไม่กด "เล่นเลย" (Kelvin 28 ต.ค. "ถ้าจะใช้ TikTok อีก ควรให้แชท dino dev ตรวจก่อน") — DT-168
**ตรวจแล้ว (ในเครื่อง · ยังไม่มีตัวเลขจริงของ TikTok ในแชทนี้: แชทเปิด /stats ไม่ได้):**
- ไม่ใช่โค้ดเก่าเกินเบราว์เซอร์ของ TikTok: ไฟล์เกมทุกไฟล์เป็น JavaScript รุ่น 2017 (ตรวจด้วย acorn) · เปิดด้วย user agent TikTok Android/iPhone ใน Chromium แล้วปุ่ม "เล่นเลย" ขึ้นและเล่นได้ (DT-166 UI)
- **ต้นเหตุที่น่าจะใช่ 1 — ตัวเลขเกินจริง:** โฆษณา TikTok โหลดหน้าปลายทางไว้ล่วงหน้าตอนโฆษณาเลื่อนผ่าน (ยังไม่มีคนเห็น) แต่เกมนับ "เปิดหน้า" ทันทีที่สคริปต์รัน → ผู้เข้าชม TikTok ที่ "ไม่กดอะไรเลย" ส่วนหนึ่งอาจไม่เคยเห็นหน้าเกม · **แก้:** นับเปิดหน้าเมื่อหน้าขึ้นจอจริง (`visibilityState`/`prerendering`)
- **ต้นเหตุที่เป็นไปได้ 2 — แตะแล้วเงียบ:** ถ้ามินิเกม (games.js) ยังไม่พร้อม `demo()` เดิมออกเงียบ ๆ และไม่นับการแตะ · **แก้:** นับการแตะก่อน + ขึ้น "เกมยังโหลดไม่ครบ…" + ส่ง client error `demo: games.js not ready (<แอป>)`
- **ตัวเลขใหม่ในตาราง "เปิดจาก (เบราว์เซอร์ในแอป)" ของ /stats:** `เห็นปุ่มเล่น` (ready: ปุ่มอยู่บนจอ = หน้าโหลดเสร็จจริงในแอปนั้น) · `อยู่ 15 วิ` (stay) → อ่านผล: ผู้เข้าชมมาก แต่เห็นปุ่มน้อย = หน้าโหลดไม่เสร็จในแอป · เห็นปุ่มแต่ไม่อยู่ 15 วิ = ปิดทันที (เนื้อหาโฆษณาไม่ตรงกับหน้า) · อยู่แต่ไม่กด = หน้าแรกไม่ชวนกด
- **ฝั่งเซิร์ฟเวอร์ (step ready/stay) ยังไม่ deploy:** GitHub Actions หมดนาที 28 ต.ค. (งานจบใน 2 วิ ไม่มี log) · หน้าเกมส่งไปแล้ว เซิร์ฟเวอร์เก่าตอบ 400 เงียบ ๆ (ไม่เสียอะไร) · ได้นาทีคืนแล้ว: dispatch api.yml deploy=true → health **p17**
- ก่อนใช้ TikTok อีก: Kelvin ทำ Cowork `#dino-tiktok-test` ด้านล่าง + ส่งภาพตาราง /stats แถว TikTok (7 วัน) → แชทนี้สรุปว่าติดที่ขั้นไหน

### คำสั่ง Cowork `#dino-tiktok-test` (Kelvin ทำเองบนมือถือ · คัดลอกทั้งก้อน)
```
งาน: ลองเปิดเกม DinoTrak จากแอป TikTok บนมือถือจริง ดูว่าปุ่ม "เล่นเลย" ขึ้นและกดเล่นได้ไหม (Kelvin สั่ง 28 ต.ค. 2569)
กติกา: ห้ามโพสต์สาธารณะ · ส่งลิงก์หาตัวเองเท่านั้น (ข้อความส่วนตัว) · ห้ามแตะงบโฆษณา · ห้ามพิมพ์รหัสผ่านแทน Kelvin
1. มือถือ Android ที่มี TikTok: ส่งข้อความส่วนตัวหาตัวเอง (หรือเพื่อนที่ Kelvin สะดวก) ว่า https://dinotrak.com/?utm_source=test&utm_campaign=tt-android
2. แตะลิงก์ในแอป TikTok · อัดหน้าจอ 30 วินาทีตั้งแต่แตะ
3. ภาพหน้าจอ 1: หน้าแรกที่ขึ้น (เห็นปุ่มส้ม "▶ เล่นเลย" โดยไม่ต้องเลื่อนไหม · มีหน้าเตือนของ TikTok ก่อนไหม)
4. แตะ "เล่นเลย" → ภาพหน้าจอ 2: หน้าสงบไดโนเสาร์ขึ้นไหม (หรือขึ้นข้อความ "เกมยังโหลดไม่ครบ")
5. ทำข้อ 1–4 ซ้ำบน iPhone ถ้ามี (ลิงก์ ...&utm_campaign=tt-iphone)
6. เปิด https://dinotrak.com/stats ใน Chrome (ล็อกอินแอดมินเอง) → ภาพหน้าจอ 3: ตาราง "เปิดจาก (เบราว์เซอร์ในแอป)" แถว TikTok + ตาราง "🧪 ลิงก์ทดสอบ"
7. ถ้าเคยยิงโฆษณา TikTok: บอกว่าเป็นโฆษณา (Spark Ads/ปกติ) หรือแค่ลิงก์ในโปรไฟล์ + ช่วงวันที่
รายงานกลับ: #dino-tiktok-test + ภาพหน้าจอ 1–3 + คลิปอัดจอ + มือถือรุ่นไหน
```

## 1a) 🎃 ธีมฮาโลวีน (Kelvin 28 ต.ค. 2569 "ปรับธีมในเกมและหน้าแรกที่ยังไม่ได้ login เป็นธีม halloween") — DT-167
- เปิดเอง **28 ต.ค. 00:00 – 1 พ.ย. 23:59 เวลาไทย** (**Kelvin 2 พ.ย. "เปลี่ยน halloween กลับเป็นปกติ" → ปิดแล้ว** · เดิม #อนุมัติ 29 ต.ค. ยืดถึง 9 พ.ย.) · `?theme=halloween` ยังเปิดดูได้ · คลิปหน้าแรก `play10.mp4` ยังเป็นภาพธีมฮาโลวีน แล้วกลับเป็นธีมนีออนเดิมเอง (สคริปต์เล็กใน `<head>` ของ `web/index.html` ใส่ class `hw` ที่ `<html>`) · `?theme=halloween` บังคับเปิด · `?theme=off` ปิด · เลื่อนวันจบ = แก้ `Date.UTC(2026, 10, 2, 17)` ในสคริปต์นั้น + ข้อความป้าย "ถึง 9 พ.ย." (th/en/lo)
- สี: `web/halloween.css` ส่วนบนสร้างจาก dino.css + look.css ด้วย **`python3 scripts/make-halloween.py`** (นีออนฟ้า → ส้มลูกอม · กรมท่า → ม่วงพาสเทล · ชมพู → ลาเวนเดอร์ · คัดลอกทุกบรรทัดที่เกี่ยวกับสี ลำดับ/น้ำหนัก selector เท่าเดิมด้วย `:where(html.hw)`) — **แก้ dino.css/look.css แล้วต้องรันสคริปต์ใหม่** (เทสต์ DT-167 ตรวจ `--check`)
- **แบบน่ารัก** (Kelvin 28 ต.ค. "แบบ halloween น่ารักๆ"): สีม่วงพาสเทล/ส้มลูกอม/ลาเวนเดอร์/มินต์ · ภาพ `web/img/hw-*.svg` (ฟักทองยิ้มแก้มแดง, ผีน้อย, ค้างคาวตากลม, พระจันทร์ยิ้ม, ลูกอม) · ป้าย "🎃 ฮาโลวีน · ถึง 9 พ.ย." บนหน้าแรก (ก่อนล็อกอิน) + ฟักทองโยก/ผีลอยที่มุมการ์ด · ค้างคาว 2 ตัวบินผ่าน + ผีน้อย + ลูกอมลอยบนแผนที่ (ปิดเมื่อประหยัดแบต / ลดการเคลื่อนไหว) · ฟักทองจิ๋วข้างไดโนเสาร์ทุกตัวบนแผนที่ · ขอบแผนที่ลาเวนเดอร์จาง · แผนที่โทนใบไม้ร่วง (`THEME` ใน dino.js) · ปุ่ม "เล่นเลย" เรืองส้ม-ชมพู · หน้าโหลด AaiixZ มีพระจันทร์ยิ้ม
- **คลิปฮาโลวีน 8 ฉาก (Kelvin 28 ต.ค. "อัดคลิปใหม่ทั้ง 8 ฉากเป็นธีมฮาโลวีน"):** อยู่หน้าคลิปเดิม https://claude.ai/artifact/477Ndc6Ydb3wL2tiobcWcY ปุ่ม "🎃 ชุดฮาโลวีน" (ไฟล์ `v/hw/DinoTrak-Halloween-<ฉาก>-9x16-60s.mp4`, ข้อความโพสต์เติมบรรทัดฮาโลวีน + `utm_campaign=halloween`) · อัดในเครื่องแชท (`CLIPS=1 CLIP_THEME=halloween ONLY=none npm test`) เพราะ Actions หมดนาที → **แผนที่พื้นเรียบ ไม่มีถนน** · ได้นาทีคืน: Run workflow "Gameplay clips" ใส่ theme = `halloween` ได้แผนที่จริง (ไฟล์ไป branch `clips` แล้วต้องอัปขึ้นหน้าคลิปเอง) · ใช้ได้ถึง 9 พ.ย.
- ไม่แตะ: ตัวไดโนเสาร์/ตัวละคร 3D, สีที่ผู้เล่นเลือกเอง, หน้า /stats /partner · คลิปที่อัดในช่วงนี้ (worker/test/clips.mjs) ออกมาเป็นธีมฮาโลวีนเอง
- ทดสอบในเครื่อง (Chromium จอ 384×830 + จอกว้าง) · ยังไม่ได้ดูบนมือถือจริง

## 0z) 💬 `#dino-line-store` สติกเกอร์ LINE เปิดขายแล้ว 3 ชุด (Kelvin อนุมัติ 28 ต.ค. 2569 00:52 · เลขา KOOL ส่ง)
- ชุด: DinoTrak Baby Dinos `37527101` · Baby Dinos 2 `37527901` · Baby Dinos 3 `37527920` (31 บาท+) · หน้ารวมผู้สร้าง `line.me/S/shop/sticker/author/6775207`
- ร้านค้าเกม → "💬 สติกเกอร์ LINE ไดโนแทร็ก": 3 ปุ่ม "เปิดใน LINE" → `https://line.me/S/sticker/<ID>` (มือถือเปิดแอป LINE · คอมเปิด LINE STORE) · ไม่ขายในเกม ไม่ใช้อำพัน · ซ่อนในแอป Android (`data-noapp`) · ไทย/อังกฤษ/ลาว (ชื่อชุดเป็นชื่อเฉพาะ ไม่แปล)
- เปิดด้วย config `stickers_on` (migration **0031** = เปิด) · /stats → "💬 สติกเกอร์ LINE ในร้านค้าเกม": ตรวจหน้าร้าน / เปิด (ตรวจหน้า LINE STORE ก่อน ถ้ายัง 404 ไม่เปิด) / เปิดเลย / ปิด · `/v1/admin/stickers`
- ตรวจก่อน push (28 ต.ค. ~01:00 ผ่าน net.http_get): store.line.me/stickershop/product/<ID>/th = 200 "DinoTrak Baby Dinos" ครบ 3 ชุด · line.me/S/sticker/37527101 = 200 · **หน้ารวมผู้สร้างยัง 404** (ทั้ง line.me/S/shop/sticker/author/6775207 และ store.line.me/stickershop/author/6775207/th) → ลิงก์ "ดูสติกเกอร์ทั้งหมด" ซ่อนไว้ (`hidden` ใน web/index.html) หน้าขึ้นแล้วค่อยเอาออก
- เทสต์ `#dino-line-store` (ร้าน LINE ปลอม 404/200 · ลิงก์ · data-noapp · force) · ยังไม่ได้แตะลิงก์บนมือถือจริงว่าเปิดแอป LINE

## 0y) 🔧 `#dino-inapp-fix` แก้ผล `#dino-inapp-test` (Kelvin มือถือจริง Samsung Galaxy จอพับ 27 ต.ค. 20:30–21:25) — DT-166
- ผ่านแล้วบนเครื่องจริง: FB/Messenger → CONTINUE → Chrome (iab=facebook) → ตัวอย่าง → Google → ยินยอม → มินิโมเคอร์เซอร์ในสมุด ✅ · LINE → เบราว์เซอร์จริง ✅ · YouTube → Samsung Internet + Google One Tap ✅ · /stats "เปิดจาก" ✅
- **แก้ 1 TikTok Android** ขึ้น "Open this link in your browser" ทุกครั้ง (ต้นเหตุ: หัวหน้าเว็บสั่ง intent:// ทันที TikTok บล็อก) → เอา TikTok ออกจากการเด้งอัตโนมัติ · บน TikTok ไม่มีลิงก์ intent/googlechrome/x-safari เลย · แถบเหลือง = "📋 คัดลอกลิงก์" (แล้ววางใน Chrome) · การ์ดเข้าสู่ระบบ: อีเมลเป็นปุ่มหลัก + "📋 คัดลอกลิงก์ แล้ววางใน Chrome" · หลังชนะตัวอย่าง: อีเมลขึ้นก่อน
- **แก้ 2 Messenger Android** "You're leaving our app" → GO BACK = จอขาว · ต้นเหตุที่ `inapp=1` ไม่ช่วย: การ์ดลิงก์ของ Messenger เปิด `og:url` (https://dinotrak.com/ ไม่มี query) จึงวนเข้าการเด้งทุกครั้ง · แก้: หลังสั่ง intent ถ้าหน้ายังเห็นอยู่ (ไม่ได้ไป Chrome) 1.5 วิ (หรือ 0.6 วิหลังกล่องเตือนปิด, รอกล่องได้ ≤ 20 วิ) → โหลดหน้าเดิม + `inapp=1` → เกม + แถบเหลือง + อีเมล · แถบเหลือง Android FB/IG เขียน "ถ้าขึ้นกล่องเตือน ให้กด CONTINUE"
- **แก้ 4** แถบติดตั้งขึ้น "ติดตั้งแอป RRevX" → ใช้ชื่อจาก meta `apple-mobile-web-app-title` ("DinoTrak AaiixZ") เสมอ (`web/pwa.js`)
- **แก้ 5** /stats ตาราง "🧪 ลิงก์ทดสอบ (utm_source=test)" แสดงทุกแถว แม้คนเดียว (แยกแอป/ระบบ/แคมเปญ)
- 3 อีเมล: Kelvin เห็นปุ่มอีเมลใน TikTok แล้ว = `#dino-email-key` เปิดแล้ว → เทสต์ใน `#dino-inapp-test2`
- ไม่ใช่งาน dev → แชท dino-post: YouTube Shorts กดลิงก์ในคำอธิบายไม่ได้ → ลิงก์ที่หน้าช่อง/คอมเมนต์ปักหมุด
- เทสต์: DT-166 UI (TikTok ไม่มี intent/ปุ่มคัดลอก · Messenger กลับมาแล้วหน้าเกมขึ้นเองพร้อม inapp=1) · DT-166 (แถวทดสอบ)
- ✅ **`#dino-inapp-test2` ผ่าน (Kelvin มือถือจริง 27 ต.ค.)** → พร้อมจ้างครีเอเตอร์ TikTok ได้ในเรื่องลิงก์ · iPhone: ดูรายงานของ Kelvin/Cowork ว่าได้เทสต์หรือยัง

### คำสั่ง Cowork `#dino-inapp-test2` — เทสต์ซ้ำหลังแก้ (Kelvin บนมือถือ · Cowork จดผล)
```
งาน: ลอง dinotrak.com จากแอปบนมือถือจริงอีกรอบ หลัง #dino-inapp-fix
กติกา: ส่งลิงก์ให้ตัวเอง/ข้อความส่วนตัวเท่านั้น ห้ามโพสต์สาธารณะ · Kelvin พิมพ์อีเมล/รหัสเอง · ภาพหน้าจอทุกข้อ
ลิงก์ทดสอบ: https://dinotrak.com/?utm_source=test&utm_campaign=inapp2
1. TikTok Android: ส่งลิงก์ใน DM → แตะ → ต้องเห็นเกม + แถบเหลือง "📋 คัดลอกลิงก์" (ไม่ขึ้น "Open this link in your browser")
   → แตะ "▶ เล่นเลย" จนชนะ → หน้า "สงบสำเร็จ!" ปุ่มบนสุดต้องเป็น "✉️ เก็บเข้าสมุด · เข้าสู่ระบบด้วยอีเมล"
   → ใส่อีเมล Kelvin → จดว่ารหัสมาถึงในกี่วินาที อยู่กล่องจดหมายหรือจดหมายขยะ → ใส่รหัส → ยินยอม → สมุดมีไดโนเสาร์ตัวแรกไหม
   → ถ้าใช้อีเมลเดียวกับบัญชี Google ที่เคยเข้า (หลังวันนี้) ต้องเห็นแทร็กเกอร์คนเดิม (รหัส 8 ตัวใต้ชื่อตรงกัน)
2. Messenger Android: ส่งลิงก์ให้ตัวเอง → แตะ → ขึ้น "You're leaving our app" → กด GO BACK → รอ 2–3 วิ → ต้องเห็นหน้าเกม + แถบเหลือง (ไม่ใช่จอขาว)
   → "✉️ เข้าสู่ระบบด้วยอีเมล" ใช้ได้ไหม · ลองอีกรอบกด CONTINUE → ไป Chrome ไหม
3. iPhone (ถ้ามีเครื่อง): FB / TikTok / LINE → แถบเหลือง → iPhone ใน FB = "วิธีเปิด" (ภาพ •••) · TikTok = "📋 คัดลอกลิงก์" · อีเมลใช้ได้ไหม
4. Chrome บน Android: เปิด dinotrak.com → ถ้ามีแถบ/ปุ่มติดตั้ง ต้องเขียน "DinoTrak" ไม่ใช่ "RRevX"
5. คอมพิวเตอร์ (แอดมิน): https://dinotrak.com/stats → ตาราง "🧪 ลิงก์ทดสอบ (utm_source=test)" → ภาพหน้าจอ (ต้องเห็นแถว inapp2 ของแต่ละแอป)
รายงานกลับ: #dino-inapp-test2 ผ่าน/ไม่ผ่าน ทีละข้อ + รุ่นมือถือ + ภาพหน้าจอ
```

## 0x) ปุ่ม Google ซ้อนหลังออกจากระบบ (Kelvin 27 ต.ค. ภาพหน้าจอ: 3 ปุ่ม) — แก้แล้ว `dff671a`
- `DTAuth.mount()` วางปุ่มใหม่แทนปุ่มเดิม (เดิมเพิ่มทีละปุ่มทุกครั้งที่กลับหน้าเข้าสู่ระบบ) · เทสต์ "Google button only once"
- ✅ **Kelvin ลองบนมือถือจริงแล้ว ผ่าน (27 ต.ค.)** · แตะตัวไดโนเสาร์แล้วปุ่มสงบสัตว์ขึ้น (DT-165, 0v) ก็ผ่านบนมือถือจริงแล้ว

## 0w) 📲 `#dino-inapp-login` เข้าสู่ระบบจากเบราว์เซอร์ในแอป (Kelvin อนุมัติ 27 ต.ค. 18:23 · เลขา KOOL ส่ง · เป้าขึ้นจริงภายใน 3 พ.ย.) — DT-166
- **ปัญหา (/stats 21–27 ต.ค.):** ในแอป FB 28 · IG 12 · อื่น 10 คน → ล็อกอิน 0 · Android ปุ่ม Google โหลดไม่ได้ 79/439 (18%) · เปิดหน้า 594 → เล่นตัวอย่าง 10 (2%) · error `_META.IABInnerFrame` (2) `webkit.messageHandlers` (1) · โฆษณา Meta ฿229 → 121 → ล็อกอิน 1 (หยุดแคมเปญแล้ว)
  - ⚠️ ตัวเลข "เล่นตัวอย่าง 2%" นับทั้งสัปดาห์ แต่ปุ่ม "▶ เล่นเลย" เพิ่งขึ้น 27 ต.ค. (DT-130) → ต้องดูเฉพาะวันที่ 27 ต.ค. เป็นต้นไป
- **ทำแล้ว:**
  1. แถบบนสุดในแอป (FB/IG/Messenger/TikTok/LINE): "📲 เปิดใน Chrome/Safari เพื่อเก็บความคืบหน้า" · Android = ปุ่ม "เปิด Chrome" (intent) · iPhone = "วิธีเปิด" → ภาพสอน ••• มุมขวาบน → "เปิดในเบราว์เซอร์" + ปุ่ม Safari (`x-safari-https://`) / Chrome (`googlechromes://`) + คัดลอกลิงก์ · LINE = `openExternalBrowser=1` (มีแล้ว) · ลิงก์พก utm เดิม + `iab=<แอป>` (+ `utm_source=<แอป>` ถ้าไม่มี) · Android ยังลองกระโดดไป Chrome เองตอนเปิดหน้า (เหมือนเดิม)
  2. "▶ เล่นเลย" เล่นในแอปได้ครบ ไม่ใช้ Google (ทดสอบ FB Android: เล่น → ชนะ → เก็บเข้าสมุด) · อยู่ในจอแรก 360×560 · แถบไม่บังไดโนเสาร์/แผงล่าง · หลังชนะ: "เปิดใน Chrome เพื่อเก็บเข้าสมุด" (พก dw=1) หรือ "เก็บเข้าสมุด · เข้าสู่ระบบด้วยอีเมล"
  3. **เข้าสู่ระบบด้วยอีเมล (รหัส 6 หลัก)** — ไม่ใช้ Supabase (ระบบอีเมลในตัวของ Supabase ส่งได้แค่อีเมลทีม ต้องตั้ง SMTP เองอยู่ดี) → เซิร์ฟเวอร์เกมส่งเองผ่าน **Resend** · อีเมลเดียวกับ Google = ผู้เล่นคนเดิม (ล็อกอิน Google จำค่าแฮชอีเมลตั้งแต่รอบนี้ · ⚠️ ผู้เล่น Google เดิมต้องกดเข้าด้วย Google อีก 1 ครั้งก่อน อีเมลถึงจะพาไปคนเดิม — เราไม่เคยเก็บอีเมล จึงย้อนเติมไม่ได้) · ไม่เก็บอีเมล · ยินยอม/อายุ/โหมดเด็กถามหลังเข้าเหมือน Google · โผล่เฉพาะในแอป หรือเมื่อปุ่ม Google โหลดไม่ได้ · **✅ เปิดแล้ว 27 ต.ค. 2569 (`#dino-email-key` เสร็จ ดูด้านล่าง)** — `/v1/auth/methods` ตอบ `email: true`
  4. error ที่แอปฉีดเอง (`_META`, `IABInnerFrame`, `messageHandlers`, …) ถูกกันไว้ใน `<head>` ไม่รายงาน ไม่กระทบเกม (นับไว้ใน `window.__dtNoise`)
  5. /stats → ตาราง "เปิดจาก (เบราว์เซอร์ในแอป)" แยกแอป + ระบบ: เล่นตัวอย่าง · ชนะ · แตะเปิดเบราว์เซอร์ · ขอรหัสอีเมล · เข้าสู่ระบบ · ยินยอม + แถว "→ ออกมาเบราว์เซอร์" · ผลเข้าสู่ระบบแยก "อีเมล (รหัส 6 หลัก)"
- migration **0030** (`email_codes`, `email_sends`, `visits.from_app`, config `email_login`) · privacy เพิ่มแถวอีเมล + Resend (ไม่เปลี่ยนเลขฉบับยินยอม) · workflow ใส่ `RESEND_API_KEY` จาก GitHub secret `DINO_RESEND_API_KEY`
- เทสต์: DT-166 (รหัสอีเมล: คนเดิมกับ Google, ผิด/ใช้ซ้ำ/ผิด 5 ครั้ง/นาทีละครั้ง, ยินยอม u10) · DT-166 UI (UA FB/IG/TikTok Android+iPhone, LINE Android · FB Android เล่น→อีเมล→ยินยอม→อยู่ในสมุด · /stats)
- **ยังไม่ได้ลองบนมือถือจริงทุกข้อ** (ทดสอบแค่ Chromium + user agent) · ปุ่ม Safari `x-safari-https://` ได้เฉพาะ iOS บางรุ่น · TikTok/IG บน iPhone ปุ่ม ••• อาจอยู่ตำแหน่งต่างกัน

### ✅ `#dino-email-key` เสร็จ 27 ต.ค. 2569 (แชท Cowork · Kelvin วางกุญแจเอง)
- Resend: บัญชีเดิมของ Kelvin (wanchalerml7, ใช้ส่งเมล Bisedd อยู่แล้ว) · แผนฟรี $0 (3,000 ฉบับ/เดือน) · โดเมน **dinotrak.com = Verified** · Region Tokyo (ap-northeast-1) · ผู้ส่ง `login@dinotrak.com`
- Cloudflare dinotrak.com เพิ่ม 4 ระเบียน (DNS only): TXT `resend._domainkey` (DKIM) · CNAME `rsend` → rsend-apne1.forge.rmta.net · CNAME `send` → send.forge.rmta.net · TXT `_dmarc` = `v=DMARC1; p=none;` · **ไม่ได้ใส่ MX** (รับเมลไม่ได้ ตั้งใจ — ใช้แค่ส่ง)
- กุญแจ `dinotrak-login` (Sending access, เฉพาะ dinotrak.com) → GitHub secret `DINO_RESEND_API_KEY` → `api.yml` run 40510651837 (#39) เขียว 21m47s · ขั้น "Email key (when set)" = `RESEND_API_KEY set`
- ทดสอบส่งจริง: `POST /v1/auth/email/start` ไป wanchalerml7@gmail.com → `sent: true` → ถึงใน **กล่องหลัก (Primary) + Important** ภายในไม่กี่วินาที ไม่ตกสแปม · ยังไม่ได้ใส่รหัสล็อกอินจริง (ข้อ 7 ของ `#dino-inapp-test` ยังค้าง)
- วิธีที่ใช้ได้: Resend หน้า Add domain ตัดค่า DKIM ในตาราง (`[…]`) → อ่านค่าเต็มจาก `fetch('/api/trpc/domains.getById?batch=1&input=…')` ในหน้า resend.com · ช่อง Domain ตอนสร้างกุญแจขึ้นเฉพาะโดเมนที่ Verified แล้ว · บนเบราว์เซอร์คอมปกติปุ่มอีเมลซ่อน (ตามออกแบบ: โผล่เฉพาะในแอป/Google ล้ม)

### คำสั่ง Cowork `#dino-inapp-test` — ลองเปิดลิงก์จากแอปจริง (Kelvin ทำบนมือถือ · Cowork จดผล)
```
งาน: ลอง dinotrak.com จากเบราว์เซอร์ในแอป Facebook และ TikTok บนมือถือจริง (Android และ iPhone ถ้ามี)
กติกา: ห้ามโพสต์สาธารณะ (ส่งลิงก์ให้ตัวเองใน Messenger / ข้อความส่วนตัวเท่านั้น) · ห้ามพิมพ์รหัสผ่านแทน Kelvin · ถ่ายภาพหน้าจอทุกข้อ
1. ส่งลิงก์ https://dinotrak.com/?utm_source=test&utm_campaign=inapp ให้ตัวเองใน Messenger → แตะเปิดในแอป Facebook/Messenger
2. Android: หน้าเด้งไป Chrome เองไหม? (ถ้าเด้ง = ดี จดไว้) · ถ้ายังอยู่ในแอป: ต้องเห็นแถบเหลืองบนสุด "📲 เปิดใน Chrome/Safari เพื่อเก็บความคืบหน้า" → แตะ "เปิด Chrome" → เปิด Chrome ไหม?
3. iPhone: แถบเหลือง → "วิธีเปิด" → ทำตามภาพ (••• มุมขวาบน → เปิดในเบราว์เซอร์) → ไป Safari ไหม? ลองปุ่ม "เปิดใน Safari" ด้วย
4. ในแอป (ก่อนออก): แตะ "▶ เล่นเลย" → เล่นจนสงบสำเร็จ → หน้า "สงบสำเร็จ!" มีปุ่มอะไรบ้าง → แตะ "เปิดใน Chrome เพื่อเก็บเข้าสมุด" (iPhone: "วิธีเปิดใน Safari")
5. ใน Chrome/Safari: เข้าสู่ระบบด้วย Google (Kelvin กดเอง) → ยินยอม → สมุดมีไดโนเสาร์ตัวแรกไหม
6. ทำข้อ 1–4 ซ้ำด้วย TikTok (ส่งลิงก์ในข้อความส่วนตัว TikTok หรือแตะลิงก์ในโปรไฟล์ @aaiixz_dinotrak ถ้ามี)
7. (หลัง #dino-email-key เสร็จ) ในแอป FB: "✉️ เข้าสู่ระบบด้วยอีเมล" → ใส่อีเมล Kelvin → ได้รหัสในอีเมลไหม (กี่วินาที, อยู่ในจดหมายขยะไหม) → ใส่รหัส → เข้าได้ไหม → ถ้าใช้อีเมลเดียวกับ Google ต้องเห็นแทร็กเกอร์คนเดิม
8. คอมพิวเตอร์ (บัญชีแอดมิน): https://dinotrak.com/stats → "เปิดจาก (เบราว์เซอร์ในแอป)" → ภาพหน้าจอ
รายงานกลับ: #dino-inapp-test ผ่าน/ไม่ผ่าน ทีละข้อ + รุ่นมือถือ + ภาพหน้าจอ
```

## 0v) แตะตัวไดโนเสาร์แล้วปุ่มสงบสัตว์ขึ้นเลย (Kelvin 27 ต.ค. ภาพหน้าจอมือถือ "จิ้มที่ตัวสัตว์แล้วให้ปุ่มสงบสัตว์ขึ้นมาเลย") — DT-165
- ต้นเหตุ: ตอนซูมใกล้ ตัว 3 มิติยืนสูงเหนือหมุด หมุดเหลือแค่วงที่พื้น → แตะตัวโดนแผนที่ แผงล่างแค่ย่อลง
- แก้: แตะตัว 3 มิติ = เลือกตัวนั้น (กรอบรอบตัวบนจอตามความยาวจริง) · ปุ่มลอย "💗 สงบสัตว์" / "⛏️ ขุดฟอสซิล" เหนือแผงล่างทันทีที่เลือก (ยังไม่ถึงระยะ = "🚶 เดินเข้าไปอีก N ม." กดไม่ได้) · เทสต์ใน DT-67/68 UI
- ✅ Kelvin ลองบนมือถือจริงแล้ว ผ่าน (27 ต.ค.)

## 0u) 🏟️ P13 อารีน่า (`#dino-next` ข้อ 4 · `docs/AR-PVP-PLAN.md` ข้อ 2 · กติกา Q28–Q31 Kelvin ยืนยัน 25 ต.ค.) — DT-160…164 · **ปิดอยู่**
- **ทำแล้ว:** เซิร์ฟเวอร์ Durable Object `Arena` (WebSocket) + migration **0029** (`arena_matches`, `arena_queue`, config `arena_mode` = **off**) · ค่าพลังจากข้อมูลสายพันธุ์จริง · ถิ่นริมน้ำ > ทุ่งโล่ง > ป่าทึบ > ริมน้ำ · 4 ท่า (ธรรมดา/ตามอาหาร/ตั้งรับ/พิเศษชาร์จ 3) + เปลี่ยนตัว · เทิร์น 15 วิ ไม่เลือก = ท่าธรรมดา · หลุดกลับได้ใน 60 วิ ไม่งั้นแพ้ · ชนะ 50 XP + 10 เหรียญอารีน่า / แพ้ 15 XP + 2 (รางวัล 5 ไฟต์/วัน · ไม่มีอำพัน) · เพื่อนท้าได้ทุกที่ · คนแปลกหน้าเฉพาะที่ศูนย์เดียวกัน (ยืนใกล้ศูนย์) · ต่ำกว่า 10 ปี = เพื่อนเท่านั้น · ไม่มีแชท
- **หน้าเกม (DT-164):** ปุ่ม 🏟️ ข้างปุ่มเพื่อน โผล่เฉพาะเมื่อเซิร์ฟเวอร์บอกว่าเปิดให้บัญชีนี้ · `web/arena.js` (ท้าเพื่อน/รับคำท้า/หาคู่ที่ศูนย์ → เลือก 3 ตัวจากสมุด → สนาม แถบพลัง ถิ่น ชาร์จ นับถอยหลังจากนาฬิกาเซิร์ฟเวอร์) · ไทย/อังกฤษ/ลาว
- **สวิตช์:** /stats → "🏟️ อารีน่า (P13)" = ปิด / เฉพาะผู้ทดสอบ (ใส่รหัสผู้เล่น 8 ตัว คั่นจุลภาค · แอดมินเห็นด้วย) / เปิดทุกคน (ถามยืนยันก่อน)
- **privacy + ความยินยอม:** ร่างไว้ที่ `docs/ARENA-PRIVACY-DRAFT.md` (ยังไม่ขึ้นจริง ไม่เปลี่ยนเลขฉบับยินยอม) → **รอ Kelvin อนุมัติ** + ทนายดูเรื่องเด็ก (dino-07)
- เทสต์: DT-160…163 (เครื่องยนต์ต่อสู้ ไฟต์จริงผ่าน WebSocket ผลตรงกันทั้งสองฝั่ง หลุด 60 วิ คนแปลกหน้า/เด็ก) · DT-164 UI 2 หน้าจอ 384×830 สู้จนจบ + สวิตช์ใน /stats
- **ยังไม่ได้ทดสอบบนมือถือจริง 2 เครื่อง** → คำสั่ง Cowork ด้านล่าง

### คำสั่ง Cowork `#dino-arena-test` — สู้ 2 เครื่อง (Kelvin + มือถือเครื่องที่ 2 · บัญชี Google คนละบัญชี)
```
งาน: ลองอารีน่า DinoTrak บนมือถือจริง 2 เครื่อง (เปิดเฉพาะผู้ทดสอบ ไม่เปิดให้ทุกคน)
กติกา: ห้ามพิมพ์รหัสผ่าน/2FA แทน Kelvin (ให้ Kelvin ล็อกอินเอง) · ห้ามกด "เปิดทุกคน" · ห้ามโพสต์/แชร์ภาพออกไปสาธารณะ · เมนูไม่ตรงอย่าเดา ให้ถาม Kelvin
1. เครื่อง A และ B: เปิด https://dinotrak.com ใน Chrome → Kelvin ล็อกอินเอง (คนละบัญชี) → จดรหัสผู้เล่น 8 ตัวที่อยู่ใต้ชื่อของแต่ละเครื่อง
2. ถ้ายังไม่เป็นเพื่อนกัน: เครื่อง A เปิด 👥 เพื่อน → คัดลอกรหัสเพื่อน → เครื่อง B เพิ่มเพื่อน → เครื่อง A กดรับ
3. คอมพิวเตอร์ (บัญชีแอดมิน, Chrome): เปิด https://dinotrak.com/stats → หัวข้อ "🏟️ อารีน่า (P13)" → สถานะ "เฉพาะผู้ทดสอบ" → ใส่รหัส 8 ตัวของ A และ B คั่นด้วยจุลภาค → บันทึก → ภาพหน้าจอ
4. ทั้งสองเครื่อง: รีเฟรชหน้าเกม → ต้องเห็นปุ่ม 🏟️ มุมบน (ถ้าไม่เห็น: รอ 1 นาทีแล้วรีเฟรช · ตอนเลือกทีมต้องมีไดโนเสาร์ในสมุดอย่างน้อย 3 ชนิด)
5. เครื่อง A: 🏟️ → "⚔️ ท้า" ข้างชื่อ B · เครื่อง B: 🏟️ → "⚔️ รับคำท้า"
6. ทั้งสองเครื่อง: เลือก 3 ตัว → "⚔️ ลงสนาม" → กดท่าไปเรื่อย ๆ จนจบ (ลอง 🛡️ ตั้งรับ, 🔄 เปลี่ยนตัว, 🌟 ท่าพิเศษเมื่อชาร์จครบ 3)
7. ระหว่างไฟต์ ลองปิด Wi-Fi/เน็ตเครื่อง B ประมาณ 20 วินาทีแล้วเปิดใหม่ → ต้องกลับเข้าไฟต์เดิมได้
8. จบไฟต์: ภาพหน้าจอทั้งสองเครื่อง (เครื่องหนึ่ง "🏆 ชนะ!" อีกเครื่อง "แพ้แล้ว" ผลต้องตรงกัน)
9. ไฟต์ที่ 2: เครื่อง B ปิดหน้าเกมเลยเกิน 60 วินาที → เครื่อง A ต้องขึ้น "ชนะ (อีกฝ่ายหลุดเกิน 60 วินาที)"
10. คอมพิวเตอร์: /stats → อารีน่า → ตั้งกลับเป็น "ปิด" (หรือคงไว้ถ้า Kelvin สั่ง) → ภาพหน้าจอ
รายงานกลับ: #dino-arena-test ผ่าน/ไม่ผ่าน + รุ่นมือถือทั้งสองเครื่อง + ภาพหน้าจอข้อ 3, 8, 9 + ข้อที่สะดุด
```

## 0t) 🏪 `#dino-partner-portal` หลังบ้านร้านพาร์ตเนอร์ (Kelvin 27 ต.ค. 06:00 · สเปก KOOL ใน repo rrevx `docs/handover-dino.md`) — DT-146…149
- **ทำแล้ว:** migration **0028** (`partner_invites` เก็บแค่ hash, `partner_users`, `partner_hours`) · `worker/src/portal.ts` · `/v1/partner/join|mine|report` (ต้องยินยอม + 20 ปีขึ้นไป · ตรวจว่าเป็นบัญชีของร้านทุกคำขอ) · /stats ตารางร้าน: ปุ่ม "สร้างรหัสเชิญเจ้าของร้าน" (โชว์รหัสครั้งเดียว) + "ถอนสิทธิ์ <8 ตัวแรก>" · หน้า `web/partner.html` + `partner.js` (dinotrak.com/partner) · นับรายชั่วโมงตอนนับคนเข้าร้านเดิม (DT-143) · นโยบายความเป็นส่วนตัวเพิ่ม "รายชั่วโมง (<3 ปิดบัง) · เจ้าของร้านดูตัวเลขรวมของร้านตัวเองได้" (ไม่เปลี่ยนเลขฉบับยินยอม)
- **ตัดสินเพิ่มเอง:** "คนไม่ซ้ำ 7/30 วัน/ทั้งแพ็กเกจ" นับเป็น **คน-วัน** (เก็บแค่จำนวนต่อวัน ไม่มีรหัสคน จึงรวมข้ามวันแบบไม่ซ้ำไม่ได้) · ปุ่ม Google หน้าร้านใช้ป๊อปอัป ถ้าป๊อปอัปไม่ขึ้นแล้วไปทาง redirect จะกลับมาที่หน้าเกม → เปิด dinotrak.com/partner อีกครั้ง (session เดียวกัน)
- เทสต์: DT-146…148 (เชิญ/ผูก/ตัวพิมพ์เล็ก-ขีดไม่เป็นไร/ใช้ซ้ำ/หมดอายุ/รหัสผิด/ต่ำกว่า 20/ครบ 3/ร้าน A↔B 403/<3 แล้ว 3 โชว์จริง/CSV/ถอนสิทธิ์ตรงบัญชี) · DT-149 UI มือถือ 384×830 + อังกฤษ/ลาวไม่เหลือภาษาไทย
- **ยังไม่ได้ทดสอบกับร้านจริง** → คำสั่ง Cowork ด้านล่าง

### คำสั่ง Cowork `#dino-partner-test` — หลังบ้านร้านพาร์ตเนอร์ (Kelvin · บัญชีแอดมิน + บัญชี Google ที่ 2)
> **กติกา:** Kelvin ล็อกอินเอง ห้ามพิมพ์รหัสผ่าน/2FA แทน · ห้ามจ่ายเงิน · ห้ามโพสต์ · ภาพหน้าจอทุกข้อ · รหัสเชิญอย่าส่งในที่สาธารณะ
> 1. `https://dinotrak.com/stats` (บัญชีแอดมิน) → หัวข้อร้านพาร์ตเนอร์ → เพิ่มร้านทดสอบที่บ้าน (ชื่อ "ร้านทดสอบบ้าน", ระดับ ขุดฟอสซิล, พิกัดบ้าน, วันนี้ → +30 วัน) → บันทึก
> 2. แถวร้านนั้น → "สร้างรหัสเชิญเจ้าของร้าน" → 📸 รหัส 8 ตัว (จดไว้ อย่าโพสต์)
> 3. มือถือเครื่องที่ 2 / บัญชี Google ที่ 2 (อายุ 20+ และเคยกดยินยอมในเกมแล้ว ถ้ายังให้เปิด dinotrak.com กดยินยอมก่อน) → เปิด `https://dinotrak.com/partner` → เข้าสู่ระบบ → ใส่รหัส → 📸 หน้ายอดร้าน
> 4. เปิดหน้าเกม (บัญชีไหนก็ได้) เดินเข้าใกล้ร้านทดสอบ (ไม่เกิน 60 ม.) รอ 1–2 นาที → กลับหน้า partner → 📸 "วันนี้ 1" + ช่วงเวลาที่คนมาแสดง "<3"
> 5. ลอง "ขอแก้ไข" ส่งข้อความทดสอบ → ที่ /stats หัวข้อแจ้งปัญหาต้องเห็นข้อความ "[ร้านพาร์ตเนอร์ #…]"
> 6. /stats → "ถอนสิทธิ์ …" → หน้า partner ของบัญชีที่ 2 ต้องขึ้นช่องใส่รหัสอีกครั้ง · ปิดร้านทดสอบ (ติ๊ก "เปิด" ออก)
> **รายงาน `#dino-partner-test`:** ข้อ 1–6 ผ่าน/ไม่ผ่าน + ภาพหน้าจอ

## 0s) ⚡ `#dino-first60` แก้ 60 วินาทีแรก (Kelvin อนุมัติ 27 ต.ค. 05:26 · เลขา KOOL ส่ง · repo rrevx `docs/handover-dino.md` หัวข้อเดียวกัน) — DT-130 + เลเวล 1–10 ง่าย DT-131 + ตารางแบ่งหน้า DT-132
- **ก่อน (26 ต.ค.):** เปิดเว็บ 53 → กดเริ่ม 5 (9%) → เข้าสู่ระบบ 4 → ยินยอม 1 → จบการสอน 2 · คอม 35 คน (66%) · **เป้า 2 พ.ย.: เปิดเว็บ→เริ่มเล่น ≥ 40% · จบการสอน ≥ 60% ของคนที่เริ่ม**
- **ทำแล้ว (ตามลำดับในคำสั่ง):**
  1. หน้าแรก: แผนที่ห้าแยกลาดพร้าว + ไดโนเสาร์ตัวอย่าง (ภาพ 2D เบา กระโดดเบา ๆ "แตะเพื่อสงบ!") · หน้าโหลด AaiixZ 1.4 → 0.7 วิ · การ์ดเหลือหัวข้อ 1 บรรทัด + คำอธิบาย 1 บรรทัด (ข้อความเก่าย่อเหลือบรรทัดเล็กใต้ปุ่ม)
  2. ปุ่มหลักปุ่มเดียว "▶ เล่นเลย (ไม่ต้องสมัคร)" = มินิเกมสงบตัวอย่างทันที (ในเครื่อง ไม่ล็อกอิน ไม่ใช้ GPS)
  3. ชนะ → หน้าต่าง "สงบสำเร็จ! 🎉 เก็บเข้าสมุด · เข้าสู่ระบบด้วย Google" → หลังยินยอม `POST /v1/tutorial/demo` เซิร์ฟเวอร์ใส่มินิโมเคอร์เซอร์เข้าสมุด (ครั้งเดียว ก่อนจับตัวแรก) การสอนข้ามไป "เปิดสมุด" · ในแอปแชท: ปุ่ม "เปิดใน Chrome เพื่อเก็บเข้าสมุด" (ลิงก์มี `dw=1` เพราะที่เก็บของแอปกับ Chrome แยกกัน) · ก่อนยินยอมเก็บแค่ `dino_demo` ในเครื่อง ไม่มีข้อมูลส่วนตัว/ตำแหน่ง
  4. ไม่แตะ GPS เลยก่อนเข้าสู่ระบบ + ยินยอม (เดิมเริ่มเองถ้าเครื่องเคยอนุญาต) · ปุ่ม GPS มีเหตุผล "ให้ไดโนเสาร์โผล่ใกล้คุณ · ใช้ตำแหน่งเฉพาะตอนเล่น"
  5. คอม: QR "📱 เล่นบนมือถือ" (`utm_source=desktop_qr`) + เล่นตัวอย่างได้
  6. /stats: ตัวนับ `demo` 256 / `demowin` 512 · กรวย เปิดหน้า → เล่นตัวอย่าง → สงบตัวแรก → แตะ Google → เข้าสู่ระบบ → ยินยอม → จบการสอน แยกทุกเครื่อง/มือถือ/คอม
- **Kelvin 27 ต.ค. "Level 1-10 ให้เล่นง่ายๆ … Level สูงสุดคือเท่าไหร่ ใช่ 100 มั้ย":** ใช่ สูงสุด 100 (XP ถึงเลเวล 100 ≈ 168,600) · DT-131 ช่วยมือใหม่ที่เซิร์ฟเวอร์ (เต็มที่ 1–5 ค่อย ๆ ลดจนหมดที่ 11): จังหวะกว้างขึ้น +80 ms, คะแนนผ่านลด 0.1, ไม่เกิน 2 ด่าน, ขุดแตกได้อีก 1, ลองได้ 5 ครั้งแทน 3
- **Kelvin 27 ต.ค. ภาพตารางรายวัน "แสดง 10 รายการ และสามารถกรอกเลขหน้าได้":** DT-132 ตารางรายวัน + Cloudflare หน้าละ 10 แถว ‹ › + ช่องเลขหน้า
- **`#dino-link-com`** (ทำใน push เดียวกัน): คำแปล EN/LO ของ "รหัสเพื่อน {0} · dinotrak.com" / "เจอไดโนเสาร์ใน DinoTrak · dinotrak.com" (เดิม key เป็น .app เลยไม่ขึ้น) · Stripe กลับมาที่ dinotrak.com เมื่อไม่รู้ที่มา · User-Agent ดึงสภาพอากาศ · README + CLAUDE.md หัวเรื่อง → dinotrak.com · ข้อความ "เคยเล่นที่ dinotrak.app?" คงไว้ (พูดถึงโดเมนเก่า)
- **`#dino-next` ข้อ 2 วันไดโนครั้งแรก:** migration **0027** ใส่ "วันไดโนห้าแยกลาดพร้าว" เสาร์ 7 พ.ย. 2569 10:00–18:00 · รัศมี 1 กม. · ตัวหายาก ×3 · รอยแยก ×2 (แก้/ปิดได้ใน /stats "🦖 วันไดโน") · ป้ายในเกมเพิ่ม "รอยแยกเปิดถี่ขึ้น ×2" + "เล่นแล้วระวังรถ 🚗" · ป้ายขึ้นล่วงหน้า 1 วัน (6 พ.ย. 10:00) สำหรับคนที่อยู่ใน 20 กม. · **ไม่ประกาศเอง** (ข้อความประกาศ = แชท dino-post) · ลองด้วยโหมด DEV: ต้องลองวันที่ 6–7 พ.ย. (ป้ายขึ้นก่อน 1 วัน, ตัวหายาก×3 ทำงานเฉพาะช่วงเวลาจริง — โหมด DEV จำลองตำแหน่ง ไม่จำลองเวลา) → คำสั่ง Cowork `#dino-day-dev` ด้านล่าง
- เทสต์: DT-130 (API + UI จอ 360×640: ปุ่มอยู่ในจอแรก, ไม่ขอ GPS, ชนะ → หน้าต่างเก็บ, ยินยอม → อยู่ในสมุด + สอนเล่น 4/4, คอมมี QR) · DT-131 ในเทสต์สงบสัตว์เดิม · DT-132 ใน DT-52 UI
- ยังไม่ได้ทดสอบบนมือถือจริง → คำสั่ง Cowork ด้านล่าง

### คำสั่ง Cowork `#dino-day-dev` — ลองวันไดโนด้วยโหมด DEV (Kelvin, บัญชีแอดมิน · ทำได้ตั้งแต่ศุกร์ 6 พ.ย. 10:00)
> **กติกา:** Kelvin ล็อกอินเอง · ห้ามโพสต์/ประกาศ · ภาพหน้าจอทุกข้อ
> 1. เปิด `https://dinotrak.com/stats` → หัวข้อ "🦖 วันไดโน" → 📸 แถว "วันไดโนห้าแยกลาดพร้าว" 7 พ.ย. 10:00–18:00 รัศมี 1,000 ม. ตัวหายาก ×3 (ไม่ตรง = แก้ในหน้านั้นได้เลย)
> 2. หน้าเกม → 🛠 DEV → วาร์ปไป "ห้าแยกลาดพร้าว" → 📸 วงสีชมพูบนแผนที่ + ป้าย "🦖 วันไดโน … เริ่ม 10:00 · เล่นแล้วระวังรถ 🚗"
> 3. เสาร์ 7 พ.ย. หลัง 10:00 ทำข้อ 2 อีกครั้ง → 📸 ป้าย "… ถึง 18:00 · คุณอยู่ในพื้นที่!" + รายการรอยแยกมีตัวหายาก/รอยเท้าตัวหายากมากกว่าปกติ
> **รายงาน `#dino-day-dev`:** ข้อ 1–3 ผ่าน/ไม่ผ่าน + ภาพหน้าจอ

### คำสั่ง Cowork `#dino-first60-test` — 60 วินาทีแรกบนมือถือจริง (Kelvin ทำ / Cowork จดผล)
> **กติกา:** Kelvin ล็อกอิน Google เอง ห้ามพิมพ์รหัสผ่าน/2FA แทน · ห้ามซื้อ/จ่ายเงิน · ห้ามโพสต์หรือเปิดอะไรเป็นสาธารณะ · เมนูไม่ตรงอย่าเดา ให้ถาม · ภาพหน้าจอทุกข้อ · ใช้บัญชี Google ที่ยังไม่เคยเล่น DinoTrak ถ้ามี (ไม่มีก็ใช้บัญชีเดิม ข้อ 5 จะขึ้นว่าเก็บแล้วไม่ได้ เป็นเรื่องปกติ)
> 1. **Android Chrome** แท็บไม่ระบุตัวตน → `https://dinotrak.com/?utm_source=test_first60` → 📸 ภายใน ~2 วิ: แผนที่ + ไดโนเสาร์กระโดด "แตะเพื่อสงบ!" + ปุ่ม "▶ เล่นเลย" (ไม่ต้องเลื่อน) · ต้องไม่มีหน้าต่างขอตำแหน่ง
> 2. แตะ "เล่นเลย" → แตะจอตามจังหวะหัวใจ 6 ครั้ง → 📸 หน้าต่าง "สงบสำเร็จ! 🎉"
> 3. แตะ "เก็บเข้าสมุด · เข้าสู่ระบบด้วย Google" → Kelvin เลือกบัญชีเอง → หน้ายินยอม (เลือกช่วงอายุ + ติ๊ก) → 📸 ข้อความ "เก็บมินิโมเคอร์เซอร์เข้าสมุดแล้ว!" + การสอน "สอนเล่น 4/4 เปิดสมุด"
> 4. 📸 ปุ่ม "📍 เปิด GPS หาไดโนเสาร์รอบตัว" มีบรรทัดเหตุผล → แตะ → อนุญาต → เปิดสมุด 📖 เห็นมินิโมเคอร์เซอร์
> 5. **iPhone Safari** ทำข้อ 1–4 ซ้ำ (ไม่ระบุตัวตน)
> 6. **ในแอป TikTok / Facebook / LINE** (ส่งลิงก์ `https://dinotrak.com/?utm_source=test_inapp` หาตัวเอง ห้ามโพสต์สาธารณะ) → "เล่นเลย" ต้องเล่นได้ในแอป → ชนะ → ต้องเห็นปุ่ม "📖 เปิดใน Chrome เพื่อเก็บเข้าสมุด" → แตะ → ใน Chrome เข้าสู่ระบบ → ยินยอม → 📸 ข้อความเก็บเข้าสมุดแล้ว
> 7. **คอม** เปิด `https://dinotrak.com/` → 📸 QR "📱 เล่นบนมือถือ" → สแกนด้วยมือถือต้องเปิดเกม
> **รายงาน `#dino-first60-test`:** ข้อ 1–7 ผ่าน/ไม่ผ่าน + รุ่นมือถือ + ภาพหน้าจอ

## 0q) กราฟสรุปผู้เข้าชมใน /stats (Kelvin 27 ต.ค. ภาพหน้าจอ /stats "ขอกราฟสรุปสถิติเข้าชมด้วยนะ ดูแนวทางหลังบ้าน admin ของ rrevx.com") — DT-124
- ตามแท็บ "ผู้เข้าชม" ของ rrevx.com/admin (`site/admin.html` renderTraffic): ปุ่มช่วง → ตัวเลขหลัก → แท่งรายวันมีเส้นตาราง + ชี้ดูตัวเลข → ตารางมีแถบ · ทำด้วย HTML/CSS ล้วน (ไม่มีไลบรารีกราฟ) ใน `web/stats.html` + `summary()` ใน `web/stats.js`
- วันนี้ = แท่งรายชั่วโมง (ขอ `hours=24` เพิ่ม) · "แตะปุ่ม Google" ในกรวยนับตั้งแต่ 26 ต.ค. ~23:00 · เทสต์ DT-52 UI ตรวจ 7/24ชม./30 แท่ง + ตัวเลขเมื่อชี้

## 0p) ⚡ คน Android ล็อกอินไม่ได้ (`#dino-android-login` · แชทเลขา 26 ต.ค. 22:3x) — DT-123
- ตัวเลขที่เลขาเห็น 26 ต.ค.: android เปิด 11 → เข้าสู่ระบบ 0 · ios 7 → 2 · desktop 35 → 2 · ไม่มีใครมาจากเบราว์เซอร์ในแอป · error "unhandled: Failed to start the audio device"
- **ตรวจแล้ว (Chromium + UA Android 360×640 + สคริปต์ปุ่มของ Google จริง, ล็อกอินจริงไม่ได้):**
  - Google รับ origin/redirect ทั้ง `https://dinotrak.com/`, `https://www.dinotrak.com/`, `https://dinotrak.app/` (ไม่มี redirect_uri_mismatch) · ปุ่ม GIS โหลดได้ แตะแล้วเปิดหน้าเลือกบัญชี Google (`origin=https://dinotrak.com`) ปกติ → **การตั้งค่า OAuth ไม่ใช่ต้นเหตุ ไม่ต้องแก้**
  - **ต้นเหตุที่เจอ: ปุ่ม Google ตกขอบล่าง** — แผงล่างสูง 42% ของจอ และในการ์ดมีหัวข้อ → แถบที่นั่งผู้บุกเบิก → กล่อง "เกมย้ายมาที่ dinotrak.com" → ข้อความ rrevx.com/dino แล้วค่อยเป็นปุ่ม · จอ Android ทั่วไป (ที่เห็นจริงหลังแถบ Chrome + ปุ่มนำทาง ≈ 360×560–412×760) ปุ่มอยู่ที่ 585–745 px = นอกจอทุกขนาด ต้องเลื่อนในแผงเองถึงเห็น (ภาพ: เห็นแค่ "เข้าสู่ระบบ" + กล่องข้อความ) · iPhone จอสูงกว่าเลยบางคนยังเห็น
- **แก้ (หน้าเว็บ):** ปุ่ม Google + ปุ่มลองเล่นขึ้นบนสุดใต้หัวข้อ ข้อความอื่นย้ายลงล่าง → 360×560 ปุ่มอยู่ที่ 415–459 px เห็นทันที · แตะปุ่ม Google แล้วไม่ได้ token (Android ปิดแท็บเกมระหว่างเปิดหน้า Google / ป๊อปอัปถูกบล็อก) 30 วิ หรือกลับมาหน้าเกม 4 วิ → ปุ่ม "ไม่ขึ้นหน้า Google? แตะเข้าสู่ระบบอีกวิธี" (redirect ทั้งหน้า ไม่ใช้ป๊อปอัป) · `AudioContext.resume()` ที่ล้มไม่เป็น unhandled แล้ว (fx.js, music.js)
- **นับใหม่ (Worker + migration 0026):** visits ขั้น `gtap` 32 / `nogis` 64 / `gstuck` 128 · ตาราง `auth_events` นับผล `/v1/auth/google` ต่อ วัน·ระบบ·แอป·วิธี (button/redirect)·ผล (ok หรือรหัสที่ปฏิเสธ) ไม่มีรหัสผู้เล่น · /stats ตาราง "ตามเครื่อง" มีคอลัมน์ แตะปุ่ม Google / ปุ่มโหลดไม่ได้ / แตะแล้วไม่ได้ token / ได้ token / เข้าสู่ระบบได้ / ยินยอม + ตารางผลการเข้าสู่ระบบที่เซิร์ฟเวอร์ · เทสต์ DT-123
- **Worker + migration 0026 ขึ้นจริง 26 ต.ค. 23:20** (api.yml run 40354699071 ผ่าน, เช็ก health ผ่าน) · d1-report 23:22: ตาราง `auth_events` มีแล้ว (ยังว่าง — Kelvin ทดสอบก่อน Worker ขึ้น) · ตัวเลข gtap/nogis/gstuck เริ่มนับตั้งแต่หน้าใหม่ขึ้น ~23:00
- ตัวเลขจริงจาก D1: workflow `d1-report.yml` (Run workflow, อ่านอย่างเดียว พิมพ์แค่จำนวน) — รอบแรก (run 40350539643, 26 ต.ค. 22:33) ค้าง queued ไม่ได้เครื่องรัน
- ✅ **Kelvin ทดสอบมือถือ Android จริง 26 ต.ค. 23:05:** Chrome ปุ่ม Google อยู่บนสุดเห็นทันที (ภาพหน้าจอ) → `#dino-android-test ผ่าน ล็อกอินได้แล้ว` · ✅ เปิดจากในแอป TikTok ก็ผ่าน (`#dino-android-test TikTok ผ่าน`) → ทดสอบครบทั้ง A และ B

### คำสั่ง Cowork `#dino-android-test` — ล็อกอินบน Android จริง (Kelvin ทำบนมือถือ, Cowork ช่วยจดผล)
> **กติกา:** Kelvin ล็อกอิน Google เอง ห้ามพิมพ์รหัสผ่าน/2FA แทน · ห้ามซื้อ/จ่ายเงิน · ห้ามโพสต์หรือเปิดอะไรเป็นสาธารณะ · เมนูไม่ตรงอย่าเดา ให้ถาม · ภาพหน้าจอทุกข้อ
> **A. Chrome บน Android**
> 1. Chrome → ⋮ → แท็บใหม่ไม่ระบุตัวตน (เหมือนคนเพิ่งเคยเข้า) → เปิด `https://dinotrak.com/?utm_source=test_android`
> 2. 📸 หน้าแรก: ปุ่มสีฟ้า "ลงชื่อเข้าใช้ด้วย Google" ต้องเห็นในแผงล่างทันทีโดยไม่ต้องเลื่อน
> 3. แตะปุ่ม → Kelvin เลือกบัญชี Google เอง → กลับมาหน้าเกม → 📸 ต้องขึ้นหน้ายินยอม/เลือกช่วงอายุ (ไม่ต้องกดต่อก็ได้)
> 4. ถ้าแตะแล้วไม่มีอะไรขึ้น หรือกลับมาแล้วยังอยู่หน้าเข้าสู่ระบบ: รอ 5 วิ → 📸 ต้องมีปุ่ม "ไม่ขึ้นหน้า Google? แตะเข้าสู่ระบบอีกวิธี" → แตะ → ทำข้อ 3 อีกครั้ง · จดว่าผ่านด้วยวิธีไหน
> 5. ทำซ้ำในแท็บปกติ (ไม่ใช่ไม่ระบุตัวตน) · จดรุ่นมือถือ + เวอร์ชัน Android + Chrome (Chrome → ⋮ → การตั้งค่า → เกี่ยวกับ Chrome)
> **B. ในแอป TikTok**
> 1. เปิดลิงก์ `https://dinotrak.com/?utm_source=test_tiktok` จากในแอป TikTok ด้วยวิธีที่ Kelvin สะดวก (เช่น ข้อความหาบัญชีของ Kelvin เองอีกบัญชี) — ห้ามโพสต์/คอมเมนต์สาธารณะ
> 2. 📸 ต้องขึ้นกล่อง "เปิดใน Chrome หรือ Safari ก่อน" + ปุ่ม "เปิดใน Chrome"
> 3. แตะ "เปิดใน Chrome" → ต้องเปิด Chrome ที่หน้าเกม → ทำ A2–A4
> 4. ถ้าไม่ขึ้นกล่องแต่เห็นปุ่ม Google ในแอป → แตะ → 📸 ผล (มักเป็น "403 disallowed_useragent")
> **รายงาน `#dino-android-test`:** A ผ่าน/ไม่ผ่าน + วิธี (ปุ่ม Google / อีกวิธี) · B ผ่าน/ไม่ผ่าน · รุ่นมือถือ/เวอร์ชัน · ภาพหน้าจอทุกข้อ

## 0o) AR วางบนพื้นจริงบน iPhone (DT-122 · Kelvin 26 ต.ค. ภาพหน้าจอ iPhone + Chrome "ไม่มีปุ่มวางบนพื้น")

- iPhone ทุกเบราว์เซอร์ (Chrome บน iPhone ใช้ WebKit ของ Safari) ไม่มี WebXR → ปุ่ม "🦖 วางบนพื้นจริง" บน iPhone/iPad เปิด **AR Quick Look** ของ Apple แทน
- `web/usdz.js` แปลงโมเดลในเกมเป็น USDZ ในเครื่อง (กลุ่มสามเหลี่ยมตามสีจุดยอด → วัสดุสีเรียบ UsdPreviewSurface · ไม่ใส่เส้นขอบ/ของโปร่งใส · zip ไม่บีบอัด ข้อมูลเริ่มที่ไบต์หาร 64 ลงตัว) · ทดสอบ DT-122 + เปิดไฟล์ด้วย Pixar USD (usd-core) ได้ 103 mesh ยาว 3 ม. 2.3 MB
- **ยังไม่ได้ลองบน iPhone จริง** โดยเฉพาะ Chrome บน iPhone (Quick Look จากลิงก์ blob อาจเปิดได้แค่ใน Safari) → ลองทั้ง Chrome และ Safari
- ข้อจำกัด: ไดโนเสาร์นิ่งท่าเดียว (Quick Look ไม่รันโค้ดเกม) · ไม่มีกรอบ/ลายน้ำของเกม (ถ่ายด้วยปุ่มของ Quick Look) · วางได้ทีละตัว

## 0n) คลิปเล่นเกมจริง + คำสั่ง Cowork `#dino-tts` เสียงพากษ์ไทย (Kelvin 26 ต.ค.)

- คลิป 8 ฉาก ฉากละ 1 นาที: https://claude.ai/artifact/477Ndc6Ydb3wL2tiobcWcY · อัดด้วย `worker/test/clips.mjs` (หน้าเกมจริง + Worker ในเครื่อง + ค่าเวลาเกมจริง) บน Actions "Gameplay clips" (`clips.yml`, แผนที่จริง) → ไฟล์อยู่ branch `clips` (ถูกแทนทุกครั้งที่รัน)
- เสียง: ดนตรี + เอฟเฟกต์ของเกมเอง (บันทึกจากหน้าเกม ตัดตามจุดตัดภาพ) + เสียงวูบ/กริ๊งหัวท้าย · −14 LUFS · คำบรรยายไทยอยู่ช่วงบนจอ (`note()` ใน clips.mjs = บทพากษ์)
- เสียงพากษ์: Kelvin เลือก (26 ต.ค.) ใช้ Google Cloud TTS (ถูกลิขสิทธิ์เชิงพาณิชย์) · โมเดลเปิดที่ตรวจแล้วไม่ใช้: KhanomTan v1.1 ไม่มีผู้พูดไทย · F5-TTS-THAI ต่อยอดโมเดลฐานห้ามใช้เชิงพาณิชย์ · MMS-TTS ห้ามเชิงพาณิชย์
- หลัง Kelvin ใส่ secret `GOOGLE_TTS_API_KEY` แล้ว: แชท dev ต่อ clips.yml → สร้างเสียงจากบรรทัด `note()` ตามเวลาจริงในคลิป (ลดเสียงดนตรีตอนพากษ์) → อัดใหม่ทั้ง 8 ฉาก

### คำสั่ง Cowork `#dino-tts` (คัดลอกทั้งก้อน · เปิดใน Chrome / Claude in Chrome)

```
งาน: เปิดใช้ Google Cloud Text-to-Speech ให้เกม DinoTrak (ทำเสียงพากษ์ไทยในคลิปโปรโมต) แล้วเก็บ API key เป็น GitHub secret · Kelvin สั่ง 26 ต.ค. 2569
กติกา: ห้ามพิมพ์รหัสผ่าน/2FA/เลขบัตรแทน Kelvin (Kelvin ล็อกอินและกรอกเอง) · ห้ามกดยืนยันการจ่ายเงิน/อัปเกรดบัญชี/ยอมรับเงื่อนไขโดยไม่ถาม Kelvin · ห้ามคัดลอกหรือพิมพ์ค่า API key ลงแชท เอกสาร หรือภาพหน้าจอ (บังค่าก่อนถ่าย) · เมนูไม่ตรงอย่าเดา ให้ถ่ายภาพหน้าจอแล้วถาม · ห้ามเปิด API อื่นนอกจาก Cloud Text-to-Speech API
ข้อมูลบริษัทสำหรับบิล: บริษัท แฮชบีเอ็กซ์ โกลบอล จำกัด (HASHBX GLOBAL COMPANY LIMITED) · เลขประจำตัวผู้เสียภาษี 0205553018658 · 135 หมู่ที่ 11 ต.นาวังหิน อ.พนัสนิคม จ.ชลบุรี 20140

1. เปิด https://console.cloud.google.com → ให้ Kelvin ล็อกอินบัญชี Google ที่จะใช้กับงานบริษัท → ถ่ายภาพหน้าจอชื่อบัญชีมุมขวาบน
2. ตัวเลือกโปรเจกต์ (แถบบนสุด) → "New project" → ชื่อ dinotrak-tts → ถ้ามีช่อง Organization/Location ให้หยุดถาม Kelvin ว่าใช้อันไหน → Create → เลือกโปรเจกต์ dinotrak-tts
3. เมนู ☰ → Billing → ผูกโปรเจกต์กับ billing account
   - ถ้ามี billing account ของ hashbx อยู่แล้ว: เลือกอันนั้น (ถาม Kelvin ก่อนถ้ามีหลายอัน)
   - ถ้ายังไม่มี: หยุด → Kelvin สร้างเอง ประเภทบัญชี "ธุรกิจ" ชื่อ/ที่อยู่/เลขภาษีตามข้อมูลบริษัทด้านบน · Kelvin กรอกบัตรเอง
4. เมนู ☰ → APIs & Services → Library → ค้น "Cloud Text-to-Speech API" → Enable → ถ่ายภาพหน้าจอที่ขึ้น "API enabled"
5. Billing → Budgets & alerts → Create budget: ชื่อ dinotrak-tts · ขอบเขตเฉพาะโปรเจกต์ dinotrak-tts · จำนวน: ถาม Kelvin (แชทเสนอ 100 บาท/เดือน — คลิปทั้งหมดใช้ไม่ถึง 5,000 ตัวอักษร อยู่ในโควตาฟรีรายเดือนของ Google) · แจ้งเตือนที่ 50% / 90% / 100% → Finish
6. APIs & Services → Credentials → "+ Create credentials" → API key → กด "Edit API key" (หรือ Restrict key):
   - Name: dinotrak-clips-tts
   - API restrictions: "Restrict key" → เลือกเฉพาะ "Cloud Text-to-Speech API" → Save
   - Application restrictions: ปล่อย None (ใช้จาก GitHub Actions ที่ IP เปลี่ยนตลอด)
   - ถ่ายภาพหน้าจอหน้าตั้งค่า (บังค่า key)
7. ให้ Kelvin กด "Show key" แล้วคัดลอกเอง → เปิด https://github.com/wanchalerml/dinotrak/settings/secrets/actions → "New repository secret"
   - Name: GOOGLE_TTS_API_KEY
   - Secret: Kelvin วางค่า key เอง → Add secret
   - ถ่ายภาพหน้าจอรายการ secrets ที่เห็นชื่อ GOOGLE_TTS_API_KEY (ค่าไม่แสดงอยู่แล้ว)
8. รายงานกลับ: #dino-tts เสร็จ + ภาพหน้าจอ 4 ภาพ (ชื่อบัญชี · API enabled · การตั้งค่า key ที่บังค่าแล้ว · รายการ GitHub secrets) + บอกชื่อ billing account และงบที่ตั้ง
```

## 0m) โหมด DEV สำหรับแอดมิน (Kelvin 26 ต.ค. "ทำโหมด DEV ให้ admin ทดสอบเกมแต่ละด่านโดยไม่ต้องออกไปข้างนอก") — DT-129
- ปุ่ม 🛠 แถบบน (เห็นเฉพาะ `ADMIN_IDS`) → แผง "DEV ตำแหน่งจำลอง": แตะแผนที่ = วาร์ป · 🦖 รอยแยกถัดไป / ⛏️ ขุดฟอสซิล / 👣 รอยเท้าหายาก / ✨ ร่องรอย / 🛰️ ศูนย์ (ไปยืนห่าง 4 ม. + เปิดการ์ด) · เมืองตัวอย่าง (ห้าแยกลาดพร้าว สยาม ขอนแก่น เชียงใหม่) · ปุ่มเดิน 20 ม. (นับเป็นเดิน: ไข่/ภารกิจ/XP) · 🎓 เริ่มการสอนใหม่ (`POST /v1/dev/tutorial`) · 📍 กลับ GPS จริง · เปิดค้างใน tab เดิม (sessionStorage) · จอมือถือพับแผงเองหลังวาร์ป (▴ เปิด)
- เซิร์ฟเวอร์: `POST /v1/pos {dev: true}` ผ่านเฉพาะแอดมิน (คนอื่น 403) → Player DO `devPos`: ไม่ตรวจถี่/วาร์ป/ความเร็ว · ไม่นับแผนที่ความร้อน คนเข้าร้าน "คนแถวนี้" · ไม่นับเดิน (ยกเว้น `dev_walk`) · fix มี `dev: true` → GPS จริงตัวถัดไปไม่นับเป็นวาร์ป
- ทดสอบได้ทุกด่านจากที่นั่ง: การสอน, สงบ, ขุด, รอยเท้าหายาก, สแกนร่องรอย, ไข่ (ปุ่มเดิน), ภารกิจเดิน, ศูนย์/ประจำการ/รอยแยกยักษ์, ร้านพาร์ตเนอร์/วันไดโน (วาร์ปไปพิกัดร้าน), AR (ตำแหน่งจำลองใช้กับ AR ด้วย)
- **🎬 ฉากตัวอย่างด่าน** (Kelvin 26 ต.ค. "ทำโหมด dev เพื่อดูฉากตัวอย่างด่านต่างๆในเกม"): เลือกสายพันธุ์ (ทั้ง 35) แล้วกด 😤 สงบสัตว์ / ⛏️ ขุดฟอสซิล = หน้าจอจริง ณ ที่อยู่ตอนนั้น · เซิร์ฟเวอร์สร้างจังหวะ/กระดูกด้วยตัวสร้างจริงและตัดสินจริง แต่ไม่บันทึกลงสมุด ไม่ได้ XP/ภารกิจ ไม่ใช้ครั้ง (`POST /v1/dev/preview/start|finish`, Player DO `pvStart/pvFinish`, ตัวตัดสินร่วม `judge()`) · 🥚 ไข่ฟัก · 🎉 เลเวลอัป (เอฟเฟกต์อย่างเดียว ไม่ได้ของจริง) · ❤ เดโม 15 วิ · 📷 AR ตัวอย่าง (ไดโนเสาร์ 4 ตัวรอบตัว ไม่ต้องมีรอยแยก) · 🌀 รอยแยกยักษ์ (Kelvin 26 ต.ค.): ห้องของตัวเอง `pv.<id>~<เวลา>` (`POST /v1/dev/preview/raid`) + บอท 3 คน (ครบขั้นต่ำ 2) · WebSocket/จังหวะ/ตัดสินจริง · บอทแตะถูก ~70% ของจังหวะ (นับเมื่อเวลาจังหวะนั้นผ่านไป) · ไม่บันทึกลงสมุด ไม่ได้อำพัน · เล่นซ้ำได้ (กลับห้องรอเสมอ)
- แก้ 26 ต.ค.: ตอนโหมด DEV เปิด ทุกตำแหน่งที่หน้าเกมส่ง (รวมการส่งซ้ำก่อนสงบ) ติด `dev: true` เอง (ก่อนหน้านี้ส่งแบบปกติ → เซิร์ฟเวอร์ตีกลับว่าวาร์ป)
- เทสต์: "DEV mode" (API) + "DEV mode UI"

## 0l) AR ยืนบนพื้นจริง (P12b · Kelvin 26 ต.ค. "แก้ตอนนี้เลย: ไดโนเสาร์ลอยตามทิศเข็มทิศ") — DT-121
- `web/ar.js` ท้ายไฟล์: WebXR `immersive-ar` + `hit-test` (+ `dom-overlay` ชั้นปุ่ม `#dt-arxr`, `light-estimation`) · ใช้ renderer เดิม (`R.xr`) ฉากแยก · ปิดโหมดเข็มทิศ + กล้องเดิมก่อนเข้า (WebXR ใช้กล้องเอง) · แตะปุ่มบนชั้นซ้อนไม่วางตัว (`beforexrselect`)
- ใช้ได้: Android Chrome ที่มี Google Play Services for AR (เครื่องที่รองรับ ARCore) · iPhone Safari ไม่มี WebXR → ไม่มีปุ่ม ใช้โหมดเข็มทิศ (เพิ่มเงาใต้เท้าทุกชิ้นให้ดูยืนบนพื้น)
- เทสต์ DT-121: WebXR ปลอม (ปฏิเสธ → กลับโหมดเข็มทิศ / ยอมรับ → วางตัวบนพื้นที่หาเจอ, ย่อ, ล้าง, ออก) · **การหาพื้นจริงของเบราว์เซอร์ทดสอบไม่ได้ในเครื่อง → ต้องลองบนมือถือจริง** (`#dino-ar-test` ข้อ 11)
- ทางต่อ (ถ้าต้องการบน iPhone): Quick Look (ไฟล์ USDZ ต่อสายพันธุ์) หรือรอ Safari รองรับ WebXR

## 0k) คำสั่ง Cowork `#dino-ar-test` — ลอง AR (📷) บนมือถือจริง (Kelvin ขอ 26 ต.ค. · backlog dino-75)
```
#dino-ar-test — ทดสอบโหมด AR ของ AaiixZ : DinoTrak บนมือถือจริง (Android 1 เครื่อง + iPhone 1 เครื่อง ถ้ามี)
กติกา: ห้ามพิมพ์รหัสผ่าน/2FA แทน Kelvin (Kelvin ล็อกอิน Google เอง) · ห้ามจ่ายเงิน/ซื้ออำพัน · ห้ามโพสต์รูป/คลิปที่ถ่ายลงที่สาธารณะ (เก็บในเครื่องเท่านั้น) · เดินทดสอบบนทางเท้า ห้ามเดินลงถนน · ภาพหน้าจอทุกข้อ · เมนูไม่ตรง/ไม่แน่ใจ หยุดถาม Kelvin

เตรียม: เปิด https://dinotrak.com ใน Chrome (Android) / Safari (iPhone) — ไม่ใช่ในแอป LINE/FB · ล็อกอิน (Kelvin) · รอให้ GPS ขึ้น "พร้อม" และเห็นไดโนเสาร์/ร่องรอยรอบตัว
1. แตะปุ่ม 📷 (แถบบน) → อนุญาตกล้อง (iPhone: อนุญาต "การเคลื่อนไหวและการวางแนว" ด้วย)
   ภาพ: หน้าจอ AR ที่เห็นกล้องจริงด้านหลัง + ไดโนเสาร์/ศูนย์/ร่องรอยลอยอยู่ พร้อมชื่อและระยะ
2. ทิศ: หันมือถือหาสิ่งที่ AR บอก (เช่น ศูนย์ติดตามที่เห็นบนแผนที่) แล้วเทียบกับแผนที่ — ทิศตรงไหม คลาดประมาณกี่องศา (ตรง / คลาดเล็กน้อย / คลาดมาก > 45° / กลับด้าน)
   ลองหมุนตัวช้า ๆ 1 รอบ: ภาพตามทันไหม สั่น/กระตุกไหม
3. หันไปหาไดโนเสาร์ตัวหนึ่ง: มันเรืองแสง + มีเสียงคำรามไหม (เปิดเสียงเครื่องไว้)
4. ลากนิ้วบนจอซ้าย/ขวา: มุมมองหมุนตามไหม
5. 📸 ถ่ายรูป → รูปที่บันทึกมีทั้งภาพกล้อง + ไดโนเสาร์ + ลายน้ำ dinotrak.com ไหม (ภาพหน้าจอรูปที่ได้)
6. ⏺ อัดวิดีโอ ~10 วิ แล้วหยุด → ได้ไฟล์วิดีโอไหม เปิดดูได้ไหม มีภาพกล้อง + ไดโนเสาร์ไหม (บน iPhone อาจอัดไม่ได้ — จดไว้)
7. 🤳 เซลฟี → กล้องหน้า + ตัวละครของเรา (+ คู่หู ถ้าตั้งไว้ในสมุดบันทึก) → ถ่ายรูป 1 รูป
8. ✕ ปิด AR → ไฟกล้อง (จุดเขียว/ส้มมุมจอ) ดับไหม · กลับมาแผนที่ปกติไหม
9. จากรายการรอยแยก แตะไดโนเสาร์ 1 ตัว → ปุ่ม "📷 ดูใน AR" → เปิดแล้วหันหาตัวนั้นเองไหม
11. (Android) ในหน้า AR มีปุ่มเขียว "🦖 วางบนพื้นจริง" ไหม → แตะ → อนุญาต (ถ้าขอให้ติดตั้ง Google Play Services for AR ให้ถาม Kelvin ก่อน) → ส่องพื้นจนเห็นวงกลมฟ้า → แตะจอ → ไดโนเสาร์ยืนบนพื้นตรงนั้นไหม · เดินวนรอบ ตัวอยู่กับที่ไหม · กด "⇄" เปลี่ยนตัว / "📏 ขนาดจริง" ↔ "🔍 ย่อพอดีห้อง" / "🧹 ล้าง" / ✕ ออก · จับภาพหน้าจอ 2 ภาพ (ขนาดจริง + ย่อ) · iPhone: ไม่มีปุ่มนี้ = ถูกต้อง
10. รายงาน #dino-ar-test: รุ่นมือถือ + เบราว์เซอร์ · ข้อ 1–9 + 11 ผ่าน/ไม่ผ่าน + หมายเหตุ (โดยเฉพาะข้อ 2 คลาดกี่องศา) + ภาพ → ส่งให้แชท dino dev
```

## 0j) ⚡ งบโฆษณา 3,000 บาท 26–28 ต.ค. (Kelvin ยืนยัน 26 ต.ค. 00:07 · repo rrevx `docs/handover-dino.md` + `docs/handover-dino-post.md` หัวข้อ 12) — DT-150…153
- **/stats แยกโฆษณา:** ลิงก์ที่มี `utm_medium=paid` = แถว "<ช่อง> · โฆษณา" (`tiktok_paid`, `facebook_paid`, …) ทั้งผู้เข้าชมก่อนล็อกอินและผู้เล่นใหม่ · ตาราง "มาจากไหน" มีช่องกรอกค่าโฆษณา (บาท รวม VAT, สะสมทั้งแคมเปญ, Enter = บันทึก → config `ad_spend`) + "ค่าต่อ 1 คนที่เข้าระบบ" = ยอด ÷ ยินยอม · `POST /v1/admin/adspend {source, baht}`
- **แข่งชวนเพื่อน** (`worker/src/contest.ts`, migration 0023): นับเพื่อนที่เข้าผ่านลิงก์ชวน (`referrals`) ในช่วง config `ref_contest` (26 ต.ค. 12:00 – 28 ต.ค. 23:59) ที่ **สมัครในช่วงแข่ง + ยินยอม + สงบไดโนเสาร์ตัวแรกแล้ว (captures)** · 1 เครื่อง = 1 คน: หน้าเกมสร้างรหัสสุ่ม `dino_dev` ในเครื่อง ส่งพร้อมรับคำชวน/เปิดตาราง → เก็บเป็น HMAC ใน `ref_devices` เฉพาะช่วงแข่ง ±1 วัน (ไม่ใช่ IP) · ไม่นับ: บัญชีทีม (`ADMIN_IDS` + config `team_ids`), เครื่องเดียวกับคนชวน, ถูกตัดสิทธิ์ (`banned`) · เท่ากัน = ถึงก่อนได้ก่อน · `GET /v1/contest` (ชื่อในเกมเท่านั้น ไม่มี id/อีเมล, เด็ก < 10 ไม่เห็น) · หน้าแอดมิน /stats ส่วน "🏆 แข่งชวนเพื่อน": 30 อันดับ + รหัสผู้เล่น, รายการไม่นับพร้อมเหตุผล, ปุ่มตัดสิทธิ์/บัญชีทีม, ช่วงเวลา, สวิตช์แสดงในเกม
- **การ์ดในเกม (กล่องชวนเพื่อน) + กติกา ไทย/อังกฤษ/ลาว ซ่อนอยู่ (`on: false`) จนกว่า Kelvin อนุมัติข้อความกติกา** → แอดมินติ๊ก "แสดงตาราง + กติกาในเกม" ที่ /stats · ปิดอยู่ก็นับตลอด · ข้อความกติกาอยู่ใน `web/index.html` (`#dt-contest`)
- **ผู้ชนะ:** เกมไม่เก็บอีเมล (ตั้งใจ) → หลังจบ ผู้ติด 3 อันดับเห็นปุ่ม "📩 ส่งช่องทางติดต่อรับรางวัล" = เปิดกล่องแจ้งปัญหา (ประเภทอื่น ๆ) ใส่ข้อความตั้งต้นให้ → อ่านที่ /stats ส่วนแจ้งปัญหา · Kelvin ตรวจผลและโอนเอง · ลบ `ref_devices` ภายใน 30 วันหลังประกาศผล (ยังไม่มีงานลบอัตโนมัติ — ทำมือ `delete from ref_devices`)
- **ลิงก์จากแอป (ข้อ 3, จำลองใน Chromium ด้วย user agent จริงของ TikTok/FB/IG/LINE บน Android + iPhone, 26 ต.ค.):** Android TikTok/FB/IG → intent ไป Chrome คง ref + utm ครบ ✓ · Android/iPhone LINE → `openExternalBrowser=1` ✓ · iPhone TikTok/FB/IG/LINE → กล่อง "เปิดใน Safari/Chrome" — **พบบั๊ก: ลิงก์ในกล่อง (และคัดลอกลิงก์) ไม่มี ref/utm** (หน้าเกมลบออกจากที่อยู่ก่อนสร้างกล่อง) → คนจากโฆษณา/ลิงก์ชวนบน iPhone ถูกนับเป็น "พิมพ์เอง" และเพื่อนไม่ถูกนับ · แก้แล้ว `b50f466` (ใช้ที่อยู่ตอนเปิดหน้า) + เทสต์ · **ยังไม่ได้ทดสอบบนเครื่องจริง** → คำสั่ง Cowork `#dino-inapp-test` (rrevx `docs/handover-dino.md`)
- ⚠️ commit ที่มี `[skip ci]` (ที่ไหนก็ได้ในข้อความ commit แม้แต่ในประโยคอธิบาย) → **Cloudflare Pages ไม่ build ด้วย** (Pages รับ [skip ci]/[ci skip]/[CF-Pages-Skip]) · แก้หน้าเว็บแล้วอยากข้ามแค่ Actions ห้ามใช้ `[skip ci]` — ใช้ commit ที่ไม่แตะ `worker/**` แทน
- ความเป็นส่วนตัว: เพิ่มแถว "แข่งชวนเพื่อน" ในฉบับ 2026-10-26 (ไม่บังคับยินยอมใหม่: แจ้ง ณ จุดเก็บในกติกา + หน้า privacy)

## 0i) ค่ายเกม AaiixZ: ร้านพาร์ตเนอร์ + วันไดโน + ชื่อ (เลขาส่ง 25 ต.ค. 22:4x · repo rrevx `docs/handover-dino.md` หัวข้อ "งานจากแผนการตลาด + ค่ายเกม AaiixZ")
1. ✅ **ชื่อ:** หัวเว็บ "AaiixZ : DinoTrak" · manifest `name` "AaiixZ : DinoTrak" · `short_name` "DinoTrak AaiixZ" · หน้าโหลดมีโลโก้ตัวอักษร AaiixZ (สีเหลืองขอบน้ำตาลแบบหน้าเกม AaiixZ) + "presents" + DinoTrak หายเองใน ~1.5 วิ ไม่บังการแตะ · ชื่อในสโตร์ = ตอนทำแอป Play (ยังไม่มี)
2. ✅ **วันไดโน (DT-144):** หน้าตัวเลข → "🦖 วันไดโน" ตั้งชื่อ จุดกลาง รัศมี เวลา (≤ 7 วัน) ตัวหายาก × (1–10) รอยแยก × (1–5) · ในวงนั้นช่วงเวลานั้น รอยแยกเลือกตัวหายากบ่อยขึ้นตามตัวคูณ (คงผลเดิมเมื่อถามซ้ำ) · ผู้เล่นเห็นวงชมพูบนแผนที่ + แถบ "🦖 วันไดโน: … ถึง HH:MM · คุณอยู่ในพื้นที่!" · ค่าเริ่มต้นในฟอร์ม = ห้าแยกลาดพร้าว 800 ม.
3. ✅ **แพ็กเกจร้าน 3 ระดับ (DT-140…142):** ⛏️ จุดขุด = ฟอสซิลให้ขุดที่ร้านทุกช่วง 15 นาที + หมุดชื่อร้าน · 🌀 รอยแยก = รอยแยกเปิดตลอดที่ร้าน 1 ตัว/15 นาที (สงบได้ภายใน 60 ม. `PARTNER_RANGE_M`) + ชั่วโมงตัวหายากที่ร้านตั้ง (โอกาสตัวหายากแบบแหล่งฟอสซิล) · 🛰️ ศูนย์ไดโนเสาร์ = รอยแยก + ศูนย์ทีม (ประจำการได้) + รอยแยกใหญ่ตามชั่วโมงที่ร้านตั้งทุกวัน + จุดถ่ายรูป 3D (AR) · แอดมินเพิ่ม/แก้/ปิดร้าน กำหนดระดับ วันเริ่ม–หมด · ตรวจจุด: เตือนถ้าอยู่ในช่องที่ปิด (ถนนใหญ่/โรงเรียน…) หรือมีรายงานจุดอันตรายใกล้ ต้องกดยืนยันซ้ำ
4. ✅ **นับคนเข้าร้าน (DT-143):** ผู้เล่นไม่ซ้ำต่อวันที่เซิร์ฟเวอร์รับตำแหน่งสดห่างร้าน ≤ 60 ม. (`PARTNER_VISIT_M` + ความคลาด ≤ 30 ม.) ไม่นับตอนเร็วเกิน 25 กม./ชม. · D1 `partner_days` เก็บแค่ตัวเลข · รายงานสัปดาห์ในตารางร้าน + ปุ่ม "รายงานสัปดาห์ CSV" ส่งร้านได้
5. ✅ **เด็กไม่เห็นคูปอง/โฆษณา:** `/v1/partners` ส่งคูปองเฉพาะ age_band 20p · บันทึกภายใน (เลขใบแจ้งหนี้) ไม่ออกจากหน้าแอดมิน · **ราคา ฿990 / ฿2,990 / ฿7,900 ต่อเดือน** (Kelvin ยืนยัน 25 ต.ค. 22:43) เป็นค่าที่แก้ได้ในหน้าตัวเลข · **ไม่มีหน้าจ่ายเงินในเกม** ทีมขายคุยร้าน → ร้านจ่ายนอกเกม (ใบกำกับ hashbx) → แอดมินเปิด
6. ✅ **ร้านค้าบนเว็บ:** `shop_open = admin` (migration 0020) จนผู้เล่นใน 7 วันครบ 1,000 · หน้าตัวเลขโชว์ "x / 1,000"
7. ✅ **อัปเดตทุก 3 เดือน:** ตารางรายไตรมาสใน `docs/ROADMAP.md` (Q4 2569 → Q4 2570)
- นโยบายฉบับ 2026-10-26 มีแถว "คนเข้าร้านพาร์ตเนอร์" แล้ว (ใส่ก่อนผู้เล่นยินยอมฉบับนี้) · migration **0022** (`partners`, `partner_days`, `dino_days`, ราคา) · เทสต์ DT-140…145
- **ยังไม่ได้ทดสอบจริง:** ร้านจริง/นับคนจริง · วันไดโนที่ห้าแยกลาดพร้าวกับคนจริง · หมุดร้านบนมือถือ

## 0h) ⚡ ย้ายโดเมนหลักเป็น dinotrak.com (Kelvin 25 ต.ค. 23:09 · repo rrevx `docs/handover-dino.md` หัวข้อเดียวกัน)
ลำดับ: แก้การสอน (0g) ✓ → Kelvin ทำ `#dino-oauth-com` ✓ (25 ต.ค.) → `#dino-domain-com` ✓ (26 ต.ค. ~01:00 · ตรวจแล้ว: .app/www.app → .com คง path+query · .com + www ได้หน้าเกม · CORS แผนที่ R2 + API รับ .com) → deploy โหมดเปิด = migration **0024** (`0024_open_th_1500.sql`) → แจ้งเลขา
- **ทำในโค้ดแล้ว (ขึ้นได้ก่อนสลับ ไม่กระทบ .app):** CORS ของ API รับ dinotrak.com + www (`wrangler.toml` ALLOWED_ORIGINS, ยังรับ .app) · canonical/og:url ของหน้าเกม/ความเป็นส่วนตัว/ข้อกำหนด = `https://dinotrak.com/…` · `robots.txt` + `sitemap.xml` (.com) · ลิงก์ชวนเพื่อน + ภาพแชร์ + ลายน้ำรูป AR = dinotrak.com · manifest ใช้ path สัมพัทธ์ (`/`) อยู่แล้ว · หน้าเข้าสู่ระบบบน dinotrak.com มีกล่อง "🏠 เกมย้ายมาที่ dinotrak.com แล้ว · เคยเล่นที่ dinotrak.app? เข้าสู่ระบบด้วย Google บัญชีเดิมอีก 1 ครั้ง ของในเกมอยู่ครบ" (ถึง 31 ธ.ค. 2569) — ล็อกอินเก็บแยกตามโดเมน บัญชี Google เดิม = ผู้เล่นเดิม
- repo rrevx `infra/map/r2-cors.json` เพิ่ม dinotrak.com + www แล้ว (ต้องตั้งใน R2 ตามคำสั่งด้านล่าง ไม่งั้นแผนที่ตกไปแผนที่สำรอง)

### คำสั่ง Cowork `#dino-oauth-com` (ทำก่อน · เปิดใน Chrome / Claude in Chrome)
```
งาน: ให้ปุ่ม Google ของเกม DinoTrak ใช้ได้บน dinotrak.com (โดเมนหลักใหม่)
กติกา: Kelvin ล็อกอินเอง ห้ามพิมพ์รหัสผ่าน/2FA แทน · ห้ามดู/คัดลอก/ส่ง Client secret · ห้ามลบ origin เดิม (dinotrak.app, rrevx.com) · ห้ามกดยืนยันการเผยแพร่แอป/ส่งตรวจ · เมนูไม่ตรงให้หยุดถาม · ถ่ายภาพก่อนกด Save ทุกครั้ง
1. เปิด https://console.cloud.google.com/apis/credentials (เลือกโปรเจกต์ที่มี OAuth client ของ DinoTrak)
2. เปิด OAuth 2.0 Client ID ชื่อ "DinoTrak web" (หรือ "DinoTrak") → Authorized JavaScript origins → Add URI: https://dinotrak.com และ https://www.dinotrak.com (เก็บของเดิมไว้ทั้งหมด)
3. Authorized redirect URIs → Add URI: https://dinotrak.com/ และ https://www.dinotrak.com/ (เก็บของเดิมไว้)
4. ถ่ายภาพ → Save
5. เมนู OAuth consent screen / Branding: Application home page = https://dinotrak.com · Privacy policy = https://dinotrak.com/privacy.html · Terms = https://dinotrak.com/terms.html · Authorized domains เพิ่ม dinotrak.com (ถ้ายังไม่มี) → ถ่ายภาพ → Save (ถ้าขึ้นให้ยืนยันโดเมนหรือส่งตรวจ ให้หยุดถาม Kelvin)
รายงานกลับ: #dino-oauth-com — เสร็จ/ติดตรงไหน + ภาพหน้าจอ 2 หน้า
```

### คำสั่ง Cowork `#dino-domain-com` (หลัง #dino-oauth-com · Chrome)
```
งาน: ให้ dinotrak.com เป็นที่อยู่หลักของเกม และ dinotrak.app ส่งต่อมาที่ .com (เก็บ path และ ?utm)
กติกา: Kelvin ล็อกอิน Cloudflare เอง ห้ามพิมพ์รหัสผ่าน/2FA แทน · ห้ามลบโปรเจกต์/โดเมน/DNS ที่ไม่ได้ระบุ · ห้ามซื้อ/อัปเกรดแพ็กเกจ · ถ่ายภาพก่อนกดบันทึกทุกครั้ง · เมนูไม่ตรงให้หยุดถาม
1. https://dash.cloudflare.com → โดเมน dinotrak.com → Rules → Redirect Rules → กฎที่ส่ง dinotrak.com ไป dinotrak.app → ถ่ายภาพ → ปิด (Disable) กฎนั้น (ยังไม่ลบ)
2. Workers & Pages → โปรเจกต์ Pages "dinotrak" → Custom domains → Set up a custom domain → dinotrak.com → Continue → Activate domain (ถ้าเตือนว่ามี DNS record เดิมของ dinotrak.com ให้ถ่ายภาพแล้วหยุดถาม) → ทำซ้ำกับ www.dinotrak.com → รอสถานะ Active ทั้งสอง → ถ่ายภาพ
3. โดเมน dinotrak.app → Rules → Redirect Rules → Create rule ชื่อ "app → com":
   When incoming requests match: Custom filter → Hostname is in: dinotrak.app , www.dinotrak.app
   Then: Dynamic · Expression: concat("https://dinotrak.com", http.request.uri.path) · Status code 301 · Preserve query string ✓ → ถ่ายภาพ → Deploy
4. ทดสอบ: เปิด https://dinotrak.app/privacy.html?utm_source=test → ต้องไปที่ https://dinotrak.com/privacy.html?utm_source=test · เปิด https://dinotrak.com → เห็นหน้าเกม (ไม่ส่งต่อไป .app)
5. R2 → bucket rrevx-maps → Settings → CORS Policy → Edit → ในบรรทัด AllowedOrigins เพิ่ม "https://dinotrak.com", "https://www.dinotrak.com" (เก็บของเดิมไว้ ให้ตรงกับไฟล์ infra/map/r2-cors.json ของ repo rrevx) → ถ่ายภาพ → Save
รายงานกลับ: #dino-domain-com — เสร็จ/ติดตรงไหน + ภาพหน้าจอ
```
หลัง Kelvin ตอบ: แชทตรวจ (`net.http_get` จาก Supabase rrevx: .app → 301 .com คง path/query · .com 200 หน้าเกม · style.json ส่ง Access-Control-Allow-Origin ให้ .com) → ใส่ migration 0021 (โหมดเปิด TH 1,500) → deploy → แจ้งเลขาใน repo rrevx `docs/handover-dino.md`

## 0g) ⚡ แผนด่วน 1,000 ผู้เล่นใน 3 วัน (เลขาส่ง 25 ต.ค. 22:58 · repo rrevx `docs/handover-dino.md` หัวข้อ "แผนด่วน 1,000 ผู้เล่นใน 3 วัน" + "หน้าสถิติผู้เข้าชม")
1. **การสอนจบได้ใน 1 นาที (DT-125):** เดิมจบ 0/12 (หยุดที่ GPS 3 · เปิดรอยแยก 4 · สงบสัตว์ 4 · สแกน 1)
   - **ไม่ขอ GPS ทันทีที่เปิดหน้า** (`gpsAuto` ใน dino.js): เริ่มเองเฉพาะเครื่องที่เคยอนุญาต (`dino_gps_ok` หรือ Permissions API = granted) · คนใหม่เห็นปุ่ม "📍 เปิด GPS หาไดโนเสาร์รอบตัว" ในการ์ดสอนเล่น
   - **เล่นตัวอย่างได้โดยไม่ต้องสมัคร/ไม่เปิด GPS:** ปุ่ม "▶ ลองสงบไดโนเสาร์ก่อน (15 วิ ไม่ต้องสมัคร)" ในหน้าเข้าสู่ระบบ + ในการ์ดสอนเล่น → `DinoGames.practice()` แตะตามหัวใจ 6 ครั้ง (ในเครื่องล้วน ไม่ได้ของ) → ชนะแล้วชวนเข้าสู่ระบบ/เปิด GPS
   - **ตัวแรกเกิดข้างตัว:** เซิร์ฟเวอร์ (`player.ts tutRift`) ให้รอยแยกส่วนตัว 6 ม. จากผู้เล่นที่ขั้นสอน < 3 (สายพันธุ์พบบ่อยยาว ≤ 6 ม., โหมดสงบเสมอ, อยู่ 30 นาที, คนอื่นไม่เห็น) · สงบ 1 ด่าน 15 วิ (`TUT_CALM_MS`) หน้าต่างจังหวะกว้างขึ้น ผ่านที่ 40% ลองได้ไม่จำกัด
   - สอน 4 ขั้น: เปิด GPS → แตะตัวแรก → สงบ → เปิดสมุด = จบ (ส่งขั้น 5 → ของขวัญเดิม) · สแกนร่องรอยไม่อยู่ในการสอนแล้ว (บางที่ไม่มีร่องรอยใกล้ ๆ = จบไม่ได้)
2. **ข้อผิดพลาด:** `music.js` เลิกขอ AudioContext 32 kHz (บางเครื่องได้ IR 48 kHz ไม่ตรงบริบท → ConvolverNode พัง) + ห่อ try (พังอีก = ไม่มีเสียงก้อง เพลงยังเล่น) · **"Script error."** = สคริปต์ข้ามโดเมนที่ไม่ใช่ของเกม (ปุ่ม Google / แอปแชทฉีดโค้ด) เบราว์เซอร์ซ่อนรายละเอียด → ส่งพร้อมชื่อแอปที่เปิด และ**ไม่นับ**ในตัวเลข "ไม่มีข้อผิดพลาด" (ยังแสดงในตาราง)
3. **D1 เขียน 587,985 แถว วันที่ 23 ต.ค. มาจากการโหลดข้อมูลรายเดือน ไม่ใช่ผู้เล่น:** คืนนั้น (24 ต.ค. 03:00 เวลาไทย = 23 ต.ค. UTC ซึ่งเป็นวันของตาราง usage) โหลดร่องรอยโบราณ `trace_20261023195901` 87,029 แถว (แถว + ดัชนี ≈ 3–4 การเขียน/แถว) + ตารางพื้นที่ `zone_*` 19,561 แถว + ลบตารางเก่า และรันซ้ำระหว่างทดสอบ · ปกติเกิดเดือนละครั้ง (`zones.yml` วันที่ 6) ≈ 0.3–0.6 ล้านแถว/เดือน
   - **ผู้เล่น 1 คนเขียน D1 ราว 100–200 แถว/วัน** (เล่น 30 นาที: เปิดหน้า/วันที่เล่น 2–4 · ลีกรายสัปดาห์ ≤ 1 ครั้ง/นาที · ตำแหน่งให้เพื่อนเห็น 1 ครั้ง/30 วิ เฉพาะคนที่เปิด · heatmap · การจับ · ผู้เข้าชม 5 ขั้น) → **1,000 คน/วัน ≈ 0.1–0.2 ล้านแถว/วัน ≈ 3–6 ล้าน/เดือน อยู่ในโควตา Workers Paid 50 ล้าน = ฿0**
   - **ค่าที่ต้องจับตาคือ Durable Objects (ผู้เล่น 1 ตัว/คน):** คำขอ ≈ 450/คน/30 นาที → 1,000 คน ≈ 13.5 ล้าน/เดือน (รวม 1 ล้าน ส่วนเกิน $0.15/ล้าน ≈ $2) · เวลาทำงาน (GB-s) ถ้าวัตถุตื่นตลอด 30 นาทีที่เล่น ≈ 230 GB-s/คน/วัน → 1,000 คน ≈ 7 ล้าน GB-s/เดือน (รวม 0.4 ล้าน ส่วนเกิน $12.5/ล้าน ≈ **$80/เดือน ≈ ฿2,700**) — กรณีแย่สุด ตัวจริงดูที่หน้าตัวเลข ตาราง Cloudflare คอลัมน์ "DO GB-s" + "ค่า Cloudflare ต่อเดือน (ประมาณ)" · คำขอ Worker ≈ 15 ล้าน/เดือน (รวม 10 ล้าน ส่วนเกิน ≈ $1.5) · **รวมราว ฿100–3,000/เดือนที่ 1,000 คนเล่นวันละ 30 นาที** (ราคา Workers Paid ต.ค. 2569 ต้องตรวจหน้าราคาอีกครั้งก่อนตัดสินใจ)
4. **เหรียญ "แทร็กเกอร์ผู้บุกเบิก" (DT-126):** 1,000 คนแรกที่ยินยอม (ลำดับตามเวลายินยอม · ผู้เล่นเดิมได้เลขตามวันที่สมัครใน migration 0020) · ไม่ขาย ไม่มีผลต่อการเล่น · ป้าย 🏅 ผู้บุกเบิก #n ในการ์ดผู้เล่น + ฉลองตอนได้ · **ตัวนับเหลือกี่เหรียญบนหน้าเข้าสู่ระบบ** (`GET /v1/pioneers` ไม่ต้องล็อกอิน) · ลิงก์ชวนเพื่อนไป `dinotrak.app/?ref=…&utm_source=ref&utm_medium=invite&utm_campaign=pioneer&utm_content=line|share|copy` + ข้อความชวนบอกเรื่องเหรียญ · ไม่มี utm = เดาแหล่งจากแอปแชท (LINE/FB/IG/TikTok) หรือเว็บที่ส่งมา
5. **/stats แยกแหล่งตาม utm_source:** ตาราง "มาจากไหน → อยู่ต่อไหม" รวมชื่อที่สะกดต่างกัน (fb → Facebook, friend → ลิงก์ชวนเพื่อน …) · **ส่วนใหม่ "ผู้เข้าชม (ก่อนเข้าสู่ระบบ)" (DT-127):** ผู้เข้าชมไม่ซ้ำ + เปิดหน้า แยกแหล่ง/แคมเปญ/เว็บที่ส่งมา/หน้าแรกที่เข้า · ขั้น เปิดหน้า → กดเริ่ม → เข้าสู่ระบบ → ยินยอม → จบการสอน (%) · มือถือ/คอม Android/iOS · เปิดจากเบราว์เซอร์ในแอป LINE/FB/IG/TikTok + เข้าสู่ระบบได้กี่ % · **รายชั่วโมง 72 ชม.** (ติ๊ก) · ไม่มีคุกกี้ ไม่เก็บ IP: hash(IP + เบราว์เซอร์ + ค่าสุ่มรายวันที่ทิ้งวันถัดไป) · กลุ่ม < 3 คนรวมเป็น "อื่น ๆ" · แอดมินเท่านั้น · กลับมาวันถัดไปดูจากตารางผู้เล่นที่สมัคร (ตามคนข้ามวันไม่ได้โดยออกแบบ)
   - ร้านค้าบนเว็บ: migration 0020 ตั้ง `shop_open = admin` (Kelvin 25 ต.ค. เปิดเมื่อเล่นใน 7 วันครบ 1,000) · หน้าตัวเลขมีช่อง "ร้านค้าเปิดเมื่อเล่นใน 7 วันครบ 1,000 · ตอนนี้ …" ถึงแล้วแอดมินเปลี่ยนเป็น 1 เอง (ยังไม่ทำอัตโนมัติ)
6. **โหมด "เปิด — ทุกคนในไทย" 1,500 ที่นั่ง (DT-128):** โค้ดพร้อม — โหมดเปิดนับที่นั่งด้วยแล้ว (เดิมไม่นับ) · **migration 0021 (open, TH, cap 1500) ยังไม่ใส่ repo: รอย้ายโดเมน (0h) เสร็จก่อนตามที่เลขาสั่ง** — คนในไทยได้ที่นั่งตอนเข้าเกมครั้งแรกจนครบ 1,500 แล้วเข้าคิว · คนที่มีที่นั่งเล่นต่อได้ทุกที่ · เปลี่ยนได้ที่หน้าตัวเลข (ที่นั่งสูงสุด 0 = ไม่จำกัด)
- นโยบายความเป็นส่วนตัว **ฉบับ 2026-10-26** (กล้อง AR · ผู้เข้าชมไม่มีคุกกี้ · เหรียญผู้บุกเบิก) → ทุกคนต้องกดยินยอมใหม่ 1 ครั้ง · ชื่อเกม "AaiixZ : DinoTrak" (หัวเว็บ, manifest `name`) · ใต้ไอคอน "DinoTrak AaiixZ"
- **ยังไม่ได้ทดสอบบนมือถือจริง:** การสอน 1 นาที, เล่นตัวอย่าง, ปุ่มเปิด GPS บน iPhone/Android, เพลงหลังแก้, ตัวนับเหรียญ

## 0d) ร่องรอยโบราณเป็นรอยแยก + หมุดคมชัดตอนซูมออก (Kelvin 25 ต.ค. ภาพหน้าจอ "ร่องรอยโบราณ เปลี่ยนเป็นรอยแยก และสัญลักษณ์แยก รอยเท้า กระดูกและไดโนเสาร์คมชัดขึ้นตอนดูภาพรวม")
- **ร่องรอยโบราณ** (เดิมศิลาหินมน ดูเหมือนหลุมศพ) → **รอยแยกเวลาเรืองแสง** บนกองหินแตก สีตามประเภท + ป้ายสัญลักษณ์กลมขอบสี: วัด 🛕 ทอง · ศาสนสถาน 🙏 ส้ม · พิพิธภัณฑ์ 🏛️ ม่วง · อนุสาวรีย์ 🗽 · โบราณสถาน 🏯 · สวน 🌳 เขียว · ลาน ⛲ ฟ้า · สวนสนุก 🎡 ชมพู · แหล่งฟอสซิลจริง 🦴 ส้มอำพัน (`TLOOK` ใน `web/dino.js`) · 3 มิติขนาดจริง `Props3D.build('trace', { color, sym })` (เศษผลึกหมุน, ป้ายลอยหันเข้ากล้อง) · สแกนแล้วรอ = รอยแยกเทา
- **คมชัดขึ้น:** ภาพนิ่ง 3 มิติ (`Props3D.snap`) 192 → 256 px + **ขอบสติกเกอร์ขาว + เส้นนอกเข้ม** (`sticker()`) ตัดกับแผนที่สีอ่อน · ไม่วาดจานเงาใต้ไดโนเสาร์ในภาพนิ่ง · เลิก `filter: drop-shadow` บนหมุด (มือถือวาดหมุดที่มีลูกขยับเป็นภาพละเอียดต่ำ) · หมุดไดโนเสาร์ 44 → 52 px · รอยเท้า 24 → 34 px ทึบขึ้น · ตัวที่สำเร็จแล้วไม่จาง (.55 → 1)
- **เปลี่ยนคำ (Kelvin 25 ต.ค. "รอยแยกใกล้คุณเปลี่ยนเป็นไดโนเสาร์ใกล้คุณ · กระดูกเปลี่ยนเป็นร่องรอยโบราณ" — ถามแล้ว: เปลี่ยนแค่คำ ภาพหมุดเหมือนเดิม):** หัวรายการ "ไดโนเสาร์ใกล้คุณ" · แถบสรุป "ไดโนเสาร์ N" · ขั้นสอนเล่น · คำว่า "กระดูก" ในการขุด (คำแนะนำ เจอ/ร้าว ผลการขุด) → "ร่องรอยโบราณ" · คำแปล en/lo ครบ
- ภาพเทียบก่อน/หลังจาก Chromium 3x ในแชท · **ยังไม่ได้ดูบนมือถือจริง** · ทำเฉพาะ repo นี้ (หน้าเก่า rrevx.com/dino ไม่เปลี่ยน)

**`#dino-maps-cors` — แผนที่ของเราบน dinotrak.app** (25 ต.ค.: หน้าเกมขึ้น "สำรอง OpenFreeMap" เพราะ bucket `rrevx-maps` ส่ง CORS ให้เฉพาะ rrevx.com — ตรวจด้วย net.http_get แล้ว)
1. https://dash.cloudflare.com → R2 Object Storage → bucket **rrevx-maps** → Settings → **CORS policy** → Edit
2. แก้ `AllowedOrigins` ให้เป็น `["https://rrevx.com","https://www.rrevx.com","https://dinotrak.app","https://www.dinotrak.app"]` (ส่วนอื่นคงเดิม · ต้นฉบับ = repo rrevx `infra/map/r2-cors.json`) → ถ่ายภาพก่อน Save → **หยุดถาม Kelvin** → Save
3. รายงาน `#dino-maps-cors` · แชทตรวจด้วย net.http_get (Origin dinotrak.app ต้องได้ access-control-allow-origin) · ในเกม ◎ → แผนที่ ต้องขึ้น "พร้อม" ไม่มีคำว่าสำรอง

## 0f) มินิเกมแบบ RPG (Kelvin 25 ต.ค. "ทำ minigame 1 การสงบไดโนเสาร์ 2 การแสกน 3 การประจำการ ให้มีแอฟเฟคสุดอลังการ เหมือนแนว RPG ภาพและเสียง เครื่องสั่นสุดมันส์ และใช้เวลาสงบสัตว์ประมาณ 3-5 นาที" + "ตัวง่าย 2 ด่าน ตัวกลาง 3-4 ด่าน ตัวยาก 5-6 ด่าน")
- **สงบสัตว์ = ด่านบอส** (เซิร์ฟเวอร์ `calm.ts` `makePhased` + `phaseCount`): ด่านละ `CALM_MS` ~~50~~ 25 วิ (DT-179 30 ต.ค.) พัก `CALM_GAP_MS` 4 วิ · common 2 ด่าน (~1¾ นาที) · uncommon 3–4 (~2¾–3¾) · rare 5–6 (~4½–5½) สุ่มต่อครั้ง · หัวใจเร็วขึ้น 12%/ด่าน · ตัดสินจากทั้งไฟต์ (เกณฑ์เดิม) + ส่ง `phase_scores` ให้หน้าเกมโชว์ดาวต่อด่าน · เทสต์ใช้ `CALM_PHASES:2` `CALM_MS:2500` `CALM_GAP_MS:500`
  - หน้าเกม: แถบ "ความดุร้าย" ลดตามที่ตรงจังหวะ · ป้ายเปิดด่าน (ชื่อด่าน: สบตา / คลื่นคำราม / พายุอารมณ์ / หัวใจเต้นรัว / ฝ่ารอยแยกเวลา / ใจต่อใจ) + เสียงฆ้อง + สั่นยาว + จอสั่น + ออร่าสีของด่าน · PERFECT/GREAT/MISS · คอมโบ (ทุก 10 = "สกิล" ป้าย+พลุ) · เคลียร์ด่าน = ป้าย + % · ชนะ = แฟนแฟร์ + พลุ 160 ชิ้น + สั่นยาว · แพ้ = เสียงต่ำ + จอสั่น · ปิดกลางไฟต์ถามก่อน (เสียโอกาส 1 ครั้ง)
- **สแกน = ถอดรหัสร่องรอย** (`web/games.js` `DinoGames.scan`): เรดาร์หมุน แตะตอนเข็มผ่านสัญลักษณ์ 3 อัน (เร็วขึ้นทุกครั้ง) ใน 25 วิ → ค่อยเรียก `/v1/traces/scan` · ของที่ได้เด้งเป็นการ์ด (ไข่ = การ์ดทอง)
- **ประจำการ = ซิงค์ดาวเทียม** (`DinoGames.sync`): กดค้างชาร์จ ปล่อยในแถบเขียว 3 รอบ (แถบแคบลง) ใน 30 วิ → ค่อยเรียก `/v1/stations/checkin` · การ์ดคะแนนทีม/ไอเทม/อำพัน · ไกลเกินระยะ = บอกให้เดินเข้าไปก่อน ไม่เปิดเกม
- เกมสแกน/ประจำการเป็นด่านก่อนเรียก API อย่างเดียว ของรางวัลยังมาจากเซิร์ฟเวอร์ตามกติกาเดิม · แพ้ = ลองใหม่ได้ไม่เสียอะไร
- เสียงใหม่ใน `fx.js` (perfect great impact combo phase skill charge lock victory defeat) + `FX.flash` `FX.banner` `FX.quake` `FX.rumble` (จังหวะสั่นสำเร็จรูป)
- เทสต์: UI สแกน/ประจำการเล่นผ่าน `DinoGames._win()` · ยังไม่ได้เล่นจริงบนมือถือ (ความยาก ความยาวไฟต์ ความแรงการสั่น ต้องปรับตามที่ Kelvin ลอง)

## 0e) ศูนย์ติดตามปรากฏการณ์ (เดิม "สถานีวิจัย") บนแผนที่ (Kelvin 25 ต.ค. "แสดงสถานีวิจัยบน map และเปลี่ยนชื่อสถานีวิจัยเป็น ศูนย์ติดตามปรากฏการณ์")
- ชื่อที่ผู้เล่นเห็นเปลี่ยนทั้งหมด (หัวการ์ด, คำอธิบายทีม, แถบสรุป "ศูนย์ N", ข้อความผิดพลาด, privacy) · en "Phenomenon Tracking Center" · lo "ສູນຕິດຕາມປະກົດການ" · ในโค้ด/API ยังชื่อ station (ไม่เปลี่ยน)
- หมุดบนแผนที่ `drawStations()` (`.dt-stn-m`): เสาสัญญาณมือถือโครงเหล็ก 3 มิติ (แผงเสาอากาศ 3 ด้าน ไฟยอดสีทีมที่ถือ ยังไม่มีใครถือ = เงิน · Kelvin 25 ต.ค. "เป็นรูปเสาสัญญาณมือถือ") + ป้าย 📶 · มีรอยแยกใหญ่ = ป้าย 🦖 กะพริบ · แตะ = เปิดการ์ดศูนย์ เลื่อนไปแถวนั้น (กะพริบ) + แผนที่ไปที่ศูนย์ · ร่องรอยที่เป็นศูนย์ไม่วาดซ้ำเป็นหมุดร่องรอย · ซูมใกล้ = เสา 3 มิติขนาดจริง (เดิม) แทน
- เทสต์ DT-30/31/32 UI ตรวจปุ่มสแกนปิดในจังหวะเดียวกับที่ผลขึ้น (cooldown ในเทสต์แค่ไม่กี่วินาที — สาเหตุจริงของที่ล้มเป็นพัก ๆ) · DT-60/61/63/65 UI ตรวจหมุดศูนย์
- **แตะชื่อศูนย์ในรายการ = แสดงบนแผนที่เหมือนรอยแยก** (Kelvin 25 ต.ค.): `showStation()` แผนที่ไปที่ศูนย์ ซูม 17.6 เห็นเสา 3 มิติ (`w3Stations()` สร้างเสาให้ทุกศูนย์ในรายการ ไม่ใช่เฉพาะ 12 ร่องรอยใกล้สุด) · หมุด + แถวเรืองฟ้า · จอแคบย่อแผงรายการลงให้เห็นแผนที่
- ยังไม่ได้ดูบนมือถือจริง

## 0c) เอฟเฟกต์หลังสำเร็จ (Kelvin 25 ต.ค. ภาพหน้าจอ "ปรับกระดูกที่ขุดพบแล้ว และสัตว์ที่สงบสำเร็จแล้วใหม่ให้มีเอฟเฟกต์แปลกตาขึ้น")
- **ขุดแล้ว = ศิลาปลุกชีพ** (`Props3D.build('relic', { species })`): กระดูกทองลอยหมุน · วงอักขระทองหมุนบนพื้น · ลำแสงทอง · ผลึกอำพัน 5 ก้อนโคจร · ประกายลอยขึ้นตามลำแสง · **โฮโลแกรมเส้นแสงสีฟ้าของตัวที่ปลุกชีพ** หมุนอยู่เหนือกระดูก กระพริบแบบสัญญาณ
- **สงบแล้ว = พรสายรุ้ง** (`Props3D.build('blessing')`) แทนวงรอยแยก: วงแสงสายรุ้งหมุนที่พื้น · ซุ้มรุ้งโยก · หัวใจ 9 ดวงลอยขึ้น · ประกายดาวกระพริบ (ตัวไดโนเสาร์ยังเชื่อง มีหัวใจของมันเองเหมือนเดิม)
- หมุดบนแผนที่ + แถวในรายการ: แทน ✓ ด้วยตัวนั้นในวงแสงหมุน (ขุดแล้ว = ทอง + ลำแสง + ลอยขึ้นลง · สงบแล้ว = วงรุ้ง + 💖✨ ลอย) + ป้าย 🦴 / 💖 · `look.css` ท้ายไฟล์ · โหมดประหยัดแบต/ลดการเคลื่อนไหว = หยุดหมุน
- สำเร็จแล้ววาดใหม่ทันที (`markDone` → `renderRifts`) · เทสต์ DT-22/DT-28/DT-67 ตรวจคลาส/ป้าย/ของ 3 มิติ (`relic:`, `bless:`) · ภาพพรีวิวจาก Chromium ในแชท (ยังไม่ได้ดูบนมือถือจริง)
- แสงแบบบวกสี (additive) บนแผนที่สีอ่อนกลายเป็นขาวหมด → ใช้สีเข้มโปร่งแสงแทน
- พอร์ตจาก rrevx `68d14ca` แล้ว

## 1) งานนี้คืออะไร
- เกมมือถือแนวเดินบนแผนที่จริง ตามรอย ขุดฟอสซิล ปลุกชีพไดโนเสาร์ (รวมไดโนเสาร์ที่ค้นพบในไทย 13 ชนิด) · ใช้กลไก ชื่อ ภาพ UI ของตัวเอง **ไม่ใช้กลไกปาเพื่อจับ** (สิทธิบัตร Nintendo ดู `docs/dino/RISKS.md` ข้อ 1)
- **ชื่อเกม = DinoTrak** (Kelvin `#dinotrak` 23 ต.ค. แทน "Dinosaur Play") · ชื่อไทยเสนอ "ไดโนแทร็ก" · ยังต้องรอผลค้นเครื่องหมายการค้า `#dino-tm` ก่อนซื้อโดเมน/ลง store/ตั้งชื่อบน Roblox
- ไม่ใช่งานแชทนี้: Ride, ส่งของ, Maps API (`workers/maps-api`), AaiixZ, FB ของเพจอื่น · **การโพสต์ DinoTrak ทุกช่องทาง รวมเพจ FB DinoTrak = แชท dino-post** (Kelvin 24 ต.ค. ส่งมอบจากแชท FB · ข้อมูลเพจ = หัวข้อ "รับมอบงาน FB จากแชท FB" ท้ายไฟล์ · แผน/คำสั่ง = `docs/handover-dino-post.md`)

## 2) การตัดสินใจของ Kelvin (23 ต.ค. 2569)
- **3 ช่วง:** เว็บ (P0–P6) → เกมเสริม Roblox "DinoTrak: อีกฝั่งรอยแยก" (ชื่อเสนอ · R0–R3 หลัง P5 · เรื่องกลับด้าน: แทร็กเกอร์หลุดไปโผล่ยุคดึกดำบรรพ์ Kelvin 23 ต.ค.) → Unity (U0–U3) **เมื่อรายได้สุทธิเว็บ + Roblox พอจ่ายค่าทีม Unity 6 เดือน ติดกัน 3 เดือน หรือได้เงินลงทุน**
- **`#dino-rrevx`:** อยู่ใน repo rrevx แบบ AaiixZ · ไม่สร้าง repo `dinosaur-play` (ร่างแรกเคยเตรียมไว้ในเครื่องแชทนี้ ไม่ได้ push — เนื้อหาย้ายมาที่ `docs/dino/` แล้ว)
- **`#dino-cf-b`:** ข้อมูลเกมทั้งหมดบน Cloudflare (Worker + D1 + Durable Objects) · Supabase ของ rrevx ใช้**เฉพาะล็อกอิน** · ไม่มีค่า Supabase เพิ่ม (องค์กร Kelvin แผน free มี 2 project แล้ว สร้างเพิ่มไม่ได้)
- แหล่งขุด/พื้นที่ห้ามเกิดจาก D1 `rrevx-places` (อ่านอย่างเดียว ส่งออกรายเดือน) · Raid ด้วย Durable Objects (Workers Paid เปิดอยู่แล้ว)
- Roblox: Group ของบริษัทเป็นเจ้าของ · เริ่มหลัง AaiixZ บน Roblox เปิด · โค้ด `roblox-dino/`
- ไม่มีกาชา/กล่องสุ่ม · ร้านค้า: Stripe บนเว็บ / Google Play Billing ในแอป
- **โลโก้ + ไอคอน (Kelvin 24 ต.ค. "เอาแบบ ค ไม่มีคน"):** เงา Phuwiangosaurus คอยาวยืนหน้ารอยแยกแสง บนแผ่นเขียวของเกม · ชื่อ "DinoTrak" (Fredoka) + "ไดโนแทร็ก" (Mitr) ทั้งคู่ OFL แปลงเป็นเส้นแล้ว จุดตัว i = หยดอำพัน · ต้นแบบ `workers/dino-api/tools/logo.mjs` → `cd workers/dino-api && node tools/make-icons.mjs` สร้าง `site/dino/favicon.svg`, `site/dino/icons/` (mark.svg ที่หัวหน้าเกมแทน 🦕, icon/maskable 192·512, apple-touch-icon 180 พื้นเต็มแผ่น) และ `docs/dino/brand/` (แนวนอน/แนวตั้ง/พื้นมืด/ขาวดำ · `dinotrak-mark-mono-1000.png` ใช้แนบคำขอจดเครื่องหมายการค้า `#dino-tm`) · ห้ามแก้ไฟล์ปลายทางเอง · ไม่ใช้ T-rex/โครงกระดูกในวงกลม (เลี่ยงความคล้าย Jurassic World/DinoTracker) · แบบที่ไม่เลือก (รอยเท้ายักษ์, รอยเท้าแยก) ดูในหน้าเทียบ https://claude.ai/artifact/9GUmZEqJgRFig6jVLBWumW · **หน้าสื่อรวม DinoTrak Media (Kelvin 24 ต.ค.) = https://claude.ai/artifact/9MMu4i4DVxAqAEAW3SM8sJ** (คลิปหนังสั้น "อีกฝั่งรอยแยก" 4 ไฟล์: แนวนอน 1:12, แนวนอน 15 วิ, TikTok 1:12, Reels/Shorts 15 วิ + ภาพปก 2 ไฟล์ เก็บถาวรในหน้านั้นพร้อมปุ่มบันทึก · ลิงก์งานโลโก้/แบรนด์/DinoTrak ทั้งหมด · **Kelvin อนุมัติโพสต์ทุกช่องทาง 24 ต.ค.** → ข้อความโพสต์ + คำสั่ง Cowork (TikTok/IG/YouTube) = `docs/dino/POSTING.md` · **ผู้โพสต์ทุกช่องทาง รวม Facebook = แชท dino-post (Kelvin 24 ต.ค. · `docs/handover-dino-post.md`)** · Shorts ต้องใช้ไฟล์แนวตั้ง · รอรายงาน `#dino-posted`) · **แผ่นรวมโลโก้ + ปุ่มบันทึกไฟล์ (Kelvin 24 ต.ค. "ใช้รูปแบบนี้") = https://claude.ai/artifact/VA26f3csXSR3PDxJ7Bx1Mk** · **หน้าแบรนด์ (เก็บโลโก้ไว้ใช้, Kelvin 24 ต.ค.) = https://claude.ai/artifact/1Uk4e5ra6NkrH5oLUWx7hY** (design system: ไฟล์โลโก้/ไอคอนทุกแบบ สี ตัวอักษร กฎการวาง · แชทอื่นอ่าน `project/README.md` ของหน้านี้ก่อนใช้โลโก้ · แก้โลโก้แล้วต้องอัปโหลดไฟล์ชุดใหม่ขึ้นหน้านี้ด้วย)
- **แนวภาพไดโนเสาร์ 3D (Kelvin 24 ต.ค. ส่งภาพตัวอย่าง 5 ภาพ "ส่งต่อให้แชท dinosaur dev นำไปใช้ในเกม"):** เก็บที่ `docs/dino/style-refs/` (ref-01…05 + `moodboard.jpg` สีที่ดูดจากภาพ) · คู่มือ `docs/dino/ART-STYLE.md` (กฎแนวภาพ 10 ข้อ: หัวโต 35–45% ตาโตประกาย 2 จุด แก้มชมพู ท้องครีม แขนขาป้อม หนามปลายมน ลายจุดเป็นกลุ่ม · ชุดสี A–E เขียวอมฟ้า/มิ้นต์/ส้มอำพัน/เขียวหม่น/ฟ้า · วิธีแปลงใน `toon.js`/`dino3d.js`) · **ภาพเป็นภาพสต็อกมีลิขสิทธิ์ (มีลายน้ำ shutterstock) → ใช้เป็นทิศทางเท่านั้น ห้ามใส่ใน `site/` ห้ามใช้เป็น texture ห้ามปั้นเหมือนตัวใดตัวหนึ่ง** · งานแชท dino dev: ทำรอบแรกตาม ART-STYLE ข้อ 5 → หน้าเทียบภาพ → รอ Kelvin `#dino-art` (รายการ `dino-32` ในหน้างานค้าง)
  - **หน้าเทียบ 5 ตัวทำแล้ว 24 ต.ค. (Kelvin "ทำหน้าเทียบภาพ 5 ตัวให้ดูเลย และแนะนำด้วยว่าผู้เล่นผู้หญิงชอบแบบไหน" + "ยึดแบบจากเอกลักษณ์ตามแต่ละสายพันธุ์ด้วย"):** https://claude.ai/artifact/Gtk9bPWBvFS4X2WNfN4k5o (หมุนดู 3D ได้) · ต้นแบบ `docs/dino/preview/refstyle3d.js` (ภูเวียงเวเนเตอร์ มินิโมเคอร์เซอร์ อีสานโนซอรัส ไทรเซอราทอปส์ วายุแรปเตอร์ · หน้าตาจากภาพตัวอย่าง รูปร่างจากสายพันธุ์จริง) · ภาพเทียบกับภาพต้นฉบับ `docs/dino/style-refs/compare-v1.jpg` · คำแนะนำผู้เล่นผู้หญิง + หลักฐานใน ART-STYLE ข้อ 4.6 · **ยังไม่ได้ใส่ในเกม** รอ `#dino-art` แล้วแชท dino dev ย้ายเทคนิคเข้า `dino3d.js` ใช้กับทั้ง 35 ตัว
  - **`#dino-art` ตอบแล้ว (Kelvin 24 ต.ค.): "ใช้ลุค ref-05 เป็นหลัก หน้า ref-02 ใช้กับคู่หู"** → ลุค ref-05 กับทุกตัวทุกที่ · หน้า ref-02 (ตาดำล้วน ปาก ω แก้มชมพูชัด ไม่มีฟัน) กับตัวที่เป็นคู่หู 🐾 **ไอคอนไดโนเสาร์ และสติกเกอร์ (Kelvin สั่งเพิ่ม "ใช้หน้า ref-02 กับไอคอนด้วย" + "กับสติกเกอร์ด้วย" · เกมยังไม่มีสติกเกอร์ = กติกาตอนทำ)** ตัว/สี/เงายังเป็น ref-05 · ไม่รวมโลโก้/ไอคอนแอป · รายละเอียด `docs/dino/ART-STYLE.md` ข้อ 4.7 · QUESTIONS A24 · งานต่อ = แชท dino dev (จัดสี 35 ตัว + หน้าคู่หู + เปิด v2 เป็นค่าเริ่มต้น)
  - **สติกเกอร์ LINE ชุดที่ 1 (Kelvin 24 ต.ค. "ทำสติกเกอร์ LINE ชุดแรก 8 ตัว"):** `docs/dino/stickers/line-set-01.zip` (8 ตัว 370×320 + ภาพหลัก 240×240 + แท็บ 96×74 PNG โปร่งใส) · ตัวลุค ref-05 + หน้า ref-02 · วายุแรปเตอร์ "สวัสดี"/"ง่วงจัง" · มินิโมเคอร์เซอร์ "ขอบคุณนะ"/"เย้!" · ภูเวียงเวเนเตอร์ "โอเค!" · อีสานโนซอรัส "รักนะ" · ไทรเซอราทอปส์ "ไปเดินกัน!"/"ขอโทษน้า" · สร้างจากโค้ด `docs/dino/stickers/tools/` (ตัวอักษร Mitr OFL) · **Kelvin ตอบ 24 ต.ค.: ชื่อชุดใช้ได้ (ไดโนแทร็ก ลูกไดโนตัวจิ๋ว / DinoTrak Baby Dinos) · ผู้สร้าง/ลิขสิทธิ์ = ชื่อบริษัท (HASHBX GLOBAL COMPANY LIMITED) · ราคา 30 บาท** · **ส่งตรวจแล้ว 24 ต.ค. ~22:05: Waiting for Review · Sticker ID 48581540** (ราคา 31THB+ เพราะ LINE ไม่มี 30 บาท — Kelvin ยืนยัน · ทุกประเทศ · Start sales manually = ไม่ขายจนกว่ากด Release · ข้อมูลรับเงิน Kelvin กรอกเอง) · รายละเอียดใน README · คำสั่ง Cowork `#dino-line-stickers` ใน `docs/dino/stickers/README.md` (หยุดก่อนกดขอตรวจ/เปิดขาย)
  - **สติกเกอร์ LINE ชุดที่ 2 (Kelvin 24 ต.ค. "ทำสติกเกอร์ LINE ชุดที่ 2 อีก 8 ตัว"):** `docs/dino/stickers/line-set-02.zip` · อรุณสวัสดิ์ / สู้ ๆ! / หิวแล้ว / ว้าว! / คิดถึงนะ / 555 / ฝันดีนะ / รอแป๊บนะ · ชื่อชุด "ไดโนแทร็ก ลูกไดโนตัวจิ๋ว 2" / "DinoTrak Baby Dinos 2" · ผู้สร้าง/31THB+/ทุกประเทศ ตามชุดที่ 1 · **ส่งตรวจแล้ว 24 ต.ค. ~22:18: Waiting for Review · Sticker ID 48586694** (31THB+ · ทุกประเทศ · Start sales manually) · เปิดขายต้องให้ Kelvin ยืนยัน · คำสั่ง Cowork `#dino-line-stickers-2` ใน `docs/dino/stickers/README.md` · เครื่องมือ: `tools/run.js <ชุด>` + `specs-NN.js` (เพิ่มสีหน้า `laugh` ใน refstyle3d.js)
  - **สติกเกอร์ LINE ชุดที่ 3 (Kelvin 24 ต.ค. "ทำสติกเกอร์ LINE ชุดที่ 3 อีก 8 ตัว"):** `docs/dino/stickers/line-set-03.zip` · ยินดีด้วย! / บ๊ายบาย / ไม่เป็นไรนะ / งง? / กินข้าวยัง? / งอนแล้วนะ / เหนื่อยจัง / เยี่ยมเลย! · ชื่อชุด "ไดโนแทร็ก ลูกไดโนตัวจิ๋ว 3" · ผู้สร้าง/31THB+/ทุกประเทศ ตามชุดที่ 1 · **ส่งตรวจแล้ว 24 ต.ค. ~22:25: Waiting for Review · Sticker ID 48587065** (Kelvin สั่งในแชท Cowork) · **ทั้ง 3 ชุดรอผลตรวจ — เปิดขาย (Release) ต้องให้ Kelvin สั่ง** · คำสั่ง Cowork `#dino-line-stickers-3` ใน README
  - **ปุ่มขายสติกเกอร์ LINE ในเกม (Kelvin 24 ต.ค. "ส่งคำสั่งเพิ่มปุ่มขาย sticker line ให้ dino dev"):** ส่งงานให้แชท Dino DEV แล้ว (ข้อความตรงถึง session) — ปุ่ม/การ์ดเปิดหน้าร้าน LINE STORE ของแต่ละชุด (ไม่ขายในเกม) · **ซ่อนจนกว่าชุดนั้นเปิดขายจริง** · URL `store.line.me/stickershop/product/<ID>` ต้องตรวจหลัง Release (ยังไม่ยืนยันว่า ID ใน Creators Market = product ID) · ซ่อนในโหมดแอป Android (นโยบาย Play) · 2 ภาษา
- **โครงเรื่องไซไฟ (Kelvin 23 ต.ค.):** รอยแยกกาลเวลาเปิดตรงร่องรอยโบราณ ไดโนเสาร์หลุดมาโลกปัจจุบัน ผู้เล่น = แทร็กเกอร์ · เรื่องเล่าฉบับเปิดเกม + แท็กไลน์ "ทุกก้าวคือ 130 ล้านปี" อยู่ใน `docs/dino/GDD.md` ข้อ 1 · ยังเป็นร่าง รอ Kelvin ตรวจ · **เรื่องเล่าเกมเสริม Roblox (Kelvin 23 ต.ค. "เราหลุดเข้าไปในรอยแยกเวลาไปโผล่ในโลกดึกดำบรรพ์")** อยู่ใน GDD ข้อ 1 หัวข้อย่อยที่สอง: ไปโผล่ภูเวียง 130 ล้านปีก่อน เก็บอำพันเพื่อกลับบ้าน ค่ายร้างมีโลโก้ DinoTrak (ปมเดียวกับเกมหลัก) · ชื่อเสนอ "อีกฝั่งรอยแยก" รอ Kelvin

## 3) โครงสร้างที่จะสร้าง (P0)
| ที่ | อะไร |
| --- | --- |
| `site/dino/` | เกม HTML/JS ล้วน (noindex) → `rrevx.com/dino/` · หน้าใช้ GPS ต้องใส่ `<script src="/appgeo.js">` ใน `<head>` ก่อนสคริปต์อื่น (กฎกลาง) |
| `workers/dino-api/` | Worker ของเกม + D1 `rrevx-dino` + Durable Objects (เซลล์ / ผู้เล่น / Raid) + Cron Triggers · deploy ผ่าน GitHub Actions ด้วย secret `CLOUDFLARE_API_TOKEN` เดิม (แบบ `maps-api.yml`) |
| `docs/dino/SPEC.md` | แตก GDD เป็น FR-xx (ทำใน P0) |
| `roblox-dino/` | ช่วง 2 เท่านั้น |

- **ล็อกอิน:** ปุ่ม Google แบบ `/ride` (`site/gsignin.js` → `signInWithIdToken`) · รหัสผ่านเฉพาะบัญชีทีมตรวจ Play/บัญชีทดสอบ · Worker ตรวจ JWT ของ Supabase เองด้วย JWKS `https://lqqkbvnceaicqsrmmrku.supabase.co/auth/v1/.well-known/jwks.json` (ตรวจ 23 ต.ค.: มีคีย์ **ES256** `kid 7a5ccbd3-…`) — **ยังไม่ได้ยืนยันว่า access token จริงเซ็นด้วย ES256** (ถ้ายังเป็น HS256 แบบเดิม ต้องให้ Kelvin หมุนคีย์ใน Supabase หรือใช้วิธี Maps API ที่เรียก `/auth/v1/user`) → ตรวจ header `alg` ของ token จริงตอน P0
- **ห้าม:** ใช้ Realtime ของ Supabase · สร้างตารางเกมใน Supabase · เรียก `/auth/v1/user` ทุกคำขอ (กิน log 1 GB ของ rrevx)

## 4) สถานะ
- **P0 (Kelvin `#dino-p0` 23 ต.ค.) — deploy แล้ว 23 ต.ค. 23:44 เวลาไทย (Kelvin "ทำต่อได้เลย")** (สเปก `docs/dino/SPEC.md` DT-01…DT-06)
  - Worker `rrevx-dino-api` version `9bc7f0d2-1a12-4a81-9a46-4b4fdec6a180` ที่ `https://dino-api.rrevx.com` · D1 `rrevx-dino` สร้างแล้ว (apac) + migration 0001 · workflow run 39989228226
  - ตรวจหลัง deploy (workflow + `net.http_get` จาก Supabase): `/v1/health` → `{"ok":true,"db":"ok","cell":"ok"}` · `/v1/me` ไม่มี token → 401 `login_required` · CORS ตอบ `https://rrevx.com`
  - หน้า `rrevx.com/dino/` ขึ้นจริง (Kelvin เปิดบนมือถือ 23:41 ก่อน deploy: เจอ session ของ rrevx.com แล้ว ถามเซิร์ฟเวอร์เกม แต่ยังต่อไม่ได้ตามคาด) · เพิ่มปุ่ม "ลองใหม่" แล้ว (`750d2a4`)
  - **P0 ผ่านครบ 23 ต.ค. 23:50:** Kelvin เปิด rrevx.com/dino/ บนมือถือ (session Google ของ rrevx.com เดิม) เห็น "พร้อมเล่น" รหัสผู้เล่น `184311e7` เริ่มเล่น 23 ต.ค. 2569 · "เซิร์ฟเวอร์เกม: พร้อม" (ภาพหน้าจอในแชท) → แถว `players` แถวแรกบน D1 `rrevx-dino` คือบัญชี Kelvin
- **P1 แผนที่ + การตามรอย (Kelvin อนุมัติ 23 ต.ค. 23:55) — deploy แล้ว 24 ต.ค. 00:16 เวลาไทย (`baeb258`, Worker version p1, workflow run 39993502559: D1 migration ไม่มีใหม่, DO migration v2 `Player`, health ok) · เทสต์ 28/28 · **ผ่าน 24 ต.ค. 01:2x: Kelvin "ผ่านทั้งหมด" (#dino-walk, #dino-domain-done, #dino-tm รอบ 2) → เริ่ม P2** (หลักฐานซื้อโดเมนและตาราง #dino-tm รอบ 2 ยังไม่ได้ส่งเข้าแชท)** (สเปก DT-10…12 ใน `docs/dino/SPEC.md`)
  - `site/dino/`: แผนที่ MapLibre เต็มจอจาก `maps.rrevx.com/style.json` (PMTiles ตัวเดียวกับ Ride, ธีมสีจอเครื่อง DinoTrak) สำรอง OpenFreeMap → raster OSM · เครดิต OSM/OpenMapTiles/Overture · GPS watchPosition + จุดแทร็กเกอร์ + วงความแม่น + ปุ่มตามฉัน ◎ · ส่ง `/v1/pos` ≤ 1/10 วิ และ ≥ 10 ม. · แผงสถานะ: สัญญาณ GPS / บันทึกรอย / เซิร์ฟเวอร์ / แผนที่
  - `workers/dino-api`: `POST /v1/pos` → Durable Object `Player` (1 ตัว/แทร็กเกอร์) เก็บเฉพาะตำแหน่งล่าสุด · ปฏิเสธ `too_fast` (< 8 วิ), `low_accuracy` (> 300 ม.), `teleport` (> 150 กม./ชม. เว้นห่าง > 3 ชม.) · `/v1/me` คืน `pos` · ค่าปรับได้ด้วย vars `POS_*` ใน wrangler.toml · migration DO tag v2 (ไม่มี D1 migration ใหม่)
  - เทสต์เพิ่ม: Worker 7 ข้อ (DT-11/12) + UI 4 ข้อ (สไตล์ปลอม + geolocation ปลอม + สำรองเมื่อ maps.rrevx.com ล่ม + กระโดด 60 กม.) · Chromium ใน sandbox มี WebGL (swiftshader) จึงตรวจสีธีม/เครดิตบนแผนที่จริง
  - บั๊กที่เจอระหว่างทำ: `maplibre-gl.css` ตั้ง `.maplibregl-map{position:relative}` ทับ `.dt-map{position:absolute}` ทำให้แผนที่สูง 0 → ใช้ `#dt-map` เป็น flex item แทน (แถบบนลอยทับ แผงล่างอยู่ใต้แผนที่ ปุ่มเครดิตของ MapLibre จึงไม่ถูกแผงบัง)
  - ข้อจำกัด P1: ทุกสไตล์ต้องมี WebGL (ไม่มี Leaflet raster แบบ Ride) อุปกรณ์ไม่มี WebGL เห็นข้อความแทนแผนที่ แต่ GPS/บันทึกยังทำงาน · ยังไม่มีรอยแยก/ไดโนเสาร์ (P2)
  - **เกณฑ์ผ่าน P1 ที่ต้องทดสอบจริง:** Kelvin เดินจริง 30 นาทีบนมือถือ (เปิด rrevx.com/dino/ ค้างไว้) ไม่ค้าง · "บันทึกรอย" ขึ้น ✓ เป็นระยะ · นั่งรถ > 150 กม./ชม. ไม่น่าเกิดในเมือง (ทดสอบในเทสต์แทน) → รายงาน `#dino-walk` พร้อมภาพหน้าจอตอนเดิน
  - **สรุปเทียบเกณฑ์ P0 (SPEC DT-01…06):** หน้า `/dino/` ขึ้นจริง ✅ · `/v1/health` ok ✅ · ล็อกอินแล้ว Worker รู้ว่าใคร ✅ (จริง) · CORS/401 ✅ (workflow + net.http_get) · เทสต์ 17/17 ✅ · SPEC อนุมัติโดยปริยาย (Kelvin สั่ง #dino-p0 และตรวจผล) · **ถัดไป P1 รอ Kelvin สั่ง `#dino-p1`**
  - ทุกครั้งที่ deploy ใหม่: Run workflow "DinoTrak API" ติ๊ก deploy (ยังไม่เปิดอัตโนมัติ) · ต่อไปอาจเปิดอัตโนมัติเมื่อ Kelvin สั่ง
  - `workers/dino-api/`: `/v1/health` (D1 + Durable Object `Cell`), `/v1/me` (สร้าง `players` ครั้งแรก ไม่เก็บอีเมล), ตรวจ JWT ES256 ด้วย JWKS + สำรอง HS256 ผ่าน `/auth/v1/user` (แคช 60 วิ), CORS เฉพาะ rrevx.com · migration `0001_players.sql` · domain `dino-api.rrevx.com`
  - `site/dino/` (`index.html`, `dino.js`, `dino.css`): ปุ่ม Google แบบ /ride → เรียก `/v1/me` · เซิร์ฟเวอร์ล่ม = ข้อความชัดเจน · ทดสอบในเครื่องกับ `?api=` (localhost เท่านั้น)
  - เทสต์: `cd workers/dino-api && npm ci && npm test` = Worker ใต้ `wrangler dev --local` + Supabase ปลอม (คีย์ ES256 สร้างตอนเทสต์) 14 ข้อ + หน้าเว็บจริงใน Chromium 384×830 3 ข้อ (ข้าม UI ถ้าไม่มี Chromium; ตั้ง `CHROMIUM_PATH` ได้)
  - `.github/workflows/dino-api.yml`: เทสต์ทุก push ที่แก้ `workers/dino-api/**` หรือ `site/dino/**` · **deploy เฉพาะกด Run workflow (deploy = true)** จนกว่า Kelvin ตรวจ deploy แรกแล้วสั่งเปิดอัตโนมัติ · deploy ครั้งแรกสร้างของจริงในบัญชี Cloudflare: D1 `rrevx-dino` (apac), Worker `rrevx-dino-api`, custom domain `dino-api.rrevx.com`
  - ยังไม่ได้ทดสอบจริง: ~~ล็อกอิน Google จริง~~ (ผ่าน 23 ต.ค. 23:50) · token จริงของ Supabase rrevx เป็น ES256 หรือ HS256 (ล็อกอินผ่านแล้วแต่ยังไม่รู้ว่าใช้ทางไหน ดูจาก Cloudflare log ของ Worker ได้เฉพาะในบัญชี Cloudflare) (ทั้งสองแบบใช้ได้ HS256 จะเรียก Supabase นาทีละครั้งต่อ token — ดูได้จาก Cloudflare log ของ Worker หลัง Kelvin ล็อกอิน)
- **P2a รอยแยกเปิด + สงบสัตว์ + สมุดแทร็กเกอร์ (เริ่ม 24 ต.ค. หลัง Kelvin "ผ่านทั้งหมด") — เทสต์ 37/37 · deploy แล้ว 24 ต.ค. 01:48 เวลาไทย (`3110355`, workflow run 40005980356: D1 migration 0002 + Worker `p2a` · ตรวจหลัง deploy: `/v1/health` version p2a ok, `/v1/species` 10 ตัว, `/v1/rifts` ไม่ล็อกอิน 401, หน้า rrevx.com/dino/ ขึ้น "P2 ทดสอบ" `dino.js?v=f2bee339`) · รอ Kelvin `#dino-p2a`** (สเปก DT-20…25)
  - `workers/dino-api`: `src/rifts.ts` (H3 r10 + ช่วง 15 นาที + HMAC seed ลับใน D1 `config`) · `src/calm.ts` (จังหวะหัวใจ + ให้คะแนนการแตะ) · Player DO เพิ่ม `/rifts`, `/calm/start`, `/calm/finish` (นับครั้ง/ผล/ตำแหน่งในที่เดียว) · `GET /v1/species`, `GET /v1/rifts`, `POST /v1/rifts/calm/start|finish`, `GET /v1/dex` · migration **0002** (`config`, `species` 10 ตัวไทยฉบับร่าง, `captures`) · Worker version `p2a` · dependency ใหม่ `h3-js` 4.1.0 (รันใน workerd ได้ ไม่มี eval)
  - `site/dino/`: จุดรอยแยกบนแผนที่ + รายการ "รอยแยกใกล้คุณ" + การ์ดรอยแยก + หน้าต่างสงบสัตว์ (วงแหวนหดตามจังหวะหัวใจ แตะหรือ Space) + สมุดแทร็กเกอร์ 📖 · ยืนนิ่งเกิน 45 วิ ส่งตำแหน่งซ้ำ และส่งล่าสุดก่อนเริ่มสงบเสมอ
  - เทสต์เพิ่ม: Worker 7 ข้อ (สายพันธุ์, รอยแยกตรงกันสองคน, ไกลเกิน, เร็วเกิน, 3 ครั้ง, id ผิด/ปิดแล้ว, ตำแหน่งเก่า) + UI 2 ข้อ (เห็นรอยแยก · พลาด → ลองใหม่ → สงบได้ → อยู่ในสมุด) · ภาพหน้าจอใน `/tmp/dino_ui/p2-*.png` ตอนรันเทสต์
  - **ยังไม่มี (P2b):** พื้นที่ห้ามเกิด (รอยแยกอาจอยู่กลางถนน/ในที่ส่วนบุคคล — ตอนนี้ทดสอบเฉพาะ Kelvin, ห้ามชวนคนอื่นเล่นก่อน P2b) · ชีวนิเวศ (ตอนนี้สุ่มสายพันธุ์ทั่วไป) · รอยเท้าตัวหายาก · ขุดฟอสซิล · ล็อกความเร็ว 25 กม./ชม. ตอนสงบสัตว์ (P4)
  - **ข้อมูลสายพันธุ์ = ร่าง:** ชื่อไทย/ขนาด/หมวดหิน/ที่พบ เขียนจากความรู้ทั่วไป ยังไม่ได้ตรวจกับเอกสารตั้งชื่อ · ขนาดที่ไม่แน่ใจใส่ null · Kelvin 24 ต.ค. ไม่จ้างนักบรรพชีวินวิทยา (เป็นการ์ตูน) → แชทตรวจกับงานตีพิมพ์เองก่อน P4 (หน้าเกมแสดง "ฉบับร่าง")
  - **เกณฑ์ผ่าน P2a ที่ต้องทดสอบจริง (รวมเป็น `#dino-p2` หลัง P2b):** Kelvin เปิด rrevx.com/dino/ บนมือถือกลางแจ้ง → เห็นรอยแยกบนแผนที่/ในรายการ · เดินไปให้ห่าง ≤ 40 ม. (ปุ่ม "สงบสัตว์" กดได้) → เล่นมินิเกม สงบได้อย่างน้อย 1 ตัว → เปิด 📖 เห็นตัวนั้น · ถ้าเป็นไปได้ให้อีกเครื่อง/อีกบัญชียืนที่เดียวกันดูว่าเห็นรอยแยกชุดเดียวกัน · รายงานพร้อมภาพหน้าจอ + ความเห็น (ไกลไป/ถี่ไป/ยากไป) เพื่อปรับ `RIFT_CHANCE`, `CALM_*`
- **Kelvin ตอบคำถามเกม 24 ต.ค. (`docs/dino/QUESTIONS.md` A9–A15):** ครอบครัว 10+ · ภาพการ์ตูนน่ารักตามสายพันธุ์ · ไม่ซื้อโมเดล (ตอนนี้อีโมจิ, ที่มาภาพ = Q11) · ไม่จ้างนักบรรพชีวินวิทยา (แชทตรวจข้อมูลเอง) · **soft launch ห้าแยกลาดพร้าว** (หน้าเกมเริ่มที่นั่น) · ยังไม่ติดต่อพิพิธภัณฑ์ · **เน้นเกิดในชุมชน ห้าง ตลาด** (ทำใน P2b) · ชื่อเกม Roblox "DinoTrak: อีกฝั่งรอยแยก" ใช้ได้
- **P2b พื้นที่ห้ามเกิด + ชีวนิเวศ + ย่านชุมชน + รอยเท้าตัวหายาก + ขุดฟอสซิล (Kelvin "ทำ P2b ต่อได้เลย" 24 ต.ค.) — เทสต์ 45/45** (สเปก DT-26…28)
  - `workers/dino-api/zones/`: `build_zones.py` (OSM geojsonseq → zones.jsonl แถวละเซลล์ H3 r6: ชีวนิเวศ 49 เซลล์ r8, เซลล์ r10 ที่ปิด, เซลล์ชุมชน) + `load_d1.py` (ตาราง `zone_<เวลา>` ใหม่ทุกครั้ง → นับแถว → สลับ `config.zones_table` → ลบเก่า เหลือ 2 ชุด) · workflow `.github/workflows/dino-zones.yml` ทุกวันที่ 6 (ดาวน์โหลด Geofabrik ไทย + ลาว → `osmium tags-filter` → export → build → load) · ทดสอบ build ในเครื่องกับข้อมูลจำลอง (sandbox โหลด Geofabrik ไม่ได้ 403) · รันจริงครั้งแรกใน GitHub Actions
  - Worker: `src/zones.ts` (อ่านโซนจาก D1 แคช 30 นาที) · `rifts.ts` ไม่เปิดในเซลล์ปิด, สุ่มสายพันธุ์ตาม `species.biomes`, ย่านชุมชน ×3, กลางคืนที่อื่น ×0.3, 30% เป็นฟอสซิล · Player DO: รอยเท้าตัวหายาก (เห็นตัวเมื่อ ≤ 120 ม.), ขุดฟอสซิล (เซิร์ฟเวอร์เล่นซ้ำการแตะ) · `/v1/rifts/start|finish` (ทั้งสองแบบ) · migration **0003** · version `p2b`
  - หน้าเว็บ: 🐾 รอยเท้า + การ์ดตามรอย · 🦴 ฟอสซิล + หน้าต่างขุด 6×8 · ชิปชีวนิเวศ/ย่านชุมชน · สมุดบอกจำนวนที่ขุด · แผนที่เริ่มที่ห้าแยกลาดพร้าว
  - **deploy แล้ว 24 ต.ค. 02:20 เวลาไทย** (`4f286fc`): Worker run 40010077529 (migration 0003 + version `p2b` · ตรวจ: `/v1/health` p2b ok, `/v1/species` มี `biomes`, หน้าเกมมีหน้าต่างขุด `dino.js?v=d2ea2a8d`) · โซนครั้งแรก run 40010081614 (7 นาที: ดาวน์โหลด 1 นาที, build 3 นาที, load 2 นาที) → `zone_20261023192129` 19,561 แถว r6 · เซลล์ปิด 1,498,821 (≈ 22,000 กม.², ~3% ของพื้นที่) · ชุมชน 15,407 · ชีวนิเวศ r8: ทั่วไป 463,676 / ป่า 320,485 / ริมน้ำ 153,514 / ที่สูง 17,149 / **ทุ่งโล่ง 3,665 (น้อยผิดคาด** — นาข้าวในไทยไม่ค่อยวาดเป็น landuse=farmland หรือ polygon ใหญ่ใส่ H3 ไม่ได้ · เพิ่มตัวนับ `poly_errors` ใน report แล้ว ดูรอบหน้า) · ริมน้ำมากเพราะทุกเซลล์ r8 ที่คลอง/แม่น้ำผ่านนับเป็นริมน้ำ (ปรับได้ถ้า Kelvin เห็นว่าตัวริมน้ำเยอะไป)
  - **เกณฑ์ผ่าน P2 ทั้งหมดที่ต้องทดสอบจริง (`#dino-p2`):** Kelvin เปิด rrevx.com/dino/ แถวห้าแยกลาดพร้าว → รอยแยกไม่อยู่บนถนนใหญ่/ในโรงเรียน/ปั๊ม และมีรอบห้างมากกว่าที่อื่น · สงบสัตว์ 1 ตัว · ขุดฟอสซิล 1 ตัว · ถ้าเจอ 🐾 เดินตามจนตัวหายากโผล่ · เปิด 📖 · ส่งภาพหน้าจอ + ความรู้สึก (ไกล/ถี่/ยาก) · ถ้าเป็นไปได้ อีกเครื่องยืนที่เดียวกันเห็นชุดเดียวกัน
  - ข้อจำกัด: ข้อมูล OSM ขาดได้ (โรงเรียนที่ไม่ได้วาดไว้ = ไม่ถูกปิด) → ปุ่มรายงานจุดอันตราย P4 · รอยเท้าอาจพาข้ามถนน (เป็นแค่ทิศ ไม่ใช่ทางเดิน) · การขุดและจังหวะหัวใจ บอทเล่นได้ (เหมือนเกมจังหวะทั่วไป) แต่ระยะ/ตำแหน่ง/ครั้ง/เวลา เซิร์ฟเวอร์ตัดสิน
- **P3 ร่องรอยโบราณ + สแกน + ไอเทม + ไข่ + รอยแยกกว้าง + ภาพการ์ตูน (Kelvin 24 ต.ค. "วาดภาพการ์ตูนในโค้ดได้เลย ทำ P3 ต่อ") — เทสต์ 52/52** (สเปก DT-30…35)
  - **ภาพ:** `site/dino/art.js` วาด SVG 10 ตัว + ไอคอน ใช้แทนอีโมจิทุกที่ · ตัวใหม่ (P4) เพิ่มใน `S` + เลือกโครงร่างใน `T`
  - **ร่องรอยโบราณ:** `zones/load_traces.py export` อ่าน D1 `rrevx-places` (โหลดสดของ workflow Places) ผ่าน wrangler ของ `workers/maps-api` · `load` → `trace_<เวลา>` · ขั้นใหม่ใน `dino-zones.yml` (input `zones` = false = ทำเฉพาะร่องรอย) · แหล่งฟอสซิลจริง `zones/fossil_sites.json` (ภูเวียง 16.6737,102.3522 · สิรินธร 16.6922,103.5239 · ไม้กลายเป็นหิน โคราช 14.8585,102.0271 จาก OSM way 554285250)
  - **Worker:** `src/traces.ts` · Player DO: `/traces`, `/traces/scan`, `/bag`, `/eggs/incubate`, ไข่อุ่นใน `/pos`, `use` ใน `/calm/start` · รอยแยกกว้างใน `rifts.ts` · version `p3` · ไม่มี D1 migration ใหม่
  - **หน้าเว็บ:** การ์ด "ร่องรอยโบราณใกล้คุณ" + ปุ่มสแกน + หมุดศิลาบนแผนที่ · 🎒 กระเป๋า (ไอเทม, ไข่, ใส่ตู้ฟัก, แจ้งฟัก) · แถวใช้ไอเทมในการ์ดรอยแยก · ⭐ รอยแยกกว้างบนสุด
  - **deploy แล้ว 24 ต.ค. 03:19 เวลาไทย** (`a47abf8`, workflow run 40017445717 เทสต์ผ่านใน CI แล้ว deploy · ตรวจ: `/v1/health` version p3 ok, `/v1/traces` ไม่ล็อกอิน 401, หน้าเกมมี 🎒 และภาพการ์ตูนรอบ 2 `art.js?v=d9dd87a5`) · เทสต์ใน CI มี flaky 2 จุดที่แก้แล้วใน `5d692b1` (ของแถมสุ่มได้ ×2, รอยเท้าตัวหายากบางรอบไม่มีใกล้จุดทดสอบ → หาหลายจุด)
  - **ร่องรอยโหลดแล้ว 24 ต.ค. 03:00 เวลาไทย** (workflow `dino-zones.yml` run 40015358460, `zones` = false): `trace_20261023195901` 87,029 แห่ง จาก Overture release 2026-09-23.1 (`rrevx-places` load p20261009180643) · วัด 52,061 · โบราณสถาน 19,715 · สวน/ธรรมชาติ 11,386 · พิพิธภัณฑ์ 2,350 · สวนสัตว์/สวนสนุก 761 · อนุสาวรีย์ 546 · ลาน 207 · แหล่งฟอสซิล 3 · ใช้เวลา 3 นาที
  - ภาพการ์ตูนรอบ 2 ตามที่ Kelvin เขียนในหน้างานค้าง ("น่ารักแบบโปเกมอน สีสันสดใส เข้าถึงวัยรุ่นถึงวัยทำงาน"): หัวโต ตาโตมีประกาย ตัวกลม ขาสั้น · ออกแบบเอง ไม่เลียนตัวละครใด
  - เทสต์ปรับให้นิ่ง: ดึงรายการรอยแยกใหม่ก่อนเทสต์ที่ต้องใช้ (หน้าต่าง 1 นาทีในเทสต์หมุนเร็ว) · เลือกรอยเท้าผ่าน `window.__dtRifts` (localhost เท่านั้น) · `load_traces.py` import h3 เฉพาะตอน export
  - **เกณฑ์ผ่าน P3 ที่ต้องทดสอบจริง (`#dino-p3`):** เดินไปวัด/สวน/พิพิธภัณฑ์แถวห้าแยกลาดพร้าว → กดสแกน ได้ไอเทม (สแกนซ้ำทันทีไม่ได้ 5 นาที) · ได้ไข่แล้วใส่ตู้ฟัก เดิน 2 กม. จนฟัก (นั่งรถไม่นับ) · ใช้อาหารก่อนสงบสัตว์ · ดูภาพการ์ตูนว่าน่ารักพอไหม ส่งภาพหน้าจอ + ความเห็น
  - ข้อจำกัด: ร่องรอยมาจาก Overture (ชื่อ/ตำแหน่งผิดได้) · ศาสนสถานอื่นนอกจากวัดยังไม่ใส่ (Q12) · ไอเทม/ไข่ใช้สุ่มฝั่งเซิร์ฟเวอร์ ไม่มีร้านค้า (P5)
- **P4 เนื้อหา + ความปลอดภัย + เตรียม closed beta (Kelvin 24 ต.ค. "ใส่ศาสนสถานอื่นได้ ทำ P4 ต่อ") — เทสต์ 59/59 (รัน 2 รอบ)** (สเปก DT-40…46)
  - **ยินยอม + อายุ (DT-40):** หน้าต่างแรกหลังล็อกอิน ถามช่วงอายุ (ต่ำกว่า 10 / 10–19 / 20+) · ต่ำกว่า 20 ต้องติ๊กผู้ปกครองรับทราบ · ยอมรับการใช้ตำแหน่ง · ไม่ยินยอม = ไม่ส่งตำแหน่ง · นโยบาย `site/dino/privacy.html` ฉบับ 2026-10-24 **ร่าง ยังไม่ผ่านนักกฎหมาย** · migration 0004
  - **ล็อก 25 กม./ชม. (DT-41)** · **ภารกิจรายวัน (DT-42)** ปุ่ม 🎯 ใต้การ์ดผู้เล่น · **รายงานจุดอันตราย (DT-43)** ปุ่มในการ์ดรอยแยกและร่องรอย: ซ่อนทันทีสำหรับคนรายงาน · 3 คนต่างกัน = ปิดเซลล์ทุกคน · ทีมดูรายงานได้ที่ D1 `rrevx-dino` ตาราง `reports` (ยังไม่มีหน้าแอดมิน) · **ลบข้อมูลเกม (DT-44)** ปุ่มในการ์ดผู้เล่น พิมพ์ "ลบ"
  - **35 สายพันธุ์ (DT-45):** ไทย 15 + ทั่วโลก 20 ตรวจกับแหล่งตีพิมพ์ (`docs/dino/SPECIES-SOURCES.md`) แก้ข้อมูลไทยเดิม 10 ตัว (migration 0005) · หน้าเกมเลิกขึ้น "ฉบับร่าง" · ภาพการ์ตูนครบ 35 ตัว
  - **ศาสนสถานทุกศาสนา (DT-46, Kelvin Q12):** `load_traces.py` เพิ่มหมวด · โหลดแล้ว 24 ต.ค. 03:57 เวลาไทย (run 40022648503) → `trace_20261023205532` 95,853 แห่ง (ศาสนสถานอื่น 8,824 · วัด 52,061 · โบราณสถาน 19,715 · สวน 11,386 · พิพิธภัณฑ์ 2,350 · สวนสัตว์/สวนสนุก 761 · อนุสาวรีย์ 546 · ลาน 207 · แหล่งฟอสซิล 3)
  - **deploy แล้ว 24 ต.ค. 04:02 เวลาไทย** (`80e784b`, run 40022638306: เทสต์ใน CI ผ่าน → D1 migration 0004 + 0005 → Worker version `b35a4871`) · ตรวจ: `/v1/health` version p4 ok · `/v1/species` 35 ตัว (มีอุรคาซอรัส) · `/v1/missions` และ `/v1/rifts` ไม่ล็อกอิน 401 · หน้าเกม "P4 ทดสอบ" `dino.js?v=58d4e970` · `rrevx.com/dino/privacy.html` ขึ้นฉบับ 2026-10-24 · ขั้นตรวจท้าย workflow ล้มเพราะยังรอ 10 สายพันธุ์ (แก้เป็น 35 แล้ว)
  - **เกณฑ์ผ่าน P4 ที่ต้องทดสอบจริง (`#dino-p4`):** เปิด rrevx.com/dino/ → เจอหน้าต่างยินยอม เลือกอายุ แล้วเล่นได้ · ภารกิจ 🎯 เดินครบ 1 กม. แล้วกดรับ · นั่งรถ (ไม่ใช่คนขับ) แล้วกดสงบสัตว์ ต้องขึ้น "เคลื่อนที่เร็วเกินไป" · รายงานรอยแยกที่อยู่บนถนน 1 จุด แล้วจุดนั้นหายจากจอ · เปิด 📖 เห็น 35 ตัว ภาพการ์ตูนไม่เพี้ยน · เจอโบสถ์/มัสยิด/ศาลเจ้าในรายการร่องรอย · (ถ้าพร้อม) ลบข้อมูลเกมด้วยบัญชีทดสอบ แล้วเริ่มใหม่ได้
  - **ยังไม่ได้ทำใน P4:** เชิญผู้ทดสอบ 100 คน (closed beta) · หน้าแอดมินดูรายงาน · ภาษาอังกฤษ (Q6) · นักกฎหมายตรวจนโยบาย · ลบบัญชี rrevx ทั้งบัญชีจากในเกม (ใช้ทางเดิมของ rrevx)
- **P5 ร้านค้า + หน้าตัวเลข + ติดตั้งเป็นแอป (Kelvin 24 ต.ค. "ทำ P5 ต่อได้เลย") — เทสต์ 71/71** (สเปก DT-50…55)
  - **ร้านค้า (DT-50/51):** 💎 บนแถบบน · แลกด้วยเพชร: ตู้ฟักเพิ่ม (ถาวร สูงสุด 3) · ช่องไข่ +6 · ชุดอาหาร · ชุดนักขุด · เพชรฟรีจากโบนัสภารกิจ 10 เม็ด/วัน · เติมเพชรด้วย Stripe Checkout บนเว็บ (แพ็กเท่า AaiixZ ฿35/฿179/฿359) · **ปิดขายอยู่** (`config.shop_open` = 0 + ยังไม่มีคีย์ Stripe) จนกว่า Kelvin ตอบ Q14 และทำ `#dino-stripe` · คืนเงินเต็มหักเพชรคืนอัตโนมัติ · ในแอป Play ของ RRevX ซ่อนการซื้อด้วยเงิน · migration 0006
  - **หน้าตัวเลข (DT-52/53):** `rrevx.com/dino/stats.html` (เฉพาะบัญชี Kelvin; ปุ่ม 📊 ในการ์ดผู้เล่น) · เล่นรายวัน, D1/D7, ไม่มีข้อผิดพลาด, รายได้, ค่า Cloudflare ต่อผู้เล่น · workflow `dino-metrics.yml` ทุกวัน (ต้องให้ token มีสิทธิ์ Account Analytics: Read ถ้าไม่มีจะขึ้นหมายเหตุในตาราง)
  - **ติดตั้งเป็นแอป (DT-54):** ปุ่ม "📲 ติดตั้งเป็นแอป" (Chrome/Edge/Samsung) · iPhone บอกวิธี · ไอคอนไดโนเสาร์การ์ตูน
  - **ยังไม่ทำ (DT-55):** แอป Android แยก, Health Connect, Play Integrity, Play Billing → ต้องมี Play Console (รอ D-U-N-S ของ hashbx ตาม `handover-android-app.md`) และ Kelvin ตอบ Q13 (แอปเกมบนโดเมนไหน) · **เหตุผลที่ไม่สร้างแอปบน rrevx.com ตอนนี้:** แอป RRevX รับลิงก์ทั้ง rrevx.com อยู่แล้ว แอปที่สองบนโดเมนเดียวกันทำให้ลิงก์และ GPS ชนกัน (13 ต.ค. แชท Android เจอมาแล้ว) อาจทำให้ GPS ในแอป RRevX บนมือถือ Kelvin พัง
  - **deploy แล้ว 24 ต.ค. 09:11 เวลาไทย** (`40d0d81`, run 40052531974: เทสต์ใน CI ผ่าน → D1 migration 0006 → Worker `p5` · ตรวจ: health p5 ok, species 35, `/v1/shop` ไม่ล็อกอิน 401, webhook ไม่มีลายเซ็น 400 · ยังไม่มี secret Stripe = ร้านปิด) · `dino-metrics.yml` ครั้งแรก: token อ่าน analytics ได้ครบ 3 ชุด (23 ต.ค. UTC: Worker 841 คำขอ · DO 230 คำขอ 0.74 GB-s · D1 อ่าน 988,810 / เขียน 587,985 แถว ส่วนใหญ่จากการโหลดร่องรอยใหม่ 2 รอบ) แต่เขียนไม่ได้เพราะรันก่อน migration 0006 → แก้ workflow ให้ล้มจริงเมื่อเขียนไม่ได้ (`pipefail`) แล้วรันใหม่
  - ความยินยอมฉบับ `2026-10-24.2` (เพิ่มการซื้อและการนับข้อผิดพลาดใน `privacy.html`) → ทุกคนต้องกดยินยอมใหม่ 1 ครั้ง
  - **คำสั่ง Cowork `#dino-stripe` (คัดลอกให้ Cowork ทั้งก้อน):**
    > งาน: ตั้งคีย์ Stripe ให้ร้านค้าเกม DinoTrak (ยังไม่เปิดขาย) · เปิดใน Chrome · กติกา: ห้ามพิมพ์รหัสผ่าน/2FA/คีย์แทน Kelvin (ให้ Kelvin ล็อกอินและวางคีย์เอง) · ห้ามกดสร้าง/ลบสิ่งอื่นนอกจากที่บอก · เมนูไม่ตรงให้หยุดถาม · ถ่ายภาพหน้าจอทุกขั้น (ปิดคีย์ไม่ให้เห็นในภาพ)
    > 1. dashboard.stripe.com → ให้ Kelvin ล็อกอิน → เลือกบัญชี **RRevX** (ไม่ใช่ VOLTZ ENERGY) → เปิด **โหมดทดสอบ (Test mode)** ก่อน
    > 2. Developers → API keys → Create restricted key ชื่อ `DinoTrak game` → สิทธิ์ **Checkout Sessions: Write** อย่างเดียว (ถ้าลองซื้อแล้วขึ้น "ระบบชำระเงินขัดข้อง" แชทจะดู log ของ Worker แล้วบอกสิทธิ์ที่ต้องเพิ่ม) → Create → ให้ Kelvin คัดลอกคีย์ (rk_test_…)
    > 3. github.com/wanchalerml/rrevx → Settings → Secrets and variables → Actions → New repository secret ชื่อ `DINO_STRIPE_SECRET_KEY` → Kelvin วางคีย์เอง → Add secret
    > 4. กลับ Stripe (โหมดทดสอบ) → Developers → Webhooks → Add endpoint → URL `https://dino-api.rrevx.com/v1/stripe/webhook` → เลือก event 5 ตัว: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded` → Add endpoint → Signing secret → Reveal → Kelvin คัดลอก (whsec_…)
    > 5. GitHub Secrets → New repository secret ชื่อ `DINO_STRIPE_WEBHOOK_SECRET` → Kelvin วางเอง
    > 6. รายงานกลับในแชท `#dino-stripe เสร็จ (โหมดทดสอบ)` พร้อมภาพหน้าจอรายการ secrets (เห็นแค่ชื่อ) และหน้า webhook (เห็น URL + events)
    > หลังแชทเปิดร้านแบบทดสอบและ Kelvin ลองซื้อด้วยบัตรทดสอบผ่าน → ทำข้อ 2–5 ซ้ำในโหมดจริง (Live) แล้วแทนค่า secret เดิม
  - **หลัง `#dino-stripe`:** แชท run `dino-api.yml` (deploy) ให้ workflow ใส่ secret ให้ Worker → migration เปิด `shop_open` = 1 → Kelvin ลองซื้อ 60 เพชรด้วยบัตรทดสอบ `4242 4242 4242 4242` (Kelvin กรอกเอง) → ดู 💎 เพิ่ม + แถว `purchases` paid → ลองคืนเงินใน Stripe → เพชรหายคืน
  - **เกณฑ์ผ่าน P5 ที่ต้องทดสอบจริง (`#dino-p5`):** เปิด rrevx.com/dino/ → กดยินยอมใหม่ → 💎 เปิดร้าน เห็นของแลกเพชร + "ยังไม่เปิดขายเพชร" · ทำภารกิจครบ 3 → รับโบนัสได้ไข่ + เพชร 10 · กด "📲 ติดตั้งเป็นแอป" ติดตั้งแล้วเปิดจากหน้าจอหลักได้ (ไอคอนไดโนเสาร์) · กด 📊 ดูหน้าตัวเลข · เกณฑ์ตัวเลข (D7 ≥ 15%, ไม่มีข้อผิดพลาด ≥ 99.5%, มีรายได้จริง, ค่าเซิร์ฟเวอร์ในงบ) วัดได้หลังมีผู้เล่นจริง (soft launch)
  - **เช็กลิสต์ soft launch ห้าแยกลาดพร้าว (`#dino-launch`, ยังไม่เริ่ม):** (1) `#dino-p2`–`#dino-p5` ผ่าน (2) ทนายตรวจ `privacy.html` (3) Kelvin ตอบ Q14 ถ้าจะขายเพชรตอนเปิด (4) เดินดูโซนจริงรอบห้าแยกลาดพร้าว ปิดจุดอันตรายด้วยรายงาน (5) Kelvin สั่งแชท FB โพสต์ชวน (ต้องมี "อยู่ระหว่างทดสอบ") — แชทนี้ไม่โพสต์ (6) ดูหน้าตัวเลขทุกวันช่วง 2 สัปดาห์แรก
- **P6 สังคม (Kelvin 24 ต.ค. "ราคานี้ใช้ได้ ทำ P6 ต่อได้เลย") — เทสต์ 81/81** (สเปก DT-60…66)
  - **เพื่อน 👥:** ชื่อในเกมสุ่มจากคำที่กำหนด · รหัสเพื่อน 8 ตัว · ของขวัญวันละกล่องต่อเพื่อน · แลกไข่เมื่อยืนด้วยกัน (Durable Object `Trade` ไม่มีไข่ซ้ำ/หาย) · อายุต่ำกว่า 10 ใช้ส่วนเพื่อนไม่ได้ · ไม่มีแชท
  - **ทีม + สถานีวิจัย:** 🧭 ภาคสนาม · 🧪 ห้องแล็บ · 🏛 พิพิธภัณฑ์ เลือกครั้งเดียว · ประจำการที่สถานี (ทุก 30 นาที) ทีมที่มามากสุดใน 24 ชม. ถือสถานี ได้เพชร 2 · ไม่มีการต่อสู้
  - **รอยแยกใหญ่:** ไดโนเสาร์ยักษ์ที่สถานี 08:00–20:00 · 2–10 คนแตะตามจังหวะร่วมกันผ่าน WebSocket (Durable Object `Raid`) · ฟรีวันละครั้ง แล้วใช้บัตร 30 เพชร · สำเร็จ = ทุกคนได้ตัวนั้น + เพชร 10 · วัดในเทสต์ 10 เครื่องถึงกัน ≤ 6 ms
  - **อีเวนต์ตามยุค:** แถบ 📜 บนหน้าเกม บทเรื่องรายเดือน (ตุลาคม 2569 = บทที่ 1 ไทรแอสซิก) · รอยแยก 35% เป็นยุคของเดือน
  - **ร้าน:** ราคาอนุมัติแล้ว (A18) · `shop_open` = `admin` ขายเฉพาะบัญชี Kelvin จนกว่าลองซื้อผ่านหลัง `#dino-stripe` · migration 0007
  - **แผงรายการไม่บังแผนที่ (Kelvin ส่งภาพ 24 ต.ค. "รายการบังหน้าแผนที่"):** มือถือแผงสูงไม่เกิน 42% เลื่อนในแผง กดแถบบนแผงเพื่อย่อ · จอกว้าง (มือถือพับกาง/แท็บเล็ต) แผงอยู่ข้างแผนที่
  - ความยินยอมฉบับ `2026-10-24.3` (`privacy.html` เพิ่มชื่อในเกม เพื่อน ทีม) → ทุกคนกดยินยอมใหม่ 1 ครั้ง
  - **เกณฑ์ผ่าน P6 ที่ต้องทดสอบจริง (`#dino-p6`):** Kelvin + อีก 1 เครื่อง (คนในบ้าน) · เพิ่มเพื่อนด้วยรหัส → ส่งของขวัญให้กัน → เลือกทีม → ประจำการที่สถานี 🏛 → ถ้ามีรอยแยกใหญ่ (กลางวัน) เข้าร่วมทั้งสองเครื่องแล้วแตะตามจังหวะจนสงบ → ยืนด้วยกันแลกไข่ 1 ใบ · บอกว่าแถบความสงบขึ้นพร้อมกันไหม (หน่วงในเน็ตมือถือจริง)
  - **Q16 soft open ทั้งกรุงเทพ:** ตอบในแชท 24 ต.ค. = ทำได้ทางเทคนิค (เกมไม่ล็อกพื้นที่) รอเงื่อนไขใน QUESTIONS Q16
- **P6 deploy แล้ว 24 ต.ค. 2569:** run 40064123041 ผ่าน (migration 0007 + DO v3) · ตรวจจริง: `/v1/health` = p6 · `/v1/event` 200 (บทที่ 1 ไทรแอสซิก) · หน้าเว็บ dino.js `8e122409`
- **P7 + ทุกอย่าง 3D deploy แล้ว 24 ต.ค. 2569:** run 40069596238 ผ่าน (migration 0008 avatar + 0009 อำพัน/เปิดขาย) · ตรวจจริง `/v1/health` = p7 · run แรก 40067720786 ไม่ผ่านเพราะมินิเกมสงบสัตว์สะดุดตอนสร้างเวที 3 มิติบนเครื่อง CI ที่ช้า → แก้แล้ว (สร้างเวทีระหว่างเชื่อมต่อ + หยุดวาด 3 มิติบนแผนที่เมื่อเปิดหน้าต่าง)
- **P7 โลก 3 มิติขนาดจริง (Kelvin 24 ต.ค. สั่ง 5 ข้อระหว่าง P6) — สเปก DT-67…71**
  - **ตัวละคร 👤:** ชาย/หญิง ทรงผม สีผิว เสื้อ ท่อนล่าง รองเท้า ไวเซอร์ VR/แว่น สีนีออน · เดินบนแผนที่ (ซูม ≥ 16 ขยายตามซูม ไม่เล็กกว่าคนจริง — ดู "หลัง P8") · ปุ่ม 🧍 = มุมมองตัวละคร · migration 0008 (`players.avatar`) · แนวภาพ "โลกเสมือนไซไฟ" ออกแบบเอง ไม่ใช้ชื่อ/โลโก้/ตัวละครของหนัง (ลิขสิทธิ์)
  - **ไดโนเสาร์ 3 มิติขนาดจริง:** ยาวเท่า `length_m` ยืนที่รอยแยก · อารมณ์ ดุร้าย → (เดินเข้าใกล้/แตะพลาด) อาละวาด → (แตะตรง) เริ่มสงบ → (สำเร็จ) เชื่อง หัวใจลอย · ไม่สำเร็จ = วิ่งหนี · สมุด → 🦖 ดูตัว 3D ลูบหัวได้ → 🐾 เลือกเป็นคู่หูเดินข้าง · ปุ่ม 🧊 3D ปิดได้ (ประหยัดแบต)
  - **🧭 นำทางเดินเท้า:** Google Maps / Apple Maps (ลิงก์ ไม่ใช้ API) ที่รอยแยก ร่องรอย สถานี
  - **ลิงก์จากแอปแชท (ภาพจาก Kelvin: Messenger บน iPhone ขึ้นหน้า Google ของ supabase.co):** Android เด้งไป Chrome เอง (แบบ AaiixZ) · iPhone ขึ้นปุ่มเปิดใน Chrome/Safari + คัดลอกลิงก์ (iOS ไม่ให้เว็บบังคับเปิดแอปอื่น) · ในเบราว์เซอร์จริงใช้ปุ่ม Google ของ `/gsignin.js` (ขึ้น rrevx.com) · หมายเหตุ: อีเมลในภาพพิมพ์ `gmail.con` (ผิด) Google จึงขึ้น "ไม่พบบัญชีนี้"
  - **หน้าตา:** ปุ่มนูนแบบ AaiixZ + สีไซไฟ (แผงกรมท่า ขอบนีออนฟ้า/ชมพู) · แผนที่ยังสว่าง
  - **ทุกอย่างเป็น 3 มิติ (Kelvin 24 ต.ค. "ทุกอย่างในเกมเป็น 3D ทั้งหมด") — DT-72:** ภาพทุกชิ้นเป็นภาพเรนเดอร์ 3 มิติ (ไดโนเสาร์ ไข่ กระดูก รอยเท้า ศิลา ไอเทม อำพัน) · บนแผนที่มีวงรอยแยก ศิลาร่องรอย เสาสถานี รอยเท้า กระดูก เป็น 3 มิติขนาดจริง · เปิดหน้าต่างใดก็ตาม = แผนที่หยุดวาด 3 มิติ
  - **ไอโฟนเรียก GPS ไม่ได้ (Kelvin ส่งภาพ 24 ต.ค.) — DT-73:** ใช้วิธีของ /ride: หน้าต่างวิธีเปิดตำแหน่งทีละขั้น + ปุ่มลองใหม่ (ขอจากการแตะ) + ลองแบบเครือข่ายเมื่อความแม่นสูงหมดเวลา · ถ้ายังไม่ได้ ให้ Kelvin เช็ก ตั้งค่า → ความเป็นส่วนตัวและความปลอดภัย → บริการหาตำแหน่ง → Safari Websites = ขณะใช้งานแอป และใน Safari แตะ aA → การตั้งค่าเว็บไซต์ → ตำแหน่ง → อนุญาต
  - **โลโก้ใหม่จากอีกแชท (c2e7e79):** รวมกับหน้าตาใหม่แล้ว (mark.svg ที่หัวเกม)
  - `privacy.html` เพิ่มเรื่องตัวละคร/คู่หู และลิงก์นำทาง (ไม่ใช่การเก็บข้อมูลใหม่ที่เป็นข้อมูลส่วนบุคคล → ไม่เปลี่ยนฉบับความยินยอม ยังเป็น `2026-10-24.3`)
  - **ยังไม่ได้ทดสอบจริง:** ความลื่นของ 3 มิติบนมือถือจริง (ทดสอบแค่ Chromium + SwiftShader) · แบตเตอรี่ · ปุ่มเปิด Chrome/Safari ในแอป Messenger/LINE จริง · Apple Maps บน Android (เปิดเป็นเว็บ)
  - **เกณฑ์ผ่าน P7 ที่ต้องทดสอบจริง (`#dino-p7`):** เปิดลิงก์จาก Messenger/LINE ในมือถือ → ไป Chrome/Safari แล้วเข้าสู่ระบบ (หน้า Google ขึ้น rrevx.com) · 👤 แต่งตัวละคร บันทึก → กด 🧍 เห็นตัวละครเดินตามจริง · ที่รอยแยก ซูมเข้าเห็นไดโนเสาร์ขนาดจริง → สงบ: พลาดแล้วอาละวาด ตรงแล้วเริ่มสงบ สำเร็จแล้วเชื่อง · สมุด 🦖 ลูบหัว → 🐾 คู่หู · 🧭 เปิด Google/Apple Maps แบบเดินเท้า · บอกว่าเครื่องร้อน/กระตุกไหม (รุ่นมือถือ)
- **P8 ระบบจาก AaiixZ (Kelvin 24 ต.ค. "ดูระบบ aaiixz แล้วดึง feature ต่าง ๆ มาใช้") — สเปก DT-80…87 · migration 0010 · ความยินยอมฉบับ `2026-10-24.4`**
  - สำรวจ AaiixZ ทั้งระบบแล้ว เลือกชุดแรก: **เลเวล 1–100 + ฉายา** (XP จากสงบ/ขุด/ฟัก/สแกน/เดิน/ภารกิจ/สถานี/รอยแยกใหญ่ · เลเวลอัปได้ไอเทม ทุก 5 เลเวลได้ไข่ ทุก 10 เลเวลได้ 🔶 20) · **เช็กอิน 7 วัน** · **ลิงก์ชวนเพื่อน** (แชร์/LINE/คัดลอก · รางวัลเมื่อเพื่อนถึงเลเวล 3 กันบัญชีปลอม · สูงสุด 30 คน) · **ภาพอวดไดโนเสาร์ 3 มิติ** (ไม่มีรางวัล) · **แหล่งที่มา** (utm/ลิงก์เพื่อน → หน้าตัวเลข) · **สอนเล่น 5 ขั้น** (การ์ดโค้ช ไฮไลต์ปุ่ม ข้ามได้) · **แจ้งปัญหา/ไอเดีย** (แนบข้อมูลเครื่อง ไม่มีพิกัด · แอดมินเปลี่ยนสถานะในหน้าตัวเลข) · **อัปเดตเองเมื่อมีเวอร์ชันใหม่**
  - ไม่ลอกจาก AaiixZ: ข้อความชวนไปซื้อบนเว็บในแอป Play (ผิดนโยบาย) · รางวัลจากดูคลิป · ภาพแชร์มีรางวัล
  - ค่ารางวัลทั้งหมดเป็นค่าเริ่มต้นที่แชทตั้ง (XP, รางวัลเช็กอิน, รางวัลชวนเพื่อน) — Kelvin ปรับได้ บอกแชท
  - ชุดต่อไป (P9 เสนอ): ชมรมสำรวจ + ลีกรายสัปดาห์ · อากาศจริงรอบตัว (MET Norway) · เหรียญสะสมต่อสายพันธุ์ · ภาษาอังกฤษ
  - **เกณฑ์ผ่าน P8 ที่ต้องทดสอบจริง (`#dino-p8`):** ส่งลิงก์ชวนจากปุ่ม LINE ให้อีกเครื่อง → อีกเครื่องเปิด เข้าสู่ระบบ → เป็นเพื่อนกันทันที · เช็กอินวันนี้ · ทำตามการ์ดสอนเล่นจนจบ (ได้ของขวัญ) · ส่ง 💬 แจ้งปัญหา 1 ข้อ แล้วเปิด 📊 ตัวเลข เห็นข้อความ · 📷 ภาพอวดแชร์ลง LINE ได้
- **P8 deploy แล้ว 24 ต.ค. 2569:** run 40070717990 (เทสต์ 93/93 ใน CI → migration 0010 → Worker p8) · ขั้นตรวจท้ายแดงเพราะยังเช็ก `"version":"p7"` (แก้เป็น p8 + เช็ก `/v1/progress` 401 แล้ว) · ตรวจจริงผ่าน `net.http_get`: `/v1/health` = p8 db/cell ok · `/v1/progress` ไม่ล็อกอิน 401 · หน้าเว็บ dino.js `d75e5504`
- **หลัง P8 (Kelvin 24 ต.ค. ส่งภาพแท็บเล็ต):**
  - "เก็บแถบรายการได้เพื่อดูแผนที่เต็มจอ" → จอกว้าง ≥ 760 px แถบหัวแผงข้าง = "▶ ซ่อนรายการ ดูแผนที่เต็มจอ" · ซ่อนแล้วแผนที่เต็มจอ เหลือปุ่มลอยมุมขวาบน "◀ รายการ · รอยแยก n · …" · จำไว้ในเครื่อง (`dt_sheet_min` ตัวเดียวกับมือถือ)
  - "ปรับขนาดตัวละครตามการย่อขยายแผนที่" → ตัวละคร (และคู่หู) ขยายตามซูม: ซูม 19 สูง ~56 px บนจอ ซูมเข้า/ออกทีละขั้น ×/÷ 1.32 ไม่ต่ำกว่า 26 px และไม่เล็กกว่าขนาดจริง · เห็นตัวละครแทนจุดตำแหน่งตั้งแต่ซูม 16 (เดิม 18.6/19.5) · ซูม < 18 วาด 15 fps ประหยัดแบต · ไดโนเสาร์ที่รอยแยกยังขนาดจริงเหมือนเดิม (`DinoAvatar.px` / `ent.px` ใน `world3d.js`)
  - แก้บั๊ก: เปลี่ยนชุดตัวละครแล้วตัวเดิมค้างบนแผนที่เป็นตัวซ้อน · เทสต์สงบสัตว์ใน CI ล้มบางรอบเมื่อสุ่มได้สายพันธุ์หัวใจช้า (ช่วงทดสอบสั้น 2.5 วิ มีจังหวะเดียว แตะพลาดครั้งเดียวก็ไม่ผ่าน) → เทสต์กด "ลองอีกครั้ง" เหมือนผู้เล่น
- **P9 เปิดทดสอบ + ภาพ/เสียงระดับสตูดิโอ (Kelvin 24 ต.ค. "Close beta เปิดทั่วประเทศ open beta เปิดทั่ว asia" + "เพิ่มรายละเอียดไดโนเสาร์และตัวละคร ฝีมือสตูดิโอ" + "ดนตรีหลายเหตุการณ์" + "หัวใจฟรุ้งฟริ้ง") — สเปก DT-90…96 · แผนเต็ม `docs/dino/BETA.md` · migration 0011 · Worker p9**
  - **Closed beta ทั่วประเทศไทย:** หลัง deploy เกมเป็นโหมดปิดทันที (ประเทศ TH, 1,000 ที่นั่ง, ชวนเพื่อนได้คนละ 5) · **ทุกคนที่เคยเล่นได้สิทธิ์อัตโนมัติ** · คนใหม่เห็นการ์ด 🎟: ใส่รหัสเชิญ / มาจากลิงก์ของผู้ทดสอบ / เข้าคิว · Kelvin ทำรหัสเชิญ + รับจากคิว + เปลี่ยนโหมด/ประเทศ/ที่นั่ง ได้ที่ 📊 ตัวเลข (ไม่ต้อง deploy) · คำสั่ง Cowork `#dino-beta-codes` ใน `BETA.md` ข้อ 5
  - **Open beta เอเชีย ยังไม่สร้าง** — ต้องมีภาษาอังกฤษ แผนที่/โซน/ร่องรอยรายประเทศ เวลาท้องถิ่น บัญชีผู้เล่นแยก ภาษี และกฎหมายรายประเทศ (เวียดนามต้องตั้งบริษัท · อินโดนีเซียต้องจด PSE + IGRS · เกาหลีต้องมีเรต GRAC · ญี่ปุ่นกฎเงินเติมล่วงหน้า) → `BETA.md` ข้อ 2–4 · คำถาม Q17–Q22
  - **ภาพ:** `toon.js` สไตล์กลาง (ขอบสว่าง + เส้นขอบหมึก) ทุกโมเดล · ไดโนเสาร์/ตัวละครละเอียดขึ้น + ท่าทางตัวละคร · หัวใจฟรุ้งฟริ้งตอนเชื่อง/ลูบหัว
  - **ตัวละคร 👤 รอบ 2 (Kelvin 24 ต.ค. "ปรับตัวละคร ให้มีรายละเอียดลึกและคมชัดขึ้น"):** `avatar.js` + `Toon.grad('deep')` · ผิวโค้งเนียน (จำนวนเหลี่ยม ×1.7) · เงา 4 ขั้น อมม่วงที่ผ้า/ผม อมแดงที่ผิว + AO ใต้ชิ้นส่วน · หน้า: ภาพ 512 px ต่อสีหน้า (เดิม 256) ม่านตามีลายรัศมี/วงขอบ ประกาย 3 จุด ขนตาเป็นแผ่น ชั้นตา คิ้วเรียว ขีดแก้ม · normal หน้าแบบอนิเมะ (ไม่มีแถบเงาดำกลางหน้า) จมูกเล็ก คอสั้นลง 2 ซม. + เงาใต้คาง · ผมสั้น/หน้าม้าเป็นปอยคม + ประกายผมเป็นวง · มือแยก 4 นิ้ว · รองเท้า: เชือกไขว้ ตาไก่ ลิ้น หัวยาง เส้นนีออนรอบพื้น · ซิปมีฟัน หูเข็มขัด กระเป๋าหลัง/ข้างขา รอยยับข้อพับ อินทรธนู ปากกระเป๋าฮู้ด · เงาใต้เท้าไล่สี · หน้าต่างแต่งตัว: ความละเอียดจอถึง 3x + **ซูมดูหน้าใกล้** (แตะสองครั้ง / ถ่างนิ้ว / ล้อเมาส์) · ภาพเทียบก่อน/หลัง `docs/dino/preview/compare-avatar-v2.jpg` · จุดยอด ~8k → ~25k ต่อตัว (มีตัวละครบนแผนที่ตัวเดียว) สร้างตัวใหม่ ~60 ms ตอนเปลี่ยนชุด · **ยังไม่ได้ทดสอบบนมือถือจริง** (ความลื่น/แบต ตอนเดินบนแผนที่) · ตัวเลือกชุด/ค่าที่บันทึกไม่เปลี่ยน (เซิร์ฟเวอร์ไม่ต้อง deploy)
  - **คู่หู 🐾 HQ (Kelvin 24 ต.ค. "ปรับคู่หูไดโนเสาร์ให้ละเอียดคมชัดแบบเดียวกัน"):** `dino3d.js` เฉพาะตัวที่ `face: 'buddy'` (เดินข้างตัวละคร + เวทีลูบหัวตอนเป็นคู่หู) · รูปทรงละเอียด ×1.8 (ผิว/ขอบ/เส้นขอบโค้งเนียน) · เงาสีน้ำ 4 ขั้น `Toon.grad('soft4')` อมม่วงอ่อน + AO ใต้ชิ้นส่วน · เงาใต้ตัวไล่สีจาง · ตา ref-02 เพิ่มประกายจิ๋ว + แสงสะท้อนล่างเป็นเสี้ยวอมม่วง · ขีดแก้ม 3 เส้นบนแก้มชมพู · **ลุค ref-05/หน้า ref-02 สี รูปร่างตามสายพันธุ์ไม่เปลี่ยน** · ไอคอน (`Props3D.snap`) ได้ขีดแก้ม/ประกายด้วยแต่รูปทรงชุดเดิม (`hq: false` ประหยัดหน่วยความจำ) · ตัวที่รอยแยกยังชุดเดิม · เวทีลูบหัว (สมุด 🦖) แตะสองครั้ง/ถ่างนิ้ว/ล้อเมาส์ = ซูมดูหน้า (แตะครั้งเดียวยังลูบหัว) + ความละเอียดจอถึง 3x ทั้งเวทีลูบหัวและเวทีสงบสัตว์ · จุดยอดคู่หู ~10k → ~27–33k · ภาพเทียบ `docs/dino/preview/compare-buddy-hq.jpg`
  - **ไดโนเสาร์ที่รอยแยก HQ (Kelvin 24 ต.ค. "ปรับไดโนเสาร์ที่รอยแยกให้ละเอียดคมชัดแบบเดียวกัน"):** `Dino3D.build(id, len, { hq: 1.5 })` ใน `w3Rifts` (ไม่เกิน 8 ตัวพร้อมกัน → ×1.5 แทน ×1.8) · เวทีเล็กทุกอัน (สงบสัตว์ + ลูบหัวในสมุด ทุกตัวไม่ใช่แค่คู่หู) `hq: true` ×1.8 · ได้ชุดเดียวกับคู่หู: ผิวเนียน เงาสีน้ำ 4 ขั้นอมม่วง AO เงาใต้ตัวไล่สี + ประกายจิ๋วในตา ม่านตาสี + ขีดแก้มตอนเริ่มสงบ/เชื่อง · ลุค ref-05 สี รูปร่าง อารมณ์ ไม่เปลี่ยน · `?dinostyle=v1` ไม่ได้วัสดุ HQ (ได้แค่รูปทรงละเอียด) · จุดยอดต่อตัว ~9–11k → ~20–24k (รอยแยก) · ภาพเทียบ `docs/dino/preview/compare-rift-hq.jpg` · **ยังไม่ได้ทดสอบบนมือถือจริงตอนมีหลายรอยแยกใกล้กัน**
  - **ตัวละครเพื่อน/คนแถวนี้บนแผนที่ (DT-98/99) ใช้แบบเบา** `build(cfg, seed, { lite: true })` (รูปทรง ×1 ภาพหน้า 256 px ~11k จุดยอด/ตัว เทียบตัวเรา ~25k) — มีได้ถึง 50 ตัวพร้อมกัน · **ยังไม่ได้ทดสอบบนมือถือจริงตอนมีหลายตัว**
  - **ดนตรี:** `music.js` สังเคราะห์ในเบราว์เซอร์ (ไม่มีไฟล์/ลิขสิทธิ์) สำรวจ → เข้าใกล้ → เจอตัว (ระทึก) → สงบลง → เชื่อง (เพลงความรัก) · ปุ่ม 🎵 · หน้าฟังทุกช่วง https://claude.ai/artifact/124Wu67kMm7tz71Npt6zJD · **Kelvin 24 ต.ค. ฟังแล้ว "ใช้ได้ ทำต่อเลย"** (A23: ไม่จ้างนักแต่งเพลง)
  - **Heatmap ผู้เล่น (Kelvin 24 ต.ค.):** 📊 ตัวเลข → "ผู้เล่นเล่นอยู่ที่ไหน" แผนที่ความหนาแน่น (ทั้งหมด/ผู้เล่นใหม่ · 7/30/90 วัน) + 15 พื้นที่แรก · นับรวมต่อพื้นที่ ~5 ตร.กม. ต่อวัน ไม่ผูกบัญชี · พื้นที่ < 3 คนไม่แสดงแยก · เริ่มนับหลัง deploy P9 (ข้อมูลก่อนหน้าไม่มี เพราะเกมเก็บแค่ตำแหน่งล่าสุดจุดเดียว)
  - **แนวภาพจากภาพตัวอย่าง 5 ภาพของ Kelvin (`ART-STYLE.md`, tracker dino-32) รอบ 1:** สไตล์ v2 อยู่หลังสวิตช์ (`Dino3D.style('v2')` หรือ `?dinostyle=v2` ท้ายลิงก์เกม) เกมจริงยัง v1 · v2 = เงานุ่มแบบสีน้ำ ตาโตม่านตาสีประกาย 2 จุด แก้มชมพู ท้องครีม หนามมน จุดเป็นกลุ่ม หางงอน หัวตัวโชว์ +20% ท่านั่งตอนเชื่องนิ่ง · ชุดสี A–E เฉพาะ 5 ตัวเทียบ (ทีเร็กซ์ A · คอมพ์โซนาทัส B · ภูเวียงโกซอรัส C · ไทรเซอราทอปส์ D · วายุแรปเตอร์ E) · หน้าเทียบ https://claude.ai/artifact/3dmXmizVtsqmdbhyroxfuC (ไม่ใส่ภาพตัวอย่าง เพราะเป็นภาพสต็อกมีลิขสิทธิ์) · **รอ Kelvin `#dino-art`** → ถ้าเลือก v2: จัดสีทั้ง 35 ตัวเป็นชุด A–E + ให้คู่หู/ไอคอนสมุดใช้หัวตัวโชว์ (`build(id, len, { show: true })` ใน `w3Buddy` และ `Props3D.snap`) แล้วส่งหน้าเทียบอีกรอบ
  - **Kelvin ตอบ `#dino-art` 24 ต.ค.: ใช้ลุค ref-05 เป็นหลัก หน้า ref-02 ใช้กับคู่หู** → เลือก v2 · ทำต่อ: จัดสีทั้ง 35 ตัวเป็นพาสเทลชุด A–E · คู่หู ไอคอนไดโนเสาร์ และสติกเกอร์ (ยังไม่มีในเกม) ใช้หน้า ref-02 (ตาดำล้วน ประกาย 2 จุด ปาก ω แก้มชมพูชัด ไม่มีฟัน — เปลี่ยนเฉพาะหน้า · Kelvin สั่งเพิ่มไอคอน 24 ต.ค.) · ไม่รวมโลโก้/ไอคอนแอป · เปิด v2 เป็นค่าเริ่มต้น · ส่งหน้าเทียบรอบสุดท้าย (`ART-STYLE.md` ข้อ 4.7, QUESTIONS A24)
  - **v2 เปิดเป็นค่าเริ่มต้นแล้ว (24 ต.ค., Kelvin "#dino-art ใช้ v2 กับทุกตัว"):** `Dino3D` ค่าเริ่มต้น v2 (`?dinostyle=v1` ไว้เทียบ) · สี 35 ตัวอยู่ใน `art.js` (`cfg.pal` = A–E; สีเดิม v1 เก็บในตาราง `V1C` ของ dino3d.js) · ชุด A: ภูเวียงเวเนเตอร์ ภูเวียงโกซอรัส โอวิแรปเตอร์ พาราซอโรโลฟัส ไดโลโฟซอรัส อัลโลซอรัส แบรคิโอซอรัส · B: มินิโมเคอร์เซอร์ คอมพ์โซนาทัส สยามโมดอน ดิพลอโดคัส ราชสีมาซอรัส กินรีไมมัส · C (หายาก, อ่อนลง): อีสานโนซอรัส ทีเร็กซ์ สยามโมไทรันนัส นาคาไททัน คาร์โนทอรัส สยามแรปเตอร์ · D: ไทรเซอราทอปส์ ซิตตาโคซอรัส โปรโตเซอราทอปส์ อิกัวโนดอน แองคิโลซอรัส สเตโกซอรัส สิรินธรนา เวโลซิแรปเตอร์ · E: วายุแรปเตอร์ อุรคาซอรัส แพคีเซฟาโลซอรัส สยามโมซอรัส สไปโนซอรัส เทอราโนดอน ไมโครแรปเตอร์ อาร์คีออปเทอริกซ์ · หน้า ref-02 = `build(id, len, {show:true, face:'buddy'})` ใน `w3Buddy`, `openPet` (เฉพาะตัวที่เป็นคู่หู) และ `Props3D.snap` (ไอคอน) · ภาพสำรอง SVG (`DinoArt.sprite`) ใช้หน้า ref-02 · ไม่มีหนามแหลมบนหลังที่สายพันธุ์จริงไม่มี (ART-STYLE 4.5) · ขนนกกับกลุ่มซีลูโรซอร์ · แผ่นรวม 35 ตัว https://claude.ai/artifact/AaKTq8NkuVtxCL1Q8q5JTA · เทสต์ UI ภาพ/สมุด/การ์ดผ่าน · ยังไม่ได้ดูบนมือถือจริง
  - **Worker p9 ขึ้นจริงแล้ว (24 ต.ค., run 40079411305 ผ่านทั้งเทสต์และ deploy):** `/v1/health` = p9 · `/v1/beta/join`, `/v1/admin/heat` ไม่ล็อกอิน = 401 · Closed beta (TH, 1000 ที่, เพื่อน 5) + heatmap ทำงานบนเซิร์ฟเวอร์จริง
  - **เห็นตัวละครคนอื่นบนแผนที่ DT-98/99 (Kelvin 24 ต.ค. "มองเห็นตัวละครที่เป็นเพื่อนกันด้วย" + "คนที่ไม่ได้เป็นเพื่อนกันด้วยในรัศมี 1 km"):** หน้าเพื่อน → กล่อง "🗺️ เห็นกันบนแผนที่" สวิตช์ 2 ตัว ปิดไว้ก่อนทุกคน เปิดแล้วถึงเห็นคนอื่นที่เปิดไว้ · เพื่อน: ตัวละคร 3 มิติชุดที่เพื่อนแต่ง + ป้าย 🧑 ชื่อในเกม ตรงที่อยู่ (ไม่เกิน 10 กม.) อายุ 10–19 ต้องติ๊กผู้ปกครองอนุญาต · คนแถวนี้ (ไม่ใช่เพื่อน): **เฉพาะ 20+** รัศมี 1 กม. ป้าย 👤 ไม่มีชื่อ ตำแหน่งปัดตาราง ~110 ม. + เลื่อน 30–100 ม. เปลี่ยนทุกชั่วโมง · เซิร์ฟเวอร์: `src/nearby.ts`, `POST /v1/me/share`, `GET /v1/nearby` (หน้าเรียกทุก 20 วิ), D1 `live_pos` ตำแหน่งล่าสุดจุดเดียว (เขียนจาก Player DO ไม่ถี่กว่า 30 วิ, ปิดทั้งสองสวิตช์/ลบข้อมูลเกม = ลบ, เก่ากว่า 1 วันลบ) · migration **0013** · **deploy แล้ว 24 ต.ค. (run 40082218059, Worker p9b, `/v1/nearby` ไม่ล็อกอิน = 401)** · นโยบายเพิ่มแถว (ไม่เปลี่ยนเลขฉบับความยินยอม เพราะสวิตช์คือการยินยอมแยก) · กติกาความปลอดภัย Kelvin "ใช้ได้" (QUESTIONS A25) · เทสต์ API + UI ผ่าน · ยังไม่ทดสอบกับ 2 เครื่องจริง
  - **ภาษาอังกฤษ DT-100 (เตรียม open beta เอเชีย, Kelvin "ทำต่อเลย" 24 ต.ค.):** ปุ่ม 🌐 English (หน้าเข้าสู่ระบบ + การ์ดผู้เล่น) · `site/dino/i18n.js` + `lang-en.js` (966 ข้อความ · กติกาแปล + อภิธานศัพท์ `docs/dino/GLOSSARY-EN.md`) · ไม่แก้ข้อความใน dino.js — **เพิ่มข้อความไทยใหม่เมื่อไหร่ ต้องเพิ่มคำแปลใน lang-en.js** (`node workers/dino-api/scripts/i18n.mjs missing` บอกว่าขาดอะไร เทสต์ DT-100 ล้มถ้าขาด) · ชื่อสถานที่จริงไม่แปล (`DT_I18N.keep`) · ทดสอบ UI: หน้าแผนที่ เพื่อน สมุด กระเป๋า ภารกิจ ร้าน ตัวละคร ไม่มีไทยเหลือ · ยังไม่แปล privacy.html (ต้องให้ทนายดูฉบับอังกฤษด้วย) · ยังไม่มีใครเจ้าของภาษาอังกฤษตรวจ
  - **เปิดทั่วไทยและลาว DT-101 (Kelvin 24 ต.ค. "เปิดให้ไดโนเสาร์ปรากฏทั่วไทยและลาว"):** migration **0014** (open, TH,LA, `shop_countries = TH`) · Worker p9c · ทุกคนในไทย/ลาวเล่นได้ทันที · การ์ดทดสอบแบบปิดบอกบัญชีที่เข้าอยู่ (Kelvin เจอคิวที่ภูเก็ตเพราะเข้าคนละบัญชีกับบัญชีแอดมิน) · ขายอำพันเฉพาะในไทย (Q20) · ภาษาลาว/กฎหมายลาว = Q24 · ปิดกลับเป็นแบบปิดได้ในหน้า 📊 ตัวเลข
  - **ภาษาลาว DT-102 + เทสต์ UI ไม่สะดุดบน CI:** 🌐 เป็นตัวเลือก ไทย/English/ລາວ · `site/dino/lang-lo.js` (กติกาแปล `docs/dino/GLOSSARY-LO.md`) · เพิ่มข้อความไทยใหม่ = ต้องเพิ่มทั้ง lang-en.js และ lang-lo.js (`i18n.mjs missing` บอกแยกภาษา) · เครือข่ายในลาว + ยังไม่เคยเลือก = ลาวเอง · แปลโดย AI ต้องให้คนลาวตรวจ (tracker) · เทสต์ UI: การรอครั้งแรกหลังเปิดหน้า 40 วิ (`BOOT`) — CI เคยหมดเวลาที่ 20 วิ ครั้งละ 1 เทสต์ (DT-21/28/64)
  - **Heatmap ไม่ขึ้น (Kelvin แคปจอ 24 ต.ค. 19:53):** (1) แผนที่พื้นว่าง — หน้าตัวเลขไม่ได้ลงทะเบียน `pmtiles://` (แผนที่ maps.rrevx.com เป็น PMTiles) → แก้ใน stats.js ใช้ไฟล์เดียวกับเกม/Ride · (2) ผู้เล่นยังน้อย ทุกพื้นที่ < 3 → ซ่อนหมด → เพิ่มรวมอีกขั้นเป็นพื้นที่ราวจังหวัด (H3 r3 ~12,000 ตร.กม.) ก่อนซ่อน (ยังคงกติกา ≥ 3) · Worker p9d
  - **P10 ชุดแรก (Kelvin "ทำต่อเลย" 24 ต.ค. — ทำตามข้อเสนอ dino-31 ส่วนที่ไม่ต้องตัดสินเรื่องเงิน/ความเป็นส่วนตัว):** DT-103 เหรียญรายสายพันธุ์ในสมุด (migration 0015, `src/medals.ts`, รางวัล = Q25) · DT-104 อากาศจริง MET Norway (migration 0016, `src/weather.ts`, ไม่ส่งตำแหน่งผู้เล่น) · Worker p10a · ทดสอบ: เทสต์ hook `/v1/test/captures`, `/v1/test/weather` (TEST_HOOKS เท่านั้น) · เทสต์ใช้ `WEATHER=0` (ไม่ถาม MET) · ยังเหลือจาก P10: ชมรมสำรวจ + ลีกรายสัปดาห์ (ต้องคิดเรื่องเด็ก/ความปลอดภัย)
  - **P10 ชุดสอง: ชมรม + ลีก DT-105/106** (`src/clubs.ts`, migration 0017, Player DO `week()` เขียน `weekly` ไม่เกินนาทีละครั้ง, เทสต์ใช้ `WEEK_FLUSH_MS=0` + hook `/v1/test/weekly`) · Worker p10b · รางวัล = Q26 · ไม่มีแชท/ข้อความอิสระ ไม่มีตำแหน่ง · ต่ำกว่า 10 ปีไม่มีชมรม/ลีก · **P10 ครบตามข้อเสนอ dino-31 แล้ว** (ภาษาอังกฤษ = DT-100)
  - **ปุ่มสติกเกอร์ LINE ในร้าน (Kelvin 24 ต.ค. "เพิ่มปุ่มขาย sticker LINE" ผ่านแชทเก็บแนวภาพ):** การ์ด 3 ชุดท้ายร้านค้า ลิงก์ `https://store.line.me/stickershop/product/<ID>/th|en` (ไม่ได้ขายในเกม ไม่ใช้อำพัน) · **ซ่อนทุกชุด** (`STICKERS[].on = false` ใน dino.js) จนกว่าชุดนั้น LINE อนุมัติ + Kelvin กด Release · แอดมินดูตัวอย่าง `?stickerpreview=1` · ซ่อนในแอป Play (`data-noapp`) · ภาพ `site/dino/img/stickers/set1–3.png` (ย่อจาก docs/dino/stickers/line-set-0N/main.png) · **ตอนเปิดขาย:** ตรวจว่า ID ใน Creators Market = product ID ของหน้าร้าน (`net.http_get` ลิงก์จริงต้อง 200) แล้วเปลี่ยน `on: true` ทีละชุด → push (หน้าเว็บอย่างเดียว ไม่ต้อง deploy เซิร์ฟเวอร์)
  - **ใช้ง่ายขึ้น (Kelvin 24 ต.ค. ภาพหน้าจอ 3 ข้อ):** (1) "แตะหน้าจอหลัก ปิด popup" = แตะฉากหลังนอกหน้าต่าง → ปิด (กดลง+ปล่อยนอกกรอบ) ยกเว้นยินยอม/สงบสัตว์/ขุด/รอยแยกยักษ์ (2) "แตะหน้าจอแผนที่ซ่อนรายการ" = แตะที่ว่างบนแผนที่ (ไม่ใช่หมุด ไม่นับการลาก) → ย่อแผง ไม่จำค่า (3) "ออกจากระบบ / ลบข้อมูลเกม" ย้ายจากการ์ดผู้เล่นไปล่างสุดของแผง (`#dt-foot`) · หน้าเว็บอย่างเดียว · เทสต์ UI 2 ข้อใหม่
  - **📡 แถบ "ไม่มีสัญญาณอินเทอร์เน็ต":** เครื่องบอกออฟไลน์ หรือเรียกเซิร์ฟเวอร์ไม่ถึงติดกัน 2 ครั้ง = แถบบนจอ · เน็ตกลับ = ซ่อน + ส่งตำแหน่งล่าสุด/โหลดรายการใหม่ทันที · เซิร์ฟเวอร์ตอบผิดพลาด (4xx/5xx) ไม่นับว่าเน็ตหลุด · หน้าเว็บอย่างเดียว · เทสต์ "UI 📡 no internet" (ทดสอบในเครื่อง — CI ไม่รันช่วงนาที Actions หมด)
  - **⚠️ GitHub Actions ไม่ได้เครื่องรัน (25 ต.ค. ~05:10 เวลาไทย):** run 40137378524 (dino-metrics) จบใน 2–3 วิ `runner_id 0` ไม่มี log ทั้ง 2 รอบ = อาการเดียวกับนาที Actions/billing ของบัญชีหมด (ดู bisedd CLAUDE.md) · ระหว่างนี้: **เซิร์ฟเวอร์เกม (Worker) deploy ไม่ได้ และ CI ไม่รัน** · หน้าเว็บยังขึ้นเองผ่าน Cloudflare Pages · ลดการใช้นาที: run ทดสอบ (ไม่ deploy) ใหม่ยกเลิกรอบเก่า (`cancel-in-progress`) · deploy ไม่ถูกยกเลิก · รายงานข้อผิดพลาดหน้าเว็บ (ขั้นใหม่ใน dino-metrics) ยังไม่ได้รันจริง
    - **คำสั่ง Cowork `#gh-actions-billing`:** เปิด Chrome → https://github.com/settings/billing (Kelvin ล็อกอินเอง ห้ามพิมพ์รหัส/2FA แทน) → ถ่ายภาพ "Actions" (นาทีที่ใช้ / โควตา / งบ Spending limit) และข้อความแจ้งเตือนสีแดง/เหลืองถ้ามี → **ห้ามเพิ่มงบ ห้ามใส่บัตร ห้ามเปลี่ยนแพ็กเกจ** ให้หยุดถาม Kelvin · เปิด https://github.com/wanchalerml/rrevx/actions/runs/40137378524 → ถ่ายภาพข้อความบนหน้า (ถ้ามีบอกเหตุผล) → รายงาน `#gh-actions-billing` + ภาพ · Kelvin ตัดสินเอง: เพิ่มงบ / รอรอบเดือนใหม่ / ทำ repo เป็น public (ไม่แนะนำ มีเอกสารภายใน)
  - **โดเมนเกม (Kelvin 24 ต.ค. "www.dinotrak.com และ www.dinotrak.app ใช้งานได้แล้ว"):** ตรวจซ้ำ `net.http_get`: dinotrak.com, www.dinotrak.com, dinotrak.app, www.dinotrak.app → https://rrevx.com/dino/ (200) · ส่ง `?ref=…&utm_…` ต่อครบ · **path ไม่ถูกส่งต่อ** (`www.dinotrak.app/privacy.html` → หน้าเกม ไม่ใช่หน้าความเป็นส่วนตัว) · ลิงก์ชวนเพื่อนในเกม = `https://dinotrak.com/?ref=<รหัส>` และภาพแชร์เขียน "dinotrak.com" แล้ว · ถ้าจะให้ path ตามไปด้วย = Cowork `#dino-domain-path` (ด้านล่าง) ไม่เร่ง
    - **คำสั่ง Cowork `#dino-domain-path` (ไม่บังคับ):** เปิด Chrome → dash.cloudflare.com (Kelvin ล็อกอินเอง ห้ามพิมพ์รหัส/2FA แทน) → โดเมน dinotrak.com → Rules → Redirect Rules → แก้กฎที่ส่งไป rrevx.com/dino/ → Type: Dynamic · URL: `concat("https://rrevx.com/dino", http.request.uri.path)` · Preserve query string: เปิด · Status 302 → ถ่ายภาพก่อนกด Save แล้วถาม Kelvin ก่อนกด → ทำซ้ำกับ dinotrak.app → ทดสอบเปิด https://www.dinotrak.app/privacy.html ต้องขึ้นหน้าความเป็นส่วนตัว → รายงาน `#dino-domain-path` + ภาพหน้าจอ · เมนูไม่ตรงอย่าเดา ให้ถาม · ห้ามเปลี่ยน DNS/ลบกฎอื่น
  - **ปุ่มย้อนกลับของมือถือ = ปิดหน้าต่าง (ต่อจาก "ปิด popup"):** เปิดหน้าต่าง → `history.pushState({dtDlg:1})` ช่องเดียว · กด ◁ = ปิดหน้าต่างบนสุด (ซ้อน 2 ชั้น = กด 2 ครั้ง) ไม่ออกจากเกม · ปิดด้วย ✕/แตะนอกกรอบ = `history.back()` ถอยช่องนั้นออก · หน้าต่างยินยอมไม่ปิด · ไม่มีหน้าต่างเปิด = ย้อนตามปกติ · เทสต์ "UI phone back button" · ยังไม่ได้ลองบน Android จริง (ปัดย้อนของ Samsung/iPhone Safari)
  - **แก้ heatmap ขึ้นผิดที่ (Kelvin 24 ต.ค. ภาพหน้าจอ "Heatmap ขึ้นผิดที่"):** สาเหตุ = ผู้เล่นยังน้อย พื้นที่ถูกรวมขึ้นไประดับจังหวัด (H3 r3 ~12,000 ตร.กม.) แล้วหน้าเว็บวาดเป็นจุดที่กลางหกเหลี่ยม (ตกแถวบ้านหัวคลอง ทั้งที่เล่นในกรุงเทพ) · แก้: `/v1/admin/heat` ส่ง `ring` (ขอบพื้นที่ GeoJSON) · `stats.js` วาดพื้นที่ r5/r3 เป็นหกเหลี่ยมเส้นประทั้งก้อน + popup "ไม่รู้ว่าอยู่ตรงไหนในพื้นที่นี้" · จุดความร้อนเฉพาะ r7 (~5 ตร.กม.) · ไม่ส่งตำแหน่งละเอียดขึ้น (ยังรวม k ≥ 3 เหมือนเดิม) · Worker p10c
  - **🔋 ประหยัดแบต DT-107 (Kelvin "ทำต่อเลย" 24 ต.ค. · dino-27):** ปุ่มในเมนูผู้เล่น ข้าง 🧊 3D · ปิด 3 มิติ + แผนที่ 1x (`map.setPixelRatio`) + หยุด animation บนแผนที่ (`body.dt-saver`) + อัปเดตรายการรอบเว้นรอบ (`saverSkip`) · `localStorage dino_saver` · แบต ≤ 20% เปิดเอง (Battery API, Chrome Android) · หน้าเว็บอย่างเดียว ไม่ต้อง deploy เซิร์ฟเวอร์ · เทสต์ "DT-107 UI" (จอ 2x, จำลอง Battery API) · **ยังไม่ได้วัดแบตบนมือถือจริงว่าประหยัดได้เท่าไร**
  - **หน้านโยบายความเป็นส่วนตัว อังกฤษ/ลาว:** privacy.html ใช้ i18n.js ตัวเดียวกับเกม (ตัวเลือก ไทย/English/ລາວ มุมขวาบน · ภาษาที่เลือกในเกมใช้ต่อ) · ขึ้นข้อความ "คำแปลนี้ทำเพื่อความสะดวก (แปลด้วย AI ยังไม่ผ่านการตรวจ) หากมีความแตกต่าง ให้ถือฉบับภาษาไทยเป็นหลัก" · แก้ข้อความในหน้านโยบายเมื่อไหร่ ต้องเพิ่มคำแปลด้วย (`i18n.mjs missing`) · ทนายต้องตรวจฉบับแปลด้วยก่อนเปิดนอกไทย/ลาวแบบจริงจัง
  - **เกณฑ์ผ่าน P9 (`#dino-p9`):** เปิดเกมด้วยบัญชีที่เคยเล่น = เข้าได้เลย · ให้คนที่ไม่เคยเล่นเปิด → เห็นการ์ด 🎟 → ใส่รหัสเชิญจากหน้าตัวเลข → เข้าเกมได้ · ลองลิงก์ชวน 1 คน · ฟังดนตรีตอนเดินเข้าหารอยแยกจนสงบสัตว์ได้ (บอกว่าเปลี่ยนอารมณ์ตามเหตุการณ์ไหม) · ดูไดโนเสาร์/ตัวละครบนมือถือจริงว่าลื่นไหม แบตร้อนไหม
- **Kelvin `#dino-map-direct` 23 ต.ค.:** แผนที่ใช้ `maps.rrevx.com/style.json` ตรงแบบ Ride (ไม่ใช้คีย์ Maps API) · คำถามที่ยังเปิด (กลุ่มเป้าหมาย แนวภาพ ศิลป์ ที่ปรึกษาสายพันธุ์) ใน `docs/dino/QUESTIONS.md`
- ~~ก่อน P4: แก้นโยบายความเป็นส่วนตัว + ถามช่วงอายุ~~ ทำแล้วใน P4 (DT-40, หน้า `site/dino/privacy.html` แยกจากนโยบาย rrevx)

## 5) วิธีทำงาน
- **ตอบ Kelvin เป็นภาษาไทยทุกครั้ง (Kelvin สั่ง 24 ต.ค. "บันทึก แปลไทยทุกครั้ง")** รวมข้อความสั้นระหว่างทำงาน/รอผล · commit message และโค้ดใช้อังกฤษได้ตามเดิม
- ทำทีละเฟสตาม `docs/dino/ROADMAP.md` จบแต่ละเฟสสรุปผลเทียบเกณฑ์ผ่าน แล้วหยุดรอ Kelvin ตรวจ
- เซิร์ฟเวอร์ตัดสินผลการเกิด การจับ ระยะทาง ไอเทมทั้งหมด ห้ามเชื่อ client · ข้อมูลตำแหน่งเก็บตาม `docs/dino/RISKS.md` ข้อ 3
- push เข้า main ตามกติกา rrevx (วันละไม่เกิน 20, `bust-cache.py` ก่อน commit, `[CF-Pages-Skip]` เมื่อแก้แค่เอกสาร)

## 6) ชื่อ โดเมน + คำสั่ง Cowork ค้นเครื่องหมายการค้า (23 ต.ค. 2569)
- **ชื่อ:** Kelvin เลือก **DinoTrak** (`#dinotrak`) · เหตุผล: "Dinosaur Play" เป็นคำบรรยายทั่วไป จดเครื่องหมายยาก และ dinosaurplay.com มีคนจดแล้ว · "Trak" สื่อการตามรอยเท้า (กลไกหลัก)
- **โดเมน DinoTrak** (DNS ผ่าน `net.http_get` + RDAP): **ว่าง (RDAP 404):** `dinotrak.app`, `.io`, `.game` · **น่าจะว่าง (ไม่มีใน DNS):** `dinotrak.com` (RDAP .com ของ Verisign ต่อจาก Supabase ไม่ได้), `.net`, `.co`, `.gg`, `.co.th`, `.in.th`, `dinotrakgame.com`, `dino-trak.com` · `dinotrek.com` **จดแล้ว** · ยังไม่ได้เช็กราคา/พรีเมียม · ซื้อหลังผล `#dino-tm` (เสนอ dinotrak.com + .app)
- **โดเมนชื่อเดิม:** `dinosaurplay.com` จดแล้ว (NS ispapi.net ไม่มีเว็บ) · `dinoplay.com`, `playdinosaur.com` ขายที่ HugeDomains · `dinosaurplay.app/.io/.game` ว่าง
- **คำสั่ง Cowork (ส่งให้ Kelvin 23 ต.ค. รอผล `#dino-tm`):**

```
งาน: ค้นเครื่องหมายการค้า "DinoTrak" (และชื่อเดิม "Dinosaur Play") ก่อนใช้เป็นชื่อเกม (เปิดใน Chrome)
ผลที่ต้องได้: ตารางเครื่องหมายที่ชื่อเหมือนหรือคล้าย + ภาพหน้าจอ → รายงานกลับด้วย #dino-tm

กติกา:
- ใช้เว็บทางการตามลิงก์ด้านล่างเท่านั้น · ห้ามดาวน์โหลดไฟล์จากเว็บอื่น
- ห้ามสมัครสมาชิก ห้ามพิมพ์รหัสผ่าน/2FA/บัตรแทน Kelvin (ถ้าเว็บบังคับล็อกอิน หยุดให้ Kelvin ล็อกอินเอง)
- ห้ามยื่นคำขอจดเครื่องหมาย ห้ามจ่ายเงิน ห้ามซื้อโดเมน ห้ามกดยืนยันอะไรที่ผูกพัน
- ห้ามโพสต์หรือส่งข้อความหาใคร
- เมนูหรือหน้าเว็บไม่ตรงกับคำสั่ง อย่าเดา ให้ถ่ายภาพหน้าจอแล้วถาม Kelvin
- ไม่ต้องตัดสินว่าใช้ชื่อได้หรือไม่ ให้รวบรวมข้อมูลแล้วหยุด (ทนายเป็นคนตัดสิน)

คำที่ต้องค้นในทุกเว็บ (ค้นทีละคำ):
1) DINOTRAK   2) DINO TRAK   3) DINOTRACK   4) DINOTREK   5) DINOSAUR PLAY   6) DINOPLAY
7) ไดโนแทร็ก และ ไดโนเสาร์ เพลย์ (เฉพาะเว็บไทย)

จำพวกสินค้า/บริการที่สำคัญ (Nice class): 9 = ซอฟต์แวร์เกม/แอปที่ดาวน์โหลดได้ · 41 = บริการเกมออนไลน์/บันเทิง · 28 = ของเล่น/เกม (ถ้าทำสินค้าภายหลัง)
→ ถ้าเว็บให้กรองจำพวกได้ ค้นแบบไม่กรองก่อน แล้วจดเฉพาะผลที่อยู่จำพวก 9, 41 หรือ 28

ขั้นตอน
1. กรมทรัพย์สินทางปัญญา (ไทย)
   เปิด https://www.ipthailand.go.th → หาเมนู "ค้นหาข้อมูลเครื่องหมายการค้า" (ระบบสืบค้นเครื่องหมายการค้า)
   ค้นทุกคำ (1–7) · ถ่ายภาพหน้าจอผลของแต่ละคำ

2. USPTO (สหรัฐฯ)
   เปิด https://tmsearch.uspto.gov
   ค้นคำที่ 1–6 · ดูทั้งสถานะ LIVE และ DEAD · ถ่ายภาพหน้าจอผลของแต่ละคำ

3. EUIPO (สหภาพยุโรป)
   เปิด https://euipo.europa.eu/eSearch/ (ถ้าเปิดไม่ได้ ใช้ TMview: https://www.tmdn.org/tmview/)
   ค้นคำที่ 1–6 · ถ่ายภาพหน้าจอผลของแต่ละคำ

4. (เสริม ถ้ามีเวลา) WIPO Global Brand Database
   เปิด https://branddb.wipo.int · ค้นคำที่ 1, 3 และ 5 · ถ่ายภาพหน้าจอ

5. ชื่อแอป/เกมที่มีอยู่แล้ว (ไม่ต้องล็อกอิน)
   - Google Play: https://play.google.com/store/search?q=dinotrak&c=apps และ https://play.google.com/store/search?q=dinosaur%20play&c=apps
   - App Store: ค้น Google ด้วยคำว่า site:apps.apple.com "DinoTrak" และ site:apps.apple.com "Dinosaur Play"
   - Roblox: https://www.roblox.com/discover/?Keyword=dinotrak และ https://www.roblox.com/discover/?Keyword=dinosaur%20play
   จด 5 อันดับแรกที่ชื่อคล้าย (ชื่อแอป ผู้พัฒนา จำนวนดาวน์โหลดถ้ามี) · ถ่ายภาพหน้าจอ

6. (เสริม) ยืนยันว่า dinotrak.com ว่างจริง (ห้ามกดซื้อ)
   เปิด https://lookup.icann.org → พิมพ์ dinotrak.com → ถ่ายภาพหน้าจอ (ขึ้นว่าไม่พบ = ยังไม่มีใครจด)
   ทำซ้ำกับ dinotrak.app

รายงานกลับ (#dino-tm) เป็นตารางนี้ + ภาพหน้าจอทั้งหมด:
| เว็บ | คำที่ค้น | ชื่อเครื่องหมายที่เจอ | เจ้าของ | ประเทศ | เลขคำขอ/ทะเบียน | สถานะ (จดแล้ว/รอ/ตาย) | จำพวก | วันที่ยื่น |
ถ้าค้นคำไหนแล้วไม่เจอเลย ให้เขียน "ไม่พบ" พร้อมภาพหน้าจอหน้าผลลัพธ์
```

## 6b) ผลค้นชื่อรอบแรกจาก Cowork (#dino-tm บางส่วน · 23 ต.ค. 2569 · ข้อมูลจาก Cowork ยังไม่ได้ตรวจซ้ำ)
**เครื่องหมายการค้า (WIPO Global Brand Database):** DINOTRAK = 1 รายการ Oy Tampella (ฟินแลนด์) ยื่นแคนาดา จำพวก 7 **สิ้นสุด 1996** · DINOTRACK = 3 รายการ Kun Chyang (ไต้หวัน) USA/EU จำพวก 17, 25, 28 **สิ้นสุด/หมดอายุ 2006** · "dinosaur play" ตรงตัว = ไม่พบ · ยังไม่ได้ค้น dinotrek / dinoplay ใน WIPO
**USPTO รอบแรก:** ค้น DINOSAUR PLAY ได้ 15,365 รายการ (ระบบแยกคำ ใส่เครื่องหมายคำพูดไม่ช่วย) 50 รายการแรกไม่มีตรงตัว · ที่เกี่ยว: DINOSAUR ADVENTURE จำพวก 41 LIVE (90560062) · DINOSAUR PATROL 38/41 DEAD · DINOSAUR จำพวก 9 DEAD (Multimedia Games) · **ยังต้องค้นใหม่ครบ 6 คำ กรองจำพวก 9/41/28 เฉพาะ LIVE**
**ชื่อที่ใช้อยู่จริง (ไม่ใช่ทะเบียน):** `DINOTRACK` แอป GPS ติดตามรถ Google Play (Track.pe เปรู, `pe.track.dinotrack`, 100+ ดาวน์โหลด, อัปเดต 22 ก.ค. 2026) + Dinotrack GPS ของ Telemática Vehicular · ของเล่นรางรถไดโนเสาร์ "DinoTrack" · **DinoTracker** = แอป AR ของ Jurassic World (Universal/Trigger XR) และแอป AI รอยเท้าไดโนเสาร์ของ Helmholtz-Zentrum (เม.ย. 2026) · DINOTREK = งานแสดงไดโนเสาร์สวนสัตว์สหรัฐฯ + เกม VR บน Steam · DINOPLAY = โซนเด็ก Jurassic World (Universal Studios Hollywood) · DINOSAUR PLAY = ละครเด็ก/นิทรรศการ Mind Museum ฟิลิปปินส์ · Roblox: "dinosaur play" (ผู้เล่น 0), "Life Dinosaur Play Game" · ไม่มีเกม/แอปชื่อ dinotrak ตรงตัวบน Google Play และ Roblox · App Store ค้นผ่าน Google ไม่พบ (หน้า iTunes ไม่โหลด ยังไม่ชัด)
**โดเมน (Cowork ยืนยันซ้ำ):** dinotrak.app ว่าง (RDAP 404) · dinotrak.com/.net Verisign RDAP not found = น่าจะว่าง (ยืนยันที่ registrar ก่อนซื้อ) · dinotrak.co เช็กไม่ได้ (บล็อกบอท) · dinosaurplay.com จดที่ GoDaddy 15 ก.ย. 2022 หมดอายุ 15 ก.ย. 2027 · dinotracker.com = เว็บเกม AR Jurassic World Dominion
**ค้างจาก Cowork:** กรมทรัพย์สินฯ ยังไม่ได้ค้น (ป๊อปอัปประกาศ ThaiD ปิดไม่ได้ทั้ง Esc และปุ่มปิด; เว็บไม่มีเมนู "ค้นหาข้อมูลเครื่องหมายการค้า" มีแต่ช่อง "ค้นหาข้อมูลทรัพย์สินทางปัญญา") · USPTO ค้นใหม่ครบ 6 คำ · EUIPO/TMview ยังไม่เริ่ม · WIPO เพิ่ม dinotrek, dinoplay · App Store ค้นในแอปจริง · Google ไทย "ไดโนแทร็ก" (เครื่องมือค้นของ Cowork เป็นแบบสหรัฐฯ ไม่ครอบคลุมเว็บไทย) · ตาราง #dino-tm ยังไม่ส่ง
**เทคนิค WIPO (จาก Cowork):** ลิงก์ค้นตรงไม่ติด ต้องกรอกช่อง Brand name ในฟอร์ม · วลีหลายคำต้องเลือก "Match exact expression" · เบราว์เซอร์ในแอปแคบเกินฟอร์มไม่ขึ้น ใช้ Claude in Chrome · USPTO ค้น exact phrase ด้วยเครื่องหมายคำพูดไม่ได้ · rdap.nic.co บล็อกบอท · อ่าน RDAP .com ใน Chrome ถูกปฏิเสธสิทธิ์
**สรุปความเสี่ยงเบื้องต้น (แชท dino อ่านจากข้อมูล Cowork · ไม่ใช่ความเห็นทางกฎหมาย ทนายตัดสิน):**
- เครื่องหมาย DINOTRAK/DINOTRACK ที่เคยจดทั้งหมด **ตายแล้ว** (1996, 2006) และคนละจำพวก → ไม่พบทะเบียนที่ยังมีผลขวางชื่อ (เท่าที่ค้น WIPO; ไทย/EU/USPTO ยังไม่ครบ)
- จุดที่ต้องให้ทนายดู 3 จุด: (1) **DinoTracker** ของ Universal/Jurassic World = แอป AR ไดโนเสาร์ ประเภทเดียวกับเกมเรา เจ้าของแบรนด์ใหญ่ ชื่อห่างแค่ตัวอักษร "er" → เสี่ยงข้อหาทำให้สับสนมากที่สุด (2) **DINOTRACK** แอป GPS บน Google Play (จำพวก 9/42) ชื่อออกเสียงเหมือนกัน แม้ธุรกิจต่างกันแต่เกมเราก็ใช้ GPS ตามรอย (3) ของเล่น **DinoTrack** จำพวก 28 ถ้าทำสินค้าภายหลัง
- ชื่อเดิม Dinosaur Play / DinoPlay ชนกับ Universal (โซน Dino Play) โดยตรง → เปลี่ยนมา DinoTrak ถูกทางแล้ว
- ข้อเสนอ: ใช้ DinoTrak ต่อ **แต่** (ก) ยื่นจดในไทยเร็ว จำพวก 9 + 41 พร้อมโลโก้ (เครื่องหมายรูป+คำแข็งแรงกว่าคำล้วน) (ข) จองโดเมน dinotrak.com + .app ตอนนี้ ค่าปีละราวหลักร้อยบาท ไม่ผูกพันการใช้ชื่อ กันคนอื่นจด → **รอ Kelvin `#dino-domain-buy`** (Kelvin ซื้อเอง แชท/Cowork ห้ามจ่าย) (ค) เตรียมชื่อสำรอง 1–2 ชื่อไว้เผื่อทนายไม่ให้ผ่าน
- **คำตอบคำถามของ Cowork:** ข้าม DIP ไปทำ USPTO (6 คำ กรอง 9/41/28 LIVE) → EUIPO/TMview → WIPO (dinotrek, dinoplay) ก่อน · DIP ให้ลองแท็บใหม่/หน้าต่างไม่ระบุตัวตนแล้วเข้าหน้าค้นหาอีกครั้ง ถ้าป๊อปอัป ThaiD ยังขึ้น Kelvin ปิดเองหรือค้นเองในหน้านั้น (ห้าม Cowork ล็อกอิน ThaiD)

## 6c) คำสั่ง Cowork: จองโดเมน dinotrak.com + dinotrak.app (Kelvin อนุมัติ `#dino-domain-buy` 23 ต.ค. 23:55)

```
งาน: จองโดเมน dinotrak.com และ dinotrak.app ใน Cloudflare Registrar (บัญชี Cloudflare เดียวกับ rrevx.com) — เปิดใน Chrome
กติกา: ห้ามพิมพ์รหัสผ่าน/2FA/บัตรแทน Kelvin (หน้าล็อกอินหรือหน้าจ่ายเงิน = หยุดให้ Kelvin ทำเอง) · ห้ามกดยืนยันการซื้อ · ห้ามเปิด auto-renew/ปิดอะไรนอกจากที่สั่ง · เมนูไม่ตรง ถ่ายภาพหน้าจอแล้วถาม

1. เปิด https://dash.cloudflare.com → ถ้ายังไม่ล็อกอิน หยุดให้ Kelvin ล็อกอินเอง
2. เมนูซ้าย Domain Registration → Register Domains
3. ค้น dinotrak.com → ถ่ายภาพหน้าจอผล (ว่าง/ราคา/เป็น premium หรือไม่) · ค้น dinotrak.app → ถ่ายภาพหน้าจอ
   - .com ปกติราวปีละ 10–11 USD · .app ราวปีละ 14–15 USD (Cloudflare ขายราคาทุน) · ถ้าราคาสูงผิดปกติ (premium) ให้หยุดถาม ไม่ต้องใส่ตะกร้า
4. ใส่ทั้งสองโดเมนในตะกร้า เลือก 1 ปี · ตรวจว่า WHOIS redaction เปิด (ค่าเริ่มต้น) · ถ่ายภาพหน้าจอตะกร้าพร้อมราคารวม
5. หยุดที่หน้าชำระเงิน → Kelvin กดจ่ายเอง
6. หลังจ่าย: ถ่ายภาพหน้าจอรายการโดเมนที่ได้ · ยังไม่ต้องตั้ง DNS (เกมยังอยู่ที่ rrevx.com/dino/)
7. รายงานกลับ #dino-domain-done พร้อมภาพหน้าจอและราคาที่จ่ายจริง
ถ้า Cloudflare Registrar ไม่มี .app หรือหน้าไม่ตรง → ถ่ายภาพหน้าจอแล้วถาม (ทางเลือกสำรอง: Google Domains ปิดแล้ว ใช้ Porkbun/Namecheap ได้ แต่ต้อง Kelvin ตัดสินใจก่อน)
```

## 6d) คำสั่ง Cowork: ให้ dinotrak.com พาไปหน้าเกม (Kelvin ซื้อโดเมนใน Cloudflare แล้ว 24 ต.ค. 2569 · ตอนนี้เปิดแล้วขึ้น DNS_PROBE_FINISHED_NXDOMAIN เพราะยังไม่มีระเบียน DNS)

**✅ เสร็จแล้ว 24 ต.ค. (`#dino-domain-ok`, Cowork ตั้งให้):** ตรวจด้วย `net.http_get` จาก Supabase: `https://dinotrak.com/` → `https://rrevx.com/dino/` · `https://www.dinotrak.com/?ref=test` → `https://rrevx.com/dino/?ref=test` (ส่ง query ต่อ) · `http://dinotrak.com/x` → ถึงหน้าเกม · `https://dinotrak.app/` → `https://rrevx.com/dino/` (dinotrak.app ใช้ NS Cloudflare เดียวกัน) · ทุกทางได้หน้าเกม 200 · ยังไม่ได้ยืนยันว่าเป็น 302 (pg_net ตามลิงก์ให้เอง ไม่เห็นรหัสสถานะกลางทาง) — ถ้าจะย้ายเกมไป dinotrak.app เต็มตัว (dino-26) ต้องลบ Redirect Rule ของ .app ก่อน

ขั้นนี้ = ทางลัด: dinotrak.com → ส่งต่อ (302) ไป https://rrevx.com/dino/ · ย้ายเกมไปอยู่บน dinotrak.com เต็มตัว (Q13) ทำทีหลัง เพราะต้องเพิ่มโดเมนใน Google OAuth + Supabase Auth + CORS ของเซิร์ฟเวอร์เกม/แผนที่ และผู้เล่นต้องล็อกอินใหม่

```
งาน: ตั้ง dinotrak.com (และ www) ให้ส่งต่อไป https://rrevx.com/dino/ — เปิดใน Chrome (Claude in Chrome)
กติกา: ห้ามพิมพ์รหัสผ่าน/2FA แทน Kelvin (หน้าล็อกอิน = หยุดให้ Kelvin ทำเอง) · ห้ามจ่ายเงิน ห้ามเปลี่ยน nameserver / SSL / Workers / โดเมนอื่น · เมนูไม่ตรง ถ่ายภาพหน้าจอแล้วถาม อย่าเดา

1. เปิด https://dash.cloudflare.com → ถ้ายังไม่ล็อกอิน หยุดให้ Kelvin ล็อกอินเอง → เลือกโดเมน dinotrak.com
2. DNS → Records → Add record: Type = A · Name = @ · IPv4 address = 192.0.2.1 · Proxy status = Proxied (เมฆสีส้ม) → Save
   (192.0.2.1 เป็นที่อยู่ว่าง Cloudflare ส่งต่อให้เองก่อนถึงเซิร์ฟเวอร์ — วิธีมาตรฐานของ Cloudflare สำหรับโดเมนที่ใช้ส่งต่ออย่างเดียว)
3. Add record: Type = CNAME · Name = www · Target = dinotrak.com · Proxied → Save · ถ่ายภาพหน้าจอรายการ DNS
4. Rules → Redirect Rules (หรือ Rules → Overview → Create rule → Redirect Rule) → Create rule
   - Rule name: to-game
   - If incoming requests match: All incoming requests
   - Then: Type = Static · URL = https://rrevx.com/dino/ · Status code = 302 · ติ๊ก Preserve query string
   - Deploy → ถ่ายภาพหน้าจอ
5. ถ้าซื้อ dinotrak.app ด้วย: ทำข้อ 2–4 ซ้ำกับ dinotrak.app (Target ของ www = dinotrak.app)
6. รอ 1–5 นาที เปิด https://dinotrak.com และ https://www.dinotrak.com ในมือถือ → ต้องเด้งไปหน้าเกม rrevx.com/dino/ → ถ่ายภาพหน้าจอ
7. รายงานกลับ #dino-domain-ok พร้อมภาพหน้าจอ
```

## 7) คำสั่ง Cowork: ตรวจล็อกอินหน้าเกม (เกณฑ์ผ่าน P0 ข้อสุดท้าย · 23 ต.ค. 2569)

```
งาน: ตรวจว่าหน้าเกม DinoTrak ล็อกอิน Google แล้วคุยกับเซิร์ฟเวอร์เกมได้ (เปิดใน Chrome ที่ Kelvin ล็อกอิน Google อยู่แล้ว)
กติกา: ห้ามพิมพ์รหัสผ่าน/2FA แทน Kelvin (ถ้าหน้า Google ขอรหัส หยุดให้ Kelvin ทำเอง) · ห้ามกดอะไรนอกหน้านี้ · ไม่ตรงกับที่บอก ถ่ายภาพหน้าจอแล้วถาม

1. เปิด https://rrevx.com/dino/
2. ถ้าเห็นปุ่ม "เข้าสู่ระบบด้วย Google" (หรือปุ่ม Google สีขาว) ให้กด แล้วเลือกบัญชี Google ของ Kelvin · ถ้าไม่เห็นปุ่ม = ล็อกอินอยู่แล้ว ข้ามไปข้อ 3
3. รอจนหน้าแสดงกล่อง "พร้อมเล่น" มี "รหัสผู้เล่น" 8 ตัว และ "เริ่มเล่นเมื่อ" วันที่วันนี้ · บรรทัดล่างต้องเป็น "เซิร์ฟเวอร์เกม: พร้อม"
4. ถ่ายภาพหน้าจอทั้งหน้า
5. ถ้าขึ้นสีแดง "เชื่อมต่อเซิร์ฟเวอร์เกมไม่ได้" ให้กด "ลองใหม่" 1 ครั้ง · ยังแดงอยู่ → ถ่ายภาพหน้าจอ แล้วเปิด Chrome › เมนู ⋮ › เครื่องมือเพิ่มเติม › เครื่องมือสำหรับนักพัฒนา › แท็บ Console ถ่ายภาพข้อความสีแดง
6. รายงานกลับด้วย #dino-login พร้อมภาพหน้าจอ (ไม่ต้องพิมพ์รหัสผู้เล่น)
```

## รับมอบงาน FB จากแชท FB (Kelvin สั่ง 24 ต.ค. 2569 "ส่งมอบงานของ dinotrak ทั้งหมดให้ dinotrak รับหน้าที่ต่อ")
- **ผู้รับงานหัวข้อนี้ = แชท dino-post** (Kelvin สั่งแชท "Dinotrak Post" 24 ต.ค. ~22:40 "รับหน้าที่โพสต์ dinotrak ทุก channel … ดึงงานของ dinotrak จากแชท FB มาที่แชทนี้") · สถานะ/แผน 7 วัน/คำสั่ง Cowork = `docs/handover-dino-post.md` · งานค้างข้อ (1) = `dino-post-07`
- **เพจ** DinoTrak ไดโนแทร็ก - เกมตามรอยไดโนเสาร์ · id `61595853688992` · https://www.facebook.com/profile.php?id=61595853688992 · ผู้ดูแล = โปรไฟล์ Kelvin (Wanchalerm Langkawiket) · หมวด Video Game · bio มี "อยู่ระหว่างทดสอบ ยังไม่เปิดให้บริการจริง" · ไม่มีเว็บไซต์/ปุ่ม Action (POSTING.md ห้ามลิงก์ rrevx.com/dino) · ไม่เชื่อม WhatsApp · ไม่ได้เชิญเพื่อน
- **รูปโปรไฟล์** = `docs/dino/brand/dinotrak-profile-1080.png` · **ปก** = `DinoTrak-Facebook-cover-1640x924.jpg` (DinoTrak Media) ตำแหน่งกึ่งกลาง — เปลี่ยนแล้ว 24 ต.ค. ~22:xx
- **Reel ตั้งเวลา อา. 25 ต.ค. 19:30** (Planner, Asia/Bangkok) · คลิป `DinoTrak-Rift-Reels-9x16-15s.mp4` + ปก `DinoTrak-Rift-cover-Reels.jpg` · ข้อความ POSTING.md ส่วน Reels ตรงตัว · `marketing_log` #116 campaign `dino_rift_clip` (post_url ว่าง)
- **งานค้างที่ส่งมอบ:** (1) หลัง 25 ต.ค. 19:30 ตรวจ Reel ขึ้นจริง → UPDATE `marketing_log` id 116 ใส่ post_url + note (ห้าม DELETE) (2) โพสต์เพจต่อ ๆ ไปตั้งเวลาใน Planner ล่วงหน้า (กติกาโพสต์เพจของ rrevx) และให้ Kelvin สั่งตรงทีละโพสต์ (3) ห้าม boost/โฆษณา · ห้ามตอบคอมเมนต์แทน Kelvin · ทุกโพสต์ต้องบอกว่าเกม Roblox อยู่ระหว่างพัฒนา
- **เครื่องมือ:** งานบนเพจต้องใช้ Claude in Chrome ในเครื่อง LAPTOP-SSERTCKU ของ Kelvin (ล็อกอิน FB อยู่) — session บนคลาวด์ควบคุม Chrome เครื่องนี้ไม่ได้ ถ้าทำไม่ได้ให้เขียนคำสั่ง Cowork ตามกฎกลาง
- **วิธีที่ใช้ได้ (จากแชท FB):** สลับตัวตน = เมนูบัญชีขวาบน → "Switch to DinoTrak…" (ทำเสร็จสลับกลับโปรไฟล์ Kelvin) · Reel = "What's on your mind?" → พิมพ์ข้อความ → `file_upload` mp4 ที่ input Photo/video ใน dialog → Next → Next → Reel settings: ปุ่ม Edit ที่ภาพย่อ (คลิกด้วย ref) → input `accept=".png,.jpg,.jpeg"` ใน dialog (ใส่ aria-label ด้วย JS แล้ว find) → Save → Scheduling options → วันที่/เวลา → Schedule for later → Schedule → ตรวจ Planner · ⚠️ hashtag ตัวสุดท้ายโดน autocomplete (`#Roblox`→`#robloxfyp`) → พิมพ์เว้นวรรคต่อท้าย · ⚠️ ปุ่มรูปโปรไฟล์บางปุ่มเปิด "New note" (สาธารณะ) → ปิดทิ้ง ใช้คลิกที่รูป → "Choose profile picture" · ปก = input file ที่อยู่ก่อนปุ่ม "Edit cover photo" (อย่ากด "Upload photo" จะเปิดหน้าต่างเลือกไฟล์ของ Windows)
