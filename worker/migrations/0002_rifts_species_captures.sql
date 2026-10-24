-- DinoTrak P2a (DT-20…DT-25): rifts open, species, calming. Spec: docs/SPEC.md
-- config: the secret rift seed is made by the Worker on first use (random, never in the repo) — see src/rifts.ts
create table config (
  key text primary key,
  value text not null
);

-- The species list (shared later with the Roblox side-game via a Luau export). DRAFT data: reviewed = 0 until a
-- palaeontologist checks every row (P4). length_m is null where the bones known are too few for a size estimate.
create table species (
  id text primary key,                 -- slug, stable forever (captures point at it)
  sort integer not null,               -- order in the tracker's log (Dino-dex)
  name_th text not null,
  name_sci text not null,
  rarity text not null check (rarity in ('common', 'uncommon', 'rare')),
  diet text not null check (diet in ('plant', 'meat', 'fish', 'omni')),
  length_m real,
  period text not null,                -- in Thai, as shown in the game
  mya integer,                         -- million years ago (rounded)
  formation text,                      -- rock formation (also picks the Roblox scene's species, R0)
  found_in text,
  bpm integer not null,                -- heart rhythm of the calming mini-game: big = slow, small = fast
  wobble real not null default 0,      -- 0…0.5: how irregular the rhythm is (fierce/rare = more)
  note_th text,
  reviewed integer not null default 0
);

-- One row per calmed rift per tracker (each tracker calms their own encounter of a shared rift).
create table captures (
  id integer primary key autoincrement,
  player_id text not null,
  species_id text not null,
  rift_id text not null,               -- <h3 cell r10>.<15-minute window>
  caught_at text not null,
  score real not null,
  unique (player_id, rift_id)
);
create index captures_player on captures (player_id, species_id);

insert into species (id, sort, name_th, name_sci, rarity, diet, length_m, period, mya, formation, found_in, bpm, wobble, note_th) values
  ('psittacosaurus',   1, 'พซิตตะโคซอรัส สัตยารักษ์กิ', 'Psittacosaurus sattayaraki',  'common',   'plant', 1.5,  'ครีเทเชียสตอนต้น', 115, 'หมวดหินโคกกรวด', 'ชัยภูมิ',            110, 0.10, 'ไดโนเสาร์ปากนกแก้วตัวเล็ก ญาติยุคแรกของกลุ่มไดโนเสาร์มีเขา'),
  ('kinnareemimus',    2, 'กินรีมิมัส ขอนแก่นเอนซิส',   'Kinnareemimus khonkaenensis', 'common',   'omni',  null, 'ครีเทเชียสตอนต้น', 130, 'หมวดหินเสาขัว',  'ภูเวียง ขอนแก่น',    120, 0.15, 'ไดโนเสาร์รูปร่างคล้ายนกกระจอกเทศ วิ่งเร็ว ชื่อมาจากกินรีในวรรณคดีไทย'),
  ('minimocursor',     3, 'มินิโมเคอร์เซอร์ ภูน้อยเอนซิส', 'Minimocursor phunoiensis',  'common',   'plant', null, 'จูแรสซิกตอนปลาย',  150, 'หมวดหินภูกระดึง', 'ภูน้อย กาฬสินธุ์',   130, 0.10, 'ไดโนเสาร์กินพืชตัวเล็ก วิ่งเร็ว พบที่แหล่งขุดค้นภูน้อย'),
  ('phuwiangosaurus',  4, 'ภูเวียงโกซอรัส สิรินธรเน',   'Phuwiangosaurus sirindhornae','uncommon', 'plant', 15,   'ครีเทเชียสตอนต้น', 130, 'หมวดหินเสาขัว',  'ภูเวียง ขอนแก่น',     36, 0.05, 'ไดโนเสาร์กินพืชคอยาว ตั้งชื่อเป็นเกียรติแด่สมเด็จพระกนิษฐาธิราชเจ้า กรมสมเด็จพระเทพรัตนราชสุดาฯ สยามบรมราชกุมารี'),
  ('siamosaurus',      5, 'สยามโมซอรัส สุธีธรนี',       'Siamosaurus suteethorni',     'uncommon', 'fish',  null, 'ครีเทเชียสตอนต้น', 130, 'หมวดหินเสาขัว',  'ภูเวียง ขอนแก่น',     60, 0.20, 'ไดโนเสาร์กลุ่มสไปโนซอร์ กินปลา รู้จักจากฟันเป็นหลัก'),
  ('ratchasimasaurus', 6, 'ราชสีมาซอรัส สุรนารีเอ',     'Ratchasimasaurus suranareae', 'uncommon', 'plant', null, 'ครีเทเชียสตอนต้น', 115, 'หมวดหินโคกกรวด', 'นครราชสีมา',          55, 0.10, 'ไดโนเสาร์กินพืชกลุ่มอิกัวโนดอนต์ ตั้งชื่อเป็นเกียรติแก่ท้าวสุรนารี'),
  ('sirindhorna',      7, 'สิรินธรนา โคราชเอนซิส',      'Sirindhorna khoratensis',     'uncommon', 'plant', null, 'ครีเทเชียสตอนต้น', 115, 'หมวดหินโคกกรวด', 'นครราชสีมา',          50, 0.10, 'ไดโนเสาร์กินพืชที่ใกล้เคียงกลุ่มปากเป็ดยุคแรก'),
  ('siamotyrannus',    8, 'สยามโมไทรันนัส อีสานเอนซิส',  'Siamotyrannus isanensis',     'rare',     'meat',  6.5,  'ครีเทเชียสตอนต้น', 130, 'หมวดหินเสาขัว',  'ภูเวียง ขอนแก่น',     70, 0.35, 'ไดโนเสาร์กินเนื้อขนาดกลาง พบกระดูกสะโพกและกระดูกสันหลัง'),
  ('phuwiangvenator',  9, 'ภูเวียงเวเนเตอร์ แย้มนิยมิ',   'Phuwiangvenator yaemniyomi',  'rare',     'meat',  6,    'ครีเทเชียสตอนต้น', 130, 'หมวดหินเสาขัว',  'ภูเวียง ขอนแก่น',     75, 0.40, 'นักล่าวิ่งเร็วกลุ่มเมกะแรปเตอร์ ตั้งชื่อเป็นเกียรติแก่ผู้พบกระดูกไดโนเสาร์ชิ้นแรกของไทย'),
  ('siamraptor',      10, 'สยามแรปเตอร์ สุวัจน์ติ',       'Siamraptor suwati',           'rare',     'meat',  8,    'ครีเทเชียสตอนต้น', 115, 'หมวดหินโคกกรวด', 'นครราชสีมา',          65, 0.40, 'ไดโนเสาร์กินเนื้อขนาดใหญ่กลุ่มคาร์คาโรดอนโตซอร์');
