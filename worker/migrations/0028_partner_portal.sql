-- #dino-partner-portal (Kelvin 27 ต.ค. 2569 06:00 · สเปก KOOL ใน repo rrevx docs/handover-dino.md) — DT-146…149
-- ร้านพาร์ตเนอร์ดูยอดคนเข้าร้านตัวเอง: แอดมินสร้างรหัสเชิญ (ใช้ครั้งเดียว 7 วัน เก็บแค่ hash) → เจ้าของร้านล็อกอิน Google ใส่รหัส → ผูกกับร้าน (≤ 3 บัญชี)
create table partner_invites (
  code_hash text primary key,          -- sha-256 of the 8-character code (the code itself is shown once, never stored)
  partner_id integer not null,
  created_at text not null,
  expires_at integer not null,         -- ms
  used_at text,
  used_by text
);
create table partner_users (
  partner_id integer not null,
  player_id text not null,
  added_at text not null,
  primary key (partner_id, player_id)
);
create index partner_users_player on partner_users (player_id);
-- different trackers per shop per Bangkok hour (the hour of their first counted visit that day) — numbers only, no tracker id
create table partner_hours (
  partner_id integer not null,
  day text not null,
  hour integer not null,
  n integer not null default 0,
  primary key (partner_id, day, hour)
);
