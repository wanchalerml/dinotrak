"""Build web/learn/how-to-play/ — the how-to-play guide with real screenshots of the game (Kelvin 26 ต.ค. 2569 "คู่มือวิธีเล่น มีรูปจริงประกอบ").
The pictures are the game's own screens from the end-to-end test run (worker/test/run.mjs saves them to /tmp/dino_ui):
python3 worker/scripts/guide.py [/tmp/dino_ui] → crops/resizes to WebP in web/learn/how-to-play/img/ and writes index.html."""
import html, json, os, sys
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/dino_ui'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'learn', 'how-to-play')
IMG = os.path.join(ROOT, 'img'); os.makedirs(IMG, exist_ok=True)

# (shot file, crop box in CSS px of the 384×830 phone screen or None, alt text)
def shot(name, box=None, alt=''):
    p = os.path.join(SRC, name)
    out = os.path.splitext(name)[0] + '.webp'
    if not os.path.exists(p):  # no fresh screenshot: keep the picture already in img/ (text-only rebuild)
        q = os.path.join(IMG, out)
        if not os.path.exists(q): print('missing', name); return ''
        w, h = Image.open(q).size
        return f'<figure><img src="img/{out}" width="{w}" height="{h}" alt="{html.escape(alt)}" loading="lazy"><figcaption>{html.escape(alt)}</figcaption></figure>'
    im = Image.open(p).convert('RGB')
    if box:
        k = im.width / 384; im = im.crop(tuple(round(v * k) for v in box))
    if im.width > 720: im = im.resize((720, round(im.height * 720 / im.width)), Image.LANCZOS)
    out = os.path.splitext(name)[0] + '.webp'; im.save(os.path.join(IMG, out), 'WEBP', quality=82, method=6)
    return f'<figure><img src="img/{out}" width="{im.width}" height="{im.height}" alt="{html.escape(alt)}" loading="lazy"><figcaption>{html.escape(alt)}</figcaption></figure>'

# Kelvin 29 ต.ค. "ทำคู่มือการเล่นพร้อมตัวอย่าง": a short animated WebP from posed frames of the real catch screen (test DT-174 guide: ex-<game>-0…4.png)
DUR = [700, 550, 450, 450, 1500]
def anim(prefix, alt=''):
    frames = [os.path.join(SRC, f'{prefix}-{i}.png') for i in range(len(DUR))]
    out = prefix + '.webp'
    if not all(os.path.exists(f) for f in frames):
        q = os.path.join(IMG, out)
        if not os.path.exists(q): print('missing', prefix); return ''
        w, h = Image.open(q).size
    else:
        ims = [Image.open(f).convert('RGB') for f in frames]
        W, H = ims[0].size; ims = [im.crop((0, 0, W, H)) if im.size != (W, H) else im for im in ims]
        if W > 720: ims = [im.resize((720, round(H * 720 / W)), Image.LANCZOS) for im in ims]
        ims[0].save(os.path.join(IMG, out), 'WEBP', save_all=True, append_images=ims[1:], duration=DUR, loop=0, quality=80, method=6)
        w, h = ims[0].size
    return f'<figure><img src="img/{out}" width="{w}" height="{h}" alt="{html.escape(alt)}" loading="lazy"><figcaption>{html.escape(alt)}</figcaption></figure>'

def row(*figs): return '<div class="shots">' + ''.join(f for f in figs if f) + '</div>'

