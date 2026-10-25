-- แผนด่วน 1,000 ผู้เล่น ข้อ 1 (Kelvin สั่งเลขา 25 ต.ค. 2569): โหมด "เปิด — ทุกคนในไทย" 1,500 ที่นั่ง หลังการสอน 1 นาที + แก้ข้อผิดพลาด + ตรวจการเขียน D1 เสร็จ
-- (เดิมเตรียมไว้เป็น 0021 · ใส่หลังย้ายโดเมน dinotrak.com เสร็จ: Kelvin #dino-domain-com 26 ต.ค. 2569)
-- In open mode the seat cap now counts too (beta.ts): anyone in Thailand gets a seat until 1,500 are taken, then the waitlist.
-- Trackers who already have access keep it wherever they are. An admin can change all three on the numbers page.
update config set value = 'open' where key = 'beta_mode';
update config set value = 'TH' where key = 'beta_countries';
insert or replace into config (key, value) values ('beta_cap', '1500');
