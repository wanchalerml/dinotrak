-- P10 (DT-103): a medal for each species by how many a tracker has logged (calm, dig, hatch, giant rift) — from AaiixZ
-- (Kelvin "ดูระบบ aaiixz แล้วดึง feature มาใช้", proposal dino-31; "ทำต่อเลย" 24 ต.ค. 2569). 🥉 10 · 🥈 50 · 🥇 200.
-- The count is the captures table; this table only remembers which medals were claimed (each reward once).
create table medals (
  player_id text not null,
  species_id text not null,
  tier integer not null check (tier between 1 and 3),
  at text not null,
  primary key (player_id, species_id, tier)
);
