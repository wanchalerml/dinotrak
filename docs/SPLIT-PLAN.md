# แผนแยก DinoTrak ออกจาก rrevx แบบ bisedd (เปรียบเทียบทางเลือก · 25 ต.ค. 2569)

Kelvin สั่ง 25 ต.ค.: "วางแผนย้าย dinotrak แยกออกมาแบบ bisedd เปรียบเทียบทางเลือกอีกครั้ง" · ต่อจาก A20 (ย้ายไปโดเมนเกม) และ Q21 (บัญชีผู้เล่น)

## 1) ตอนนี้ DinoTrak ผูกกับ rrevx ตรงไหนบ้าง

| ส่วน | ตอนนี้ | ผูกกับ rrevx |
|---|---|---|
| หน้าเว็บ | `site/dino/` ใน repo rrevx · Cloudflare Pages ของ rrevx.com · rrevx.com/dino/ | ✅ repo + Pages เดียวกัน |
| ล็อกอิน | Supabase **rrevx** (`lqqkbvnceaicqsrmmrku`, แผนฟรี 50,000 MAU ใช้ร่วม Ride/ส่งของ/ตลาดรถ) + Google OAuth Client ของ rrevx (หน้าขออนุญาตขึ้น "rrevx.com") | ✅ ผูกแน่นสุด |
| เซิร์ฟเวอร์เกม | Worker `rrevx-dino-api` ที่ dino-api.rrevx.com · D1 `rrevx-dino` · Durable Objects (Player, Trade, Raid) | ⚪ แยกแล้ว แค่ชื่อโดเมน |
| ข้อมูลผู้เล่น | D1 + Player DO ใช้ **รหัสผู้ใช้ Supabase rrevx** เป็นรหัสผู้เล่น | ✅ (ย้ายล็อกอิน = ต้องจับคู่รหัส) |
| แผนที่ | maps.rrevx.com (PMTiles, ใช้ร่วม Ride) | ⚪ ใช้ร่วมได้ต่อ |
| ร่องรอยโบราณ | ส่งออกจาก D1 `rrevx-places` ทุกเดือน | ⚪ ใช้ร่วมได้ต่อ |
| ไฟล์กลาง | `/gsignin.js`, `/sblock.js`, `/pwa.js`, `/appgeo.js`, `/ride/vendor/pmtiles-4.5.0.js` | ✅ ต้องคัดลอก |
| CI | `.github/workflows/dino-*.yml` ใน repo rrevx · **นาที Actions ใช้ร่วมทั้งบัญชี (หมด 25 ต.ค.)** | ✅ |
| โดเมน | dinotrak.com / .app (+www) → ส่งต่อไป rrevx.com/dino/ | ⚪ |

ข้อจำกัดที่เจอตอนวางแผน:
- **Supabase องค์กร "Kelvin" แผนฟรีมีครบ 2 โปรเจกต์แล้ว** (ev-marketplace = rrevx, bisedd) · โปรเจกต์ที่ 3 = ต้องอัปเป็น Pro (~$25/เดือน ≈ ฿900) · เลยเกิดทางเลือก ง (ไม่ใช้ Supabase เลย)
- นาที Actions เป็นของบัญชี GitHub ไม่ใช่ของ repo: repo ส่วนตัวใหม่ **ไม่ได้นาทีเพิ่ม** (repo สาธารณะได้ฟรีไม่จำกัด แต่เปิดโค้ดให้คนเห็น)
- ตอนนี้ผู้เล่นมีน้อย (สิทธิ์ 8 คน) = **ช่วงที่ย้ายง่ายที่สุด** ยิ่งรอยิ่งต้องย้ายบัญชีคนมากขึ้น

## 2) ทางเลือก

