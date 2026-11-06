// One Durable Object per tracker (player): the single source of truth for where they are (DT-11, DT-12), their calming
// and digging attempts (DT-22/23/28), their bag and eggs (DT-31…33) — one request at a time per tracker, so a double tap
// cannot calm a rift twice or scan a trace twice.
// Only the LAST position is kept (no history — docs/RISKS.md ข้อ 3). The server decides whether a new fix is
// believable: too soon → too_fast · implied speed over POS_MAX_KMH → teleport (the fix is dropped, the old one stays).
import { DurableObject } from 'cloudflare:workers';
import { ARENA } from './arena';
import { BONES, CRACKS_OK, DIG, type Game, GAMES, makeBones, makePhased, NEAR_BONUS_MS, NEAR_M, NEED, phaseCount, scoreDig, scoreTaps, TOL_MS } from './calm';
import type { Env } from './env';
import { beginNear, beginnerRiftById, beginnerRifts, type Mode, type Rarity, type Rift, riftById, riftsNear, speciesAll } from './rifts';
import { asSite, partnerRange, partnersAll } from './partners';
import { type RaidInfo, raidNow, RAID_GEMS } from './raid';
import { FRESH_MS as LIVE_FRESH_MS, type Share, WRITE_MS as LIVE_WRITE_MS } from './nearby';
import { isStation, TEAMS } from './social';
import { traceById, type Trace, tracesNear } from './traces';
import { hourOf, WX_TH, wxAt, wxNote } from './weather';
import { bandOf, weekOf } from './clubs';
import { type Biome, biomeOf, forget, zonesFor } from './zones';
import { cellToParent, latLngToCell } from 'h3-js';

export interface Fix { lat: number; lng: number; acc: number; t: number; dev?: boolean }
interface PosIn { lat?: unknown; lng?: unknown; acc?: unknown; dev_walk?: unknown }
/** per rift this tracker has tried (key "r:<rift id>"), dropped an hour after the rift closes */
interface Pending { id: string; started: number; mode: Mode; species: string; beats?: number[]; phases?: { start: number; end: number; game?: Game }[]; dur?: number; tol?: number; need?: number; bones?: number[]; allowed?: number; layers?: number }
interface Mark { closes: number; used: number; calmed: boolean; pending?: Pending }
interface CalmIn { rift?: unknown; attempt?: unknown; taps?: unknown; use?: unknown }
// P3: the bag (items from scanned traces) and the eggs — per tracker, in this object's storage
export const ITEMS = ['food_plant', 'food_meat', 'brush', 'hammer'] as const;
type Item = (typeof ITEMS)[number];
// P6: raid passes live in the bag too, but are never dropped by scans or missions (the shop, DT-64)
type Inv = Record<Item, number> & { raid_pass: number };
interface Egg { id: string; species: string; km: number; m: number; got_at: number; inc: number | null }
interface Hatched { species: string; km: number; at: number }
const EGG_KM: Record<Rarity, number> = { common: 2, uncommon: 5, rare: 10 };
// P4 (DT-42): daily missions from the Phu Wiang observatory — the same three for everyone each Bangkok day
type MissionId = 'walk' | 'calm' | 'dig' | 'scan';
interface Day { walk: number; calm: number; dig: number; scan: number; claimed: string[] }
const MISSION_TH: Record<MissionId, string> = { walk: 'เดินตามรอย', calm: 'ฝึกไดโน', dig: 'ขุดฟอสซิล', scan: 'สแกนร่องรอยโบราณ' };
const bkkDay = (t: number) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10);
export const HEAT_RES = 7;

// ── P8 (DT-80/81, from AaiixZ): levels 1–100 with titles, level-up rewards, a 7-day check-in ──
export const XP = { calm: { common: 20, uncommon: 35, rare: 60 } as Record<Rarity, number>, dig: 40, hatch: 25, scan: 5, walk100: 1, raid: 50, mission: 10, bonus: 20, station: 5, daily: 5 };
export const xpFor = (level: number) => Math.round(16.7 * (level - 1) ** 2 + 50 * (level - 1)); // xp needed to reach a level (100 ≈ 168,600)
export const levelOf = (xp: number) => { let l = 1; while (l < 100 && xp >= xpFor(l + 1)) l++; return l; };
// Kelvin 27 ต.ค. "Level 1-10 ให้เล่นง่ายๆ ให้ผู้เล่นคุ้นเคยกับเกมก่อน": beginner help, full at levels 1–5, tapering to none at 11.
// Calm: a wider timing window, a lower score to pass and at most 2 phases · dig: one more crack allowed · each rift: up to 2 more tries.
// DT-178 (Kelvin 30 ต.ค. "ปรับความยากของแต่ละด่านลดลง สำหรับ 10 Level แรก"): every phase easier too — window +120 ms (was +80), score −0.15
// (was −0.1, floor 0.3), and a slower, steadier heart that does not speed up between phases (calm.ts EASE).
export const BEGIN_TO = 10;
export const BEGIN_NEAR_TO = 15; // DT-184: more dinosaurs close by up to this level (the easier stages stay 1–10)
export const beginner = (level: number) => Math.max(0, Math.min(1, (BEGIN_TO + 1 - level) / 6));
export const BEGIN = { tolMs: 120, need: 0.15, needMin: 0.3, phases: 2, tries: 2 };
export const TITLES = ['แทร็กเกอร์ฝึกหัด', 'นักตามรอย', 'นักสำรวจภาคสนาม', 'ผู้ฟังหัวใจ', 'นักขุดมือทอง', 'ผู้เฝ้ารอยแยก', 'นักบรรพชีวินภาคสนาม', 'ผู้พิทักษ์ยุค', 'ตำนานรอยแยก', 'ปรมาจารย์ข้ามเวลา'];
export const titleOf = (level: number) => TITLES[Math.min(TITLES.length - 1, Math.floor(level / 10))];
export const REF_LEVEL = 3, REF_GEMS = 10, REF_MAX = 30;
type Grant = { items?: Partial<Record<string, number>>; gems?: number; egg?: boolean; xp?: number };
export const DAILY: Grant[] = [{ items: { food_plant: 1, food_meat: 1 } }, { items: { brush: 1 } }, { items: { food_plant: 1, food_meat: 1 } }, { gems: 5 },
  { items: { brush: 1, hammer: 1 } }, { items: { food_plant: 2, food_meat: 1 } }, { egg: true, gems: 10 }];
interface Prog { xp: number; level: number; title: string; prev: number; next: number | null; up: Array<{ level: number; title: string; items: Partial<Inv>; egg: boolean; gems: number }> }
const REPORT_KINDS = ['road', 'private', 'unsafe', 'water', 'other'];
// P5 (DT-50): gems + permanent upgrades bought with them (one more incubator, more egg slots)
interface Perks { incubators: number; egg_slots: number }
const PERK_MAX: Perks = { incubators: 2, egg_slots: 12 };

const R = 6371008.8;
export function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const d2r = Math.PI / 180, dLat = (b.lat - a.lat) * d2r, dLng = (b.lng - a.lng) * d2r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * d2r) * Math.cos(b.lat * d2r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// DT-186 (Kelvin 1 พ.ย. "ตามรอยเท้า … ปรับให้เล่นง่ายขึ้น ไม่ต้องเดินเยอะ เพราะบางทีรอยเท้าข้ามออกไปอีกซอย หรืออยู่ในสถานที่เข้าไม่ได้"):
// standing within TRACK_TOUCH_M of ANY footprint reveals the rare one (not only REVEAL_M from the rift itself) · once revealed while the
// tracker is out of training range, it "walks over": a meeting point MEET_M from the tracker towards it (per tracker, kept until the
// rift closes) is where it shows and where training is allowed — its own spot may be across a soi or inside a place nobody can enter
export const TRACK_TOUCH_M = 60, MEET_M = 12;
interface Meet { lat: number; lng: number; closes: number }
/** footprints of a rare rift: 4 prints walking in from 240 m away along its bearing, the last one 60 m short of it */
function meetAt(pos: { lat: number; lng: number }, x: Rift): Meet {
  const d = metres(pos, x), k = Math.min(1, MEET_M / Math.max(1, d));
  return { lat: +(pos.lat + (x.lat - pos.lat) * k).toFixed(6), lng: +(pos.lng + (x.lng - pos.lng) * k).toFixed(6), closes: x.closes_at };
}
function trail(x: Rift): { lat: number; lng: number }[] {
  return [240, 180, 120, 60].map((d) => ({
    lat: +(x.lat + (d * Math.cos(x.bearing)) / 111_320).toFixed(6),
    lng: +(x.lng + (d * Math.sin(x.bearing)) / (111_320 * Math.cos((x.lat * Math.PI) / 180))).toFixed(6),
  }));
}

interface TutRift { id: string; species: string; lat: number; lng: number; opens: number; closes: number }
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });

