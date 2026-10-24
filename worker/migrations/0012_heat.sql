-- P9 (DT-97): where trackers play — Kelvin 24 ต.ค. 2569 "หน้าแอดมินเก็บสถิติผู้เล่นว่ามาจากไหนบ้างแสดงเป็น heatmap ในแผนที่"
-- One count per tracker per H3 res-7 area (~5 km²) per Bangkok day: no tracker id here, only numbers. Which areas a
-- tracker was already counted in today stays in their Player object and is replaced the next day (like the last fix).
create table heat (
  day text not null,                 -- Bangkok day
  cell text not null,                -- H3 resolution 7
  n integer not null default 0,      -- trackers who played there that day
  n_new integer not null default 0,  -- of them, trackers who joined that day
  primary key (day, cell)
);
