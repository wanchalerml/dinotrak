-- P7 (DT-67/68, Kelvin 24 ต.ค. 2569): the tracker's 3D character and a buddy dinosaur that walks beside it on the map.
-- avatar = JSON of fixed choices only (body, skin, hair, clothes colours, gear, neon) + buddy = a species from this tracker's own log.
-- Appearance chosen from lists — not a photo, not personal data. Deleted with the players row ("ลบข้อมูลเกม").
alter table players add column avatar text;