export class Player extends DurableObject<Env> {
  async fetch(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname, player = req.headers.get('x-player') ?? '';
    if (req.method === 'GET' && path === '/pos') return json({ pos: (await this.ctx.storage.get<Fix>('pos')) ?? null });
    if (req.method === 'POST' && path === '/pos') return this.pos(await req.json<PosIn>(), player, req.headers.get('x-dev') === '1');
    // DEV (admins only, checked in index.ts): start the tutorial again on this tracker
    if (req.method === 'POST' && path === '/dev/pv/start') return this.pvStart(await req.json());
    if (req.method === 'POST' && path === '/dev/pv/finish') return this.pvFinish(await req.json<CalmIn>());
    if (req.method === 'POST' && path === '/dev/tutorial') { await this.ctx.storage.delete(['tutOk', 'trift']); return json({ ok: true }); }
    if (req.method === 'POST' && path === '/share') return this.share(await req.json<Share>(), player);
    if (req.method === 'GET' && path === '/rifts') return this.rifts(player);
    // the rift decides whether it is calming (live animal) or digging (fossil)
    if (this.env.TEST_HOOKS === '1' && req.method === 'POST' && path === '/test/boost') { await this.ctx.storage.put('testBoost', +((await req.json<{ n?: number }>()).n ?? 3)); return json({ ok: true }); }
    if (req.method === 'POST' && path === '/calm/start') return this.calmStart(await req.json<CalmIn>(), player);
    if (req.method === 'POST' && path === '/calm/finish') return this.calmFinish(await req.json<CalmIn>(), player);
    if (req.method === 'GET' && path === '/traces') return this.traces();
    if (req.method === 'POST' && path === '/traces/scan') return this.scan(await req.json<{ trace?: unknown }>());
    if (req.method === 'GET' && path === '/bag') return this.bag(true);
    if (req.method === 'POST' && path === '/eggs/incubate') return this.incubate(await req.json<{ egg?: unknown }>());
    if (req.method === 'GET' && path === '/missions') return json(await this.missions());
    if (req.method === 'POST' && path === '/missions/claim') return this.claim(await req.json<{ mission?: unknown }>());
    if (req.method === 'POST' && path === '/reports') return this.report(await req.json<Record<string, unknown>>(), player);
    if (req.method === 'POST' && path === '/wipe') { await this.ctx.storage.deleteAll(); return json({ ok: true }); }
    if (req.method === 'GET' && path === '/gems') return json(await this.gemsOut());
    if (req.method === 'POST' && path === '/gems/credit') return this.credit(await req.json<{ id?: unknown; gems?: unknown }>(), 1);
    if (req.method === 'POST' && path === '/gems/debit') return this.credit(await req.json<{ id?: unknown; gems?: unknown }>(), -1);
    // P6 (DT-60…66)
    if (req.method === 'GET' && path === '/stations') return this.stations();
    if (req.method === 'POST' && path === '/station/checkin') return this.checkin(await req.json<{ station: Trace }>(), player);
    if (req.method === 'POST' && path === '/team') { const b = await req.json<{ team?: string }>(); if (b.team && b.team in TEAMS) await this.ctx.storage.put('team', b.team); return json({ ok: true }); }
    if (req.method === 'POST' && path === '/raid/enter') return this.raidEnter(await req.json<{ raid: RaidInfo; range: number }>());
    if (req.method === 'POST' && path === '/arena/near') return this.arenaNear(await req.json<{ lat: number; lng: number; range: number }>()); // P13
    if (req.method === 'POST' && path === '/arena/reward') return this.arenaReward(await req.json<{ match: string; win: boolean }>());
    if (path === '/arena/wallet') return json(await this.arenaWallet());
    if (req.method === 'POST' && path === '/raid/reward') return this.raidReward(await req.json<{ raid: string; gems: number }>());
    if (req.method === 'POST' && path === '/gift/open') return this.giftOpen();
    if (req.method === 'POST' && path === '/name/next') return this.nameNext();
    if (req.method === 'POST' && path === '/eggs/peek') return this.eggPeek(await req.json<{ egg?: unknown }>());
    if (req.method === 'POST' && path === '/eggs/take') return this.eggTake(await req.json<{ egg?: unknown; trade?: unknown }>());
    if (req.method === 'POST' && path === '/eggs/give') return this.eggGive(await req.json<{ egg?: Egg; trade?: unknown }>());
    if (player && player !== (await this.ctx.storage.get<string>('me'))) await this.ctx.storage.put('me', player); // P8: who this object belongs to (level → D1)
    if (req.method === 'GET' && path === '/progress') return json(await this.progress());
    if (req.method === 'POST' && path === '/daily') return this.daily();
    if (req.method === 'POST' && path === '/grant') return this.grantRoute(await req.json<Grant>());
    if (req.method === 'POST' && path === '/xp') return json({ progress: await this.addXp(Number((await req.json<{ n?: number }>()).n) || 0) }); // via TEST_HOOKS only
    if (req.method === 'POST' && path === '/shop/buy') return this.buy(await req.json<{ item?: { id: string; gems: number; grants: Record<string, number> } }>());
    return json({ error: 'not_found' }, 404);
  }

  // DT-176: ×BEGIN_NEAR_BOOST (3) · tests run with 1 (the shared world alone) and turn it on per tracker (TEST_HOOKS only)
  private async boost(): Promise<number> { const t = this.env.TEST_HOOKS === '1' ? await this.ctx.storage.get<number>('testBoost') : undefined; return t ?? beginNear(this.env).boost; }
  private async nearKid(): Promise<boolean> { return levelOf((await this.ctx.storage.get<number>('xp')) ?? 0) <= BEGIN_NEAR_TO; }
  private async help(): Promise<number> { return beginner(levelOf((await this.ctx.storage.get<number>('xp')) ?? 0)); }
  private async rulesFor() { const r = this.rules(), f = await this.help(); return { ...r, attempts: r.attempts + Math.ceil(BEGIN.tries * f), help: f }; }
  private rules() {
    const e = this.env;
    return { range: +(e.CALM_RANGE_M ?? 40), wide: +(e.WIDE_RANGE_M ?? 150), fresh: +(e.POS_FRESH_MS ?? 120_000), calmMs: +(e.CALM_MS ?? 25_000), calmGap: +(e.CALM_GAP_MS ?? 4000), calmPhases: e.CALM_PHASES ? +e.CALM_PHASES : 0,
      calmGames: String(e.CALM_GAMES ?? '').split(',').filter((g): g is Game => (GAMES as readonly string[]).includes(g)),
      attempts: +(e.CALM_ATTEMPTS ?? 3), digMs: +(e.DIG_MS ?? 30_000), reveal: +(e.REVEAL_M ?? 120), foodBonus: +(e.FOOD_BONUS_MS ?? 40),
      scanRange: +(e.SCAN_RANGE_M ?? 40), scanCd: +(e.SCAN_COOLDOWN_MS ?? 5 * 60_000), eggChance: +(e.EGG_CHANCE ?? 0.15), eggMax: +(e.EGG_MAX ?? 6),
      eggKmh: +(e.EGG_MAX_KMH ?? 15), eggGap: +(e.EGG_MAX_GAP_MS ?? 10 * 60_000), mPerKm: +(e.EGG_M_PER_KM ?? 1000), incubators: 1,
      lock: +(e.MOVE_LOCK_KMH ?? 25), reportClose: +(e.REPORT_CLOSE ?? 3), reportsPerDay: +(e.REPORTS_PER_DAY ?? 10), walkM: +(e.MISSION_WALK_M ?? 1000) };
  }
  // ── P10 (DT-105/106): this week's XP and walked metres → D1 weekly (the league and the club walk goal read it) ──
  // written at most once a minute (WEEK_FLUSH_MS) as absolute numbers, so a lost write is fixed by the next one
  private async week(xp: number, walk: number, player?: string) {
    const now = Date.now(), wk = weekOf(now);
    const w = (await this.ctx.storage.get<{ week: number; xp: number; walk: number; at: number }>('wk')) ?? { week: wk, xp: 0, walk: 0, at: 0 };
    if (w.week !== wk) Object.assign(w, { week: wk, xp: 0, walk: 0, at: 0 });
    w.xp += Math.max(0, Math.round(xp)); w.walk += Math.max(0, Math.round(walk));
    const me = player || (await this.ctx.storage.get<string>('me'));
    if (me && now - w.at >= +(this.env.WEEK_FLUSH_MS ?? 60_000)) {
      w.at = now;
      const band = bandOf(levelOf((await this.ctx.storage.get<number>('xp')) ?? 0));
      await this.env.DB.prepare('insert into weekly (week, player_id, xp, walk_m, band) values (?, ?, ?, ?, ?) on conflict (week, player_id) do update set xp = excluded.xp, walk_m = excluded.walk_m, band = excluded.band')
        .bind(wk, me, w.xp, Math.round(w.walk), band).run().catch(() => {});
    }
    await this.ctx.storage.put('wk', w);
  }
  // ── P8: levels, rewards, daily check-in ──
  private async prog(xp: number, up: Prog['up'] = []): Promise<Prog> {
    const level = levelOf(xp);
    return { xp, level, title: titleOf(level), prev: xpFor(level), next: level < 100 ? xpFor(level + 1) : null, up };
  }
  /** give items / amber / an egg (random species; a full bag = two items instead) — one write */
  private async give(g: Grant, inv?: Inv, eggs?: Egg[]): Promise<{ items: Partial<Inv>; egg: boolean; gems: number; inv: Inv; eggs: Egg[]; total: number }> {
    inv = inv ?? (await this.inv()); eggs = eggs ?? (await this.eggs());
    const items: Partial<Inv> = {}, add = (k: keyof Inv, n: number) => { inv![k] += n; items[k] = (items[k] ?? 0) + n; };
    for (const [k, n] of Object.entries(g.items ?? {})) if (k in inv && n) add(k as keyof Inv, n);
    let egg = false;
    if (g.egg) {
      const lim = await this.limits();
      if (eggs.length < lim.eggMax) { const list = await speciesAll(this.env), sp = list[Math.floor(Math.random() * list.length)]; eggs.push({ id: crypto.randomUUID().slice(0, 8), species: sp.id, km: EGG_KM[sp.rarity], m: 0, got_at: Date.now(), inc: null }); egg = true; }
      else { add('brush', 1); add('hammer', 1); }
    }
    const gems = Math.max(0, Math.floor(g.gems ?? 0)), total = ((await this.ctx.storage.get<number>('gems')) ?? 0) + gems;
    await this.ctx.storage.put({ inv, eggs, gems: total });
    return { items, egg, gems, inv, eggs, total };
  }
  private async grantRoute(g: Grant): Promise<Response> { const r = await this.give(g), progress = g.xp ? await this.addXp(g.xp) : undefined; return json({ ok: true, items: r.items, egg: r.egg, gems_got: r.gems, gems: r.total, inv: r.inv, progress }); }
  /** DT-80: add XP; every level crossed pays (2 items · every 5th an egg · every 10th 20 amber); level 3 = the invite reward */
  private async addXp(n: number): Promise<Prog> {
    const xp0 = (await this.ctx.storage.get<number>('xp')) ?? 0, xp = xp0 + Math.max(0, Math.round(n)), l0 = levelOf(xp0), l1 = levelOf(xp), up: Prog['up'] = [];
    await this.ctx.storage.put('xp', xp);
    await this.week(xp - xp0, 0); // P10: the weekly league counts this week's XP
    if (l1 > l0) {
      for (let lv = l0 + 1; lv <= l1; lv++) {
        const items: Record<string, number> = {};
        for (let i = 0; i < 2; i++) { const it = ITEMS[Math.floor(Math.random() * ITEMS.length)]; items[it] = (items[it] ?? 0) + 1; }
        const r = await this.give({ items, egg: lv % 5 === 0, gems: lv % 10 === 0 ? 20 : 0 });
        up.push({ level: lv, title: titleOf(lv), items: r.items, egg: r.egg, gems: r.gems });
      }
      const me = await this.ctx.storage.get<string>('me');
      if (me) {
        await this.env.DB.prepare('update players set level = ? where id = ?').bind(l1, me).run();
        if (l0 < REF_LEVEL && l1 >= REF_LEVEL) await this.inviteReward(me);
      }
    }
    return this.prog(xp, up);
  }
  // DT-82: the invitee reached level 3 → both get amber, the inviter also an egg (at most REF_MAX rewarded invites)
  private async inviteReward(me: string) {
    const r = await this.env.DB.prepare('select inviter from referrals where invitee = ? and rewarded_at is null').bind(me).first<{ inviter: string }>();
    if (!r) return;
    const done = await this.env.DB.prepare('update referrals set rewarded_at = ? where invitee = ? and rewarded_at is null').bind(new Date().toISOString(), me).run();
    if (!done.meta.changes) return;
    await this.give({ gems: REF_GEMS });
    const n = await this.env.DB.prepare('select count(*) as n from referrals where inviter = ? and rewarded_at is not null').bind(r.inviter).first<{ n: number }>();
    if ((n?.n ?? 0) <= REF_MAX) await this.env.PLAYER.get(this.env.PLAYER.idFromName(r.inviter)).fetch('https://player/grant', { method: 'POST', body: JSON.stringify({ gems: REF_GEMS, egg: true }) });
  }
  private async progress() {
    const xp = (await this.ctx.storage.get<number>('xp')) ?? 0, now = Date.now(), d = (await this.ctx.storage.get<{ day: string; n: number }>('daily')) ?? null;
    const today = bkkDay(now), yesterday = bkkDay(now - 86_400_000), streak = d && (d.day === today || d.day === yesterday) ? d.n : 0;
    return { ...(await this.prog(xp)), daily: { done_today: d?.day === today, streak, next: d?.day === today ? null : (streak % 7) + 1, rewards: DAILY } };
  }
  // DT-81: once a Bangkok day; a missed day starts again at day 1; day 7 = an egg + 10 amber
  private async daily(): Promise<Response> {
    const now = Date.now(), today = bkkDay(now), d = (await this.ctx.storage.get<{ day: string; n: number }>('daily')) ?? null;
    if (d?.day === today) return json({ error: 'already_claimed' }, 409);
    const n = d && d.day === bkkDay(now - 86_400_000) ? d.n + 1 : 1, slot = (n - 1) % 7;
    await this.ctx.storage.put('daily', { day: today, n });
    const r = await this.give(DAILY[slot]), progress = await this.addXp(XP.daily);
    return json({ ok: true, day: slot + 1, streak: n, items: r.items, egg: r.egg, gems_got: r.gems, gems: (await this.ctx.storage.get<number>('gems')) ?? 0, inv: await this.inv(), progress });
  }

