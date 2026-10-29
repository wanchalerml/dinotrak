-- ความผูกพัน (Kelvin 29 ต.ค. 2569 "ลูบหัวและเล่นกับไดโนเสาร์ให้ความรักทุกวัน จะเพิ่ม level ความผูกพัน ไดโนเสาร์จะมีออร่ามากขึ้น และผู้เล่นคนอื่นๆก็เห็นด้วย")
-- 1 แถวต่อผู้เล่นต่อสายพันธุ์ในสวนสัตว์ · ลูบหัววันละครั้ง + เล่นด้วยวันละครั้ง (วันตามเวลาไทย) = วันละไม่เกิน 2 แต้ม · ไม่ลดลง
create table if not exists bonds (
  player_id text not null,
  species_id text not null,
  pts integer not null default 0,
  pet_day text,
  play_day text,
  primary key (player_id, species_id)
);