| | ก. อยู่ repo เดิม แค่เปิดที่ dinotrak.app | ข. repo แยก ยังใช้ล็อกอิน rrevx | ค. แยกเต็มแบบ bisedd + Supabase ใหม่ | ง. แยกเต็ม + ล็อกอิน Google ตรง (ไม่ใช้ Supabase) |
|---|---|---|---|---|
| repo | rrevx | `wanchalerml/dinotrak` | `wanchalerml/dinotrak` | `wanchalerml/dinotrak` |
| เว็บ | Worker บน dinotrak.app ดึงหน้าจาก rrevx.com/dino/ | Cloudflare Pages ของเกมเอง | Pages ของเกมเอง | Pages ของเกมเอง |
| ล็อกอิน | Supabase rrevx | Supabase rrevx | Supabase โปรเจกต์ใหม่ | Google Sign-In → เซิร์ฟเวอร์เกมตรวจเองแล้วออก session ของเกม |
| หน้าขออนุญาต Google | rrevx.com | rrevx.com | DinoTrak (OAuth client ใหม่) | DinoTrak (OAuth client ใหม่) |
| เพดานผู้เล่น | 50,000 MAU ร่วมกับ Ride | 50,000 MAU ร่วม | 100,000 MAU (Pro) | ไม่มี (Google ฟรี · Worker/D1 คิดตามใช้) |
| ค่าใช้จ่ายเพิ่ม | 0 | 0 | ~$25/เดือน | 0 |
| ผู้เล่นเดิม | ไม่กระทบ | ไม่กระทบ (ล็อกอินใหม่ 1 ครั้ง เพราะโดเมนเปลี่ยน) | ล็อกอินใหม่ 1 ครั้ง + จับคู่บัญชี | ล็อกอินใหม่ 1 ครั้ง + จับคู่บัญชี (แม่นจากรหัส Google) |
| ตอบ Q21 (บัญชีตอนเปิดเอเชีย) | ❌ ยังค้าง | ❌ ยังค้าง | ✅ | ✅ |
| แยกงาน/แชท/CI | ❌ | ✅ | ✅ | ✅ |
| แอป com.dinotrak.app | ทำได้ (assetlinks บน dinotrak.app ต้องจัดเพิ่ม) | ✅ | ✅ | ✅ |
| งาน (แชท) | ~0.5 วัน | ~1–2 วัน | ~2–3 วัน | ~2–3 วัน |
| งาน Kelvin/Cowork | Cloudflare 1 ขั้น | GitHub repo + Pages + OAuth origin | + Supabase Pro + Google OAuth | + Google OAuth client (ไม่ต้องจ่าย) |
| ความเสี่ยง | ต่ำ | ต่ำ | กลาง (ย้ายบัญชี) | กลาง (ย้ายบัญชี + เราดูแล session เอง) |

ข้อดี/ข้อเสียที่ไม่อยู่ในตาราง:
- **ก** เร็วสุดแต่แค่เปลี่ยนป้ายหน้าร้าน ปัญหาเดิมยังอยู่ครบ (MAU ร่วม, นาที CI ร่วม, หน้าขออนุญาตขึ้น rrevx)
- **ข** แยกโค้ดได้ แต่ยังพึ่ง Supabase ของ rrevx ทุกครั้งที่ล็อกอิน (ถ้า rrevx ล่ม/เต็ม เกมล่มด้วย) และต้องย้ายอีกรอบตอนเปิดเอเชีย
- **ค** เหมือน bisedd ที่สุด แต่เสียเงินทุกเดือนเพื่อใช้ Supabase แค่ "ปุ่มล็อกอิน" (ข้อมูลเกมอยู่ D1 ทั้งหมด ไม่ได้ใช้ฐานข้อมูล Supabase)
- **ง** ตัดตัวกลางออก: Google Sign-In ส่ง ID token → Worker ตรวจลายเซ็นกับกุญแจของ Google (แบบเดียวกับที่ตรวจ token Supabase อยู่แล้ว) → ออก session ของเกมเอง · ล็อกอินในแอปแชท (LINE/Messenger) ยังทำไม่ได้เหมือนเดิม (ปัจจุบันก็พาไป Chrome อยู่แล้ว) · เพิ่ม Apple/อีเมลทีหลังได้ถ้าต้องการ

## 3) ข้อเสนอ: ทางเลือก ง (แยกเต็ม + ล็อกอิน Google ตรง) ทำตอนนี้ที่ผู้เล่นยังน้อย

