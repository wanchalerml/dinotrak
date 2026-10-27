// P13 Arena (docs/AR-PVP-PLAN.md ข้อ 2 · rules Kelvin 25 ต.ค. Q28–Q31 · started 27 ต.ค. #dino-next ข้อ 4) — DT-160…165
// Turn-based fights 3 vs 3 from each tracker's own log. Friends anywhere; strangers only at the same team center (station,
// standing within RAID_RANGE_M); under-10s friends only (and there is no chat at all). Both pick a move within 15 s at the
// same time, the server resolves (faster dinosaur first, swaps first of all); no pick = the plain attack. Lost connection:
// back within 60 s or the fight is lost. A win = XP + Arena coins (not amber; amber buys no power) — 5 rewarded fights a day.
// Stats come from the real species data: big = more HP but slow, small hunters fast; habitats make a circle
// (waterside > open fields > forest > waterside; highland/town neutral); species medals 🥉🥈🥇 add a little (3/6/10 %).
// OFF by config (config arena_mode = off | testers | on) until the privacy notice + consent version are updated
// and Kelvin has tried it on 2 phones (#dino-arena-test). testers = admins + config arena_testers.
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';
import type { Species } from './rifts';

export type Elem = 'w' | 'o' | 'f' | 'n';
export type Move = 'normal' | 'diet' | 'guard' | 'special';
export interface Fighter { species: string; hp: number; max: number; atk: number; def: number; spd: number; elem: Elem; diet: string; rare: boolean; tier: number; charge: number }
export const ARENA = { turnMs: 15_000, reconnectMs: 60_000, pickMs: 5 * 60_000, team: 3, rewardsPerDay: 5, maxTurns: 40, chargeNeed: 3,
  win: { xp: 50, coins: 10 }, lose: { xp: 15, coins: 2 }, queueMs: 120_000 };