  // ── P6 ──
  // DT-63: research stations within ~1 km — the team holding each (most check-ins in 24 h), this tracker's cooldown, a raid if open
  private async stations(): Promise<Response> {
    const pos = await this.ctx.storage.get<Fix>('pos'), now = Date.now(), cd = +(this.env.STATION_CD_MS ?? 30 * 60_000);
    const team = (await this.ctx.storage.get<string>('team')) ?? null;
    if (!pos) return json({ pos: null, team, stations: [], cooldown_ms: cd, server_time: now });
    // P14: a partner shop's "ศูนย์ไดโนเสาร์" (center tier) is a team center too — listed first within 1 km
    const shops = (await partnersAll(this.env)).filter((p) => p.tier === 'center').map((p) => ({ ...asSite(p), dist_m: Math.round(metres(pos, p)) })).filter((t) => t.dist_m <= 1000);
    const list = [...shops, ...(await tracesNear(this.env, pos.lat, pos.lng, 400)).filter((t) => isStation(this.env, t))].slice(0, 10);
    const pts = list.length ? (await this.env.DB.prepare(`select station, team, count(*) as n from station_points where at > ? and station in (${list.map(() => '?').join(',')}) group by station, team`)
      .bind(new Date(now - 86_400_000).toISOString(), ...list.map((t) => t.id)).all<{ station: string; team: string; n: number }>()).results : [];
    const marks = await this.ctx.storage.list<number>({ prefix: 'st:' });
    const out = await Promise.all(list.map(async (t) => {
      const by: Record<string, number> = { field: 0, lab: 0, museum: 0 };
      for (const p of pts) if (p.station === t.id) by[p.team] = p.n;
      const top = Math.max(...Object.values(by)), leaders = Object.keys(by).filter((k) => by[k] === top && top > 0);
      const raid = await raidNow(this.env, t, now), last = marks.get('st:' + t.id) ?? 0;
      return { id: t.id, name: t.name, kind: t.kind, lat: t.lat, lng: t.lng, special: !!t.special, dist_m: t.dist_m, points: by, leader: leaders.length === 1 ? leaders[0] : null,
        checkin_in_ms: Math.max(0, last + cd - now), raid: raid ? { id: raid.id, species: raid.species, closes_at: raid.closes_at, entered: !!(await this.ctx.storage.get('rj:' + raid.id)) } : null };
    }));
    return json({ pos, team, stations: out, cooldown_ms: cd, range_m: +(this.env.SCAN_RANGE_M ?? 40), server_time: now });
  }
  // DT-63: a check-in = one research point for the team · an item in turn · +2 gems when the team then holds the station (≤ 20 a day)
  private async checkin(b: { station: Trace }, player: string): Promise<Response> {
    const t = b.station, now = Date.now(), r = this.rules(), cd = +(this.env.STATION_CD_MS ?? 30 * 60_000);
    const team = await this.ctx.storage.get<string>('team');
    if (!team) return json({ error: 'no_team' }, 409);
    const pos = await this.ctx.storage.get<Fix>('pos');
    if (!pos || now - pos.t > r.fresh) return json({ error: 'stale_position', fresh_ms: r.fresh }, 409);
    const fast = await this.tooFast(now); if (fast) return fast;
    const d = metres(pos, t), range = t.partner ? partnerRange(this.env) : t.special ? r.wide : r.scanRange;
    if (d > range) return json({ error: 'too_far', dist_m: Math.round(d), range_m: range }, 403);
    const last = (await this.ctx.storage.get<number>('st:' + t.id)) ?? 0;
    if (now - last < cd) return json({ error: 'cooldown', retry_in_ms: last + cd - now }, 429);
    const at = new Date(now).toISOString();
    await this.env.DB.batch([
      this.env.DB.prepare('insert into station_points (station, team, player_id, at) values (?, ?, ?, ?)').bind(t.id, team, player, at),
      this.env.DB.prepare('delete from station_points where station = ? and at < ?').bind(t.id, new Date(now - 2 * 86_400_000).toISOString()),
    ]);
    const { results } = await this.env.DB.prepare('select team, count(*) as n from station_points where station = ? and at > ? group by team').bind(t.id, new Date(now - 86_400_000).toISOString()).all<{ team: string; n: number }>();
    const by: Record<string, number> = { field: 0, lab: 0, museum: 0 };
    for (const x of results) by[x.team] = x.n;
    const top = Math.max(...Object.values(by)), leaders = Object.keys(by).filter((k) => by[k] === top), leader = leaders.length === 1 ? leaders[0] : null;
    const inv = await this.inv(), n = ((await this.ctx.storage.get<number>('stn')) ?? 0) + 1, it = ITEMS[(n + 1) % ITEMS.length];
    inv[it]++;
    const day = bkkDay(now), gk = 'sg:' + day, gotToday = (await this.ctx.storage.get<number>(gk)) ?? 0;
    const gemsGot = leader === team && gotToday < 20 ? Math.min(2, 20 - gotToday) : 0;
    const gems = ((await this.ctx.storage.get<number>('gems')) ?? 0) + gemsGot;
    await this.ctx.storage.put({ inv, stn: n, gems, [gk]: gotToday + gemsGot, ['st:' + t.id]: now });
    const progress = await this.addXp(XP.station);
    return json({ ok: true, station: t.id, team, points: by, leader, items: { [it]: 1 }, gems_got: gemsGot, gems: (await this.ctx.storage.get<number>('gems')) ?? gems, inv: await this.inv(), checkin_in_ms: cd, progress });
  }
  // DT-64: entering a giant rift — here, now, not in a car; one free entry a Bangkok day, then a raid pass (same raid again = free)
  private async raidEnter(b: { raid: RaidInfo; range: number }): Promise<Response> {
    const x = b.raid, now = Date.now(), r = this.rules();
    const pos = await this.ctx.storage.get<Fix>('pos');
    if (!pos || now - pos.t > r.fresh) return json({ error: 'stale_position', fresh_ms: r.fresh }, 409);
    const fast = await this.tooFast(now); if (fast) return fast;
    const d = metres(pos, x);
    if (d > b.range) return json({ error: 'too_far', dist_m: Math.round(d), range_m: b.range }, 403);
    const inv = await this.inv();
    if (await this.ctx.storage.get('rj:' + x.id)) return json({ ok: true, entry: 'again', raid_pass: inv.raid_pass });
    const fk = 'rf:' + bkkDay(now);
    let entry: 'free' | 'pass';
    if (!(await this.ctx.storage.get(fk))) { entry = 'free'; await this.ctx.storage.put(fk, 1); }
    else if (inv.raid_pass > 0) { entry = 'pass'; inv.raid_pass--; await this.ctx.storage.put('inv', inv); }
    else return json({ error: 'no_raid_pass' }, 409);
    await this.ctx.storage.put('rj:' + x.id, x.closes_at);
    return json({ ok: true, entry, raid_pass: inv.raid_pass });
  }
  // P13 Arena: standing at the team center (fresh position, not driving) · rewards: XP + Arena coins, 5 rewarded fights a day, once per fight
  private async arenaNear(b: { lat: number; lng: number; range: number }): Promise<Response> {
    const now = Date.now(), r = this.rules(), pos = await this.ctx.storage.get<Fix>('pos');
    if (!pos || now - pos.t > r.fresh) return json({ error: 'stale_position', fresh_ms: r.fresh }, 409);
    const fast = await this.tooFast(now); if (fast) return fast;
    const d = metres(pos, b); if (d > b.range) return json({ error: 'too_far', dist_m: Math.round(d), range_m: b.range }, 403);
    return json({ ok: true });
  }
  private async arenaWallet() {
    const day = bkkDay(Date.now()), used = (await this.ctx.storage.get<{ day: string; n: number }>('ar:day')) ?? { day, n: 0 };
    return { coins: (await this.ctx.storage.get<number>('ar:coins')) ?? 0, left: Math.max(0, ARENA.rewardsPerDay - (used.day === day ? used.n : 0)) };
  }
  private async arenaReward(b: { match: string; win: boolean }): Promise<Response> {
    const k = 'ar:m:' + b.match; if (await this.ctx.storage.get(k)) return json({ ok: true, again: true });
    const day = bkkDay(Date.now()), used = (await this.ctx.storage.get<{ day: string; n: number }>('ar:day')) ?? { day, n: 0 };
    if (used.day !== day) { used.day = day; used.n = 0; }
    await this.ctx.storage.put(k, 1);
    if (used.n >= ARENA.rewardsPerDay) return json({ ok: true, capped: true, coins: (await this.ctx.storage.get<number>('ar:coins')) ?? 0 });
    const g = b.win ? ARENA.win : ARENA.lose, coins = ((await this.ctx.storage.get<number>('ar:coins')) ?? 0) + g.coins;
    used.n++; await this.ctx.storage.put({ 'ar:day': used, 'ar:coins': coins });
    const progress = await this.addXp(g.xp);
    return json({ ok: true, xp: g.xp, coins_got: g.coins, coins, progress });
  }
  private async raidReward(b: { raid: string; gems: number }): Promise<Response> {
    const k = 'rr:' + b.raid;
    if (await this.ctx.storage.get(k)) return json({ ok: true, again: true });
    const inv = await this.inv(); inv.food_plant++; inv.food_meat++;
    const gems = ((await this.ctx.storage.get<number>('gems')) ?? 0) + (b.gems || RAID_GEMS);
    await this.ctx.storage.put({ [k]: 1, inv, gems });
    const progress = await this.addXp(XP.raid);
    return json({ ok: true, gems: (await this.ctx.storage.get<number>('gems')) ?? gems, inv: await this.inv(), progress });
  }
  // DT-61: a friend's gift — plant food 1 + meat food 1 · at most 20 opened a Bangkok day
  private async giftOpen(): Promise<Response> {
    const k = 'go:' + bkkDay(Date.now()), n = (await this.ctx.storage.get<number>(k)) ?? 0;
    if (n >= 20) return json({ error: 'too_many_gifts', per_day: 20 }, 429);
    const inv = await this.inv(); inv.food_plant++; inv.food_meat++;
    await this.ctx.storage.put({ inv, [k]: n + 1 });
    return json({ ok: true, items: { food_plant: 1, food_meat: 1 }, inv, opened_today: n + 1 });
  }
  private async nameNext(): Promise<Response> {
    const day = bkkDay(Date.now());
    if ((await this.ctx.storage.get<string>('nmd')) === day) return json({ error: 'rename_tomorrow' }, 429);
    const n = ((await this.ctx.storage.get<number>('nmc')) ?? 0) + 1;
    await this.ctx.storage.put({ nmd: day, nmc: n });
    return json({ ok: true, n });
  }
  // DT-62: eggs for a trade — peek (is it mine, not warming) · take (once per trade) · give (once per trade)
  private async eggPeek(b: { egg?: unknown }): Promise<Response> {
    const e = (await this.eggs()).find((x) => x.id === b.egg);
    if (!e) return json({ error: 'no_egg' }, 404);
    if (e.inc) return json({ error: 'egg_incubating' }, 409);
    return json({ ok: true, egg: { id: e.id, km: e.km } });
  }
  private async eggTake(b: { egg?: unknown; trade?: unknown }): Promise<Response> {
    const k = 'tk:' + str(b.trade), done = await this.ctx.storage.get<Egg>(k);
    if (done) return json({ ok: true, egg: done, again: true });
    const eggs = await this.eggs(), e = eggs.find((x) => x.id === b.egg);
    if (!e) return json({ error: 'no_egg' }, 404);
    if (e.inc) return json({ error: 'egg_incubating' }, 409);
    await this.ctx.storage.put({ eggs: eggs.filter((x) => x !== e), [k]: e });
    return json({ ok: true, egg: e });
  }
  private async eggGive(b: { egg?: Egg; trade?: unknown }): Promise<Response> {
    const k = 'tg:' + str(b.trade);
    if (await this.ctx.storage.get(k)) return json({ ok: true, again: true });
    const e = b.egg;
    if (!e || typeof e.id !== 'string') return json({ error: 'bad_egg' }, 400);
    const eggs = await this.eggs();
    if (!eggs.some((x) => x.id === e.id)) eggs.push({ ...e, inc: null });
    await this.ctx.storage.put({ eggs, [k]: 1 });
    return json({ ok: true });
  }

