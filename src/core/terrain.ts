import {
  B,
  C,
  CELLS,
  H,
  N,
  SIDE,
  TILES,
  W,
  at,
  flow,
  gx,
  mask,
  openTile,
  opened,
  samp,
  tileOf,
  tilesNear,
  version,
} from './grid';
import { mix, noise, rng, ss } from './math';
import { curve } from './curves';
import { st } from './village';
import type { House, Pt, Stroke } from './types';

const D = new Float32Array(N * N),
  K = new Int16Array(N * N),
  seen = new Uint32Array(N * N);
let pass = 0;
/** Tiles being redone. Everything else is left as it is. */
const redo = new Uint8Array(TILES);

/** Nearest curve point for each cell within R of a curve, in the tiles being redone */
function near(pts: Pt[], R: number, fn: (cell: number, dist: number, k: number) => void) {
  const hit: number[] = [];
  pass++;
  for (let k = 0; k < pts.length; k++) {
    const [x, z] = pts[k]!,
      i0 = Math.max(0, Math.ceil(gx(x - R))),
      i1 = Math.min(N - 2, gx(x + R) | 0),
      j0 = Math.max(0, Math.ceil(gx(z - R))),
      j1 = Math.min(N - 2, gx(z + R) | 0);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const c = j * N + i,
          d = (at(i) - x) ** 2 + (at(j) - z) ** 2;
        if (d >= R * R) continue;
        if (seen[c] !== pass) {
          seen[c] = pass;
          D[c] = 1e9;
          hit.push(c);
        }
        if (d < D[c]!) {
          D[c] = d;
          K[c] = k;
        }
      }
  }
  for (const c of hit) if (redo[tileOf(c)]) fn(c, Math.sqrt(D[c]!), K[c]!);
}

export function local(h: House, x: number, z: number): Pt {
  const c = Math.cos(h.a),
    s = Math.sin(h.a),
    dx = x - h.x,
    dz = z - h.z;
  return [c * dx - s * dz, s * dx + c * dz];
}

export function outside(h: House, x: number, z: number): number {
  if (h.r) return Math.hypot(x - h.x, z - h.z) - h.r;
  const [u, v] = local(h, x, z),
    a = Math.abs(u) - h.w / 2,
    b = Math.abs(v) - h.d / 2;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0);
}

type Bank = [x: number, z: number, size: number, turn: number];
/** Stones along the stream banks */
export let banks: Bank[] = [];

/** A stream worked out: its course downhill, the water level along it and the stones beside it */
interface River {
  p: Pt[];
  level: number[];
  banks: Bank[];
}
let rivers = new Map<Stroke, River>();
const width = (s: Stroke, k: number) => (0.85 + 0.35 * noise(k * 0.09, s.s % 97)) * Math.min(1, 0.55 + k * 0.03);
const REACH = 3.6;

function river(s: Stroke): River {
  const none = { p: [], level: [], banks: [] };
  let p = curve(s.p, 0.25).slice();
  if (p.length < 3) return none;
  if (samp(B, ...p[0]!) < samp(B, ...p[p.length - 1]!)) p.reverse();
  const mouth = p.findIndex((q) => samp(B, ...q) < -0.35);
  if (mouth >= 0) p = p.slice(0, mouth + 1);
  if (p.length < 3) return none;
  let l: number[] = [],
    m = 1e9;
  for (const q of p) {
    m = Math.min(m, Math.max(0, samp(B, ...q) - 0.28));
    l.push(m);
  }
  for (let n = 0; n < 10; n++)
    l = l.map((v, i) => (l[Math.max(0, i - 1)]! + v * 2 + l[Math.min(l.length - 1, i + 1)]!) / 4);
  const stones: Bank[] = [],
    R = rng(s.s);
  for (let k = 3; k < p.length - 2; k++)
    if (R() < 0.42 && l[k]! > 0.12) {
      const a = p[k - 1]!,
        b = p[k + 1]!,
        q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        e = (R() < 0.5 ? -1 : 1) * (width(s, k) + 0.05 + R() * 0.35);
      stones.push([p[k]![0] - ((b[1] - a[1]) / q) * e, p[k]![1] + ((b[0] - a[0]) / q) * e, 0.16 + R() * 0.3, R() * 6]);
    }
  return { p, level: l, banks: stones };
}

function carve(s: Stroke, { p, level }: River) {
  near(p, REACH, (c, d, k) => {
    const r = width(s, k),
      L = level[k]!;
    let h: number;
    if (d < r) h = Math.min(H[c]!, L - 0.5 * (1 - (d / r) ** 2));
    else {
      h = mix(L, H[c]!, ss(0, 1, (d - r) / (REACH - r)));
      if (d < r + 0.75) h = mix(h, Math.max(h, L + 0.22 * ss(0, 0.4, d - r)), ss(0.05, 0.4, B[c]!) * ss(0, 0.03, L));
    }
    H[c] = h;
    if (d < r + 0.5 && L > 0.015 && H[c]! < L + 0.6) {
      W[c] = L;
      if (L > 0.06) mask[c * 4 + 3] = 0;
      const a = p[Math.max(0, k - 2)]!,
        b = p[Math.min(p.length - 1, k + 2)]!,
        q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      flow[c * 2] = (b[0] - a[0]) / q;
      flow[c * 2 + 1] = (b[1] - a[1]) / q;
    }
    mask[c * 4 + 2] = Math.max(mask[c * 4 + 2]!, 255 * (1 - ss(r, r + 1.3, d)));
  });
}

