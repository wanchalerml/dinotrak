// Calming (DT-22/23): no throwing. The page plays the dinosaur's heartbeat; the tracker taps along.
// The server makes the beats, keeps them, and scores the taps itself — the page never says "caught".
// Closer = calmer ("ยิ่งใกล้ รอยแยกยิ่งนิ่ง"): within NEAR_M the timing window widens.
import type { Rarity, Species } from './rifts';

export const TOL_MS: Record<Rarity, number> = { common: 160, uncommon: 130, rare: 110 };
export const NEED: Record<Rarity, number> = { common: 0.5, uncommon: 0.65, rare: 0.8 };
export const NEAR_M = 15, NEAR_BONUS_MS = 40;
const FIRST_MS = 900, TAIL_MS = 400, MIN_GAP_MS = 350;

/** Beat times (ms from the start) for one attempt: the species' rhythm, made irregular by its wobble. */
export function makeBeats(sp: Pick<Species, 'bpm' | 'wobble'>, durationMs: number, rand: () => number = Math.random): number[] {
  const period = 60_000 / Math.max(20, sp.bpm), out: number[] = [];
  for (let t = FIRST_MS; t <= durationMs - TAIL_MS;) {
    out.push(Math.round(t));
    t += Math.max(MIN_GAP_MS, period * (1 + sp.wobble * (2 * rand() - 1)));
  }
  return out;
}

// Kelvin 25 ต.ค. "ใช้เวลาฝึกไดโนประมาณ 3-5 นาที แนว RPG" + "ตัวง่าย 2 ด่าน ตัวกลาง 3-4 ด่าน ตัวยาก 5-6 ด่าน": one attempt = a boss
// fight of several phases of CALM_MS each with a short breather; the heart speeds up phase by phase.
// DT-179 (Kelvin 30 ต.ค. "ลดเวลาในแต่ละด่านลงครึ่งนึง"): a phase is 25 s (was 50 s) →
// common 2 phases ≈ 1 min · uncommon 3–4 ≈ 1½–2 min · rare 5–6 ≈ 2½–3 min (the count is drawn per attempt)
export const PHASES: Record<Rarity, [number, number]> = { common: [2, 2], uncommon: [3, 4], rare: [5, 6] };
export const phaseCount = (r: Rarity, rand: () => number = Math.random) => PHASES[r][0] + Math.floor(rand() * (PHASES[r][1] - PHASES[r][0] + 1));
// #สุ่มเกมด่าน (Kelvin 29 Oct "ตอนนี้ minigame ฝึกไดโนทั้ง 6 ด่าน เป็นเกมส์เดียวกันหมดหรือหลากหลายเกมส์สุ่มด่านกัน"): every phase shows one of
// four games, but all of them are the same thing to the server — one action at each beat, judged by its time (scoreTaps):
// heart = tap the heart · target = tap the target that pops up · hold = hold the heart, let go on the beat · swipe = swipe the arrow's way.
// Phase 1 is always the heart (the one the tutorial teaches); later phases are drawn, never the same game twice in a row.
// DT-195 (Kelvin 6 พ.ย. "เปลี่ยนเกมส์นี้ออก [กดค้าง] หาเกมส์อื่นใส่แทน และเพิ่มเกมส์มาใหม่อีก 5 รูปแบบ ที่เล่นง่าย สนุกและเพลินๆ"): hold out ·
// feed (tap the heart as the food lands) · drum (tap the lit one of 2 drums) · stars (tap the lane a star falls into, of 3) · bubble (tap the
// rising bubble) · color (tap the button of the colour shown, of 3) · pet (stroke the heart). Which pad is right comes from the attempt id
// (the page, like the swipe direction) — the server still judges the time of each action only.
export const GAMES = ['heart', 'target', 'swipe', 'feed', 'drum', 'stars', 'bubble', 'color', 'pet'] as const;
export type Game = (typeof GAMES)[number];
export interface Phase { start: number; end: number; game: Game }
/** The game of each phase · `forced` (CALM_GAMES, tests) cycles a fixed list instead. */
export function pickGames(n: number, rand: () => number = Math.random, forced: Game[] = []): Game[] {
  const out: Game[] = [];
  for (let k = 0; k < n; k++) {
    if (forced.length) { out.push(forced[k % forced.length]); continue; }
    if (k === 0) { out.push('heart'); continue; }
    const pool = GAMES.filter((g) => g !== out[k - 1]);
    out.push(pool[Math.floor(rand() * pool.length)]);
  }
  return out;
}
// DT-178 (Kelvin 30 ต.ค. "ปรับความยากของแต่ละด่านลดลง สำหรับ 10 Level แรก"): `ease` 0…1 (the beginner help) makes every phase gentler —
// a slower heart (up to −25 %), a steadier one (wobble up to −50 %) and no speeding up from phase to phase at full help.
export const EASE = { bpm: 0.25, wobble: 0.5 };
/** All beats of a phased attempt (ms from the start) + where each phase starts and ends. */
export function makePhased(sp: Pick<Species, 'bpm' | 'wobble'>, phaseMs: number, n: number, gapMs: number, rand: () => number = Math.random, forced: Game[] = [], ease = 0): { beats: number[]; phases: Phase[]; duration: number } {
  const beats: number[] = [], phases: Phase[] = [], games = pickGames(Math.max(1, n), rand, forced);
  const e = Math.max(0, Math.min(1, ease)), bpm = sp.bpm * (1 - EASE.bpm * e), wobble = sp.wobble * (1 - EASE.wobble * e);
  let t0 = 0;
  for (let k = 0; k < Math.max(1, n); k++) {
    const own = makeBeats({ bpm: bpm * (1 + 0.12 * (1 - e) * k), wobble: Math.min(0.5, wobble * (1 + 0.15 * (1 - e) * k)) }, phaseMs, rand);
    for (const b of own) beats.push(t0 + b);
    phases.push({ start: t0, end: t0 + phaseMs, game: games[k] });
    t0 += phaseMs + gapMs;
  }
  return { beats, phases, duration: t0 - gapMs };
}

