-- P9 (DT-90…93): closed beta nationwide → open beta (Kelvin 24 ต.ค. 2569 "Close beta เปิดทั่วประเทศ open beta เปิดทั่ว asia")
-- closed = only trackers with access may play: everyone who already played (early), an invite code from the numbers page,
-- a tester's friend link (each tester may bring a few), or the waitlist when the admin admits the next ones.
-- open = anyone in the listed countries. Countries come from Cloudflare (the IP's country) and are checked, never stored.
create table beta_access (
  player_id text primary key,
  via text not null check (via in ('early', 'code', 'friend', 'waitlist', 'open', 'admin')),
  code text,                         -- the invite code used (via = code)
  inviter text,                      -- the tester whose friend link it was (via = friend)
  at text not null
);
create index beta_access_inviter on beta_access (inviter);
create table beta_codes (
  code text primary key,             -- DT-XXXX-XXXX (no 0/O/1/I)
  label text,                        -- who it is for (e.g. "กลุ่มครอบครัว", "เพจ FB 1 พ.ย.")
  uses_max integer not null,
  uses integer not null default 0,
  created_at text not null,
  expires_at text
);
create table beta_waitlist (
  player_id text primary key,
  at text not null
);
create index beta_waitlist_at on beta_waitlist (at);
-- everyone who has played so far keeps playing
insert into beta_access (player_id, via, at) select id, 'early', coalesce(created_at, datetime('now')) from players;
insert into config (key, value) values
  ('beta_mode', 'closed'),           -- closed | open
  ('beta_countries', 'TH'),          -- comma list of ISO country codes, or * for anywhere
  ('beta_cap', '1000'),              -- most trackers with access while closed
  ('beta_friend_invites', '5');      -- how many friends one tester may bring in while closed
