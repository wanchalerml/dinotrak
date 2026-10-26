// P10 (DT-104): real weather → which dinosaurs come out. MET Norway locationforecast (api.met.no, free, CC BY 4.0 — credited
// on the page), asked at most once per ~50 km square (0.5° grid) per hour and stored in D1 `weather`, never changed after:
// a rift's dinosaur comes from the weather of its own window, so it stays the same for everyone while it is open.
// rain → waterside species come out anywhere · sun ≥ 32 °C → open-land species too · no data = no change.
// Only the grid point goes to MET (never a tracker's position). WEATHER=0 turns fetching off (tests use a test hook).
import type { Env } from './env';

export type WxKind = 'rain' | 'sun' | 'cloud';
export interface Wx { kind: WxKind; temp: number | null }
export const HOT_C = 32;
export const gridOf = (lat: number, lng: number) => `${(Math.round(lat * 2) / 2).toFixed(1)},${(Math.round(lng * 2) / 2).toFixed(1)}`;
export const hourOf = (t: number) => Math.floor(t / 3_600_000);

const memo = new Map<string, { at: number; v: Wx | null }>(); // per isolate: grid:hour → weather (a miss is re-checked after 2 min)
export function kindOf(symbol: string): WxKind {
  if (/rain|sleet|snow|thunder|showers/.test(symbol)) return 'rain';
  if (/clearsky|fair/.test(symbol)) return 'sun';
  return 'cloud';
}

async function fetchMet(env: Env, grid: string, hour: number): Promise<Wx | null> {
  const [lat, lng] = grid.split(',');
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 2500);
  try {
    const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}&lon=${lng}`, {
      headers: { 'User-Agent': 'DinoTrak/1.0 (+https://dinotrak.com/)' }, signal: ctl.signal, cf: { cacheTtl: 1800, cacheEverything: true } } as RequestInit);
    if (!r.ok) return null;
    const j = await r.json<{ properties?: { timeseries?: Array<{ time: string; data: { instant?: { details?: { air_temperature?: number } }; next_1_hours?: { summary?: { symbol_code?: string } } } }> } }>();
    const ts = j.properties?.timeseries ?? [];
    const row = ts.find((x) => hourOf(Date.parse(x.time)) === hour) ?? ts[0];
    const sym = row?.data.next_1_hours?.summary?.symbol_code;
    if (!sym) return null;
    return { kind: kindOf(sym), temp: row.data.instant?.details?.air_temperature ?? null };
  } catch { return null; } finally { clearTimeout(timer); }
}

/** the weather of one grid square in one hour — from D1, or (only for the current hour) asked once and stored.
 *  One lookup at a time per square-hour: the ~270 cell-windows of a rift list share it. */
const inflight = new Map<string, Promise<Wx | null>>();
export function wxAt(env: Env, lat: number, lng: number, hour: number, now: number): Promise<Wx | null> {
  const grid = gridOf(lat, lng), key = `${grid}:${hour}`, m = memo.get(key);
  if (m && (m.v || now - m.at < 120_000)) return Promise.resolve(m.v);
  let p = inflight.get(key);
  if (!p) { p = lookup(env, grid, key, hour, now).finally(() => inflight.delete(key)); inflight.set(key, p); }
  return p;
}
async function lookup(env: Env, grid: string, key: string, hour: number, now: number): Promise<Wx | null> {
  const read = () => env.DB.prepare('select kind, temp from weather where grid = ? and hour = ?').bind(grid, hour).first<Wx>().catch(() => null);
  let v = await read();
  if (!v && hour === hourOf(now) && env.WEATHER !== '0') {
    const got = await fetchMet(env, grid, hour);
    if (got) {
      await env.DB.prepare('insert or ignore into weather (grid, hour, kind, temp) values (?, ?, ?, ?)').bind(grid, hour, got.kind, got.temp).run().catch(() => {});
      v = (await read()) ?? got; // someone else may have written first — theirs wins, so everyone agrees
      if (Math.random() < 0.02) await env.DB.prepare('delete from weather where hour < ?').bind(hour - 72).run().catch(() => {});
    }
  }
  if (memo.size > 500) memo.clear();
  memo.set(key, { at: now, v: v ? { kind: v.kind, temp: v.temp } : null });
  return v ? { kind: v.kind, temp: v.temp } : null;
}

/** extra habitats that come out in this weather */
export const wxBiomes = (wx: Wx | null): string[] => (!wx ? [] : wx.kind === 'rain' ? ['w'] : wx.kind === 'sun' && (wx.temp ?? 0) >= HOT_C ? ['o'] : []);
export const WX_TH: Record<WxKind, string> = { rain: 'ฝนตก', sun: 'ฟ้าโปร่ง', cloud: 'เมฆมาก' };
export function wxNote(wx: Wx | null): string | null {
  const b = wxBiomes(wx);
  return b[0] === 'w' ? 'ไดโนเสาร์ริมน้ำออกมาทุกที่' : b[0] === 'o' ? 'อากาศร้อน ไดโนเสาร์ทุ่งโล่งออกมาทุกที่' : null;
}