  private async perks(): Promise<Perks> { return { incubators: 0, egg_slots: 0, ...((await this.ctx.storage.get<Partial<Perks>>('perks')) ?? {}) }; }
  /** incubators and egg slots = the rules + what the tracker bought (DT-50) */
  private async limits(): Promise<{ incubators: number; eggMax: number }> {
    const r = this.rules(), p = await this.perks();
    return { incubators: r.incubators + Math.min(PERK_MAX.incubators, p.incubators), eggMax: r.eggMax + Math.min(PERK_MAX.egg_slots, p.egg_slots) };
  }
  private async gemsOut() {
    const l = await this.limits();
    return { gems: (await this.ctx.storage.get<number>('gems')) ?? 0, perks: await this.perks(), perk_max: PERK_MAX, incubators: l.incubators, eggs_max: l.eggMax };
  }
  // a paid Stripe session → its gems, once (sign -1 = a full refund takes them back; the balance may go below 0)
  private async credit(b: { id?: unknown; gems?: unknown }, sign: 1 | -1): Promise<Response> {
    const id = str(b.id), n = num(b.gems);
    if (!id || !(n > 0)) return json({ error: 'bad_credit' }, 400);
    const k = (sign > 0 ? 'pur:' : 'ref:') + id;
    if (await this.ctx.storage.get(k)) return json({ ok: true, again: true, ...(await this.gemsOut()) });
    if (sign < 0 && !(await this.ctx.storage.get('pur:' + id))) return json({ ok: true, never_credited: true, ...(await this.gemsOut()) });
    const gems = ((await this.ctx.storage.get<number>('gems')) ?? 0) + sign * n;
    await this.ctx.storage.put({ gems, [k]: n });
    return json({ ok: true, ...(await this.gemsOut()) });
  }
  // DT-50: spend gems on an item from the shop list (the Worker passes the row from D1, never the page)
  private async buy(b: { item?: { id: string; gems: number; grants: Record<string, number> } }): Promise<Response> {
    const it = b.item;
    if (!it || !(it.gems > 0)) return json({ error: 'no_item' }, 404);
    const gems = (await this.ctx.storage.get<number>('gems')) ?? 0;
    if (gems < it.gems) return json({ error: 'not_enough_gems', gems, need: it.gems }, 409);
    const perks = await this.perks(), inv = await this.inv();
    for (const [k, v] of Object.entries(it.grants)) {
      if (k === 'incubators' || k === 'egg_slots') {
        if (perks[k] + v > PERK_MAX[k]) return json({ error: 'max_owned', max: PERK_MAX[k] }, 409);
        perks[k] += v;
      } else if ((ITEMS as readonly string[]).includes(k) || k === 'raid_pass') inv[k as Item | 'raid_pass'] += v;
      else return json({ error: 'bad_item' }, 400);
    }
    await this.ctx.storage.put({ gems: gems - it.gems, perks, inv });
    return json({ ok: true, item: it.id, inv, ...(await this.gemsOut()) });
  }
  private async inv(): Promise<Inv> { return { food_plant: 0, food_meat: 0, brush: 0, hammer: 0, raid_pass: 0, ...((await this.ctx.storage.get<Partial<Inv>>('inv')) ?? {}) }; }
  private async eggs(): Promise<Egg[]> { return (await this.ctx.storage.get<Egg[]>('eggs')) ?? []; }

  // DT-21: rifts open around the tracker's server-known position (never a position the page names), nearest first
  private async rifts(player = ''): Promise<Response> {
    const pos = await this.ctx.storage.get<Fix>('pos'), now = Date.now(), r = await this.rulesFor();
    if (!pos) return json({ pos: null, rifts: [], range_m: r.range, wide_range_m: r.wide, server_time: now });
    const first = await this.tutRift(pos, now, player);
    const marks = await this.ctx.storage.list<Mark>({ prefix: 'r:' }), hide = await this.hidden();
    const allMeets = [...(await this.ctx.storage.list<Meet>({ prefix: 'fd:' }))], gone = allMeets.filter(([, v]) => v.closes <= now).map(([k]) => k);
    if (gone.length) await this.ctx.storage.delete(gone); // closed rifts' meeting points
    const meets = new Map(allMeets.filter(([, v]) => v.closes > now)), newMeets: Record<string, Meet> = {};
    const own = (await this.nearKid()) ? await beginnerRifts(this.env, player, pos.lat, pos.lng, now, await this.boost()) : []; // DT-176/184: levels 1–15 — more dinosaurs within 100 m
    const rifts = [...(await riftsNear(this.env, pos.lat, pos.lng, now)), ...own]
      .filter((x) => x.wide || !(hide.has(x.id.replace(/^b~/, '').split('.')[0]) || hide.has(latLngToCell(x.lat, x.lng, 10)))) // DT-43: a rift may sit just across its cell's edge — the report's cell is where it stands
      .map((x) => {
        const d = metres(pos, x), m = marks.get('r:' + x.id);
        // DT-27: a rare one shows only its footprints until the tracker is within REVEAL_M — follow them to find it
        let meet = meets.get('fd:' + x.id);
        if (x.rarity === 'rare' && !x.wide && !m && !meet) {
          const tracks = trail(x), near = Math.min(...tracks.map((t) => metres(pos, t)));
          if (d > r.reveal && near > TRACK_TOUCH_M) return { kind: 'tracks' as const, track: x.tid, rarity: x.rarity, closes_at: x.closes_at, tracks, dist_m: Math.round(near), touch_m: TRACK_TOUCH_M };
          if (d > r.range) { meet = meetAt(pos, x); newMeets['fd:' + x.id] = meet; } // DT-186: found from a footprint / close but out of reach = it comes to the tracker
        }
        const { tid, bearing, ...pub } = x, at = meet ?? x, dm = metres(pos, at);
        return { kind: 'rift' as const, ...pub, lat: at.lat, lng: at.lng, ...(meet ? { came: true } : {}), dist_m: Math.round(dm), attempts_left: Math.max(0, r.attempts - (m?.used ?? 0)), calmed: !!m?.calmed };
      })
      .sort((a, b) => a.dist_m - b.dist_m);
    if (Object.keys(newMeets).length) await this.ctx.storage.put(newMeets);
    // the nearest 40, plus every fossil site's wide rift within reach (up to 3 km — a place to head for, DT-34)
    const isWide = (x: (typeof all)[number]) => x.kind === 'rift' && x.wide;
    const all = rifts, wide = all.filter(isWide);
    const shown = [...wide, ...all.filter((x) => !isWide(x)).slice(0, 40 - wide.length)].sort((a, b) => a.dist_m - b.dist_m);
    if (first) shown.unshift(first);
    const wx = await wxAt(this.env, pos.lat, pos.lng, hourOf(now), now); // P10 (DT-104): the weather here this hour (the page shows it)
    return json({ pos, pos_age_ms: now - pos.t, range_m: r.range, wide_range_m: r.wide, server_time: now, rifts: shown,
      weather: wx ? { kind: wx.kind, temp: wx.temp, th: WX_TH[wx.kind], note: wxNote(wx) } : null });
  }