STEPS = [
  ('เริ่มเล่นใน 1 นาที', 'start', [
    'เปิด <b>dinotrak.com</b> ใน Chrome (Android) หรือ Safari (iPhone) — ถ้าเปิดจาก LINE / Facebook / TikTok เกมจะพาไปเบราว์เซอร์ให้เอง เพราะแอปแชทไม่ให้ล็อกอิน Google',
    'กด <b>เข้าสู่ระบบด้วย Google</b> → เลือกช่วงอายุ (อายุต่ำกว่า 20 ปีต้องให้ผู้ปกครองติ๊กยินยอม) → กดยินยอม',
    'เปิด GPS ตามที่เครื่องถาม — ไดโนเสาร์ตัวแรกจะโผล่ข้าง ๆ คุณทันที (การสอน 4 ขั้น จบได้ใน 1 นาที)',
    'ยังไม่อยากล็อกอิน? กด <b>▶ ลองจับไดโนเสาร์ก่อน</b> เล่นตัวอย่าง 15 วินาทีได้เลย'],
   [('p0-logged-out.png', None, 'หน้าแรก: เข้าสู่ระบบด้วย Google หรือลองเล่นก่อน'), ('p4-consent.png', None, 'เลือกช่วงอายุและยินยอมก่อนเริ่ม')]),
  ('แผนที่: ไดโนเสาร์อยู่รอบตัวคุณ', 'map', [
    'ไดโนเสาร์โผล่จาก <b>รอยแยกเวลา</b> (วงแสงบนพื้น) ตามสถานที่จริงรอบตัว เปลี่ยนทุก 15 นาที — ริมน้ำเจอตัวริมน้ำ สวนเจอตัวกินพืช',
    'ด้านล่างคือรายการ: ไดโนเสาร์ใกล้คุณ ร่องรอยโบราณ และศูนย์ติดตาม · แตะแผนที่ = ซ่อนรายการ ดูแผนที่เต็มจอ',
    'ปุ่มแถวบน: 👥 เพื่อน · 🔶 ร้าน · 🎒 กระเป๋า · 🦕 สวนสัตว์ · 📷 AR · 🧍 มุมมองตัวละคร · ◎ ตามตำแหน่งฉัน'],
   [('p2-rifts.png', (0, 0, 384, 480), 'ไดโนเสาร์ ร่องรอย และศูนย์ติดตามบนแผนที่'), ('p2-rift-card.png', None, 'แตะตัวไหนก็ได้ ดูชื่อ ความหายาก ระยะ และเวลาที่เหลือ')]),
  ('จับไดโนเสาร์ (ด่านหลัก)', 'calm', [
    'เดินเข้าไปให้ใกล้ <b>ไม่เกิน 40 เมตร</b> แล้วกด <b>จับสัตว์</b>',
    'แตะ <b>หัวใจ</b> ตอนที่วงแหวนหดลงมาพอดี ตามจังหวะหัวใจของมัน — PERFECT / GREAT / MISS ขึ้นให้เห็นทุกครั้ง แถบความดุร้ายลดลงเรื่อย ๆ',
    'ตัวหายากมีหลายด่าน (สบตา → คลื่นคำราม → พายุอารมณ์ …) · จับได้ = เข้าสวนสัตว์ + XP · พลาดลองใหม่ได้ 3 ครั้งต่อรอยแยก',
    'ด่านที่ 2 เป็นต้นไป <b>สุ่มเกม</b>ทุกด่าน (4 แบบ) — ดูตัวอย่างแต่ละเกมในหัวข้อ <a href="#games">เกมตอนจับสัตว์ 4 แบบ</a> ถัดไป',
    'อาหารจากกระเป๋า (พืช/เนื้อ) ที่ตรงกับมัน ทำให้จังหวะง่ายขึ้น'],
   [('p7-calm-rampage.png', None, 'กำลังดุร้าย: แตะหัวใจตามจังหวะ'), ('p7-calm-tame.png', None, 'จับได้แล้ว: มันกลายเป็นเพื่อนคุณ')]),
  ('เกมตอนจับสัตว์ 4 แบบ (สุ่มทุกด่าน)', 'games', [
    'ด่านแรกเป็น <b>💓 แตะหัวใจ</b> เสมอ · ตั้งแต่ด่านที่ 2 <b>สุ่มเกม</b>ทุกด่าน ไม่ซ้ำกับด่านก่อนหน้า · ป้ายสีใต้แถบความดุร้ายบอกว่าด่านนี้เป็นเกมอะไร และตอนพักหายใจจะบอกเกมของด่านถัดไป',
    '<b>💓 แตะหัวใจ</b> — วงแหวนค่อย ๆ หดเข้าหาหัวใจ แตะหัวใจตอนวงแหวนหดลงมาพอดี',
    '<b>🎯 แตะเป้า</b> — เป้ารูปอุ้งเท้า 🐾 โผล่ตรงไหนก็ได้ แตะ<b>ที่ตัวเป้า</b>ตอนวงแหวนหดลงบนเป้าพอดี (แตะหัวใจไม่นับ)',
    '<b>✊ กดค้างแล้วปล่อย</b> — กดหัวใจค้างไว้ก่อน (ขอบหัวใจเรืองแสง) แล้ว<b>ปล่อยนิ้ว</b>ตอนวงแหวนหดลงพอดี — จังหวะที่นับคือตอนปล่อย ไม่ใช่ตอนกด',
    '<b>👆 ปัดตามลูกศร</b> — ลูกศร ⬆ ➡ ⬇ ⬅ ขึ้นบนหัวใจ วางนิ้วบนหัวใจแล้วปัดไปทางลูกศรตอนวงแหวนหดลงพอดี · ปัดผิดทาง = ขึ้นว่า "ผิดทาง" ไม่ได้จังหวะนั้น',
    'ทุกเกมคิดคะแนนแบบเดียวกัน: ยิ่งตรงจังหวะ ความดุร้ายยิ่งลด (PERFECT / GREAT / MISS) · เล่นบนคอมพิวเตอร์: Space = แตะ / กดค้าง · ปุ่มลูกศร = ปัด'],
   [('ex-heart*', None, '💓 แตะหัวใจ: แตะตอนวงแหวนพอดี'), ('ex-target*', None, '🎯 แตะเป้า: แตะที่เป้าตอนวงแหวนพอดี'), ('ex-hold*', None, '✊ กดค้าง แล้วปล่อยตอนวงแหวนพอดี'), ('ex-swipe*', None, '👆 ปัดไปทางลูกศรตอนวงแหวนพอดี')]),
  ('ขุดฟอสซิล', 'dig', [
    'บางรอยแยกเป็นแหล่งฟอสซิล ⛏️ — แตะหรือลากนิ้วขุดดินทีละชั้น ช่องที่ดูแปลก ๆ (แข็ง ๆ) มีกระดูกอยู่',
    'ขุดกระดูกให้ครบทุกชิ้นก่อนหมดเวลา · กระดูกโผล่แล้วอย่าขุดซ้ำ ไม่งั้นร้าว · ครบ = ปลุกชีพสำเร็จ เข้าสวนสัตว์',
    'แปรงในกระเป๋า = ร้าวได้เพิ่ม 1 ครั้ง · ค้อน = ดินชั้นบนหายไปก่อนเริ่ม'],
   [('p2b-dig.png', None, 'ขุดดินหาร่องรอยโบราณ'), ('p2b-dug.png', None, 'ขุดครบ ปลุกชีพสำเร็จ')]),
  ('รอยเท้าตัวหายาก', 'tracks', [
    'ตัวหายากไม่โผล่ให้เห็นง่าย ๆ — เห็นแค่ <b>รอยเท้า 👣</b> 4 รอย เดินตามรอยไปเรื่อย ๆ',
    'ยืนที่รอยสุดท้าย มันจะเผยตัวห่างออกไปราว 60 เมตร แล้วจับได้ตามปกติ'],
   [('p2b-tracks.png', None, 'รอยเท้าตัวหายาก'), ('p2b-revealed.png', None, 'เดินตามจนเจอตัว')]),
  ('ร่องรอยโบราณ กระเป๋า และไข่', 'traces', [
    'ร่องรอยโบราณ ✨ คือสถานที่จริง (วัด พิพิธภัณฑ์ อนุสาวรีย์ สวน) — ยืนใกล้แล้วกด <b>สแกน</b> ได้ไอเทม บางครั้งได้ <b>ไข่</b>',
    'ไข่ต้องใส่ตู้ฟักแล้ว <b>เดินจริง</b> (นั่งรถเร็วเกิน 15 กม./ชม. ไม่นับ) ครบระยะ = ฟักออกมาเข้าสวนสัตว์',
    'กระเป๋า 🎒 เก็บอาหาร แปรง ค้อน และไข่ทั้งหมด (ไอเทมแต่ละอย่างใช้ทำอะไร ดูข้อถัดไป)'],
   [('p3-traces.png', None, 'ร่องรอยโบราณใกล้คุณ'), ('p3-bag.png', None, 'กระเป๋า: ไอเทมและตู้ฟักไข่')]),
  ('ไอเทม: อาหาร แปรง ค้อน', 'items', [
    'ไอเทมทั้ง 4 อย่างใช้ตอนเข้าไปที่รอยแยก — ในการ์ดรอยแยกมีปุ่ม <b>ใช้ไอเทม</b> ให้เลือกก่อนกดเริ่ม (เลือกได้ 1 ชิ้น ใช้แล้วหายไป 1 ชิ้น)',
    '🌿 <b>อาหารพืช</b> (ใช้ตอนจับไดโนเสาร์) — ถ้าตัวนั้นกินพืชหรือกินทั้งพืชและสัตว์ ช่วงที่นับว่าแตะตรงจังหวะหัวใจกว้างขึ้น จับง่ายขึ้น · ป้อนผิดอาหาร มันจะไม่สนใจ',
    '🍖 <b>อาหารเนื้อ</b> (ใช้ตอนจับไดโนเสาร์) — เหมือนกัน แต่ใช้กับตัวกินเนื้อ กินปลา หรือกินทั้งพืชและสัตว์',
    '🖌️ <b>แปรง</b> (ใช้ตอนขุดฟอสซิล) — เคาะพลาดโดนกระดูกจนร้าวได้อีก 1 ครั้งก่อนแพ้',
    '🔨 <b>ค้อน</b> (ใช้ตอนขุดฟอสซิล) — หินชั้นบนหายไปตั้งแต่เริ่ม เคาะแค่ชั้นเดียวก็เจอกระดูก ขุดเร็วขึ้น',
    'ได้ไอเทมจาก: เช็กอินรายวัน · ของขวัญจบการสอน · เหรียญสายพันธุ์ · ชมรม · สแกนร่องรอยโบราณ'],
   [('p3-bag.png', None, 'กระเป๋า: จำนวนไอเทม + คำอธิบายสั้น ๆ ใต้แต่ละอย่าง')]),
  ('ภารกิจรายวัน เช็กอิน และเลเวล', 'daily', [
    'ทุกวันมีภารกิจ 3 อย่าง (เดิน + อีก 2) ทำครบรับไอเทม · เช็กอินต่อเนื่อง 7 วันมีของขวัญ',
    'ทุกอย่างได้ XP — เลเวลอัปมีลำแสงพุ่งขึ้นฟ้าจากตัวคุณ + ของรางวัล'],
   [('p4-missions.png', None, 'ภารกิจวันนี้'), ('level-beam.png', (0, 0, 384, 400), 'เลเวลอัป: ลำแสงขึ้นฟ้า')]),
  ('ศูนย์ติดตาม ทีม และรอยแยกยักษ์', 'teams', [
    'เลือกทีมวิจัย 1 ครั้ง: 🧭 ภาคสนาม · 🧪 ห้องแล็บ · 🏛 พิพิธภัณฑ์ — ไปประจำการที่ศูนย์ติดตาม (สถานที่จริง) เก็บแต้มให้ทีม ทีมที่มาบ่อยสุดใน 24 ชม. ได้ถือศูนย์',
    'บางครั้งศูนย์เปิด <b>รอยแยกยักษ์ 🌀</b> — ชวนกัน 2–10 คนที่ศูนย์ แตะหัวใจพร้อมกันคนละเครื่อง แถบความสงบรวมกัน สำเร็จได้ทุกคน + อำพัน'],
   [('p6-stations.png', None, 'ศูนย์ติดตามใกล้คุณ'), ('p6-raid-lobby.png', None, 'ห้องรอรอยแยกยักษ์'), ('p6-raid-result.png', None, 'สงบรอยแยกยักษ์ร่วมกัน')]),
  ('เพื่อน ชวนเพื่อน และตัวละคร', 'friends', [
    'เพิ่มเพื่อนด้วยรหัส 8 ตัว · ส่งของขวัญวันละครั้ง · แลกไข่กันได้เมื่ออยู่ที่เดียวกัน',
    'ส่งลิงก์ชวนเพื่อน: เพื่อนเข้าเกมแล้วเป็นเพื่อนกันทันที ถึงเลเวล 3 ได้รางวัลทั้งคู่',
    'แต่งตัวละครของคุณ และเลือกไดโนเสาร์ที่จับได้แล้วมาเป็น <b>คู่หู</b> เดินข้าง ๆ บนแผนที่'],
   [('p6-friends.png', None, 'เพื่อนและรหัสเพื่อน'), ('p7-avatar.png', None, 'แต่งตัวละคร')]),
  ('คู่หู: เดินข้าง ขี่ และความผูกพัน', 'buddy', [
    '🦕 สวนสัตว์ → แตะตัวที่จับได้ → <b>🐾 ให้เดินข้างฉันบนแผนที่</b> แล้วเลือก <b>🚶 เดินข้างฉัน</b> หรือ <b>🏇 ขี่ไดโนเสาร์</b> (ตัวละครนั่งบนหลัง เดินไปด้วยกัน)',
    'แตะตัวเพื่อ<b>ลูบหัว</b> และกด <b>🎾 เล่นด้วย</b> วันละครั้งต่อตัว — ความผูกพันเพิ่มขึ้น เลเวล 1–5',
    'เลเวลยิ่งสูง <b>ออร่า</b>รอบตัวยิ่งใหญ่: ชมพู → มิ้นต์ + เสาแสง → ทอง → รุ้ง · เพื่อนและคนแถวนี้ที่เห็นคุณบนแผนที่ก็เห็นคู่หูและออร่าด้วย (โชว์อย่างเดียว ไม่มีผลต่อการจับ)'],
   [('p17-bond.png', None, 'ความผูกพัน: ลูบหัว + เล่นด้วย วันละครั้ง')]),
  ('AR: ไดโนเสาร์ในโลกจริง ถ่ายรูป วิดีโอ', 'ar', [
    'กด 📷 — เปิดกล้อง เห็นไดโนเสาร์ ร่องรอย และศูนย์รอบตัวตามทิศจริง พร้อมชื่อและระยะ · หันไปหาตัวไหน มันจะคำราม',
    'Android: กด <b>🦖 วางบนพื้นจริง</b> ส่องพื้นจนเห็นวงกลม แตะ = ไดโนเสาร์ยืนบนพื้นตรงนั้น เดินวนรอบได้ (ขนาดจริง หรือย่อพอดีห้อง)',
    '📸 ถ่ายรูป ⏺ วิดีโอ 15 วิ 🤳 เซลฟีกับตัวละคร · เลือกกรอบ/สัดส่วน (9:16, 4:5, 1:1, 16:9) แล้วบันทึกหรือแชร์ได้ · ภาพกล้องอยู่ในเครื่องเท่านั้น'],
   [('p12-ar.png', None, 'AR: ของรอบตัวตามทิศจริง'), ('p12-ar-selfie.png', None, 'เซลฟีกับตัวละครและคู่หู')]),
  ('สวนสัตว์และเหรียญ', 'log', [
    'ทุกตัวที่จับ ขุด หรือฟักได้ อยู่ใน 🦕 สวนสัตว์ — 35 สายพันธุ์ (ไทย 15 ชนิด) ดูโมเดล 3 มิติได้',
    'เก็บสายพันธุ์เดียวกันครบ 10 / 50 / 200 ตัว รับเหรียญ 🥉🥈🥇'],
   [('p2-dex.png', None, 'สวนสัตว์'), ('p10-medal.png', None, 'เหรียญสายพันธุ์')]),
]
SAFE = ['เล่นแล้ว <b>ระวังรถ อย่าเดินลงถนน</b> · อย่าเข้าที่ส่วนบุคคลหรือที่อันตราย',
        'นั่งรถเร็วเกิน 25 กม./ชม. เกมจะหยุดให้เล่น (คุณเป็นผู้โดยสารใช่ไหม?)',
        'เจอจุดอันตราย/เข้าไม่ได้ กด "⚠ รายงานว่าจุดนี้อันตราย" — ครบ 3 คน จุดนั้นปิดสำหรับทุกคน',
        'เด็กอายุต่ำกว่า 10 ปีไม่เห็นตัวละครคนแปลกหน้า คูปองร้าน และการซื้อ · ตำแหน่งเก็บแค่ล่าสุดจุดเดียว']

