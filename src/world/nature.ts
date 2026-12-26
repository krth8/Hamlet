import { type WildTree, treeId, woodsOf } from '../core/forest';
import { EDGE, H, SIDE, TILE, TILES, W, opened, pathAt, samp, tilesNear } from '../core/grid';
import { felledWild } from './felled';
import { clamp, hash, noise } from '../core/math';
import { FISHERY, PIER_LONG, from, plot } from '../core/fun';
import { outside } from '../core/terrain';
import { st } from '../core/village';
import { grown, outline, within } from '../core/yards';

/** Small wild things that come by themselves. The order is known to render/flora. */
export const SPROUTS = ['reed', 'lily', 'fern', 'flower', 'shroom', 'bush'] as const;
export type SproutKind = (typeof SPROUTS)[number];
export interface Sprout {
  kind: SproutKind;
  x: number;
  y: number;
  z: number;
  size: number;
  /** 0 to 1, for colour and turn */
  tint: number;
}

/** How much shade the trees give, over the whole land in squares of a few units */
const CELL = 3.5,
  M = Math.ceil((SIDE * TILE) / CELL),
  gloom = new Float32Array(M * M),
  cell = (v: number) => clamp(Math.floor((v + (SIDE * TILE) / 2) / CELL), 0, M - 1);
export function chartWoods() {
  gloom.fill(0);
  const cut = new Set(st.cut),
    add = (x: number, z: number, size: number) => {
      const i = cell(x),
        j = cell(z);
      for (let q = -1; q < 2; q++)
        for (let p = -1; p < 2; p++) {
          const k = (j + q) * M + i + p;
          if (i + p >= 0 && i + p < M && k >= 0 && k < gloom.length) gloom[k]! += size * (p || q ? 0.09 : 0.2);
        }
    };
  for (const t of st.trees) if (t[3] < 0.88 || t[3] >= 1) add(t[0], t[1], t[2]);
  for (let t = 0; t < TILES; t++)
    if (opened[t])
      woodsOf(t).forEach((w, k) => {
        if (!cut.has(treeId(t, k))) add(w.x, w.z, w.size);
      });
}
/** The wild trees left in a tile, with their names: not felled, and with nothing built where they stood */
export function standing(t: number): [id: number, tree: WildTree][] {
  const cut = new Set([...st.cut, ...felledWild()]),
    left = woodsOf(t)
      .map((w, k): [number, WildTree] => [treeId(t, k), w])
      .filter(([id]) => !cut.has(id));
  if (!opened[t]) return left;
  return left
    .map(([id, w]): [number, WildTree] => [id, { ...w, y: samp(H, w.x, w.z) }])
    .filter(
      ([, w]) =>
        w.y > Math.max(0.35, samp(W, w.x, w.z) + 0.05) &&
        pathAt(w.x, w.z) < 90 &&
        !st.houses.some((h) => outside(h, w.x, w.z) < 0.6 * w.size) &&
        !st.fun.some((f) => outside(plot(f), w.x, w.z) < 0.4 * w.size),
    );
}
/** 0 out in the open, 1 deep in the forest */
export const shade = (x: number, z: number) => Math.min(1, gloom[cell(z) * M + cell(x)]!);
/** Meadows are patches where flowers of a few colours come up together */
export const meadow = (x: number, z: number) => noise(x * 0.075 + 31, z * 0.075 + 17);

const GAP = 1.15,
  /** what is built is looked up in squares of so many metres, so each flower only asks what is right beside it */
  PLOT = 6;
type Taken = (x: number, z: number) => boolean;
/** Whether something is built or grown on a spot in a square of land */
function takenIn(cx: number, cz: number, size: number): Taken {
  const n = Math.ceil(size / PLOT) + 2,
    x0 = cx - (n * PLOT) / 2,
    z0 = cz - (n * PLOT) / 2,
    by: Taken[][] = [],
    at = (v: number, from: number) => Math.floor((v - from) / PLOT),
    add = (x: number, z: number, u: number, v: number, is: Taken) => {
      for (let j = Math.max(0, at(z, z0)); j <= Math.min(n - 1, at(v, z0)); j++)
        for (let i = Math.max(0, at(x, x0)); i <= Math.min(n - 1, at(u, x0)); i++) (by[j * n + i] ??= []).push(is);
    },
    box = (o: Parameters<typeof outside>[0], near: number) => {
      const r = (o.r ?? Math.hypot(o.w, o.d) / 2) + Math.max(0, near);
      add(o.x - r, o.z - r, o.x + r, o.z + r, (x, z) => outside(o, x, z) < near);
    };
  for (const f of st.fun) box(plot(f), 0);
  for (const h of st.houses) box(h, 0.55);
  for (const y of st.yards) {
    const p = grown(y) && outline(y);
    if (!p || !p.length) continue;
    const xs = p.map((q) => q[0]),
      zs = p.map((q) => q[1]);
    add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (x, z) => within(p, x, z));
  }
  return (x, z) => pathAt(x, z) > 40 || !!by[at(z, z0) * n + at(x, x0)]?.some((is) => is(x, z));
}
/** Plots of so many spots each way, which are worked out once and kept until something is built */
const BED = 8,
  beds = new Map<string, Sprout[]>();
