-- DinoTrak P2b (DT-26…29): habitats per species, digging as a second way to bring a dinosaur over. Spec: docs/SPEC.md
-- biomes: comma list of w (waterside) · f (forest / park) · o (open fields) · h (high, near peaks) · g (general / town)
-- DRAFT like the rest of the species data (reviewed = 0) — a palaeontologist checks before P4.
alter table species add column biomes text not null default 'g';
update species set biomes = 'o,g'     where id = 'psittacosaurus';
update species set biomes = 'o,g,w'   where id = 'kinnareemimus';
update species set biomes = 'g,f,h'   where id = 'minimocursor';
update species set biomes = 'f,o'     where id = 'phuwiangosaurus';
update species set biomes = 'w'       where id = 'siamosaurus';
update species set biomes = 'o,f,h,g' where id = 'ratchasimasaurus';
update species set biomes = 'w,o'     where id = 'sirindhorna';
update species set biomes = 'f,g'     where id = 'siamotyrannus';
update species set biomes = 'o,h'     where id = 'phuwiangvenator';
update species set biomes = 'f,h'     where id = 'siamraptor';

-- how the tracker got it: calm (heartbeat) or dig (fossil in a rift)
alter table captures add column how text not null default 'calm';
