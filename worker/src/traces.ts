// Ancient traces (DT-30): the places a tracker scans for items — temples, parks, museums, monuments from the rrevx places
// database (Overture), exported monthly by zones/load_traces.py into D1 `trace_<time>` (config.traces_table), plus the
// real fossil sites (zones/fossil_sites.json, special = 1) where a wide rift is always open (DT-34).
import { cellToParent, gridDisk, latLngToCell } from 'h3-js';
import type { Env } from './env';
import { closed, zonesFor } from './zones';

export interface Trace { id: string; name: string; kind: string; lat: number; lng: number; c9: string; star: number; special: number; formation: string | null;
  /** P14: an AaiixZ partner shop (partners.ts) placed like a fossil site */
  partner?: { id: number; tier: 'dig' | 'rift' | 'center'; rare_from: number | null; rare_to: number | null; raid_hours: number[] } }

let table: { at: number; name: string | null } | null = null;
async function tableName(env: Env): Promise<string | null> {
  if (table && Date.now() - table.at < 10 * 60_000) return table.name;
  const row = await env.DB.prepare("select value from config where key = 'traces_table'").first<{ value: string }>().catch(() => null);
  const name = row && /^trace_[a-z0-9_]+$/.test(row.value) ? row.value : null;
  table = { at: Date.now(), name };
  return name;
}

const R = 6371008.8;
const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const d2r = Math.PI / 180, dLat = (b.lat - a.lat) * d2r, dLng = (b.lng - a.lng) * d2r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * d2r) * Math.cos(b.lat * d2r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** Traces within ~1 km (H3 r9 ring 3), nearest first, none in a closed cell (a temple on a highway stays off the map). */
export async function tracesNear(env: Env, lat: number, lng: number, limit = 30): Promise<(Trace & { dist_m: number })[]> {
  const name = await tableName(env);
  if (!name) return [];
  const cells = gridDisk(latLngToCell(lat, lng, 9), 3);
  const { results } = await env.DB.prepare(`select * from ${name} where c9 in (${cells.map(() => '?').join(',')})`).bind(...cells).all<Trace>();
  const zones = await zonesFor(env, results.map((t) => cellToParent(latLngToCell(t.lat, t.lng, 10), 6)));
  return results.filter((t) => t.special || !closed(zones, latLngToCell(t.lat, t.lng, 10)))
    .map((t) => ({ ...t, dist_m: Math.round(metres({ lat, lng }, t)) }))
    .sort((a, b) => a.dist_m - b.dist_m).slice(0, limit);
}

export async function traceById(env: Env, id: string): Promise<Trace | null> {
  const name = await tableName(env);
  if (!name || typeof id !== 'string' || id.length > 64) return null;
  return env.DB.prepare(`select * from ${name} where id = ?`).bind(id).first<Trace>();
}

let sites: { at: number; list: Trace[] } | null = null;
/** The real fossil sites (a handful): cached, used for the wide rifts (DT-34). */
export async function sitesAll(env: Env): Promise<Trace[]> {
  if (sites && Date.now() - sites.at < 10 * 60_000) return sites.list;
  const name = await tableName(env);
  const list = name ? (await env.DB.prepare(`select * from ${name} where special = 1`).all<Trace>()).results : [];
  sites = { at: Date.now(), list };
  return list;
}
