-- P10 (DT-105/106): explorer clubs + a weekly league — from AaiixZ (proposal dino-31; Kelvin "ทำต่อเลย" 24 ต.ค. 2569).
-- A family game: club names come from word lists (no free text), no chat, members see only in-game names and this
-- week's numbers (never a position) · under 10: no clubs, not in the league. Weeks are Bangkok weeks starting Monday.

-- this week's numbers per tracker, written by the Player object (at most once a minute)
create table weekly (
  week integer not null,
  player_id text not null,
  xp integer not null default 0,
  walk_m integer not null default 0,
  band integer not null default 1,   -- league band from the level (1 egg … 5 volcano)
  primary key (week, player_id)
);
create index weekly_band on weekly (week, band, xp);

create table clubs (
  id text primary key,
  code text not null unique,         -- 6 letters, to join
  name text not null,                -- from word lists
  created_by text not null,
  created_at text not null
);
create table club_members (
  player_id text primary key,        -- one club at a time
  club_id text not null,
  joined_at text not null
);
create index club_members_club on club_members (club_id);

-- rewards taken: the club's weekly walk goal (per member) and last week's league place
create table week_claims (
  week integer not null,
  player_id text not null,
  kind text not null check (kind in ('club', 'league')),
  primary key (week, player_id, kind)
);