  // ── แผนด่วน 1,000 ผู้เล่น (25 ต.ค.): การสอนจบได้ใน 1 นาที ──
  // Until the tracker has calmed their first dinosaur (tutorial step < 3), a rift of their own opens TUT_NEAR_M beside them
  // (a common species, always calm mode, never hidden) — no walking needed for the first catch. One short phase, a wider
  // timing window and unlimited tries. Only this tracker sees it (kept in their Player object, never in the shared cells).
  private async tutLeft(player: string): Promise<boolean> {
    if (!player || (await this.ctx.storage.get<boolean>('tutOk'))) return false;
    const row = await this.env.DB.prepare('select tut from players where id = ?').bind(player).first<{ tut: number }>().catch(() => null);
    if (row && row.tut >= 3) { await this.ctx.storage.put('tutOk', true); return false; }
    return !!row;
  }
  private async tutRift(pos: Fix, now: number, player: string) {
    if (!(await this.tutLeft(player))) return null;
    let t = await this.ctx.storage.get<TutRift>('trift');
    if (!t || now >= t.closes || metres(pos, t) > 150) {
      const list = (await speciesAll(this.env)).filter((s) => s.rarity === 'common' && (s.length_m ?? 9) <= 6);
      const sp = list[Math.floor(Math.random() * list.length)] ?? (await speciesAll(this.env))[0];
      const a = Math.random() * 2 * Math.PI, d = +(this.env.TUT_NEAR_M ?? 6);
      t = { id: 'tut~' + crypto.randomUUID().slice(0, 8), species: sp.id, lat: +(pos.lat + (d * Math.cos(a)) / 111_320).toFixed(6), lng: +(pos.lng + (d * Math.sin(a)) / (111_320 * Math.cos((pos.lat * Math.PI) / 180))).toFixed(6), opens: now, closes: now + 30 * 60_000 };
      await this.ctx.storage.put('trift', t);
    }
    const sp = (await speciesAll(this.env)).find((x) => x.id === t!.species), m = await this.ctx.storage.get<Mark>('r:' + t.id);
    return { kind: 'rift' as const, id: t.id, species: t.species, rarity: sp?.rarity ?? 'common', lat: t.lat, lng: t.lng, opens_at: t.opens, closes_at: t.closes, mode: 'calm' as const,
      biome: 'g' as Biome, hot: false, wide: false, tutorial: true, dist_m: Math.round(metres(pos, t)), attempts_left: 99, calmed: !!m?.calmed };
  }

  // DT-22: start one calming attempt — the rift must be open, the tracker's fix fresh and within range; uses up an attempt
  // DT-33: `use` spends one item from the bag: food (calming; the right diet widens the timing window), brush (one more crack
  // allowed) or hammer (digging starts with the top layer gone)
  private async calmStart(b: CalmIn, player = ''): Promise<Response> {
    const id = str(b.rift), now = Date.now(), r = await this.rulesFor();
    if (id.startsWith('tut~')) return this.tutStart(id, now);
    const look = id.startsWith('b~') ? ((await this.nearKid()) ? await beginnerRiftById(this.env, player, id, now, await this.boost()) : { state: 'none' as const }) : await riftById(this.env, id, now); // DT-176/184: a beginner's own rift (gone past level 15)
    if (look.state !== 'open') {
      const [error, status] = look.state === 'bad' ? ['bad_rift', 400] : look.state === 'closed' ? ['rift_closed', 410] : ['no_rift', 404];
      return json({ error }, status as number);
    }
    const { rift, species } = look;
    const key = 'r:' + id, m: Mark = (await this.ctx.storage.get<Mark>(key)) ?? { closes: rift.closes_at, used: 0, calmed: false };
    if (m.calmed) return json({ error: 'already_calmed' }, 409);
    if (m.used >= r.attempts) return json({ error: 'no_attempts' }, 429);
    const pos = await this.ctx.storage.get<Fix>('pos');
    if (!pos || now - pos.t > r.fresh) return json({ error: 'stale_position', fresh_ms: r.fresh }, 409);
    const fast = await this.tooFast(now);
    if (fast) return fast;
    const meet = await this.ctx.storage.get<Meet>('fd:' + id), d = Math.min(metres(pos, rift), meet && meet.closes > now ? metres(pos, meet) : Infinity); // DT-186: or where it came to
    const range = rift.shop ? partnerRange(this.env) : rift.wide ? r.wide : r.range; // P14: at a partner shop you stand at the shop
    if (d > range) return json({ error: 'too_far', dist_m: Math.round(d), range_m: range }, 403);
    const use = str(b.use) as Item | '';
    const inv = await this.inv();
    if (use) {
      if (!ITEMS.includes(use)) return json({ error: 'bad_item' }, 400);
      if ((use === 'brush' || use === 'hammer') !== (rift.mode === 'dig')) return json({ error: 'wrong_item' }, 400);
      if (inv[use] <= 0) return json({ error: 'no_item', item: use }, 400);
      inv[use]--;
      await this.ctx.storage.put('inv', inv);
    }
    m.used++;
    const base = { attempt: crypto.randomUUID(), rift: id, species: species.id, mode: rift.mode, dist_m: Math.round(d), attempts_left: r.attempts - m.used, used: use || null, inv };
    let out: Record<string, unknown>;
    if (rift.mode === 'dig') {
      const bones = makeBones(BONES[species.rarity]), allowed = CRACKS_OK[species.rarity] + (use === 'brush' ? 1 : 0) + (r.help >= 0.5 ? 1 : 0), layers = use === 'hammer' ? 1 : DIG.layers;
      m.pending = { id: base.attempt, started: now, mode: 'dig', species: species.id, bones, allowed, layers };
      out = { ...base, grid: { cols: DIG.cols, rows: DIG.rows, layers }, bones, cracks_ok: allowed, duration_ms: r.digMs, beginner: r.help > 0 };
    } else {
      const likes = use === 'food_plant' ? ['plant', 'omni'].includes(species.diet) : use === 'food_meat' ? ['meat', 'fish', 'omni'].includes(species.diet) : false;
      const near = d <= NEAR_M, tol = TOL_MS[species.rarity] + (near ? NEAR_BONUS_MS : 0) + (likes ? r.foodBonus : 0) + Math.round(BEGIN.tolMs * r.help);
      const np = r.calmPhases || phaseCount(species.rarity), need = r.help ? Math.max(BEGIN.needMin, +(NEED[species.rarity] - BEGIN.need * r.help).toFixed(2)) : NEED[species.rarity];
      const { beats, phases, duration } = makePhased(species, r.calmMs, r.help >= 0.5 ? Math.min(np, BEGIN.phases) : np, r.calmGap, Math.random, r.calmGames, r.help);
      m.pending = { id: base.attempt, started: now, mode: 'calm', species: species.id, beats, phases, dur: duration, tol, need };
      out = { ...base, beats, phases, duration_ms: duration, tol_ms: tol, need: m.pending.need, near, food: use ? (likes ? 'liked' : 'ignored') : null, beginner: r.help > 0 };
    }
    await this.ctx.storage.put(key, m);
    await this.prune(now);
    return json(out);
  }

  private async tutStart(id: string, now: number): Promise<Response> {
    const t = await this.ctx.storage.get<TutRift>('trift'), r = this.rules();
    if (!t || t.id !== id) return json({ error: 'no_rift' }, 404);
    if (now >= t.closes) return json({ error: 'rift_closed' }, 410);
    const species = (await speciesAll(this.env)).find((x) => x.id === t.species)!;
    const key = 'r:' + id, m: Mark = (await this.ctx.storage.get<Mark>(key)) ?? { closes: t.closes, used: 0, calmed: false };
    if (m.calmed) return json({ error: 'already_calmed' }, 409);
    const pos = await this.ctx.storage.get<Fix>('pos');
    if (!pos || now - pos.t > r.fresh) return json({ error: 'stale_position', fresh_ms: r.fresh }, 409);
    const d = metres(pos, t);
    if (d > r.range) return json({ error: 'too_far', dist_m: Math.round(d), range_m: r.range }, 403);
    m.used++;
    const ms = +(this.env.TUT_CALM_MS ?? 15_000), tol = TOL_MS.common + NEAR_BONUS_MS + 60;
    const { beats, phases, duration } = makePhased(species, ms, 1, 0);
    m.pending = { id: crypto.randomUUID(), started: now, mode: 'calm', species: species.id, beats, phases, dur: duration, tol, need: 0.4 };
    await this.ctx.storage.put(key, m);
    return json({ attempt: m.pending.id, rift: id, species: species.id, mode: 'calm', dist_m: Math.round(d), attempts_left: 99, used: null, inv: await this.inv(),
      beats, phases, duration_ms: duration, tol_ms: tol, need: 0.4, near: true, food: null, tutorial: true });
  }

