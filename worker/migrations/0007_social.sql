-- DinoTrak P6 (DT-60…66): friends + gifts, egg trades, research teams + stations, giant rifts (raids), era events.
-- Spec: docs/SPEC.md. Names are made from fixed word lists (no free text — a family game, 10+), shown only to
-- friends and raid partners. Under 10: no friends, trades or gifts.

-- Kelvin 24 ต.ค. (Q14): "ราคานี้ใช้ได้" — the AaiixZ-priced packs are approved. Sales open to the admin account first
-- (shop_open = 'admin': a test purchase with the Stripe keys of #dino-stripe), then to everyone ('1') by a later migration.
update config set value = 'admin' where key = 'shop_open';
insert into shop_items (id, sort, gems, name_th, note_th, grants) values
  ('raid_pass', 5, 30, 'บัตรรอยแยกใหญ่', 'เข้ารอยแยกใหญ่ได้อีก 1 ครั้ง (ทุกวันได้ฟรี 1 ครั้ง)', '{"raid_pass":1}');

alter table players add column team text check (team in ('field', 'lab', 'museum'));
alter table players add column team_at text;
alter table players add column friend_code text;
create unique index players_friend_code on players (friend_code);

-- a friendship = two rows (a → b and b → a) once accepted; a request = one row a → b with status 'pending'
create table friends (
  a text not null,
  b text not null,
  status text not null check (status in ('pending', 'accepted')),
  at text not null,
  primary key (a, b)
);
create index friends_b on friends (b, status);

-- one gift per friend per Bangkok day; the receiver opens it (fixed contents: plant food 1 + meat food 1)
create table gifts (
  from_id text not null,
  to_id text not null,
  day text not null,
  sent_at text not null,
  opened_at text,
  primary key (from_id, to_id, day)
);
create index gifts_to on gifts (to_id, opened_at);

-- egg trades between two friends standing near each other; the Trade Durable Object holds the offers and does the swap
create table trades (
  id text primary key,
  a text not null,
  b text not null,
  status text not null check (status in ('open', 'done', 'cancelled', 'failed')),
  created_at text not null,
  done_at text
);
create index trades_a on trades (a, status);
create index trades_b on trades (b, status);

-- research stations (some ancient traces): a check-in = a research point for the tracker's team; the team with the
-- most points in the last 24 hours holds the station
create table station_points (
  station text not null,
  team text not null,
  player_id text not null,
  at text not null
);
create index station_points_station on station_points (station, at);
