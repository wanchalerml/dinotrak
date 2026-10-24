-- DinoTrak P5 (DT-50…53): the shop (gems bought on the web through Stripe, spent on clearly named items — no gacha,
-- no random boxes) and the numbers page (active days, sessions, page errors, Cloudflare usage). Spec: docs/SPEC.md
-- Sales stay CLOSED (config shop_open = 0) until Kelvin approves the prices and the Stripe key is set
-- (docs/HANDOVER.md #dino-stripe). Packs/prices mirror AaiixZ (ตลาดนัดอิ๊กซี, Kelvin approved 17 ต.ค. 2569).

insert into config (key, value) values
  ('shop_open', '0'),                     -- 1 = gem packs can be bought (web only; never inside a Play app)
  ('minor_daily_cap_satang', '300000'),   -- under 20 (with a guardian's OK): at most ฿3,000 a Bangkok day, like AaiixZ
  ('bonus_gems', '10')                    -- gems for the daily missions' bonus (DT-42) — free players can buy items too
on conflict (key) do nothing;

-- Gem packs (money → gems). Price includes VAT, in satang. Changing a price = a new migration (and Kelvin's OK).
create table shop_packs (
  id text primary key,
  sort integer not null,
  gems integer not null check (gems > 0),
  price_satang integer not null check (price_satang >= 2000),
  name_th text not null,
  on_sale integer not null default 1
);
insert into shop_packs (id, sort, gems, price_satang, name_th) values
  ('gems_60',  1,  60,  3500, 'เพชร 60 เม็ด'),
  ('gems_330', 2, 330, 17900, 'เพชร 330 เม็ด'),
  ('gems_700', 3, 700, 35900, 'เพชร 700 เม็ด');

-- Items for gems: exactly what you get, written on the button. `grants` = JSON: items (food_plant, food_meat, brush,
-- hammer) and permanent upgrades (incubators: one more egg warming at a time · egg_slots: carry more eggs).
create table shop_items (
  id text primary key,
  sort integer not null,
  gems integer not null check (gems > 0),
  name_th text not null,
  note_th text not null,
  grants text not null,
  on_sale integer not null default 1
);
insert into shop_items (id, sort, gems, name_th, note_th, grants) values
  ('incubator',  1, 150, 'ตู้ฟักเพิ่ม 1 ใบ', 'ถาวร · อุ่นไข่พร้อมกันได้อีก 1 ใบ (มีได้สูงสุด 3 ใบ)', '{"incubators":1}'),
  ('egg_slots',  2, 100, 'ช่องเก็บไข่ +6',   'ถาวร · ถือไข่ได้เพิ่มอีก 6 ใบ (เพิ่มได้ 2 ครั้ง)', '{"egg_slots":6}'),
  ('food_pack',  3,  40, 'ชุดอาหาร',         'อาหารพืช 5 + อาหารเนื้อ 5', '{"food_plant":5,"food_meat":5}'),
  ('dig_pack',   4,  40, 'ชุดนักขุด',        'แปรง 3 + ค้อน 3', '{"brush":3,"hammer":3}');

-- One row per Stripe Checkout session. Kept after "delete game data" (DT-44): payment records are accounting records
-- (privacy notice says so) — they hold the game's tracker id only, no name, card or e-mail.
create table purchases (
  id text primary key,                   -- Stripe Checkout session id (cs_…)
  player_id text not null,
  pack_id text not null,
  gems integer not null,
  amount_satang integer not null,
  currency text not null default 'thb',
  status text not null check (status in ('open', 'paid', 'expired', 'refunded')),
  age_band text,
  guardian integer not null default 0,   -- under 20: the tracker ticked "my parent/guardian allows this purchase"
  payment_intent text,
  created_at text not null,
  paid_at text,
  refunded_at text
);
create index purchases_player on purchases (player_id, created_at);
create index purchases_pi on purchases (payment_intent);
create index purchases_paid on purchases (status, paid_at);

-- The numbers page (DT-52). Bangkok days (YYYY-MM-DD).
create table active_days (                -- a tracker opened the game that day (first /v1/me of the day)
  player_id text not null,
  day text not null,
  primary key (player_id, day)
);
create index active_days_day on active_days (day);
create table sessions (                   -- one page load (random id made by the page), for crash-free sessions
  sid text primary key,
  day text not null,
  player_id text,
  app text,                               -- web | pwa | the Play package the page runs in
  at text not null
);
create index sessions_day on sessions (day);
create table client_errors (              -- uncaught errors from the page (message + file:line only, no positions)
  id integer primary key autoincrement,
  day text not null,
  at text not null,
  sid text,
  app text,
  msg text not null,
  src text
);
create index client_errors_day on client_errors (day);
create table usage_daily (                -- Cloudflare usage of the game (Worker rrevx-dino-api, its Durable Objects, D1 rrevx-dino)
  day text primary key,                   -- UTC day (Cloudflare analytics)
  worker_req integer,
  do_req integer,
  do_gbs real,
  d1_read integer,
  d1_write integer,
  at text not null,
  note text
);
