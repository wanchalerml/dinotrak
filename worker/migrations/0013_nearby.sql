-- P9 (DT-98/99): seeing other trackers' characters on the map — Kelvin 24 ต.ค. 2569 "มองเห็นตัวละครที่เป็นเพื่อนกันด้วย"
-- + "มองเห็นตัวละครคนที่ไม่ได้เป็นเพื่อนกันด้วยในรัศมี 1 km". Both are off until the tracker turns them on, and only those
-- who show themselves see others. share_friends: friends see my character where I am (10+, under 20 with a parent's OK).
-- share_near: trackers within 1 km who are not friends see my character about 100–200 m off, with no name (20+ only).
alter table players add column share_friends integer not null default 0;
alter table players add column share_near integer not null default 0;

-- the LAST position only (no history, like the Player object), written at most every 30 s while a share is on and
-- deleted when both are off or the game data is deleted; rows older than a day are cleared by the nearby route
create table live_pos (
  player_id text primary key,
  lat real not null,
  lng real not null,
  at text not null
);
create index live_pos_lat on live_pos (lat, lng);