const footprint = (h: House) => (h.r || Math.hypot(h.w, h.d) / 2) + 2.2;
/** Level the ground under a house and blend it into the land around. */
function pad(h: House) {
  const R = footprint(h);
  let sum = 0,
    n = 0;
  const cells: number[] = [];
  for (let j = Math.max(0, Math.ceil(gx(h.z - R))); j <= Math.min(N - 2, gx(h.z + R)); j++)
    for (let i = Math.max(0, Math.ceil(gx(h.x - R))); i <= Math.min(N - 2, gx(h.x + R)); i++) {
      const d = outside(h, at(i), at(j)),
        c = j * N + i;
      if (d >= 2.1) continue;
      cells.push(c, d);
      if (d < 0.2) {
        sum += B[c]!;
        n++;
      }
    }
  h.y = Math.max(0.4, n ? sum / n : samp(B, h.x, h.z));
  for (let q = 0; q < cells.length; q += 2) {
    const c = cells[q]!,
      d = cells[q + 1]!;
    if (!redo[tileOf(c)] || (W[c]! > 0 && d > 0.4)) continue;
    H[c] = mix(h.y, H[c]!, ss(0.35, 2.1, d));
    mask[c * 4 + 1] = Math.max(mask[c * 4 + 1]!, 255 * (1 - ss(0, 0.9, d)));
  }
}

const done: string[] = Array(TILES).fill('');
/** Nothing is built or sculpted in the tile, so it can be closed without losing anything. */
export const idle = (t: number) => done[t]!.endsWith('|');

/** Village and sculpted ground to finished ground. Only tiles where something changed are redone; they are returned. */
export function rebuildGround(): number[] {
  const why: string[] = Array(TILES).fill('');
  /** What shapes the ground, the tiles it reaches, and a text that changes when it does */
  const list = <V>(
    items: V[],
    reach: (v: V, add: (t: number) => void) => void,
    text: (v: V) => string,
    wide: boolean,
  ) =>
    items.map((item) => {
      const tiles = new Set<number>();
      reach(item, (t) => tiles.add(t));
      tiles.forEach((t) => openTile(t));
      let sig = text(item);
      // streams and houses look at the ground all along themselves, not just in one tile
      if (wide) for (const t of tiles) sig += ':' + version[t];
      for (const t of tiles) why[t] += sig + ';';
      return { item, tiles };
    });
  const along = (step: number, R: number) => (s: Stroke, add: (t: number) => void) =>
    curve(s.p, step).forEach((p) => tilesNear(p[0], p[1], R + C, add));
  const streams = list(st.streams, along(0.25, REACH), (s) => 's' + s.s + s.p.join(), true),
    houses = list(
      st.houses,
      (h, add) => tilesNear(h.x, h.z, footprint(h) + C, add),
      (h) => 'h' + [h.x, h.z, h.w, h.d, h.r, h.a],
      true,
    ),
    paths = list(st.paths, along(0.2, 1.2), (s) => 'p' + s.p.join(), false);

  const changed: number[] = [];
  for (let t = 0; t < TILES; t++) {
    const now = opened[t] ? version[t] + '|' + why[t] : '';
    redo[t] = +(now !== done[t] && opened[t]!);
    if (now !== done[t]) changed.push(t);
    done[t] = now;
    if (!redo[t]) continue;
    const i0 = (t % SIDE) * CELLS;
    for (let j = 0; j < CELLS; j++) {
      const a = (Math.floor(t / SIDE) * CELLS + j) * N + i0,
        b = a + CELLS;
      H.set(B.subarray(a, b), a);
      W.fill(0, a, b);
      flow.fill(0, a * 2, b * 2);
      for (let c = a; c < b; c++) {
        mask[c * 4] = mask[c * 4 + 1] = mask[c * 4 + 2] = 0;
        mask[c * 4 + 3] = 255;
      }
    }
  }
  const affected = ({ tiles }: { tiles: Set<number> }) => [...tiles].some((t) => redo[t]);
  const next = new Map<Stroke, River>();
  for (const s of streams) {
    const again = affected(s),
      r = (!again && rivers.get(s.item)) || river(s.item);
    next.set(s.item, r);
    if (again) carve(s.item, r);
  }
  rivers = next;
  banks = [...rivers.values()].flatMap((r) => r.banks);
  for (const h of houses) if (affected(h)) pad(h.item);
  for (const p of paths)
    if (affected(p))
      near(curve(p.item.p, 0.2), 1.2, (c, d) => {
        if (H[c]! > W[c]! + 0.03) mask[c * 4] = Math.max(mask[c * 4]!, 255 * (1 - ss(0.35, 0.95, d)));
      });
  return changed;
}