  /** DT-23/28: score a calm (taps in ms) or a dig ([ms, cell]) against what the server handed out */
  private judge(p: Pending, taps: unknown, elapsed: number, dur: number): { error?: Response; score: number; calmed: boolean; extra: Record<string, unknown> } {
    let score: number, calmed: boolean, extra: Record<string, unknown> = {};
    if (p.mode === 'dig') {
      // [ms, cell] in order, inside the time limit, never ahead of the server's clock (a dig may end early)
      const cells = DIG.cols * DIG.rows;
      const ok = Array.isArray(taps) && taps.length <= 400 && taps.every((x, i, a) => Array.isArray(x) && x.length === 2
        && typeof x[0] === 'number' && Number.isFinite(x[0]) && x[0] >= 0 && x[0] <= Math.min(dur + 500, elapsed + 1000) && (i === 0 || x[0] >= a[i - 1][0])
        && Number.isInteger(x[1]) && x[1] >= 0 && x[1] < cells);
      if (!ok) return { error: json({ error: 'bad_taps' }, 400), score: 0, calmed: false, extra };
      const bones = p.bones ?? [], res = scoreDig(bones, taps as [number, number][], p.layers ?? DIG.layers);
      calmed = res.cleared === bones.length && res.cracks <= (p.allowed ?? 0);
      score = Math.round(Math.max(0, res.cleared / Math.max(1, bones.length) - 0.2 * res.cracks) * 100) / 100;
      extra = { cleared: res.cleared, bones: bones.length, cracks: res.cracks, cracks_ok: p.allowed ?? 0 };
    } else {
      const beats = p.beats ?? [];
      if (!Array.isArray(taps) || taps.length > beats.length * 3 + 5 || !taps.every((t) => typeof t === 'number' && Number.isFinite(t) && t >= 0 && t <= dur + 1000))
        return { error: json({ error: 'bad_taps' }, 400), score: 0, calmed: false, extra };
      score = Math.round(scoreTaps(beats, taps as number[], p.tol ?? 0) * 100) / 100; calmed = score >= (p.need ?? 1);
      // how each phase went (the page shows it on the result screen) — the catch itself is the whole fight's score
      if (p.phases && p.phases.length > 1) extra = { phase_scores: p.phases.map((ph) => Math.round(scoreTaps(beats.filter((b) => b >= ph.start && b <= ph.end), (taps as number[]).filter((t) => t >= ph.start - 400 && t <= ph.end + 400), p.tol ?? 0) * 100) / 100) };
    }
    return { score, calmed, extra };
  }

  // ── DEV ฉากตัวอย่างด่าน (แอดมิน · Kelvin 26 ต.ค. "ทำโหมด dev เพื่อดูฉากตัวอย่างด่านต่างๆในเกม") ──
  // ฝึก/ขุด สายพันธุ์ไหนก็ได้ ที่ไหนก็ได้: จังหวะ/กระดูกจากตัวสร้างจริง ตัดสินผลจริง แต่ไม่บันทึกลงสมุด ไม่ได้ XP/ภารกิจ ไม่ใช้ครั้ง ไม่ใช้ไอเทม
  private async pvStart(b: { species?: unknown; mode?: unknown }): Promise<Response> {
    const sp = (await speciesAll(this.env)).find((x) => x.id === str(b.species)); if (!sp) return json({ error: 'bad_species' }, 400);
    const r = this.rules(), now = Date.now(), mode: Mode = b.mode === 'dig' ? 'dig' : 'calm', attempt = crypto.randomUUID();
    const base = { attempt, rift: 'pv:' + mode + ':' + sp.id, species: sp.id, mode, dist_m: 0, attempts_left: 99, used: null, inv: await this.inv(), preview: true };
    if (mode === 'dig') {
      const bones = makeBones(BONES[sp.rarity]);
      await this.ctx.storage.put('pv', { id: attempt, started: now, mode: 'dig', species: sp.id, bones, allowed: CRACKS_OK[sp.rarity], layers: DIG.layers } as Pending);
      return json({ ...base, grid: { cols: DIG.cols, rows: DIG.rows, layers: DIG.layers }, bones, cracks_ok: CRACKS_OK[sp.rarity], duration_ms: r.digMs });
    }
    const tol = TOL_MS[sp.rarity] + NEAR_BONUS_MS, { beats, phases, duration } = makePhased(sp, r.calmMs, r.calmPhases || phaseCount(sp.rarity), r.calmGap, Math.random, r.calmGames);
    await this.ctx.storage.put('pv', { id: attempt, started: now, mode: 'calm', species: sp.id, beats, phases, dur: duration, tol, need: NEED[sp.rarity] } as Pending);
    return json({ ...base, beats, phases, duration_ms: duration, tol_ms: tol, need: NEED[sp.rarity], near: true, food: null });
  }
  private async pvFinish(b: CalmIn): Promise<Response> {
    const p = await this.ctx.storage.get<Pending>('pv'), now = Date.now(), r = this.rules();
    if (!p || p.id !== b.attempt) return json({ error: 'no_attempt' }, 404);
    const elapsed = now - p.started, dur = p.mode === 'dig' ? r.digMs : p.dur ?? r.calmMs;
    if (p.mode === 'calm' && elapsed < dur - 300) return json({ error: 'too_early', wait_ms: dur - elapsed }, 400);
    const j = this.judge(p, b.taps, elapsed, dur); if (j.error) return j.error;
    await this.ctx.storage.delete('pv');
    return json({ ok: true, mode: p.mode, calmed: j.calmed, score: j.score, need: p.need, ...j.extra, species: p.species, attempts_left: 99, preview: true });
  }

  // DT-23: score the taps on the server; calmed = into the tracker's log (D1 captures), once per rift
  private async calmFinish(b: CalmIn, player: string): Promise<Response> {
    const id = str(b.rift), now = Date.now(), r = await this.rulesFor();
    const key = 'r:' + id, m = await this.ctx.storage.get<Mark>(key), p = m?.pending;
    if (!m || !p || p.id !== b.attempt) return json({ error: 'no_attempt' }, 404);
    const elapsed = now - p.started, dur = p.mode === 'dig' ? r.digMs : p.dur ?? r.calmMs;
    if (p.mode === 'calm' && elapsed < dur - 300) return json({ error: 'too_early', wait_ms: dur - elapsed }, 400);
    if (elapsed > dur + 60_000) { delete m.pending; await this.ctx.storage.put(key, m); return json({ error: 'attempt_expired', attempts_left: r.attempts - m.used }, 410); }
    const j = this.judge(p, b.taps, elapsed, dur);
    if (j.error) return j.error;
    const { score, calmed, extra } = j;
    let caught_at: string | undefined;
    if (calmed) {
      if (!player) return json({ error: 'server_error' }, 500);
      caught_at = new Date(now).toISOString();
      await this.env.DB.prepare('insert or ignore into captures (player_id, species_id, rift_id, caught_at, score, how) values (?, ?, ?, ?, ?, ?)')
        .bind(player, p.species, id, caught_at, score, p.mode).run();
      m.calmed = true;
      await this.bump(p.mode === 'dig' ? 'dig' : 'calm', 1, now);
    }
    delete m.pending;
    await this.ctx.storage.put(key, m);
    const rarity = calmed ? (await speciesAll(this.env)).find((x) => x.id === p.species)?.rarity ?? 'common' : 'common';
    const progress = calmed ? await this.addXp(p.mode === 'dig' ? XP.dig : XP.calm[rarity]) : undefined; // DT-80
    const tut = id.startsWith('tut~');
    return json({ ok: true, mode: p.mode, calmed, score, need: p.need, ...extra, species: p.species, attempts_left: calmed ? 0 : tut ? 99 : Math.max(0, r.attempts - m.used), caught_at, progress });
  }

  private async prune(now: number) {
    const old = [...(await this.ctx.storage.list<Mark>({ prefix: 'r:' })).entries()].filter(([, v]) => v.closes < now - 3600_000).map(([k]) => k);
    const scans = [...(await this.ctx.storage.list<number>({ prefix: 's:' })).entries()].filter(([, t]) => t < now - this.rules().scanCd).map(([k]) => k);
    if (old.length || scans.length) await this.ctx.storage.delete([...old, ...scans].slice(0, 128));
  }

  // DT-30: ancient traces around the server-known position, with this tracker's cooldown on each
  private async traces(): Promise<Response> {
    const pos = await this.ctx.storage.get<Fix>('pos'), now = Date.now(), r = this.rules();
    if (!pos) return json({ pos: null, traces: [], range_m: r.scanRange, wide_range_m: r.wide, cooldown_ms: r.scanCd, server_time: now });
    const scans = await this.ctx.storage.list<number>({ prefix: 's:' }), hide = await this.hidden();
    const traces = (await tracesNear(this.env, pos.lat, pos.lng)).filter((t) => t.special || !hide.has(latLngToCell(t.lat, t.lng, 10))).map((t) => {
      const last = scans.get('s:' + t.id) ?? 0;
      return { id: t.id, name: t.name, kind: t.kind, lat: t.lat, lng: t.lng, star: !!t.star, special: !!t.special, formation: t.formation, dist_m: t.dist_m, scan_in_ms: Math.max(0, last + r.scanCd - now) };
    });
    return json({ pos, range_m: r.scanRange, wide_range_m: r.wide, cooldown_ms: r.scanCd, server_time: now, traces });
  }

  // DT-31/32: scan a trace within range once per cooldown → items (a guaranteed one in turn, sometimes a second) and sometimes an egg
  private async scan(b: { trace?: unknown }): Promise<Response> {
    const id = str(b.trace), now = Date.now(), r = this.rules();
    const t = await traceById(this.env, id);
    if (!t) return json({ error: 'no_trace' }, 404);
    const pos = await this.ctx.storage.get<Fix>('pos');
    if (!pos || now - pos.t > r.fresh) return json({ error: 'stale_position', fresh_ms: r.fresh }, 409);
    const fast = await this.tooFast(now);
    if (fast) return fast;
    const d = metres(pos, t), range = t.special ? r.wide : r.scanRange;
    if (d > range) return json({ error: 'too_far', dist_m: Math.round(d), range_m: range }, 403);
    const last = (await this.ctx.storage.get<number>('s:' + id)) ?? 0;
    if (now - last < r.scanCd) return json({ error: 'cooldown', retry_in_ms: last + r.scanCd - now }, 429);
    const inv = await this.inv(), eggs = await this.eggs();
    const n = ((await this.ctx.storage.get<number>('scans')) ?? 0) + 1;
    const got: Partial<Inv> = {};
    const give = (it: Item) => { inv[it]++; got[it] = (got[it] ?? 0) + 1; };
    give(ITEMS[(n - 1) % ITEMS.length]);                                           // a guaranteed item, in turn
    if (Math.random() < 0.5) give(ITEMS[Math.floor(Math.random() * ITEMS.length)]); // and sometimes another
    let egg: Egg | null = null;
    const lim = await this.limits();
    if (eggs.length < lim.eggMax && Math.random() < (t.special ? 0.5 : r.eggChance)) {
      const list = await speciesAll(this.env), cell = latLngToCell(t.lat, t.lng, 10);
      const biome = biomeOf(await zonesFor(this.env, [cellToParent(cell, 6)]), cell);
      const pool = t.special ? list.filter((s) => s.formation === t.formation) : list.filter((s) => (s.biomes || 'g').split(',').includes(biome));
      const from = pool.length ? pool : list, sp = from[Math.floor(Math.random() * from.length)];
      if (sp) { egg = { id: crypto.randomUUID().slice(0, 8), species: sp.id, km: EGG_KM[sp.rarity], m: 0, got_at: now, inc: null }; eggs.push(egg); }
    }
    await this.ctx.storage.put({ inv, eggs, scans: n, ['s:' + id]: now });
    await this.bump('scan', 1, now);
    const progress = await this.addXp(XP.scan);
    return json({ ok: true, trace: id, items: got, egg: egg ? { id: egg.id, km: egg.km } : null, inv: await this.inv(), eggs_count: eggs.length, eggs_max: lim.eggMax, scan_in_ms: r.scanCd, progress });
  }

