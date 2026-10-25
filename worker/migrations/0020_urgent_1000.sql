-- แผนด่วน 1,000 ผู้เล่นใน 3 วัน (Kelvin สั่งเลขา 25 ต.ค. 2569 22:58 · repo rrevx docs/handover-dino.md). Spec: docs/SPEC.md DT-120…124
-- 1) Pioneer medal: the first 1,000 trackers who agree to the terms get "แทร็กเกอร์ผู้บุกเบิก #n" — not sold, no effect on play.
alter table players add column pioneer integer;
create unique index players_pioneer on players (pioneer) where pioneer is not null;
update players set pioneer = (select count(*) from players p2 where p2.consent_at is not null and (p2.created_at < players.created_at or (p2.created_at = players.created_at and p2.id <= players.id)))
  where consent_at is not null;
insert or replace into config (key, value) values ('pioneer_cap', '1000');
-- 2) Visitors (the numbers page, admins only): who opened the page before signing in and how far they got, by source.
-- No IP, no cookie, no account: a visitor is a keyed hash of (IP + browser) with a salt made for that Bangkok day and
-- deleted the day after (config visit_salt_<day>), so the same person cannot be followed from one day to the next.
create table visits (
  day text not null,          -- Bangkok day
  vh text not null,           -- hash(IP + user agent + that day's salt), 16 hex
  hour integer not null,      -- Bangkok hour of the first open that day
  source text not null,       -- utm_source / ref / from the referrer or the chat app (line, facebook, tiktok…) / direct
  campaign text,
  refdom text,                -- referrer domain only
  landing text,               -- path of the first page
  device text,                -- mobile | desktop
  os text,                    -- android | ios | other
  app text,                   -- in-app browser: line | facebook | instagram | tiktok | other | null
  steps integer not null default 1, -- 1 opened · 2 pressed start (Google / demo) · 4 signed in · 8 agreed · 16 tutorial done
  opens integer not null default 1,
  primary key (day, vh)
);
create index visits_day on visits (day, hour);
