-- P8 (DT-80…86): systems taken from AaiixZ (Kelvin 24 ต.ค. 2569 "ดูระบบ aaiixz แล้วดึง feature ต่าง ๆ มาใช้")
-- levels (a copy of the Player object's level for the numbers page + invite rewards), tutorial step, where the tracker came from,
-- invite links (reward when the invitee reaches level 3), feedback from the game page.
alter table players add column level integer not null default 1;
alter table players add column tut integer not null default 0;          -- 0..4 steps done · 5 = finished (gift given) · 9 = skipped
alter table players add column src text;                                 -- JSON {source, medium, campaign} of the first visit
create table referrals (
  invitee text primary key,             -- one inviter per tracker, ever
  inviter text not null,
  at text not null,
  rewarded_at text                      -- set when the invitee reached level 3 (both rewarded; the inviter at most 30 times)
);
create index referrals_inviter on referrals (inviter);
create table feedback (
  id integer primary key autoincrement,
  player_id text not null,
  at text not null,
  kind text not null check (kind in ('bug', 'idea', 'other')),
  text text not null,
  ctx text,                             -- JSON: screen, language, OS/browser, chat app or Play app, page version, GPS/map state, tutorial step, level (no position)
  status text not null default 'new' check (status in ('new', 'seen', 'done')),
  note text
);
create index feedback_player on feedback (player_id, at);
create index feedback_status on feedback (status, at);
