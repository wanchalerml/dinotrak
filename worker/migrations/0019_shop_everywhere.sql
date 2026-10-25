-- Amber on sale wherever the game is open (Kelvin 25 ต.ค. 2569 in the tracker: Q20 "ร้านค้านอกไทย: เปิดไว้" + Q24 "เปิดขายในลาวด้วย").
-- The countries a tracker can play in are still set by beta_countries (TH, LA now); '*' = the shop follows them.
update config set value = '*' where key = 'shop_countries';