  // DT-32: the bag — items, eggs (with their walked distance), what hatched since the last look
  private async bag(clearHatched = false): Promise<Response> {
    const r = this.rules(), inv = await this.inv(), eggs = await this.eggs(), now = Date.now(), lim = await this.limits();
    const hatched = (await this.ctx.storage.get<Hatched[]>('hatched')) ?? [];
    if (clearHatched && hatched.length) await this.ctx.storage.delete('hatched');
    return json({ inv, incubators: lim.incubators, eggs_max: lim.eggMax, gems: (await this.ctx.storage.get<number>('gems')) ?? 0, max_kmh: r.eggKmh, server_time: now,
      eggs: eggs.map((e) => ({ id: e.id, km: e.km, m: Math.round(e.m), need_m: e.km * r.mPerKm, progress: Math.min(1, e.m / (e.km * r.mPerKm)), incubating: !!e.inc, got_at: e.got_at })),
      hatched });
  }

  private async incubate(b: { egg?: unknown }): Promise<Response> {
    const id = str(b.egg), eggs = await this.eggs(), lim = await this.limits();
    const e = eggs.find((x) => x.id === id);
    if (!e) return json({ error: 'no_egg' }, 404);
    if (e.inc) return json({ error: 'already_incubating' }, 409);
    if (eggs.filter((x) => x.inc).length >= lim.incubators) return json({ error: 'incubator_busy', incubators: lim.incubators }, 409);
    e.inc = Date.now();
    await this.ctx.storage.put('eggs', eggs);
    return this.bag();
  }

  // DT-41: "are you a passenger?" — no calming, digging or scanning while the last accepted fix was faster than MOVE_LOCK_KMH
  private async tooFast(now: number): Promise<Response | null> {
    const sp = await this.ctx.storage.get<{ kmh: number; t: number }>('speed'), lock = this.rules().lock;
    if (sp && now - sp.t < 60_000 && sp.kmh > lock) return json({ error: 'moving_fast', speed_kmh: Math.round(sp.kmh), max_kmh: lock }, 409);
    return null;
  }