export const POWER: Record<Exclude<Move, 'guard'>, number> = { normal: 40, diet: 55, special: 90 };
const BEATS: Record<Elem, Elem | null> = { w: 'o', o: 'f', f: 'w', n: null };
export const elemOf = (biomes: string): Elem => (biomes.split(',').find((b) => b === 'w' || b === 'o' || b === 'f') as Elem | undefined) ?? 'n';
export const elemMult = (a: Elem, d: Elem) => (BEATS[a] === d ? 1.3 : BEATS[d] === a ? 0.8 : 1);
/** a species' fighting numbers (+ 3/6/10 % for its 🥉🥈🥇 medal) — the same for everyone, nothing bought */
export function statsOf(sp: Pick<Species, 'id' | 'length_m' | 'diet' | 'rarity' | 'biomes'>, tier = 0): Fighter {
  const size = Math.min(30, Math.max(1, sp.length_m ?? 3)), boost = 1 + ([0, 0.03, 0.06, 0.1][tier] ?? 0), ls = Math.log(1 + size);
  const rb = sp.rarity === 'rare' ? 4 : sp.rarity === 'uncommon' ? 2 : 0;
  const max = Math.round((80 + 25 * ls) * boost);
  return { species: sp.id, hp: max, max, atk: Math.round(((({ meat: 22, fish: 20, omni: 18, plant: 15 } as Record<string, number>)[sp.diet] ?? 17) + rb) * boost),
    def: Math.round(((({ plant: 16, omni: 14, fish: 12, meat: 11 } as Record<string, number>)[sp.diet] ?? 13) + Math.min(5, Math.round(size / 5))) * boost),
    spd: Math.round((Math.max(4, 30 - 8 * ls) + (sp.diet === 'meat' ? 3 : 0)) * boost), elem: elemOf(sp.biomes ?? 'g'), diet: sp.diet, rare: sp.rarity === 'rare', tier, charge: 0 };
}
export function damage(a: Fighter, d: Fighter, move: Exclude<Move, 'guard'>, r: number, guarded: boolean) {
  const power = move === 'special' && a.rare ? 100 : POWER[move];
  return Math.max(1, Math.round(power * (a.atk / d.def) * elemMult(a.elem, d.elem) * (0.9 + 0.2 * r) * 0.3 * (guarded ? 0.5 : 1)));
}
export interface Side { player: string; name: string; team: Fighter[]; active: number }
export type Act = { move: Move } | { swap: number };
export interface Event { side: 0 | 1; kind: 'swap' | 'hit' | 'guard' | 'faint' | 'in' | 'charge_low'; move?: Move; dmg?: number; to?: number; species?: string; elem?: number }
const alive = (s: Side) => s.team.some((f) => f.hp > 0);
/** one turn: swaps first, then the faster active dinosaur (tie: r[0]) · special without 3 charges = a plain attack · a fainted one is replaced by the next alive */
export function resolve(sides: [Side, Side], acts: [Act | null, Act | null], r: number[]): Event[] {
  const ev: Event[] = [], guard = [false, false], ri = (i: number) => r[i % r.length] ?? 0.5;
  const act = acts.map((a, i) => { const s = sides[i]; if (!a) return { move: 'normal' as Move }; if ('swap' in a && !(Number.isInteger(a.swap) && a.swap !== s.active && s.team[a.swap] && s.team[a.swap].hp > 0)) return { move: 'normal' as Move }; return a; });
  act.forEach((a, i) => { if ('swap' in a) { sides[i].active = a.swap; ev.push({ side: i as 0 | 1, kind: 'swap', to: a.swap, species: sides[i].team[a.swap].species }); } });
  act.forEach((a, i) => { if ('move' in a && a.move === 'guard') { guard[i] = true; } });
  const f = (i: number) => sides[i].team[sides[i].active];
  const order = [0, 1].filter((i) => 'move' in act[i]).sort((x, y) => f(y).spd - f(x).spd || (ri(0) < 0.5 ? x - y : y - x));
  let k = 1;
  for (const i of order) {
    const a = act[i] as { move: Move }, me = f(i), them = f(1 - i);
    if (me.hp <= 0 || them.hp <= 0) continue;
    if (a.move === 'guard') { me.charge = Math.min(ARENA.chargeNeed, me.charge + 1); ev.push({ side: i as 0 | 1, kind: 'guard' }); continue; }
    let mv = a.move as Exclude<Move, 'guard'>;
    if (mv === 'special' && me.charge < ARENA.chargeNeed) { ev.push({ side: i as 0 | 1, kind: 'charge_low' }); mv = 'normal'; }
    const dmg = damage(me, them, mv, ri(k++), guard[1 - i]);
    them.hp = Math.max(0, them.hp - dmg); me.charge = mv === 'special' ? 0 : Math.min(ARENA.chargeNeed, me.charge + 1);
    ev.push({ side: i as 0 | 1, kind: 'hit', move: mv, dmg, elem: elemMult(me.elem, them.elem) });
    if (them.hp <= 0) ev.push({ side: (1 - i) as 0 | 1, kind: 'faint', species: them.species });
  }
  sides.forEach((s, i) => { if (s.team[s.active].hp <= 0) { const n = s.team.findIndex((x) => x.hp > 0); if (n >= 0) { s.active = n; ev.push({ side: i as 0 | 1, kind: 'in', to: n, species: s.team[n].species }); } } });
  return ev;
}
export const hpShare = (s: Side) => s.team.reduce((a, f) => a + f.hp, 0) / s.team.reduce((a, f) => a + f.max, 0);

interface Fight { id: string; kind: 'friend' | 'station'; sides: [Side, Side]; phase: 'pick' | 'fight' | 'done'; turn: number; deadline: number; acts: Record<string, Act>;
  winner: string | null; why: string | null; created: number; gone: Record<string, number>; names: [string, string]; kids: [boolean, boolean] }
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const rnd = () => { const a = crypto.getRandomValues(new Uint32Array(4)); return [...a].map((x) => x / 2 ** 32); };

