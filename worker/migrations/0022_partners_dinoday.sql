-- P14 AaiixZ (เลขาส่งงาน 25 ต.ค. 2569 · repo rrevx docs/handover-dino.md "งานจากแผนการตลาด + ค่ายเกม AaiixZ"). Spec: docs/SPEC.md DT-140…145
-- Partner shops: Kelvin's sales team signs a shop, the shop pays outside the game (invoice/tax invoice from hashbx),
-- then an admin turns its package on here. No payment page in the game.
create table partners (
  id integer primary key autoincrement,
  name text not null,                    -- shown on the map pin
  tier text not null check (tier in ('dig', 'rift', 'center')), -- จุดขุด · รอยแยก · ศูนย์ไดโนเสาร์
  lat real not null,
  lng real not null,
  starts_on text not null,               -- Bangkok day the package starts (YYYY-MM-DD)
  ends_on text not null,                 -- last Bangkok day
  active integer not null default 1,     -- 0 = closed by an admin
  rare_from integer,                     -- rare hour(s) set by the shop: Bangkok hour from … (rift + center)
  rare_to integer,                       -- … to (exclusive)
  raid_hours text,                       -- giant-rift hours set by the shop, e.g. "11,15,18" (center)
  coupon text,                           -- the shop's offer: adults only (never shown to a tracker under 20)
  note text,                             -- admin's own note (contact, invoice no.) — never sent to players
  created_at text not null,
  updated_at text not null
);
-- Footfall: trackers counted at most once a day per shop, when the server takes a fresh position near the shop.
-- Only numbers here, no tracker id: which shops a tracker was already counted at today stays in their Player object
-- (like the heatmap, 0012) and is replaced the next day.
create table partner_days (
  partner_id integer not null,
  day text not null,                     -- Bangkok day
  n integer not null default 0,          -- different trackers at the shop that day
  primary key (partner_id, day)
);
-- Dino Day: an admin sets a time, an area (circle) and how much likelier rare species are there (first: Ha Yaek Lat Phrao)
create table dino_days (
  id integer primary key autoincrement,
  name text not null,
  lat real not null,
  lng real not null,
  radius_m integer not null,
  starts_at integer not null,            -- ms
  ends_at integer not null,              -- ms
  rare_mult real not null default 3,     -- rare species weight × this inside the area
  rift_mult real not null default 1,     -- (optional) rifts open this many times as often inside the area
  active integer not null default 1,
  created_at text not null
);
-- package prices per month in satang (Kelvin confirmed 25 ต.ค. 22:43: 990 / 2,990 / 7,900 baht) — an admin can change them
insert or replace into config (key, value) values ('partner_price_dig', '99000'), ('partner_price_rift', '299000'), ('partner_price_center', '790000'),
  ('shop_open_target', '1000');

