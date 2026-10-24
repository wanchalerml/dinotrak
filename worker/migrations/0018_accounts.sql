-- Split from rrevx (Kelvin 25 ต.ค. 2569, docs/SPLIT-PLAN.md option ง): Google Sign-In directly, no Supabase.
-- accounts: one Google account (its "sub") → one player id, forever (the player id is what every other table uses)
create table accounts (
  provider text not null,                 -- 'google'
  sub text not null,                      -- the provider's stable account id
  player_id text not null,
  created_at text not null,
  primary key (provider, sub)
);
create index accounts_player on accounts (player_id);
-- during the move: a login through the old rrevx Supabase page remembers HMAC(Google email) → its player id, so the same person
-- signing in with Google on dinotrak.app keeps their log, bag, amber and friends (no email is stored, only the keyed hash)
create table account_links (
  email_mac text primary key,
  player_id text not null,
  at text not null
);