def page():
    body, toc = [], []
    for i, (title, sid, items, shots) in enumerate(STEPS, 1):
        toc.append(f'<li><a href="#{sid}">{i}. {html.escape(title)}</a></li>')
        figs = [anim(f[:-1], a) if f.endswith('*') else shot(f, b, a) for f, b, a in shots]
        body.append(f'<section id="{sid}"><h2>{i}. {html.escape(title)}</h2><ol class="steps">' + ''.join(f'<li>{t}</li>' for t in items) + '</ol>' + row(*figs) + '</section>')
    body.append('<section id="safe"><h2>เล่นอย่างปลอดภัย</h2><ul class="steps">' + ''.join(f'<li>{t}</li>' for t in SAFE) + '</ul></section>')
    ld = {"@context": "https://schema.org", "@type": "HowTo", "name": "วิธีเล่น AaiixZ : DinoTrak", "inLanguage": "th",
          "step": [{"@type": "HowToStep", "name": t, "url": f"https://dinotrak.com/learn/how-to-play/#{sid}"} for t, sid, _, _ in STEPS]}
    return f'''<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>วิธีเล่น DinoTrak — คู่มือพร้อมภาพจากเกม | AaiixZ</title>
<meta name="description" content="คู่มือวิธีเล่น AaiixZ : DinoTrak เกมเดินตามรอยไดโนเสาร์บนแผนที่จริง ตั้งแต่เข้าสู่ระบบ จับไดโนเสาร์ ขุดฟอสซิล ฟักไข่ ทีมและรอยแยกยักษ์ จนถึง AR ถ่ายรูป พร้อมภาพหน้าจอจริงจากเกม">
<link rel="canonical" href="https://dinotrak.com/learn/how-to-play/">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="theme-color" content="#0b1026">
<meta property="og:type" content="article"><meta property="og:site_name" content="AaiixZ : DinoTrak"><meta property="og:locale" content="th_TH">
<meta property="og:title" content="วิธีเล่น DinoTrak — คู่มือพร้อมภาพจากเกม"><meta property="og:url" content="https://dinotrak.com/learn/how-to-play/">
<meta property="og:image" content="https://dinotrak.com/learn/how-to-play/img/p7-calm-rampage.webp">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/learn/learn.css">
<link rel="stylesheet" href="guide.css">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
<header class="top"><a class="brand" href="/learn/"><img src="/icons/icon-192.png" width="32" height="32" alt=""> <b>DinoTrak</b> <span>วิธีเล่น</span></a>
<a class="play" href="/">เล่นเกม</a></header>
<main>
<nav class="crumbs" aria-label="breadcrumb"><a href="/">DinoTrak</a> › <a href="/learn/">ความรู้ไดโนเสาร์</a> › <span>วิธีเล่น</span></nav>
<h1>วิธีเล่น AaiixZ : DinoTrak</h1>
<p class="answer"><b>สั้น ๆ</b>เดินไปตามแผนที่จริง หาไดโนเสาร์ที่หลุดมาจากรอยแยกเวลา แตะหัวใจตามจังหวะให้มันจับ ขุดฟอสซิล ฟักไข่ด้วยการเดิน แล้วเก็บให้ครบสวนสัตว์ — ภาพทุกภาพในหน้านี้คือหน้าจอจริงของเกม</p>
<nav class="toc" aria-label="สารบัญ"><ol>{''.join(toc)}<li><a href="#safe">เล่นอย่างปลอดภัย</a></li></ol></nav>
{''.join(body)}
<aside class="cta"><b>พร้อมออกไปตามรอยแล้ว?</b><p>เล่นฟรีบนมือถือ ไม่ต้องติดตั้ง (อยู่ระหว่างทดสอบ)</p><a class="btn" href="/">เริ่มเล่นที่ dinotrak.com</a></aside>
</main>
<footer><p>ภาพจากเกมเวอร์ชันทดสอบ หน้าตาอาจเปลี่ยนเล็กน้อย · <a href="/privacy.html">ความเป็นส่วนตัว</a> · <a href="/terms.html">ข้อตกลง</a></p>
<p><a href="https://aaiixz.com/">AaiixZ ค่ายเกมไทย</a> · <a href="/learn/">ความรู้ไดโนเสาร์</a></p></footer>
</body>
</html>
'''

open(os.path.join(ROOT, 'index.html'), 'w').write(page())
open(os.path.join(ROOT, 'guide.css'), 'w').write('''.toc { background: var(--card); border-radius: 12px; padding: 10px 14px; margin: 0 0 18px; font-size: 15px; }
.toc ol { margin: 0; padding-left: 20px; columns: 2; column-gap: 24px; }
@media (max-width: 520px) { .toc ol { columns: 1; } }
section { scroll-margin-top: 64px; }
ol.steps, ul.steps { padding-left: 22px; }
ol.steps li, ul.steps li { margin: 0 0 8px; }
.shots { display: flex; gap: 12px; overflow-x: auto; padding: 4px 2px 10px; scroll-snap-type: x mandatory; }
.shots figure { flex: 0 0 min(260px, 72vw); margin: 0; scroll-snap-align: start; }
.shots img { width: 100%; height: auto; border-radius: 16px; border: 2px solid var(--line); box-shadow: 0 6px 18px rgba(0,0,0,.35); background: #0e1535; }
.shots figcaption { font-size: 14px; color: var(--muted); margin-top: 6px; line-height: 1.5; }
''')
print('ok', len(os.listdir(IMG)), 'pictures')