  // DT-43: danger reports — hidden for the reporter at once; closed for everyone at REPORT_CLOSE different reporters
  private async hidden(): Promise<Set<string>> { return new Set((await this.ctx.storage.get<string[]>('hide')) ?? []); }
  private async report(b: Record<string, unknown>, player: string): Promise<Response> {
    const lat = num(b.lat), lng = num(b.lng), kind = str(b.kind), note = str(b.note).trim().slice(0, 200), now = Date.now(), r = this.rules();
    if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) return json({ error: 'bad_position' }, 400);
    if (!REPORT_KINDS.includes(kind)) return json({ error: 'bad_kind', kinds: REPORT_KINDS }, 400);
    const pos = await this.ctx.storage.get<Fix>('pos');
    if (!pos || now - pos.t > 30 * 60_000) return json({ error: 'stale_position' }, 409);
    if (metres(pos, { lat, lng }) > 300) return json({ error: 'too_far', range_m: 300 }, 403);
    const day = bkkDay(now), countKey = 'rep:' + day, count = (await this.ctx.storage.get<number>(countKey)) ?? 0;
    if (count >= r.reportsPerDay) return json({ error: 'too_many_reports', per_day: r.reportsPerDay }, 429);
    const cell = latLngToCell(lat, lng, 10), hide = await this.hidden();
    hide.add(cell);
    await this.ctx.storage.put({ hide: [...hide].slice(-300), [countKey]: count + 1 });
    if (!player) return json({ error: 'server_error' }, 500);
    const at = new Date(now).toISOString();
    await this.env.DB.prepare('insert into reports (player_id, cell, lat, lng, kind, note, at) values (?, ?, ?, ?, ?, ?, ?)').bind(player, cell, lat, lng, kind, note || null, at).run();
    const row = await this.env.DB.prepare("select count(distinct player_id) as n, group_concat(distinct kind) as kinds from reports where cell = ? and status = 'open'").bind(cell).first<{ n: number; kinds: string }>();
    const reporters = row?.n ?? 1, closedAll = reporters >= r.reportClose;
    if (closedAll) {
      const r6 = cellToParent(cell, 6);
      await this.env.DB.prepare("insert or ignore into closed_cells (cell, r6, reason, source, at) values (?, ?, ?, 'reports', ?)").bind(cell, r6, 'reports: ' + (row?.kinds ?? kind), at).run();
      forget(r6);
    }
    return json({ ok: true, cell, hidden_for_you: true, reporters, closed_for_all: closedAll });
  }

  // DT-42: daily missions — 'walk' every day + two of calm/dig/scan (the one left out rotates daily)
  private today(now: number): { day: string; ids: MissionId[] } {
    const day = bkkDay(now), n = Math.floor((now + 7 * 3600_000) / 86_400_000), others: MissionId[] = ['calm', 'dig', 'scan'];
    return { day, ids: ['walk', ...others.filter((_, i) => i !== n % 3)] };
  }
  private target(id: MissionId): number { return id === 'walk' ? this.rules().walkM : id === 'calm' ? 3 : id === 'scan' ? 3 : 1; }
  private async bump(kind: MissionId, n: number, now: number) {
    const { day } = this.today(now), key = 'm:' + day, d = (await this.ctx.storage.get<Day>(key)) ?? { walk: 0, calm: 0, dig: 0, scan: 0, claimed: [] };
    d[kind] += n;
    await this.ctx.storage.put(key, d);
  }
  private async missions(now = Date.now()) {
    const { day, ids } = this.today(now), d = (await this.ctx.storage.get<Day>('m:' + day)) ?? { walk: 0, calm: 0, dig: 0, scan: 0, claimed: [] };
    const list = ids.map((id) => { const target = this.target(id), progress = Math.min(target, Math.round(d[id])); return { id, title: MISSION_TH[id], target, progress, done: progress >= target, claimed: d.claimed.includes(id) }; });
    const all = list.every((m) => m.done);
    return { day, missions: list, bonus: { done: all, claimed: d.claimed.includes('bonus'), gems: await this.bonusGems() } };
  }
  private async bonusGems(): Promise<number> {
    const row = await this.env.DB.prepare("select value from config where key = 'bonus_gems'").first<{ value: string }>().catch(() => null);
    return Math.max(0, Math.floor(+(row?.value ?? 0)) || 0);
  }
  private async claim(b: { mission?: unknown }): Promise<Response> {
    const id = str(b.mission), now = Date.now(), r = this.rules(), m = await this.missions(now), key = 'm:' + m.day;
    const d = (await this.ctx.storage.get<Day>(key)) ?? { walk: 0, calm: 0, dig: 0, scan: 0, claimed: [] };
    const one = m.missions.find((x) => x.id === id);
    if (id !== 'bonus' && !one) return json({ error: 'no_mission' }, 404);
    if (id === 'bonus' ? !m.bonus.done : !one!.done) return json({ error: 'not_done' }, 409);
    if (d.claimed.includes(id)) return json({ error: 'already_claimed' }, 409);
    const inv = await this.inv(), eggs = await this.eggs(), got: Partial<Inv> = {}, lim = await this.limits();
    const give = (it: Item) => { inv[it]++; got[it] = (got[it] ?? 0) + 1; };
    let egg: Egg | null = null, gemsGot = 0;
    if (id === 'bonus') gemsGot = await this.bonusGems();
    if (id === 'bonus' && eggs.length < lim.eggMax) {
      const list = await speciesAll(this.env), sp = list[Math.floor(Math.random() * list.length)];
      egg = { id: crypto.randomUUID().slice(0, 8), species: sp.id, km: EGG_KM[sp.rarity], m: 0, got_at: now, inc: null }; eggs.push(egg);
    } else for (let i = 0; i < (id === 'bonus' ? 3 : 2); i++) give(ITEMS[Math.floor(Math.random() * ITEMS.length)]);
    d.claimed.push(id);
    const gems = ((await this.ctx.storage.get<number>('gems')) ?? 0) + gemsGot;
    await this.ctx.storage.put({ [key]: d, inv, eggs, gems });
    const progress = await this.addXp(id === 'bonus' ? XP.bonus : XP.mission);
    return json({ ok: true, mission: id, items: got, egg: egg ? { id: egg.id, km: egg.km } : null, gems_got: gemsGot, gems: (await this.ctx.storage.get<number>('gems')) ?? gems, inv: await this.inv(), ...(await this.missions(now)), progress });
  }

  // P9 (DT-97): heatmap for the numbers page — one count per tracker per ~5 km² area per Bangkok day into D1 (no tracker id
  // there). The areas already counted today stay here and are replaced the next day. At most 20 areas a day (a long ride).
  // P14 footfall: a tracker counts once a day at a partner shop when the server takes a fresh fix within PARTNER_VISIT_M.
  // Which shops counted today stays here (replaced the next day, like heat); D1 partner_days has only the numbers.
  private async visit(fix: Fix, now: number) {
    const near = (await partnersAll(this.env)).filter((p) => metres(fix, p) <= +(this.env.PARTNER_VISIT_M ?? 60) + Math.min(fix.acc, 30));
    if (!near.length) return;
    const day = bkkDay(now), v = (await this.ctx.storage.get<{ day: string; ids: number[] }>('pv')) ?? { day: '', ids: [] };
    if (v.day !== day) { v.day = day; v.ids = []; }
    const fresh = near.filter((p) => !v.ids.includes(p.id)); if (!fresh.length) return;
    v.ids.push(...fresh.map((p) => p.id)); await this.ctx.storage.put('pv', v);
    const hr = Math.floor(now / 3600_000 + 7) % 24; // #dino-partner-portal: the hour of the first counted visit (numbers only)
    await this.env.DB.batch(fresh.flatMap((p) => [this.env.DB.prepare('insert into partner_days (partner_id, day, n) values (?, ?, 1) on conflict (partner_id, day) do update set n = n + 1').bind(p.id, day),
      this.env.DB.prepare('insert into partner_hours (partner_id, day, hour, n) values (?, ?, ?, 1) on conflict (partner_id, day, hour) do update set n = n + 1').bind(p.id, day, hr)])).catch(() => {});
  }

  private async heat(lat: number, lng: number, now: number, player: string) {
    const day = bkkDay(now), cell = latLngToCell(lat, lng, HEAT_RES);
    const h = (await this.ctx.storage.get<{ day: string; cells: string[] }>('heat')) ?? { day: '', cells: [] };
    if (h.day !== day) { h.day = day; h.cells = []; }
    if (h.cells.includes(cell) || h.cells.length >= 20) return;
    h.cells.push(cell);
    await this.ctx.storage.put('heat', h);
    const row = await this.env.DB.prepare('select created_at from players where id = ?').bind(player).first<{ created_at: string }>().catch(() => null);
    const fresh = row?.created_at ? bkkDay(Date.parse(row.created_at)) === day : false;
    await this.env.DB.prepare('insert into heat (day, cell, n, n_new) values (?, ?, 1, ?) on conflict (day, cell) do update set n = n + 1, n_new = n_new + excluded.n_new')
      .bind(day, cell, fresh ? 1 : 0).run().catch(() => {});
  }

  // P9 (DT-98/99): while the tracker shows their character to friends / trackers nearby, the last fix goes to D1 live_pos
  // (at most every 30 s; only the last one — nearby.ts). Turning both off deletes the row (nearby.ts setShare).
  private async share(s: Share, player: string): Promise<Response> {
    const on = !!(s.friends || s.near);
    await this.ctx.storage.put('share', on);
    await this.ctx.storage.delete('liveAt');
    const pos = await this.ctx.storage.get<Fix>('pos');
    if (on && player && pos && Date.now() - pos.t < LIVE_FRESH_MS) await this.live(pos, player);
    return json({ ok: true });
  }
  private async live(fix: Fix, player: string) {
    if (!(await this.ctx.storage.get<boolean>('share'))) return;
    const at = (await this.ctx.storage.get<number>('liveAt')) ?? 0;
    if (Date.now() - at < LIVE_WRITE_MS) return;
    await this.ctx.storage.put('liveAt', Date.now());
    await this.env.DB.prepare('insert into live_pos (player_id, lat, lng, at) values (?, ?, ?, ?) on conflict (player_id) do update set lat = excluded.lat, lng = excluded.lng, at = excluded.at')
      .bind(player, +fix.lat.toFixed(5), +fix.lng.toFixed(5), new Date(fix.t).toISOString()).run().catch(() => {});
  }

  // DEV mode (Kelvin 26 ต.ค. "ทำโหมด DEV ให้ admin ทดสอบเกมแต่ละด่านโดยไม่ต้องออกไปข้างนอก"): an admin's simulated fix
  // (index.ts lets x-dev through for ADMIN_IDS only) skips the too-soon / teleport / speed checks and counts nowhere —
  // no heatmap, no shop footfall, no "near me" sharing, no walking (missions, eggs, XP) unless dev_walk (the walk pad: a 5 km/h step)
  private async pos(b: PosIn, player: string, dev = false): Promise<Response> {
    const lat = num(b.lat), lng = num(b.lng), acc = num(b.acc);
    if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) || !(acc >= 0)) return json({ error: 'bad_position' }, 400);
    const maxAcc = +(this.env.POS_MAX_ACC_M ?? 300), minGap = +(this.env.POS_MIN_INTERVAL_MS ?? 8000);
    const maxKmh = +(this.env.POS_MAX_KMH ?? 150), reset = +(this.env.POS_GAP_RESET_MS ?? 3 * 3600_000);
    if (acc > maxAcc) return json({ error: 'low_accuracy', max_acc_m: maxAcc }, 422);
    const now = Date.now();
    const last = await this.ctx.storage.get<Fix>('pos');
    let moved = 0, kmh = 0, dt = 0;
    if (dev) return this.devPos(lat, lng, acc, last, now, b.dev_walk === true, player);
    if (last && last.dev) { /* back to the real GPS after DEV: the jump is not a teleport */ }
    else if (last) {
      dt = now - last.t;
      if (dt < minGap) return json({ error: 'too_fast', retry_in_ms: minGap - dt }, 429);
      // distance beyond what the two accuracy radii could explain; after a long gap (phone was off, a flight) anything goes
      moved = Math.max(0, metres(last, { lat, lng }) - (last.acc + acc));
      kmh = moved / (dt / 1000) * 3.6;
      if (dt < reset && kmh > maxKmh) return json({ error: 'teleport', speed_kmh: Math.round(kmh), max_kmh: maxKmh }, 409);
    }
    const fix: Fix = { lat, lng, acc: Math.round(acc), t: now }, lock = this.rules().lock;
    await this.ctx.storage.put({ pos: fix, speed: { kmh, t: now } });
    if (player) await this.heat(lat, lng, now, player);
    if (player) await this.live(fix, player);
    if (player && kmh <= lock) await this.visit(fix, now); // P14 footfall (not while driving past)
    // DT-42: walking counts for the daily mission like it warms eggs (≤ EGG_MAX_KMH, no long gaps)
    if (last && moved > 0 && kmh <= this.rules().eggKmh && dt <= this.rules().eggGap) await this.bump('walk', moved, now);
    // DT-32: incubating eggs warm with every walked metre — not when carried faster than EGG_MAX_KMH (a car) or after a long gap
    // P5: with more incubators (DT-50) every egg in one warms at the same time
    const r = this.rules(), eggs = await this.eggs(), warm = eggs.filter((e) => e.inc);
    const counted = !!last && moved > 0 && kmh <= r.eggKmh && dt <= r.eggGap;
    const hatchedNow: Hatched[] = [];
    let eggOut: Record<string, unknown> | null = null;
    if (warm.length) {
      for (const egg of warm) {
        if (counted) egg.m += moved;
        if (egg.m >= egg.km * r.mPerKm && player) {
          await this.env.DB.prepare('insert or ignore into captures (player_id, species_id, rift_id, caught_at, score, how) values (?, ?, ?, ?, 1, ?)')
            .bind(player, egg.species, 'egg:' + egg.id, new Date(now).toISOString(), 'egg').run();
          hatchedNow.push({ species: egg.species, km: egg.km, at: now });
        }
      }
      const left = eggs.filter((e) => !hatchedNow.length || !(e.inc && e.m >= e.km * r.mPerKm));
      const put: Record<string, unknown> = { eggs: left };
      if (hatchedNow.length) put.hatched = [...((await this.ctx.storage.get<Hatched[]>('hatched')) ?? []), ...hatchedNow].slice(-5);
      await this.ctx.storage.put(put);
      const top = left.filter((e) => e.inc).sort((a, b) => b.m / (b.km * r.mPerKm) - a.m / (a.km * r.mPerKm))[0];
      if (top) eggOut = { id: top.id, km: top.km, m: Math.round(top.m), need_m: top.km * r.mPerKm, progress: Math.min(1, top.m / (top.km * r.mPerKm)), counted, warming: left.filter((e) => e.inc).length };
    }
    // DT-80: 1 XP a walked 100 m (counted like the eggs) + 25 for each egg that hatched
    let gain = hatchedNow.length * XP.hatch;
    if (counted) { const xm = ((await this.ctx.storage.get<number>('xpm')) ?? 0) + moved, k = Math.floor(xm / 100); await this.ctx.storage.put('xpm', xm - k * 100); gain += k * XP.walk100; await this.week(0, moved, player); }
    const progress = gain > 0 ? await this.addXp(gain) : undefined;
    return json({ ok: true, moved_m: Math.round(moved), speed_kmh: Math.round(kmh * 10) / 10, next_in_ms: minGap, fast: kmh > lock, egg: eggOut, hatched: hatchedNow[0] ?? null, hatched_all: hatchedNow, progress });
  }
  private async devPos(lat: number, lng: number, acc: number, last: Fix | undefined, now: number, walk: boolean, player: string): Promise<Response> {
    const fix: Fix = { lat, lng, acc: Math.round(Math.min(acc, 30)), t: now, dev: true };
    const moved = last ? metres(last, { lat, lng }) : 0;
    await this.ctx.storage.put({ pos: fix, speed: { kmh: 0, t: now } });
    if (!walk || !last || moved <= 0 || moved > 200) return json({ ok: true, dev: true, moved_m: Math.round(moved), speed_kmh: 0, next_in_ms: 0, fast: false, egg: null, hatched: null, hatched_all: [] });
    // the walk pad: counted like walking at 5 km/h (eggs, the walk mission, XP) so egg and mission stages can be tried too
    await this.bump('walk', moved, now);
    const r = this.rules(), eggs = await this.eggs(), hatchedNow: Hatched[] = [];
    for (const egg of eggs.filter((e) => e.inc)) {
      egg.m += moved;
      if (egg.m >= egg.km * r.mPerKm && player) {
        await this.env.DB.prepare('insert or ignore into captures (player_id, species_id, rift_id, caught_at, score, how) values (?, ?, ?, ?, 1, ?)')
          .bind(player, egg.species, 'egg:' + egg.id, new Date(now).toISOString(), 'egg').run();
        hatchedNow.push({ species: egg.species, km: egg.km, at: now });
      }
    }
    const left = eggs.filter((e) => !(e.inc && e.m >= e.km * r.mPerKm)), put: Record<string, unknown> = { eggs: left };
    if (hatchedNow.length) put.hatched = [...((await this.ctx.storage.get<Hatched[]>('hatched')) ?? []), ...hatchedNow].slice(-5);
    await this.ctx.storage.put(put);
    const top = left.filter((e) => e.inc)[0];
    const progress = hatchedNow.length ? await this.addXp(hatchedNow.length * XP.hatch) : undefined;
    return json({ ok: true, dev: true, moved_m: Math.round(moved), speed_kmh: 5, next_in_ms: 0, fast: false, progress, hatched: hatchedNow[0] ?? null, hatched_all: hatchedNow,
      egg: top ? { id: top.id, km: top.km, m: Math.round(top.m), need_m: top.km * r.mPerKm, progress: Math.min(1, top.m / (top.km * r.mPerKm)), counted: true, warming: left.filter((e) => e.inc).length } : null });
  }
}
