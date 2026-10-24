-- DinoTrak players (DT-03). One row per Supabase user of the rrevx project, made on the first /v1/me.
-- Only the game's own data lives here: no e-mail, no name from Google, no location history (docs/RISKS.md ข้อ 3).
create table players (
  id text primary key,            -- Supabase auth user id (sub of the JWT)
  created_at text not null,
  last_seen_at text not null,
  name text,                      -- the player's in-game name (set later, P4)
  age_band text                   -- u10 | 10_19 | 20p, asked before buying (P4, same bands as AaiixZ)
);
