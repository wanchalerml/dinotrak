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
