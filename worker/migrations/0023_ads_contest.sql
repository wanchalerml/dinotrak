-- งบโฆษณา DinoTrak 3,000 บาท 26–28 ต.ค. 2569 (Kelvin 26 ต.ค. 00:07 · rrevx docs/handover-dino-post.md หัวข้อ 12) — DT-150…153
-- แข่งชวนเพื่อน: one row per (player, phone) — the phone is a random code the game page keeps in its own storage,
-- stored here only as HMAC (key = config dev_salt). Written only from a day before the contest to a day after it.
create table ref_devices (
  player_id text not null,
  dmac text not null,
  at text not null,
  primary key (player_id, dmac)
);
create index ref_devices_dmac on ref_devices (dmac);
-- the board stays hidden in the game (on = false) until Kelvin approves the rules text; counting runs from start anyway
insert or ignore into config (key, value) values
  ('ref_contest', '{"on":false,"start":"2026-10-26T05:00:00.000Z","end":"2026-10-28T16:59:59.999Z","prizes":[500,300,200],"banned":[]}'),
  ('team_ids', '[]'),
  ('ad_spend', '{}');
