-- Kelvin 24 ต.ค. 2569 (หน้างานค้าง dino-18): "อนุมัติ เปิดขายได้เลย ราคาใช้ได้ และเปลี่ยนเพชรเป็นอำพัน เพื่อล้อกับใน Roblox"
-- The in-game currency is shown as อำพัน (amber — fossil resin, the same name as the Roblox game). Code and columns keep the word "gems".
-- Sales open to everyone (was 'admin'): checkout still needs STRIPE_SECRET_KEY on the Worker (#dino-stripe) — without it the shop says not open yet.
update shop_packs set name_th = 'อำพัน 60 ก้อน' where id = 'gems_60';
update shop_packs set name_th = 'อำพัน 330 ก้อน' where id = 'gems_330';
update shop_packs set name_th = 'อำพัน 700 ก้อน' where id = 'gems_700';
update config set value = '1' where key = 'shop_open';