/** Share of beats hit within ±tol (each tap counts once), minus half a beat for every stray tap. 0…1. */
export function scoreTaps(beats: number[], taps: number[], tol: number): number {
  if (!beats.length) return 0;
  const left = [...taps].sort((a, b) => a - b);
  let hits = 0;
  for (const b of beats) {
    let best = -1;
    for (let i = 0; i < left.length; i++) if (Math.abs(left[i] - b) <= tol && (best < 0 || Math.abs(left[i] - b) < Math.abs(left[best] - b))) best = i;
    if (best >= 0) { hits++; left.splice(best, 1); }
  }
  return Math.max(0, Math.min(1, (hits - 0.5 * left.length) / beats.length));
}

// Digging (DT-28): some rifts carry a fossil instead of a live animal. A grid of soil, LAYERS deep; a tap removes one
// layer; tapping a bone that is already bare cracks it ("ขุดแรงเกินไป กระดูกแตก"). The server makes the bones and
// replays the tap log itself — done = every bone cell bare within DIG_MS, with no more cracks than allowed.
export const DIG = { cols: 6, rows: 8, layers: 2 } as const;
export const BONES: Record<Rarity, number> = { common: 6, uncommon: 8, rare: 10 };
export const CRACKS_OK: Record<Rarity, number> = { common: 2, uncommon: 1, rare: 1 };

/** A connected skeleton of n cells grown from near the middle of the grid. */
export function makeBones(n: number, rand: () => number = Math.random): number[] {
  const { cols, rows } = DIG, at = (c: number, r: number) => r * cols + c;
  const set = new Set([at(Math.floor(cols / 2) - (rand() < 0.5 ? 1 : 0), Math.floor(rows / 2) - (rand() < 0.5 ? 1 : 0))]);
  for (let guard = 0; set.size < Math.min(n, cols * rows) && guard < 10_000; guard++) {
    const from = [...set][Math.floor(rand() * set.size)], c = from % cols, r = Math.floor(from / cols);
    const [dc, dr] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rand() * 4)];
    if (c + dc >= 0 && c + dc < cols && r + dr >= 0 && r + dr < rows) set.add(at(c + dc, r + dr));
  }
  return [...set].sort((a, b) => a - b);
}

/** Replay the taps ([ms, cell]) on a fresh grid. */
export function scoreDig(bones: number[], taps: [number, number][], layers: number = DIG.layers): { cleared: number; cracks: number } {
  const dirt = new Array<number>(DIG.cols * DIG.rows).fill(layers), bone = new Set(bones);
  let cracks = 0;
  for (const [, i] of taps) { if (dirt[i] > 0) dirt[i]--; else if (bone.has(i)) cracks++; }
  return { cleared: bones.filter((i) => dirt[i] === 0).length, cracks };
}
