-- Open beta in Thailand and Laos — Kelvin 24 ต.ค. 2569 "ทำต่อเลย เปิดให้ไดโนเสาร์ปรากฏทั่วไทยและลาว".
-- Anyone whose network is in TH or LA plays without an invite code (closed-beta testers keep access wherever they are).
-- Map tiles, places (traces) and safe zones already cover both countries (Ride + dino-zones.yml: Geofabrik thailand + laos).
-- Amber is sold only in Thailand for now (shop_countries): selling digital goods to Laos needs its tax rules checked
-- first (QUESTIONS Q20). Admins can buy anywhere (tests of the shop).
update config set value = 'open' where key = 'beta_mode';
update config set value = 'TH,LA' where key = 'beta_countries';
insert or ignore into config (key, value) values ('shop_countries', 'TH');
