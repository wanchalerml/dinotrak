-- #dino-android-login (เลขา 26 ต.ค.): ผลการเข้าสู่ระบบด้วย Google นับตามวัน × ระบบ × แอป × ผล · ตัวเลขล้วน ไม่มีผู้เล่น/อีเมล/IP
create table auth_events (
  day text not null,          -- วันตามเวลาไทย
  os text not null,           -- android | ios | other
  app text not null,          -- browser | line | facebook | instagram | tiktok | other (webview)
  via text not null,          -- button (ปุ่ม Google) | redirect (หน้า Google แล้วกลับมา)
  result text not null,       -- ok | bad_credential | bad_nonce | bad_json | error
  n integer not null default 0,
  primary key (day, os, app, via, result)
);
