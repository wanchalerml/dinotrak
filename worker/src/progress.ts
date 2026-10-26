// P8 (DT-80…86): systems taken from AaiixZ (Kelvin 24 ต.ค. 2569). Spec: docs/SPEC.md
// levels/check-in live in the Player object (player.ts); this file: progress view, invite links, tutorial, sources, feedback
import { type Env, HttpError } from './env';
import { noteDevice } from './contest';
import { byCode, noKids, profile } from './social';

const playerObj = (env: Env, id: string) => env.PLAYER.get(env.PLAYER.idFromName(id));
async function body<T = Record<string, unknown>>(req: Request): Promise<T> { try { return await req.json<T>(); } catch { throw new HttpError(400, 'bad_json'); } }
const grant = (env: Env, id: string, g: unknown) => playerObj(env, id).fetch('https://player/grant', { method: 'POST', body: JSON.stringify(g), headers: { 'x-player': id } }).then((r) => r.json<Record<string, unknown>>());
const bkkDayStart = (t: number) => new Date(Math.floor((t + 7 * 3600_000) / 86_400_000) * 86_400_000 - 7 * 3600_000).toISOString();

export const REF_HOURS = 48, TUT_DONE = 5, TUT_SKIP = 9;
export const TUT_GIFT = { items: { food_plant: 1, food_meat: 1, brush: 1 }, gems: 10 };

// GET /v1/progress — level/xp/title + daily check-in (Player object) + tutorial step + my invites
export async function progress(env: Env, me: string) {
  const p = await profile(env, me);
  const r = await playerObj(env, me).fetch('https://player/progress', { headers: { 'x-player': me } }).then((x) => x.json<Record<string, unknown>>());
  const row = await env.DB.prepare('select tut, created_at from players where id = ?').bind(me).first<{ tut: number; created_at: string }>();
  const invited = await env.DB.prepare('select p.name, p.level, r.rewarded_at from referrals r join players p on p.id = r.invitee where r.inviter = ? order by r.at desc limit 30').bind(me).all<{ name: string; level: number; rewarded_at: string | null }>();
  const mine = await env.DB.prepare('select 1 from referrals where invitee = ?').bind(me).first();
  const canClaim = !mine && p.age_band !== 'u10' && !!row && Date.now() - Date.parse(row.created_at) < REF_HOURS * 3600_000;
  return { ...r, name: p.name, tutorial: row?.tut ?? 0, kids: p.age_band === 'u10',
    invite: { code: p.friend_code, list: invited.results.map((x) => ({ name: x.name, level: x.level, rewarded: !!x.rewarded_at })), can_claim: canClaim, rules: { hours: REF_HOURS, level: 3, gems: 10, max: 30 } } };
}

// POST /v1/referral {code} — within 48 h of joining: become friends with whoever invited me (+2 food now; both rewarded at my level 3)
export async function claimReferral(env: Env, req: Request, me: string) {
  const b = await body(req), mine = await profile(env, me); noKids(mine);
  const row = await env.DB.prepare('select created_at from players where id = ?').bind(me).first<{ created_at: string }>();
  if (!row || Date.now() - Date.parse(row.created_at) > REF_HOURS * 3600_000) throw new HttpError(409, 'invite_too_late');
  const them = await byCode(env, b.code);
  if (them.id === me) throw new HttpError(400, 'own_code');
  if (await env.DB.prepare('select 1 from referrals where invitee = ?').bind(me).first()) throw new HttpError(409, 'already_invited');
  if (await env.DB.prepare('select 1 from referrals where invitee = ? and inviter = ?').bind(them.id, me).first()) throw new HttpError(409, 'invite_loop');
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare('insert into referrals (invitee, inviter, at) values (?, ?, ?)').bind(me, them.id, now),
    env.DB.prepare("insert or replace into friends (a, b, status, at) values (?, ?, 'accepted', ?)").bind(me, them.id, now),
    env.DB.prepare("insert or replace into friends (a, b, status, at) values (?, ?, 'accepted', ?)").bind(them.id, me, now),
  ]);
  await noteDevice(env, me, b.dev); // แข่งชวนเพื่อน: 1 เครื่อง = 1 คน (รหัสสุ่มของหน้าเกม เก็บเป็น HMAC เฉพาะช่วงแข่ง)
  const g = await grant(env, me, { items: { food_plant: 1, food_meat: 1 } });
  return { ok: true, name: them.name, items: g.items, inv: g.inv };
}

// POST /v1/tutorial {step} — forward only · 5 = finished (the gift, once) · 9 = skipped (no gift)
export async function tutorial(env: Env, req: Request, me: string) {
  const b = await body<{ step?: unknown }>(req), step = typeof b.step === 'number' ? Math.floor(b.step) : NaN;
  if (!(step >= 1 && step <= TUT_DONE) && step !== TUT_SKIP) throw new HttpError(400, 'bad_step');
  const row = await env.DB.prepare('select tut from players where id = ?').bind(me).first<{ tut: number }>();
  if (!row) throw new HttpError(403, 'consent_required');
  if (row.tut >= TUT_DONE || step <= row.tut) return { tutorial: row.tut };
  const r = await env.DB.prepare('update players set tut = ? where id = ? and tut = ?').bind(step, me, row.tut).run();
  if (step === TUT_DONE && r.meta.changes) { const g = await grant(env, me, TUT_GIFT); return { tutorial: step, gift: { items: g.items, gems: g.gems_got }, gems: g.gems, inv: g.inv }; }
  return { tutorial: step };
}