/** What grows in a square of land and a little beyond it, plot by plot, so that moving on only asks for what is new */
export function sproutsOf(cx: number, cz: number, size: number, anew: boolean): Sprout[] {
  if (anew || beds.size > 400) beds.clear();
  const wide = BED * GAP,
    // half a spot off, so every spot is in one plot only
    first = (c: number) => Math.floor(((c - size / 2) / GAP + 0.5) / BED),
    last = (c: number) => Math.floor(((c + size / 2) / GAP + 0.5) / BED),
    out: Sprout[] = [];
  for (let j = first(cz); j <= last(cz); j++)
    for (let i = first(cx); i <= last(cx); i++) {
      const key = i + ',' + j;
      let bed = beds.get(key);
      if (!bed) beds.set(key, (bed = sprouts((i + 0.5) * wide - GAP / 2, (j + 0.5) * wide - GAP / 2, wide)));
      out.push(...bed);
    }
  return out;
}
/** What grows by itself in a square of land. Every spot has a fixed fate, so nothing jumps when the square moves. */
export function sprouts(cx: number, cz: number, size: number): Sprout[] {
  const out: Sprout[] = [],
    i0 = Math.ceil((cx - size / 2) / GAP),
    i1 = Math.floor((cx + size / 2) / GAP),
    j0 = Math.ceil((cz - size / 2) / GAP),
    j1 = Math.floor((cz + size / 2) / GAP);
  // boats come and go there
  const harbours = st.fun.filter((f) => f.k === FISHERY).flatMap((f) => [3, PIER_LONG].map((v) => from(f, 0, v))),
    tended = takenIn(cx, cz, size);
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const a = hash(i, j),
        b = hash(j + 311, i),
        c = hash(i + 97, j + 41),
        x = (i + (a - 0.5) * 0.9) * GAP,
        z = (j + (b - 0.5) * 0.9) * GAP;
      if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) continue;
      const h = samp(H, x, z),
        w = Math.max(0, samp(W, x, z)),
        depth = w - h;
      const put = (kind: SproutKind, n: number, spread: number, scale: number) => {
        for (let k = 0; k < n; k++) {
          const t = hash(i * 7 + k, j * 5 + k * 3),
            r = Math.sqrt(hash(j + k * 13, i + k)) * spread,
            px = x + Math.cos(t * 40) * r,
            pz = z + Math.sin(t * 40) * r,
            ground = samp(H, px, pz),
            level = Math.max(0, samp(W, px, pz));
          if (
            (k || kind === 'lily') &&
            (kind === 'lily'
              ? level - ground < 0.25 || harbours.some((p) => Math.hypot(p[0] - px, p[1] - pz) < 2.8)
              : tended(px, pz))
          )
            continue;
          if (kind === 'reed' && (level - ground > 0.6 || level - ground < -0.2)) continue;
          if (kind !== 'reed' && kind !== 'lily' && ground < level + 0.12) continue;
          const y = kind === 'lily' ? level + 0.015 : ground;
          out.push({ kind, x: px, y, z: pz, size: scale * (0.75 + t * 0.5), tint: (t * 7.3 + c) % 1 });
        }
      };
      if (depth > 0.02) {
        // only where the water lies still
        if (w > 0.04) continue;
        const belt = noise(x * 0.11 + 7, z * 0.11 + 60);
        if (depth < 0.45 && belt > 0.5 && c < 0.75) put('reed', 3, 0.5, 1);
        else if (depth > 0.3 && depth < 1.05 && belt < 0.42 && c < 0.45) put('lily', 1 + Math.floor(b * 3), 0.7, 1);
        continue;
      }
      if (h < 0.3) {
        if (depth > -0.15 && noise(x * 0.11 + 7, z * 0.11 + 60) > 0.52 && c < 0.6) put('reed', 2, 0.4, 0.85);
        continue;
      }
      if (h > 26) continue;
      const dark = shade(x, z),
        open = meadow(x, z);
      let kind: SproutKind | null = null,
        n = 1;
      if (dark > 0.45) {
        if (c < 0.05) kind = 'fern';
        else if (c > 0.36 && c < 0.43) [kind, n] = ['shroom', 3];
        else if (c > 0.36 && c < 0.47) kind = 'bush';
      } else if (dark > 0.12) {
        // the edge of the forest is the thickest
        if (c < 0.07) kind = 'bush';
        else if (c < 0.087) kind = 'fern';
        else if (c > 0.19 && c < 0.32) [kind, n] = ['flower', 2];
      } else if (open > 0.6 ? c < 0.42 : c < 0.02) [kind, n] = ['flower', open > 0.6 ? 3 : 1];
      else if (c > 0.996) kind = 'bush';
      if (!kind || tended(x, z)) continue;
      if (Math.abs(samp(H, x + 0.5, z) - samp(H, x - 0.5, z)) + Math.abs(samp(H, x, z + 0.5) - samp(H, x, z - 0.5)) > 1)
        continue;
      put(kind, n, 0.55, 1);
    }
  return out;
}
