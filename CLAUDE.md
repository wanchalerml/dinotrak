# CLAUDE.md — AaiixZ : DinoTrak (dinotrak.com)

เกมเดินแผนที่จริง ตามรอยไดโนเสาร์ที่หลุดมาจากรอยแยกเวลา · เจ้าของงาน: **Kelvin** · แยกออกจาก repo rrevx เมื่อ 25 ต.ค. 2569 (ทางเลือก ง ใน `docs/SPLIT-PLAN.md`)
**ส่งต่องาน / สถานะ / วิธีที่ใช้ได้ทั้งหมด = `docs/HANDOVER.md`** · สเปก = `docs/SPEC.md` · คำถามที่รอ Kelvin = `docs/QUESTIONS.md`

## การสื่อสาร
- **ตอบ Kelvin เป็นภาษาไทยทุกครั้ง สั้น กระชับ** (Kelvin สั่ง 24 ต.ค. "บันทึก แปลไทยทุกครั้ง") · commit message และโค้ดใช้อังกฤษได้
- บอกตรง ๆ ว่าอะไรยังไม่ได้ทดสอบบนมือถือจริง/เงินจริง

## โครง repo
| โฟลเดอร์ | คืออะไร | ขึ้นจริงที่ |
|---|---|---|
| `web/` | หน้าเกม (static ล้วน ไม่ต้อง build) — เกมอยู่ที่รากโดเมน | Cloudflare Pages → https://dinotrak.com (dinotrak.app ส่งต่อมา) |
| `worker/` | เซิร์ฟเวอร์เกม (Cloudflare Worker `rrevx-dino-api` + D1 `rrevx-dino` + Durable Objects) + เทสต์ทั้งหมด | dino-api.rrevx.com (api.dinotrak.com ภายหลัง) · deploy = `.github/workflows/api.yml` (Run workflow, deploy = true) |
| `worker/zones/` | สร้างพื้นที่ห้ามเกิด/ชีวนิเวศจาก OSM + ร่องรอยโบราณจาก D1 `rrevx-places` | `.github/workflows/zones.yml` รายเดือน |
| `docs/` | สเปก แผน คำถาม แนวภาพ สติกเกอร์ สื่อ | — |

ยังใช้ร่วมกับ rrevx (อ่านอย่างเดียว): แผนที่ `maps.rrevx.com`, D1 `rrevx-places`, บัญชี Cloudflare เดียวกัน · **Worker `rrevx-dino-api` deploy จาก repo นี้เท่านั้น** (workflow ของ rrevx เลิกใช้แล้ว)

## ล็อกอิน
- Google Sign-In ตรง (`web/gauth.js`) → `POST /v1/auth/google` → session ของเกม `dt1.…` (60 วัน, กุญแจใน D1 config) · ไม่ใช้ Supabase
- ช่วงเปลี่ยนผ่าน (ถึงประมาณ 25 พ.ย. 2569): เซิร์ฟเวอร์ยังรับ token Supabase rrevx ของหน้าเก่า rrevx.com/dino และจำ (hash) อีเมล Google → ผู้เล่นเดิมล็อกอินที่ dinotrak.com ได้รหัสผู้เล่นเดิม ของครบ (ตาราง `accounts`, `account_links`)
- รหัส OAuth Client (สาธารณะ) อยู่ใน `web/gauth.js` (`CLIENT_ID`) และ `worker/wrangler.toml` (`GOOGLE_CLIENT_IDS`)

## Git / Deploy
- ทำงานบน `main` ได้ตรง · **ก่อน commit ทุกครั้ง: `python3 scripts/bust-cache.py`** (ใส่ `?v=hash` ให้ไฟล์ JS/CSS ที่หน้าโหลด)
- Cloudflare Pages build โควตา 500/เดือน **ใช้ร่วมทั้งบัญชีกับ rrevx** → รวมงานหลายอย่างใน push เดียว · แก้แค่เอกสาร ใส่ `[CF-Pages-Skip]` ใน commit message
- GitHub Actions นาทีใช้ร่วมทั้งบัญชี (หมด 25 ต.ค.) → `api.yml` รันเทสต์เมื่อแก้ `worker/**` เท่านั้น · หน้าเว็บทดสอบในแชทก่อน push
- หลัง deploy: ตรวจ `/v1/health` (version) ด้วย `net.http_get` จาก Supabase rrevx (sandbox เข้า dinotrak.com / rrevx.com ตรงไม่ได้) แล้วอ่าน `net._http_response`
- commit ลงท้าย `Co-Authored-By:` + `Claude-Session:` ของแชทนั้น

## เทสต์ (ในเครื่อง)
- `cd worker && npm ci && npm test` (Worker จริงผ่าน wrangler dev + Supabase/Google/Stripe ปลอม + หน้าเกมใน Chromium) · เฉพาะบางข้อ: `ONLY='DT-67|Split' npm test`
- คำแปล: `node worker/scripts/i18n.mjs missing` (ข้อความไทยใหม่ต้องมีทั้ง `web/lang-en.js` และ `web/lang-lo.js`) · เพิ่มด้วย `python3 worker/scripts/i18n_add.py <json>`
- Chromium + Playwright ติดตั้งในเครื่องแล้ว ห้าม `playwright install`

## ข้อห้าม
- **ห้ามโพสต์ Facebook/IG/TikTok/YouTube** — โพสต์ DinoTrak ทุกช่องทาง = แชท dino-post เท่านั้น (`docs/HANDOVER.md` + repo rrevx `docs/handover-dino-post.md`)
- ห้ามกรอกรหัสผ่าน/บัตร/API key แทน Kelvin · ห้ามเขียน secret ลง repo · งานที่ Kelvin ต้องทำ = เขียนคำสั่ง Cowork (Chrome, หยุดที่ล็อกอิน/จ่ายเงิน/ยืนยัน, ภาพหน้าจอ, รหัสรายงาน `#…`)
- ภาพอ้างอิงที่ไม่ใช่ของเรา ห้ามเข้า `web/` · ได้แรงบันดาลใจจาก Ready Player One ได้ ห้ามลอก
- แอป Play (ภายหลัง `com.dinotrak.app`): ของดิจิทัลที่ซื้อบนเว็บต้องซ่อนในแอป (`data-noapp`)
- เซิร์ฟเวอร์ตัดสินผลทุกอย่าง (การเกิด การจับ ระยะ ไอเทม) ห้ามเชื่อ client · ตำแหน่งเก็บแค่ล่าสุดจุดเดียว

## งานค้างรวมทุกแชท
artifact "งานค้างทุกแชท" https://claude.ai/artifact/38DSNke8yvnGcQETHjHJUA (tool `ArtifactData`, collection `items`, chat `dino`, ใส่ `repo: dinotrak`) · ตอนเริ่มงาน query `chat == dino` อ่าน `note` · ตอนสรุปงานส่งต่อ อัปเดตรายการของแชทตัวเอง + แนบลิงก์ + นับจำนวน · ห้ามแก้รายการของแชทอื่น