### ที่ยังใช้ร่วมกับ rrevx (แบบที่ bisedd ใช้ Stripe ร่วม)
- บัญชี Cloudflare เดียวกัน (Worker / D1 `rrevx-dino` / DO เดิม ไม่ต้องย้ายข้อมูล แค่เพิ่มโดเมน)
- แผนที่ maps.rrevx.com และข้อมูลสถานที่ `rrevx-places` (อ่านอย่างเดียว เดือนละครั้ง)
- บัญชี Stripe ของร้านเกม: ยังไม่ได้ตั้ง (#dino-stripe) → ตัดสินตอนเปิดร้าน (ดูข้อ 5)

### ขั้นตอน
| ขั้น | งาน | ใครทำ |
|---|---|---|
| S1 | สร้าง repo ส่วนตัว `wanchalerml/dinotrak` · ย้าย `site/dino` → `web/`, `workers/dino-api` → `worker/`, `docs/dino` + handover → `docs/` พร้อมประวัติ git (subtree) · คัดลอกไฟล์กลาง 5 ไฟล์ · CLAUDE.md ของเกม · CI ใหม่ (เทสต์เต็มเฉพาะตอนแก้เซิร์ฟเวอร์ / ก่อน deploy) | แชท (สร้าง repo ต้องให้ Kelvin อนุญาต) |
| S2 | OAuth Client ใหม่ "DinoTrak" ใน Google Cloud (origin `https://dinotrak.app`, `https://www.dinotrak.app`) + หน้าขออนุญาตชื่อ DinoTrak | Cowork `#dino-oauth` (Kelvin ล็อกอิน) |
| S3 | เซิร์ฟเวอร์: `POST /v1/auth/google` (ตรวจ ID token: ลายเซ็น Google, aud = client ใหม่, nonce, อีเมลยืนยันแล้ว) → session ของเกม (ลงชื่อด้วยกุญแจลับ อายุ 30 วัน ต่ออายุเอง) · ช่วงเปลี่ยนผ่าน 4 สัปดาห์รับ token Supabase เดิมด้วย | แชท + เทสต์ |
| S4 | จับคู่บัญชี: อ่าน `auth.identities` (provider google) ของ Supabase rrevx เฉพาะคนที่มีในเกม → ตาราง D1 `accounts(google_sub → player_id)` · รหัสผู้เล่นเดิมไม่เปลี่ยน = สมุด/กระเป๋า/อำพัน/เพื่อนอยู่ครบ ไม่ต้องย้าย DO | แชท |
| S5 | Cloudflare Pages โปรเจกต์ใหม่ "dinotrak" ผูก repo ใหม่ → โดเมน dinotrak.app · เซิร์ฟเวอร์เพิ่มโดเมน api.dinotrak.app (dino-api.rrevx.com ยังใช้ได้ช่วงเปลี่ยนผ่าน) · ลบ Redirect Rule ของ .app · dinotrak.com → dinotrak.app | Cowork `#dino-pages` + แชท |
| S6 | rrevx.com/dino/* → 301 ไป dinotrak.app (เก็บ `?ref=`) · ผู้เล่นล็อกอินใหม่ 1 ครั้ง (ค่าภาษา/3D ในเครื่องหาย — เกมถามใหม่) | แชท |
| S7 | นโยบายความเป็นส่วนตัว: เปลี่ยนโดเมน + "ไม่ใช้ Supabase แล้ว" → เลขฉบับยินยอมใหม่ · ส่งทนายพร้อมฉบับที่ค้าง (dino-07) | แชท + ทนาย |
| S8 | ลบ `site/dino`, `workers/dino-api`, dino workflows ออกจาก repo rrevx (หลังเปลี่ยนผ่าน 4 สัปดาห์) · อัปเดต tracker (`repo: dinotrak`) · สารบัญ CLAUDE.md ของ rrevx ชี้ไป repo ใหม่ | แชท |
| S9 | (ต่อ) แอป Android `com.dinotrak.app` (TWA, assetlinks บน dinotrak.app) | แชท + Kelvin (Play Console) |

ลำดับ: S1 → S2 (ทำคู่กันได้) → S3/S4 (ทดสอบในเครื่อง) → S5 → S6 · ช่วงย้ายจริง (S5–S6) เกมไม่ต้องปิด

### ทดสอบก่อนเปิดใช้
- เทสต์เดิมทั้งชุดในเครื่อง + เทสต์ใหม่: ID token ปลอม/หมดอายุ/aud ผิด = 401 · ผู้เล่นเดิมล็อกอินด้วย Google = รหัสผู้เล่นเดิม ของครบ · คนใหม่ = รหัสใหม่ · token Supabase เดิมยังใช้ได้ช่วงเปลี่ยนผ่าน
- บนเครื่องจริง: Kelvin ล็อกอินที่ dinotrak.app แล้วเห็นสมุด/เลเวลเดิม (`#dino-move-check`)

## 4) เรื่อง GitHub Actions (นาทีหมด 25 ต.ค.)
- แยก repo แบบส่วนตัวไม่ช่วยเรื่องนาที (นับรวมทั้งบัญชี) · ช่วยที่ **CI ของเกมเบาลง**: เทสต์เต็ม (~12 นาที) เฉพาะตอนแก้เซิร์ฟเวอร์และก่อน deploy · หน้าเว็บทดสอบในแชทก่อน push
- ถ้าอยากให้ CI ฟรีไม่จำกัด: ทำ repo เกมเป็นสาธารณะ — ข้อเสีย: คนเห็นโค้ด/กติกาเกม (เซิร์ฟเวอร์ตัดสินผลอยู่แล้ว โกงยากขึ้นไม่มาก) และต้องไม่มีเอกสารภายใน/handover ใน repo นั้น · **ไม่แนะนำตอนนี้**

## 5) ต้องให้ Kelvin ตัดสิน
1. เลือกทางเลือก (ก / ข / ค / **ง แนะนำ**)
2. อนุญาตให้แชทสร้าง repo ส่วนตัว `wanchalerml/dinotrak` (S1)
3. ทำ Cowork `#dino-oauth` (Google OAuth Client ใหม่) และ `#dino-pages` (Cloudflare Pages + โดเมน) — แชทเขียนคำสั่งให้ตอนเริ่ม
4. (ทีหลัง ตอนเปิดร้าน) Stripe ของเกมใช้บัญชีไหน: บัญชี RRevX (HashBX) แบบ bisedd หรือบัญชีใหม่ของ DinoTrak
5. repo ส่วนตัว (แนะนำ) หรือสาธารณะ
