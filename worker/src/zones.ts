// Zones (DT-26/27): where rifts may not open, and each place's habitat — built monthly from OpenStreetMap by
// zones/build_zones.py and loaded into D1 by zones/load_d1.py (.github/workflows/dino-zones.yml).
// One row per H3 resolution-6 cell (~36 km²): b = the biome of each of its 49 resolution-8 children (sorted hex order),
// x = resolution-10 cells closed to rifts, h = hotspot cells (malls, markets — Kelvin Q10). No table loaded yet = nothing
// closed, no hotspots, every biome "general".
import { cellToChildren, cellToParent } from 'h3-js';
import type { Env } from './env';

export type Biome = 'w' | 'f' | 'o' | 'h' | 'g';
export const BIOME_TH: Record<Biome, string> = { w: 'ริมน้ำ', f: 'ป่าทึบ', o: 'ทุ่งโล่ง', h: 'ที่สูง', g: 'ทั่วไป' };
interface Zone { at: number; b: string; x: Set<string>; h: Set<string>; kids?: Map<string, number> }
// P4 (DT-43): cells closed by danger reports or the team — merged into x, re-read every 5 minutes
const TTL_CLOSED = 5 * 60_000;

const MAX = 400;
let table: { at: number; name: string | null } | null = null;
const cache = new Map<string, Zone>();

async function tableName(env: Env): Promise<string | null> {
  if (table && Date.now() - table.at < 10 * 60_000) return table.name;
  const row = await env.DB.prepare("select value from config where key = 'zones_table'").first<{ value: string }>().catch(() => null);
  const name = row && /^zone_[a-z0-9_]+$/.test(row.value) ? row.value : null;
  table = { at: Date.now(), name };
  return name;
}

/** Zones of the given resolution-6 cells (from the cache or one D1 query for the rest). */
export async function zonesFor(env: Env, r6s: Iterable<string>): Promise<Map<string, Zone>> {
  const now = Date.now(), out = new Map<string, Zone>(), want: string[] = [];
  for (const r of new Set(r6s)) { const z = cache.get(r); if (z && now - z.at < TTL_CLOSED) out.set(r, z); else want.push(r); }
  if (want.length) {
    const name = await tableName(env);
    const rows = new Map<string, { b: string; x: string; h: string }>();
    if (name) {
      try {
        const { results } = await env.DB.prepare(`select r6, b, x, h from ${name} where r6 in (${want.map(() => '?').join(',')})`).bind(...want).all<{ r6: string; b: string; x: string; h: string }>();
        for (const r of results) rows.set(r.r6, r);
      } catch (e) { console.error('zones', e); }
    }
    const shut = new Map<string, string[]>();
    try {
      const { results } = await env.DB.prepare(`select cell, r6 from closed_cells where r6 in (${want.map(() => '?').join(',')})`).bind(...want).all<{ cell: string; r6: string }>();
      for (const c of results) shut.set(c.r6, [...(shut.get(c.r6) ?? []), c.cell]);
    } catch (e) { console.error('closed_cells', e); }
    for (const r of want) {
      const row = rows.get(r), z: Zone = { at: now, b: row?.b ?? '', x: new Set([...(row?.x ? row.x.split(',') : []), ...(shut.get(r) ?? [])]), h: new Set(row?.h ? row.h.split(',') : []) };
      if (cache.size >= MAX) cache.delete(cache.keys().next().value!);
      cache.set(r, z); out.set(r, z);
    }
  }
  return out;
}

/** forget a cached r6 (a report just closed one of its cells) — other isolates catch up within TTL_CLOSED */
export const forget = (r6: string) => { cache.delete(r6); };
export const closed = (zones: Map<string, Zone>, cell10: string) => !!zones.get(cellToParent(cell10, 6))?.x.has(cell10);
export const hot = (zones: Map<string, Zone>, cell10: string) => !!zones.get(cellToParent(cell10, 6))?.h.has(cell10);

export function biomeOf(zones: Map<string, Zone>, cell10: string): Biome {
  const r6 = cellToParent(cell10, 6), z = zones.get(r6);
  if (!z || !z.b) return 'g';
  z.kids ??= new Map(cellToChildren(r6, 8).sort().map((c, i) => [c, i]));
  const ch = z.b[z.kids.get(cellToParent(cell10, 8)) ?? -1];
  return ch === 'w' || ch === 'f' || ch === 'o' || ch === 'h' ? ch : 'g';
}
