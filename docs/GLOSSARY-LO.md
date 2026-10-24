# DinoTrak — Lao translation rules (ພາສາລາວ)

DinoTrak is a family GPS game (ages 10+) now open in Thailand and Laos: walk on a real map, find dinosaurs at "rifts",
calm them with a heartbeat tapping mini-game, dig fossils, scan ancient traces (temples, museums), hatch eggs by walking.
Friendly, playful tone for Lao kids and families. Short UI text. Standard Lao spelling (as used in Vientiane today).

## Output
JSON object { "<Thai key exactly as given>": "<Lao>" } for EVERY key in your chunk, written to the output path given.
Each input value has "en" (the English version already in the game — use it to understand meaning) and "src" (where it is).

## Hard rules
- Lao script only: NO Thai characters (U+0E01–U+0E5B) in any value. Lao is U+0E80–U+0EFF. Checked by script.
- Placeholders {0} {1} … must appear exactly as in the Thai key. Keep emoji, symbols (✓ ✕ · → 🔶 ฿), numbers (Arabic
  digits), codes, URLs, Latin text, HTML tags/entities as they are.
- Many keys are fragments of a longer joined sentence ("piece" / "template") — translate so the joined text still reads.
- Units: ม. → ມ. · กม. → ກມ. · กม./ชม. → ກມ/ຊມ · วิ → ວິ · นาที → ນາທີ · ชม. → ຊມ. · บาท/฿ → ฿ (Thai baht, keep).
- Thai Buddhist years in fixed text → Gregorian (2569 → 2026).
- Species names: the scientific name in Latin letters, exactly as the "en" value gives it.
- Thai place names (ภูเวียง, ขอนแก่น …): write them in Lao script by sound (e.g. ພູວຽງ, ຂອນແກ່ນ); "Thailand" = ປະເທດໄທ, "Laos" = ລາວ / ສປປ ລາວ.

## Game glossary (use consistently)
Tracker ນັກຕິດຕາມ · Rift ຮອຍແຍກ · Giant Rift ຮອຍແຍກໃຫຍ່ · calm ເຮັດໃຫ້ສະຫງົບ / ສະຫງົບ · tame ເຊື່ອງ · fierce ດຸຮ້າຍ ·
rampaging ອາລະວາດ · Tracker's Log ປຶ້ມບັນທຶກນັກຕິດຕາມ · Ancient Trace ຮ່ອງຮອຍບູຮານ · Scan ສະແກນ · dig fossils ຂຸດຟອດຊິວ ·
bone ກະດູກ · footprints ຮອຍຕີນ · egg ໄຂ່ · hatch ຟັກ · incubator ຕູ້ຟັກ · Bag ກະເປົາ · plant food ອາຫານພືດ ·
meat food ອາຫານຊີ້ນ · brush ແປງ · hammer ຄ້ອນ · Amber ອຳພັນ (in-game currency 🔶) · Shop ຮ້ານຄ້າ · pack ແພັກ ·
Daily missions ພາລະກິດປະຈຳວັນ · Level ເລເວວ · XP · check-in ເຊັກອິນ · Research Station ສະຖານີວິໄຈ · team ທີມ ·
teams: Field ພາກສະໜາມ · Lab ຫ້ອງແລັບ · Museum ພິພິທະພັນ · Buddy ຄູ່ຫູ · Character ຕົວລະຄອນ · Friend ໝູ່ ·
Friend code ລະຫັດໝູ່ · invite ຊວນ · Gift ຂອງຂວັນ · Egg trade ແລກໄຂ່ · era ຍຸກ · danger spot ຈຸດອັນຕະລາຍ ·
parent/guardian ຜູ້ປົກຄອງ · consent ຍິນຍອມ · Closed beta ທົດສອບແບບປິດ · waitlist ຄິວລໍຖ້າ · invite code ລະຫັດເຊີນ ·
In testing ຢູ່ໃນຊ່ວງທົດສອບ · Delete game data ລຶບຂໍ້ມູນເກມ · Sign in ເຂົ້າສູ່ລະບົບ · Sign out ອອກຈາກລະບົບ ·
location ຕຳແໜ່ງ · map ແຜນທີ່ · Directions ນຳທາງ · on foot ຍ່າງ.
The word the player types to confirm deleting game data: Thai key "ลบ" → write "DELETE" (the game accepts it).
