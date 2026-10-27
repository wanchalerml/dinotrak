-- #dino-inapp-login (Kelvin 27 ต.ค. 18:23) — DT-166: sign in with a one-time email code (Facebook/IG/TikTok/LINE in-app browsers
-- cannot use Google). The email address itself is never stored: only a keyed hash (the same one account_links uses).
-- Off until Kelvin adds the Resend key (no key = /v1/auth/methods says email: false and the page never offers it).
create table email_codes (
  email_mac text primary key,
  code_mac text not null,             -- keyed hash of the 6-digit code
  exp integer not null,               -- ms
  tries integer not null default 0,   -- wrong codes for this one (5 = ask for a new code)
  sent_at integer not null,           -- ms (one code a minute)
  day text not null,                  -- Bangkok day of sent_today
  sent_today integer not null default 1
);
create table email_sends (
  k text not null,                    -- keyed hash of the IP address + hour (no IP stored)
  hour text not null,
  n integer not null default 0,
  primary key (k, hour)
);
insert or ignore into config (key, value) values ('email_login', 'on');
-- DT-166: a visit that came out of an in-app browser (the "open in Chrome/Safari" link carries iab=<app>) — for the /stats funnel
alter table visits add column from_app text;