// #dino-first60 (Kelvin 27 ต.ค.): the dinosaur calmed in the sign-in-free demo ("เล่นเลย") goes into the log after sign-in + consent —
// once, only before the tracker's first catch. The server picks the species (the page only says "I won the demo"); the tutorial
// then skips its own first dinosaur and goes on to "open your log". POST /v1/tutorial/demo
export const DEMO_SPECIES = 'minimocursor';
export async function demoClaim(env: Env, me: string) {
  const row = await env.DB.prepare('select tut from players where id = ?').bind(me).first<{ tut: number }>();
  if (!row) throw new HttpError(403, 'consent_required');
  const any = await env.DB.prepare('select 1 as x from captures where player_id = ? limit 1').bind(me).first();
  if (row.tut >= 3 || any) return { claimed: false, tutorial: row.tut };
  const sp = await env.DB.prepare('select id from species where id = ?').bind(DEMO_SPECIES).first<{ id: string }>();
  if (!sp) return { claimed: false, tutorial: row.tut };
  await env.DB.batch([
    env.DB.prepare("insert or ignore into captures (player_id, species_id, rift_id, caught_at, score, how) values (?, ?, ?, ?, 1, 'calm')").bind(me, sp.id, 'demo~' + me.slice(0, 8), new Date().toISOString()),
    env.DB.prepare('update players set tut = 3 where id = ? and tut < 3').bind(me),
  ]);
  return { claimed: true, species: sp.id, tutorial: 3 };
}

// POST /v1/me/source {source, medium, campaign} — the first visit's utm / friend link, once, within a day of joining
const tidy = (v: unknown) => (typeof v === 'string' ? v.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 60) : '');
export async function setSource(env: Env, req: Request, me: string) {
  const b = await body(req), src = { source: tidy(b.source) || 'direct', medium: tidy(b.medium), campaign: tidy(b.campaign) };
  const r = await env.DB.prepare('update players set src = ? where id = ? and src is null and created_at > ?').bind(JSON.stringify(src), me, new Date(Date.now() - 86_400_000).toISOString()).run();
  return { ok: true, saved: !!r.meta.changes };
}

// POST /v1/feedback {kind, text, ctx} — 5 a Bangkok day · no under-10s · the page attaches device context (no position)
const CTX_KEYS = ['w', 'h', 'dpr', 'lang', 'os', 'browser', 'chat', 'app', 'ver', 'gps', 'map', 'tut', 'level', 'd3'];
export async function feedback(env: Env, req: Request, me: string) {
  const b = await body(req), p = await profile(env, me); noKids(p);
  const kind = b.kind, text = typeof b.text === 'string' ? b.text.trim().slice(0, 500) : '';
  if (kind !== 'bug' && kind !== 'idea' && kind !== 'other') throw new HttpError(400, 'bad_kind');
  if (!text) throw new HttpError(400, 'empty');
  const n = await env.DB.prepare('select count(*) as n from feedback where player_id = ? and at >= ?').bind(me, bkkDayStart(Date.now())).first<{ n: number }>();
  if ((n?.n ?? 0) >= 5) throw new HttpError(429, 'too_many_feedback');
  const c = (b.ctx && typeof b.ctx === 'object' ? b.ctx : {}) as Record<string, unknown>, ctx: Record<string, unknown> = {};
  for (const k of CTX_KEYS) { const v = c[k]; if (typeof v === 'number' && Number.isFinite(v)) ctx[k] = v; else if (typeof v === 'string') ctx[k] = v.slice(0, 80); else if (typeof v === 'boolean') ctx[k] = v; }
  await env.DB.prepare('insert into feedback (player_id, at, kind, text, ctx) values (?, ?, ?, ?, ?)').bind(me, new Date().toISOString(), kind, text, JSON.stringify(ctx)).run();
  return { ok: true };
}
// admin: GET /v1/admin/feedback?status=new · POST /v1/admin/feedback {id, status, note}
export async function feedbackList(env: Env, url: URL) {
  const st = url.searchParams.get('status');
  const rows = await env.DB.prepare(`select f.id, substr(f.player_id, 1, 8) as player, f.at, f.kind, f.text, f.ctx, f.status, f.note, p.level, p.tut from feedback f left join players p on p.id = f.player_id ${st ? 'where f.status = ?' : ''} order by f.id desc limit 100`)
    .bind(...(st ? [st] : [])).all<Record<string, unknown>>();
  return { items: rows.results.map((r) => ({ ...r, ctx: r.ctx ? JSON.parse(String(r.ctx)) : {} })) };
}
export async function feedbackSet(env: Env, req: Request) {
  const b = await body(req), id = Math.floor(Number(b.id)), status = b.status, note = typeof b.note === 'string' ? b.note.slice(0, 300) : null;
  if (!(id > 0) || (status !== 'new' && status !== 'seen' && status !== 'done')) throw new HttpError(400, 'bad_input');
  const r = await env.DB.prepare('update feedback set status = ?, note = coalesce(?, note) where id = ?').bind(status, note, id).run();
  if (!r.meta.changes) throw new HttpError(404, 'not_found');
  return { ok: true };
}
