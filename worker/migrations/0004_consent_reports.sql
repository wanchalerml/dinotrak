-- DinoTrak P4 (DT-41…44): consent + age band, danger reports, cells closed by reports. Spec: docs/SPEC.md
-- Consent (PDPA): location is personal data — no position is accepted before the tracker agrees (POST /v1/me/consent).
-- age_band (u10 | 10_19 | 20p, the same bands as AaiixZ) · guardian = a parent/guardian agreed for a minor (under 20).
alter table players add column consent_at text;
alter table players add column consent_ver text;
alter table players add column guardian integer not null default 0;

-- Danger reports (DT-43): any tracker can report a spot; the reporter stops seeing rifts/traces there at once,
-- everyone stops seeing them once REPORT_CLOSE different trackers reported the same H3 r10 cell. The team reviews.
create table reports (
  id integer primary key autoincrement,
  player_id text not null,
  cell text not null,              -- H3 resolution 10
  lat real not null,
  lng real not null,
  kind text not null check (kind in ('road', 'private', 'unsafe', 'water', 'other')),
  note text,
  at text not null,
  status text not null default 'open' check (status in ('open', 'closed', 'dismissed'))
);
create index reports_cell on reports (cell);
create index reports_player on reports (player_id, at);

-- Cells closed for everyone by reports or by the team (on top of the OpenStreetMap zones, DT-26).
create table closed_cells (
  cell text primary key,           -- H3 resolution 10
  r6 text not null,                -- its resolution-6 parent (the zones are read per r6)
  reason text not null,
  source text not null check (source in ('reports', 'team')),
  at text not null
);
create index closed_cells_r6 on closed_cells (r6);
