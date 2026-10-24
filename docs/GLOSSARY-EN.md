# DinoTrak — English translation rules

DinoTrak is a family GPS game (ages 10+) in Thailand: walk on a real map, find dinosaurs at "rifts", calm them with a
heartbeat tapping mini-game, dig fossils, scan ancient traces (temples, museums), hatch eggs by walking. Neon, friendly,
playful tone. Short UI text: buttons 1–3 words, plain words a 10-year-old understands. American spelling.

## Output (when translating a batch of missing keys)
A JSON object { "<Thai key exactly as given>": "<English>" } covering EVERY key in your chunk, written to the output
path you are given. Valid JSON (escape quotes). Do not skip keys, do not change keys.

## Hard rules
- Placeholders `{0}`, `{1}`, … must appear in the English exactly as in the Thai (same set; order may change).
- Keep every emoji, symbol (✓ ✕ · → ← 🔶 etc.), number, code, URL, HTML entity, and Latin text as is.
- Keys are whitespace-normalized; many are fragments of a longer sentence (marked "piece" or "template" in the value =
  source location). Translate a fragment so it still reads when joined: e.g. "อยู่ห่าง {0} ม." → "{0} m away".
- Units: ม. → m · กม. → km · กม./ชม. → km/h · วิ / วินาที → s / seconds · นาที → min · ชม. → h · บาท / ฿ → ฿ (THB).
- Dates are rendered by the browser (not in keys). Thai Buddhist years (2569) in fixed text → Gregorian (2026).
- Species names: use the scientific name (no italics), exactly:
  พซิตตะโคซอรัส สัตยารักษ์กิ = Psittacosaurus sattayaraki · กินรีมิมัส ขอนแก่นเอนซิส = Kinnareemimus khonkaenensis ·
  มินิโมเคอร์เซอร์ ภูน้อยเอนซิส = Minimocursor phunoiensis · ภูเวียงโกซอรัส สิรินธรเน = Phuwiangosaurus sirindhornae ·
  สยามโมซอรัส สุธีธรนี = Siamosaurus suteethorni · ราชสีมาซอรัส สุรนารีเอ = Ratchasimasaurus suranareae ·
  สิรินธรนา โคราชเอนซิส = Sirindhorna khoratensis · สยามโมไทรันนัส อีสานเอนซิส = Siamotyrannus isanensis ·
  ภูเวียงเวเนเตอร์ แย้มนิยมิ = Phuwiangvenator yaemniyomi · สยามแรปเตอร์ สุวัจน์ติ = Siamraptor suwati ·
  สยามโมดอน นิ่มงามิ = Siamodon nimngami · วายุแรปเตอร์ หนองบัวลำภูเอนซิส = Vayuraptor nongbualamphuensis ·
  อีสานโนซอรัส อรรถวิภัชน์ชิ = Isanosaurus attavipachi · นาคาไททัน ชัยภูมิเอนซิส = Nagatitan chaiyaphumensis ·
  อุรคาซอรัส กาฬสินธุ์เอนซิส = Uragasaurus kalasinensis · คอมซอกนาทัส = Compsognathus · โปรโตเซราท็อปส์ = Protoceratops ·
  โอวีแรปเตอร์ = Oviraptor · อิกัวโนดอน = Iguanodon · ไทรเซราท็อปส์ = Triceratops · สเตโกซอรัส = Stegosaurus ·
  เวโลซีแรปเตอร์ = Velociraptor · แองคิโลซอรัส = Ankylosaurus · เทอราโนดอน = Pteranodon · พาราซอโรโลฟัส = Parasaurolophus ·
  อัลโลซอรัส = Allosaurus · ดิพโพลโดคัส = Diplodocus · แพคีเซฟาโลซอรัส = Pachycephalosaurus · ไดโลโฟซอรัส = Dilophosaurus ·
  ไทรันโนซอรัส เร็กซ์ = Tyrannosaurus rex · สไปโนซอรัส = Spinosaurus · แบรคิโอซอรัส = Brachiosaurus · คาร์โนทอรัส = Carnotaurus ·
  ไมโครแรปเตอร์ = Microraptor · อาร์คีออปเทอริกซ์ = Archaeopteryx. Short forms (e.g. ภูเวียงโกซอรัส alone) → genus (Phuwiangosaurus).
