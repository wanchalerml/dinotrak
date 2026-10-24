-- P10 (DT-104): real weather changes which dinosaurs come out — from AaiixZ (proposal dino-31, Kelvin "ทำต่อเลย" 24 ต.ค. 2569).
-- One row per ~50 km square (0.5° grid) per hour, from MET Norway (api.met.no, CC BY 4.0), written the first time a
-- tracker there needs it and never changed afterwards — so everyone in that square sees the same rifts all hour, and a
-- rift that opened in the rain stays the same dinosaur when the sun comes out. Old rows go after 3 days.
create table weather (
  grid text not null,      -- "<lat>,<lng>" rounded to 0.5°
  hour integer not null,   -- unix hour
  kind text not null check (kind in ('rain', 'sun', 'cloud')),
  temp real,               -- °C
  primary key (grid, hour)
);
