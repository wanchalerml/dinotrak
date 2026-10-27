-- P13 Arena (docs/AR-PVP-PLAN.md ข้อ 2 · #dino-next ข้อ 4 · Kelvin 27 ต.ค.) — DT-160…165
-- ปิดไว้ (arena_mode = off) จนกว่าแก้นโยบายความเป็นส่วนตัว + เลขฉบับยินยอม และ Kelvin ลองบน 2 เครื่อง (#dino-arena-test)
-- off = ไม่มีใครเล่นได้ · testers = แอดมิน + arena_testers (รหัสผู้เล่นคั่นด้วยจุลภาค) · on = ทุกคน (ต่ำกว่า 10 ปี = เพื่อนเท่านั้น)
create table arena_matches (
  id text primary key,
  a text not null,                     -- who challenged / queued first
  b text not null,
  kind text not null check (kind in ('friend', 'station')),
  station text,
  status text not null check (status in ('invited', 'pick', 'fight', 'done', 'declined')),
  winner text,
  why text,
  created_at text not null,
  ended_at text
);
create index arena_matches_a on arena_matches (a, status);
create index arena_matches_b on arena_matches (b, status);
create table arena_queue (
  station text not null,
  player text not null,
  at integer not null,                 -- ms; a wait lasts ARENA.queueMs
  primary key (station, player)
);
insert or ignore into config (key, value) values ('arena_mode', 'off'), ('arena_testers', '');