- Thai places: romanize the official way (ขอนแก่น Khon Kaen, ภูเวียง Phu Wiang, กาฬสินธุ์ Kalasin, ชัยภูมิ Chaiyaphum,
  หนองบัวลำภู Nong Bua Lam Phu, นครราชสีมา/โคราช Nakhon Ratchasima/Khorat, ภูน้อย Phu Noi, ภูกระดึง Phu Kradueng,
  เสาขัว Sao Khua, โคกกรวด Khok Kruat, น้ำพอง Nam Phong, ลำปาว Lam Pao). Rock units: หมวดหินเสาขัว = Sao Khua Formation.
- Geological periods: ครีเทเชียสตอนต้น = Early Cretaceous, จูแรสซิกตอนปลาย = Late Jurassic, ไทรแอสซิกตอนปลาย = Late Triassic, etc.

## Game glossary (use consistently)
แทร็กเกอร์ Tracker · รอยแยก Rift · รอยแยกใหญ่ Giant Rift · รอยแยกกว้าง Wide Rift · สงบ / สงบสัตว์ Calm / calming ·
เชื่อง Tame · ดุร้าย Fierce · อาละวาด Rampaging · กำลังสงบลง Calming down · สมุดแทร็กเกอร์ Tracker's Log ·
ร่องรอยโบราณ Ancient Trace · สแกน Scan · ขุดฟอสซิล Dig fossils · กระดูก bone · รอยเท้า Footprints / tracks ·
ไข่ egg · ฟัก hatch · ตู้ฟัก / ตู้อุ่นไข่ Incubator · กระเป๋า Bag · อาหารพืช Plant food · อาหารเนื้อ Meat food ·
แปรง Brush · ค้อน Hammer · อำพัน Amber (the in-game currency, 🔶) · ร้านค้า Shop · แพ็ก pack ·
ภารกิจรายวัน Daily missions · โบนัส bonus · เลเวล Level · XP · เช็กอิน Check-in · ติดต่อกัน streak ·
สถานีวิจัย Research Station · ประจำการ Check in (at a station) / Hold the station · ทีมวิจัย Research team ·
ทีม: ภาคสนาม Field · ห้องแล็บ Lab · พิพิธภัณฑ์ Museum · คู่หู Buddy · ตัวละคร Character · แต่งตัว Dress up ·
เพื่อน Friend · รหัสเพื่อน Friend code · ชวนเพื่อน Invite friends · ลิงก์ชวน invite link · ของขวัญ Gift · แลกไข่ Egg trade ·
ยุค / อีเวนต์ยุค Era (monthly event) · จุดอันตราย Danger spot · รายงาน Report · ผู้ปกครอง parent/guardian ·
ยินยอม consent · ช่วงอายุ age range · ทดสอบแบบปิด Closed beta · ผู้ทดสอบ tester · รหัสเชิญ Invite code · คิวรอ Waitlist ·
อยู่ระหว่างทดสอบ In testing (not open yet) · ลบข้อมูลเกม Delete game data · ออกจากระบบ Sign out · เข้าสู่ระบบ Sign in ·
ตำแหน่ง location/position · GPS · แผนที่ map · นำทาง Directions · เดินเท้า on foot · ซูม zoom ·
หน้าตัวเลข / 📊 ตัวเลข Numbers page · แจ้งปัญหา/ไอเดีย Report a problem / idea · สอนเล่น Tutorial ·
เห็นกันบนแผนที่ See each other on the map · คนแถวนี้ trackers nearby.
"Rift" names a place where a dinosaur from the past slips through; keep the tone light, never scary for kids.