// One Durable Object per fight (ARENA, keyed by the match id): both teams, the turn, the picks — a message at a time.
export class Arena extends DurableObject<Env> {
  private cfg() { const e = this.env as Env & Record<string, string | undefined>; return { turn: +(e.ARENA_TURN_MS ?? ARENA.turnMs), back: +(e.ARENA_RECONNECT_MS ?? ARENA.reconnectMs) }; }
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url), b = req.method === 'POST' ? await req.json<Record<string, unknown>>() : {};
    if (url.pathname === '/init') return this.init(b as never);
    if (url.pathname === '/team') return this.team(b as never);
    if (url.pathname === '/ticket') return this.ticket(String(b.player ?? ''));
    if (url.pathname === '/leave') return this.leave(String(b.player ?? ''));
    if (url.pathname === '/ws') return this.ws(req, url.searchParams.get('ticket') ?? '');
    if (url.pathname === '/state') return json(this.view(await this.get(), String(url.searchParams.get('player') ?? '')));
    return json({ error: 'not_found' }, 404);
  }
  private async get() { return (await this.ctx.storage.get<Fight>('f')) ?? null; }
  private async put(f: Fight) { await this.ctx.storage.put('f', f); }
  /** what one side sees: both teams' numbers (the server decides; nothing secret about the other team once the fight starts) */
  private view(f: Fight | null, player = '') {
    if (!f) return { error: 'no_fight' };
    const me = f.sides.findIndex((s) => s.player === player);
    return { id: f.id, kind: f.kind, phase: f.phase, turn: f.turn, deadline: f.deadline, me, winner: f.winner, why: f.why, names: f.names,
      picked: f.sides.map((s) => s.team.length > 0), sides: f.phase === 'pick' ? f.sides.map((s, i) => (i === me ? s : { ...s, team: [] })) : f.sides,
      waiting: Object.keys(f.acts).includes(player), now: Date.now() };
  }
  private async init(b: { id: string; kind: Fight['kind']; players: [string, string]; names: [string, string]; kids: [boolean, boolean] }) {
    if (await this.get()) return json({ ok: true, again: true });
    const now = Date.now();
    const f: Fight = { id: b.id, kind: b.kind, sides: [{ player: b.players[0], name: b.names[0], team: [], active: 0 }, { player: b.players[1], name: b.names[1], team: [], active: 0 }],
      phase: 'pick', turn: 0, deadline: now + ARENA.pickMs, acts: {}, winner: null, why: null, created: now, gone: {}, names: b.names, kids: b.kids };
    await this.put(f); await this.ctx.storage.setAlarm(f.deadline);
    return json({ ok: true });
  }
  // the Worker checked the 3 species are in the tracker's log and worked out their numbers (statsOf) before this
  private async team(b: { player: string; team: Fighter[] }) {
    const f = await this.get(); if (!f) return json({ error: 'no_fight' }, 404);
    const i = f.sides.findIndex((s) => s.player === b.player); if (i < 0) return json({ error: 'not_in_fight' }, 403);
    if (f.phase !== 'pick') return json({ error: 'already_started' }, 409);
    f.sides[i].team = b.team; f.sides[i].active = 0;
    if (f.sides.every((s) => s.team.length === ARENA.team)) { f.phase = 'fight'; f.turn = 1; f.deadline = Date.now() + this.cfg().turn; await this.ctx.storage.setAlarm(f.deadline); }
    await this.put(f); this.broadcast(f, 'state');
    return json({ ok: true, ...this.view(f, b.player) });
  }
  private async ticket(player: string) {
    const f = await this.get(); if (!f || !f.sides.some((s) => s.player === player)) return json({ error: 'not_in_fight' }, 403);
    const t = crypto.randomUUID(), tk = (await this.ctx.storage.get<Record<string, { p: string; exp: number }>>('tickets')) ?? {}, now = Date.now();
    for (const [k, v] of Object.entries(tk)) if (v.exp < now) delete tk[k];
    tk[t] = { p: player, exp: now + 120_000 }; await this.ctx.storage.put('tickets', tk);
    return json({ ok: true, ticket: t });
  }
  private async ws(req: Request, ticket: string) {
    if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'websocket_expected' }, 426);
    const tk = (await this.ctx.storage.get<Record<string, { p: string; exp: number }>>('tickets')) ?? {}, t = tk[ticket];
    if (!t || t.exp < Date.now()) return json({ error: 'bad_ticket' }, 403);
    delete tk[ticket]; await this.ctx.storage.put('tickets', tk);
    const pair = new WebSocketPair(); this.ctx.acceptWebSocket(pair[1], [t.p]);
    const f = await this.get();
    if (f && f.gone[t.p]) { delete f.gone[t.p]; await this.put(f); } // back within 60 s
    pair[1].send(JSON.stringify({ type: 'state', ...this.view(f, t.p) }));
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  private broadcast(f: Fight, type: string, extra: Record<string, unknown> = {}) {
    for (const w of this.ctx.getWebSockets()) { const p = this.ctx.getTags(w)[0]; try { w.send(JSON.stringify({ type, ...this.view(f, p), ...extra })); } catch { /* gone */ } }
  }
  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const player = this.ctx.getTags(ws)[0];
    let m: { type?: string; turn?: number; move?: Move; swap?: number };
    try { m = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch { return; }
    if (m.type !== 'act') return;
    const f = await this.get(); if (!f || f.phase !== 'fight' || m.turn !== f.turn) return;
    if (!f.sides.some((s) => s.player === player) || f.acts[player]) return;
    const act: Act | null = typeof m.swap === 'number' ? { swap: m.swap } : (['normal', 'diet', 'guard', 'special'] as Move[]).includes(m.move as Move) ? { move: m.move as Move } : null;
    if (!act) return;
    f.acts[player] = act;
    if (f.sides.every((s) => f.acts[s.player])) await this.step(f); else { await this.put(f); this.broadcast(f, 'state'); }
  }
  async webSocketClose(ws: WebSocket, code: number) {
    const p = this.ctx.getTags(ws)[0], f = await this.get();
    if (f && f.phase !== 'done' && !this.ctx.getWebSockets(p).some((w) => w !== ws)) {
      f.gone[p] = Date.now(); await this.put(f);
      const next = Math.min(f.deadline, f.gone[p] + this.cfg().back); const cur = await this.ctx.storage.getAlarm();
      if (!cur || next < cur) await this.ctx.storage.setAlarm(next);
    }
    try { ws.close(code, 'bye'); } catch { /* closed */ }
  }
  private async step(f: Fight) {
    const acts = f.sides.map((s) => f.acts[s.player] ?? null) as [Act | null, Act | null];
    const events = resolve(f.sides, acts, rnd());
    f.acts = {};
    const out = f.sides.map((s) => !alive(s));
    if (out[0] || out[1] || f.turn >= ARENA.maxTurns) {
      const w = out[0] && !out[1] ? 1 : out[1] && !out[0] ? 0 : hpShare(f.sides[0]) >= hpShare(f.sides[1]) ? 0 : 1;
      await this.finish(f, w, out[0] || out[1] ? 'ko' : 'turns', events); return;
    }
    f.turn++; f.deadline = Date.now() + this.cfg().turn; await this.put(f); await this.ctx.storage.setAlarm(f.deadline);
    this.broadcast(f, 'turn', { events });
  }
  private async leave(player: string) {
    const f = await this.get(); if (!f || f.phase === 'done') return json({ ok: true });
    const i = f.sides.findIndex((s) => s.player === player); if (i < 0) return json({ error: 'not_in_fight' }, 403);
    if (f.phase === 'pick') { f.phase = 'done'; f.why = 'cancelled'; await this.put(f); this.broadcast(f, 'end'); await this.record(f, null); return json({ ok: true }); }
    await this.finish(f, 1 - i, 'left', []); return json({ ok: true });
  }
  async alarm() {
    const f = await this.get(); if (!f || f.phase === 'done') return;
    const now = Date.now();
    for (const [p, at] of Object.entries(f.gone)) if (now - at >= this.cfg().back && !this.ctx.getWebSockets(p).length) { await this.finish(f, f.sides.findIndex((s) => s.player !== p), 'gone', []); return; }
    if (f.phase === 'pick' && now >= f.deadline) { f.phase = 'done'; f.why = 'no_team'; await this.put(f); this.broadcast(f, 'end'); await this.record(f, null); return; }
    if (f.phase === 'fight' && now >= f.deadline) { await this.step(f); return; }
    const gone = Object.values(f.gone).map((t) => t + this.cfg().back);
    await this.ctx.storage.setAlarm(Math.min(f.deadline, ...gone));
  }
  private async finish(f: Fight, w: number, why: string, events: Event[]) {
    f.phase = 'done'; f.winner = f.sides[w].player; f.why = why; await this.put(f);
    const rewards = await Promise.all(f.sides.map((s, i) => this.env.PLAYER.get(this.env.PLAYER.idFromName(s.player)).fetch('https://player/arena/reward', { method: 'POST', body: JSON.stringify({ match: f.id, win: i === w }), headers: { 'x-player': s.player } })
      .then((r) => r.json<Record<string, unknown>>()).catch(() => ({}))));
    for (const ws of this.ctx.getWebSockets()) { const p = this.ctx.getTags(ws)[0], i = f.sides.findIndex((s) => s.player === p); try { ws.send(JSON.stringify({ type: 'end', ...this.view(f, p), events, reward: rewards[i] ?? null })); } catch { /* gone */ } }
    await this.record(f, f.winner);
  }
  private async record(f: Fight, winner: string | null) {
    await this.env.DB.prepare("update arena_matches set status = 'done', winner = ?, why = ?, ended_at = ? where id = ?").bind(winner, f.why, new Date().toISOString(), f.id).run().catch(() => {});
  }
}
