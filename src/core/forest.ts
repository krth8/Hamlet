import { SIDE, TILE, TILES, middle } from './grid';
import { hash, rng } from './math';
import { era, wild, wooded } from './wild';

export interface WildTree {
  x: number;
  y: number;
  z: number;
  size: number;
  pine: boolean;
  /** 0 to 1, picks the colour */
  tint: number;
  shade: number;
}
const PINE = ['#56753a', '#637f3e', '#4c6b3c'],
  LEAF = ['#7c9a3f', '#8aa648', '#6b8c42', '#94a94c'];
export function colorOf(t: WildTree) {
  const shades = t.pine ? PINE : LEAF;
  return shades[Math.floor(t.tint * shades.length)]!;
}
/** The trees that grow by themselves in a square of land. Always the same for the same square. */
export function grow(cx: number, cz: number, size: number, gap: number, scale: number): WildTree[] {
  const r = rng((cx * 73 + cz * 179 + 5) | 0),
    n = Math.floor(size / gap),
    out: WildTree[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = cx - size / 2 + (i + r()) * gap,
        z = cz - size / 2 + (j + r()) * gap,
        chance = r(),
        s = scale * (0.75 + r() * 0.55),
        tint = r(),
        kind = r();
      if (chance > wooded(x, z) + 0.035) continue;
      const y = wild(x, z);
      if (y < 0.6 || y > 40 + hash(i, j) * 10) continue;
      if (Math.abs(wild(x + 1.5, z) - y) + Math.abs(wild(x, z + 1.5) - y) > 2) continue;
      out.push({ x, y, z, size: s, pine: kind < 0.35 + y * 0.035, tint, shade: 0.88 + 0.24 * hash(out.length, 3) });
    }
  return out;
}

const HALF = (SIDE - 1) / 2;
/** 0 in the middle, 1 for the eight tiles around it, and so on */
export const ringOf = (t: number) => Math.max(Math.abs((t % SIDE) - HALF), Math.abs(Math.floor(t / SIDE) - HALF));
const woods: WildTree[][] = Array(TILES);
let grown = 0;
/** Wild trees of a tile. The one in the middle is a meadow. */
export function woodsOf(t: number) {
  if (grown !== era) woods.fill(undefined!);
  grown = era;
  return (woods[t] ??=
    ringOf(t) === 0 ? [] : grow(...middle(t), TILE, ringOf(t) === 1 ? 2.8 : 4.6, ringOf(t) === 1 ? 1.3 : 1.45));
}
/** Name of one wild tree, for remembering that it was felled */
export const treeId = (t: number, k: number) => t * 1000 + k;
