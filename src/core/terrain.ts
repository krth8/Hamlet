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
  way,
} from './grid';
import { mix, noise, rng, ss } from './math';
import { curve } from './curves';
import { st } from './village';
import type { House, Pt, Stroke, Yard } from './types';
import { bones, stretches } from './walls';
import { dug, edge, outline, within } from './yards';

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

type Box = Pick<House, 'x' | 'z' | 'a' | 'w' | 'd' | 'r'>;
export function local(h: Box, x: number, z: number): Pt {
  const c = Math.cos(h.a),
    s = Math.sin(h.a),
    dx = x - h.x,
    dz = z - h.z;
  return [c * dx - s * dz, s * dx + c * dz];
}

export function outside(h: Box, x: number, z: number): number {
  if (h.r) return Math.hypot(x - h.x, z - h.z) - h.r;
  const [u, v] = local(h, x, z),
    a = Math.abs(u) - h.w / 2,
    b = Math.abs(v) - h.d / 2;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0);
}

/** The corners of a house, a little inside its walls */
const corners = (h: House): Pt[] => {
  const c = Math.cos(h.a),
    s = Math.sin(h.a);
  return [1, -1].flatMap((i) =>
    [1, -1].map((j): Pt => {
      const u = i * (h.w / 2 - 0.15),
        v = j * (h.d / 2 - 0.15);
      return [h.x + c * u + s * v, h.z - s * u + c * v];
    }),
  );
};
/** Two houses overlap, and so have grown together */
export function joined(a: House, b: House): boolean {
  const reach = (h: House) => h.r ?? (h.w + h.d) / 2;
  if (Math.abs(a.x - b.x) + Math.abs(a.z - b.z) > (reach(a) + reach(b)) * 1.42) return false;
  if (a.r && b.r) return Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r - 0.2;
  if (a.r) return outside(b, a.x, a.z) < a.r - 0.2;
  if (b.r) return joined(b, a);
  // boxes are apart when some side of one of them has the whole of the other in front of it
  const apart = (p: House, q: House) => {
    const l = corners(q).map((c) => local(p, ...c));
    return ([p.w, p.d] as const).some((size, i) => [1, -1].some((e) => l.every((c) => e * c[i]! > size / 2 - 0.15)));
  };
  return !apart(a, b) && !apart(b, a);
}
/** Houses in groups that have grown together */
export function clusters(): House[][] {
  const left = new Set(st.houses),
    out: House[][] = [];
  for (const h of left) {
    const g = [h];
    left.delete(h);
    for (const a of g)
      for (const b of left)
        if (joined(a, b)) {
          left.delete(b);
          g.push(b);
        }
    out.push(g);
  }
  return out;
}

type Bank = [x: number, z: number, size: number, turn: number];
/** Stones along the stream banks */
export let banks: Bank[] = [];

/** A stream worked out: its course downhill, the water level along it and the stones beside it */
interface River {
  p: Pt[];
  level: number[];
  /** how white the water is, from 0 to 1: fast where it drops, and for a while after */
  rush: number[];
  banks: Bank[];
  falls: Fall[];
}
/** The foot of a waterfall */
export interface Fall {
  x: number;
  z: number;
  y: number;
  /** how far it falls, how wide it is and which way it goes */
  drop: number;
  wide: number;
  a: number;
}
export let falls: Fall[] = [];
let rivers = new Map<Stroke, River>();
const width = (s: Stroke, k: number) =>
  (0.85 + 0.35 * noise(k * 0.09, s.s % 97)) * Math.min(1, 0.55 + k * 0.03) * [1, 0.6, 2][s.k ?? 0]! * (s.w ?? 1);
/** How far beside its middle a stream shapes the land */
const reachOf = (s: Stroke) => [3.6, 3.2, 5.6][s.k ?? 0]! * Math.max(1, s.w ?? 1);

function river(s: Stroke): River {
  const none = { p: [], level: [], rush: [], banks: [], falls: [] };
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
  // only the roughness goes. A cliff stays a cliff, and the water falls over it.
  for (let n = 0; n < 2; n++)
    l = l.map((v, i) => (l[Math.max(0, i - 1)]! + v * 2 + l[Math.min(l.length - 1, i + 1)]!) / 4);
  const slope = l.map((_, i) => l[Math.max(0, i - 2)]! - l[Math.min(l.length - 1, i + 2)]!),
    rush = slope.map((v) => ss(0.1, 0.75, v));
  for (let i = 1; i < rush.length; i++) rush[i] = Math.max(rush[i]!, rush[i - 1]! * 0.93);
  const drops: Fall[] = [];
  for (let i = 0, from = -1; i <= slope.length; i++) {
    if (i < slope.length && slope[i]! > 0.85) {
      if (from < 0) from = i;
      continue;
    }
    if (from >= 0) {
      const k = Math.min(p.length - 1, i),
        drop = l[Math.max(0, from - 1)]! - l[k]!,
        [a, b] = [p[Math.max(0, k - 3)]!, p[k]!];
      if (drop > 0.9)
        drops.push({ x: b[0], z: b[1], y: l[k]!, drop, wide: width(s, k), a: Math.atan2(b[0] - a[0], b[1] - a[1]) });
    }
    from = -1;
  }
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
  // boulders that the water foams around
  for (let k = 4; k < p.length - 3; k++) {
    if (R() > 0.3 * rush[k]! || slope[k]! > 0.7 || l[k]! < 0.12) continue;
    const e = (R() - 0.5) * 1.5 * width(s, k),
      a = R() * 6;
    stones.push([p[k]![0] + Math.cos(a) * e, p[k]![1] + Math.sin(a) * e, 0.4 + R() * 0.4, a]);
  }
  return { p, level: l, rush, banks: stones, falls: drops };
}

function carve(s: Stroke, { p, level, rush }: River) {
  const REACH = reachOf(s);
  near(p, REACH, (c, d, k) => {
    const r = width(s, k),
      L = level[k]!;
    let h: number;
    if (d < r) h = Math.min(H[c]!, L - 0.5 * (1 - (d / r) ** 2));
    else {
      // the land is left as it is, except close by. A deep cut needs sides that lean out, and a bank over a dip a foot.
      const up = H[c]! - L;
      h = mix(L, H[c]!, ss(0, 1, (d - r) / Math.min(REACH - r, up > 0 ? 1 + 0.8 * up : 1.3 - 2 * up)));
      // a low rim that keeps the water in, and slopes away from it
      const rim = ss(0.05, 0.4, B[c]!) * ss(0, 0.03, L) * (1 - ss(0.4, 1.7, d - r));
      h = mix(h, Math.max(h, L + 0.22 * ss(0, 0.4, d - r)), rim);
    }
    H[c] = h;
    if (d < r + 0.5 && L > 0.015 && H[c]! < L + 0.6) {
      W[c] = L;
      if (L > 0.06) mask[c * 4 + 3] = 0;
      const a = p[Math.max(0, k - 2)]!,
        b = p[Math.min(p.length - 1, k + 2)]!,
        q = (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1) / (1 + rush[k]!);
      flow[c * 2] = (b[0] - a[0]) / q;
      flow[c * 2 + 1] = (b[1] - a[1]) / q;
    }
    mask[c * 4 + 2] = Math.max(mask[c * 4 + 2]!, 255 * (1 - ss(r, r + 1.3, d)));
  });
}

const footprint = (h: House) => (h.r || Math.hypot(h.w, h.d) / 2) + 2.2;
/** Distance to the nearest of some houses */
function distance(g: House[], x: number, z: number) {
  let d = 1e9;
  for (const h of g) d = Math.min(d, outside(h, x, z));
  return d;
}
/**
 * Level the ground under houses that belong together and blend it into the land around. Where the land falls away
 * steeply or goes under water it is left alone, and the house stands on a cellar or on stilts instead.
 */
function pad(g: House[]) {
  const x0 = Math.min(...g.map((h) => h.x - footprint(h))),
    x1 = Math.max(...g.map((h) => h.x + footprint(h))),
    z0 = Math.min(...g.map((h) => h.z - footprint(h))),
    z1 = Math.max(...g.map((h) => h.z + footprint(h)));
  let sum = 0,
    n = 0;
  const cells: number[] = [];
  for (let j = Math.max(0, Math.ceil(gx(z0))); j <= Math.min(N - 2, gx(z1)); j++)
    for (let i = Math.max(0, Math.ceil(gx(x0))); i <= Math.min(N - 2, gx(x1)); i++) {
      const d = distance(g, at(i), at(j)),
        c = j * N + i;
      if (d >= 2.1) continue;
      cells.push(c, d);
      if (d < 0.2) {
        sum += Math.max(0, B[c]!);
        n++;
      }
    }
  const y = Math.max(0.55, n ? sum / n : samp(B, g[0]!.x, g[0]!.z));
  for (const h of g) h.y = y;
  for (let q = 0; q < cells.length; q += 2) {
    const c = cells[q]!,
      d = cells[q + 1]!;
    if (!redo[tileOf(c)] || (W[c]! > 0 && d > 0.4)) continue;
    const leave = Math.max(ss(0.9, 1.6, y - B[c]!), ss(0.1, 0.35, -B[c]!));
    H[c] = mix(y, H[c]!, Math.max(ss(0.35, 2.1, d), leave));
    mask[c * 4 + 1] = Math.max(mask[c * 4 + 1]!, 255 * (1 - ss(0, 0.9, d)) * (1 - leave));
  }
}

/** How far beside its middle a path levels the land */
const VERGE = 1.8;
/** Houses close enough to a path to have it paved */
const TOWN = 5;
const beside = (s: Stroke) => {
  const p = curve(s.p, 0.2);
  return st.houses.filter((h) => p.some((q, i) => i % 4 === 0 && outside(h, ...q) < TOWN + 0.5));
};
/** Wear a path into the ground. On a hillside it is cut in, so that it climbs evenly and is level across. */
function tread(s: Stroke) {
  const p = curve(s.p, 0.2),
    n = p.length,
    houses = beside(s),
    away = p.map((q) => distance(houses, ...q));
  let y = p.map((q) => samp(B, ...q));
  const raw = y;
  const even = (v: number[], times: number) => {
    for (let k = 0; k < times; k++)
      v = v.map((c, i) => (v[Math.max(0, i - 1)]! + c * 2 + v[Math.min(n - 1, i + 1)]!) / 4);
    return v;
  };
  y = even(y, 60);
  // the ends stay where they are
  y = y.map((v, i) => mix(raw[i]!, v, ss(0, 8, Math.min(i, n - 1 - i))));
  const cut = even(
    p.map((q, i) => {
      const a = p[Math.max(0, i - 3)]!,
        b = p[Math.min(n - 1, i + 3)]!,
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        u = (b[0] - a[0]) / l,
        v = (b[1] - a[1]) / l,
        along = Math.abs(samp(B, ...b) - samp(B, ...a)) / l,
        across = Math.abs(samp(B, q[0] - v * 0.8, q[1] + u * 0.8) - samp(B, q[0] + v * 0.8, q[1] - u * 0.8)) / 1.6;
      return s.k === 3 ? 0 : ss(0.15, 0.45, Math.max(along, across)) * ss(0.2, 0.6, raw[i]!) * ss(1.2, 2.8, away[i]!);
    }),
    8,
  );
  near(p, VERGE, (c, d, k) => {
    if (H[c]! <= W[c]! + 0.03) return;
    H[c] = Math.max(W[c]! + 0.04, mix(H[c]!, y[k]!, cut[k]! * (1 - ss(0.75, VERGE, d)) * (1 - mask[c * 4 + 2]! / 255)));
    if (d > 1.2) return;
    way[c] = Math.max(way[c]!, 255 * (1 - ss(0.35, 0.95, d)));
    mask[c * 4] = Math.max(mask[c * 4]!, way[c]!);
    // how much of it is paved shares a channel with the streams, which use the lower half
    const paved = s.k === 1 || s.k === 3 ? 0 : s.k === 2 ? 1 : 1 - ss(2.2, TOWN, away[k]!);
    if (mask[c * 4 + 3]! > 150) mask[c * 4 + 3] = Math.min(mask[c * 4 + 3]!, 255 - 94 * paved);
  });
}

/** Dig up a field, leaving a soft edge of grass */
function till(y: Yard) {
  const p = outline(y);
  if (!p) return;
  const [i0, j0, i1, j1] = [Math.min, Math.max].flatMap((f) =>
    [0, 1].map((k) => Math.round(gx(f(...p.map((q) => q[k]!))))),
  );
  for (let j = Math.max(0, j0!); j <= Math.min(N - 1, j1!); j++)
    for (let i = Math.max(0, i0!); i <= Math.min(N - 1, i1!); i++) {
      const c = j * N + i;
      if (!redo[tileOf(c)] || !within(p, at(i), at(j)) || H[c]! < Math.max(0.2, W[c]!)) continue;
      mask[c * 4] = Math.max(mask[c * 4]!, 190 * ss(0, 0.5, edge(p, at(i), at(j))));
    }
}

/** Nothing grows where a wall stands */
function clearFor(w: Stroke) {
  near(footing(w), 1.5, (c, d) => {
    if (H[c]! < Math.max(0.2, W[c]!)) return;
    mask[c * 4] = Math.max(mask[c * 4]!, 150 * (1 - ss(0.8, 1.45, d)));
  });
}
const footing = (w: Stroke): Pt[] => {
  const b = bones(w);
  return stretches(b).flatMap(([i, j]) => {
    const [p, q] = [b.p[i]!, b.p[j]!],
      n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.3);
    return Array.from({ length: n + 1 }, (_, k): Pt => [
      p[0] + ((q[0] - p[0]) * k) / n,
      p[1] + ((q[1] - p[1]) * k) / n,
    ]);
  });
};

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
  const along = (step: number, R: (s: Stroke) => number) => (s: Stroke, add: (t: number) => void) =>
    curve(s.p, step).forEach((p) => tilesNear(p[0], p[1], R(s) + C, add));
  const streams = list(
      st.streams,
      along(0.25, reachOf),
      (s) => 's' + s.s + (s.k ?? '') + (s.w ?? '') + ':' + s.p.join(),
      true,
    ),
    houses = list(
      clusters(),
      (g, add) => g.forEach((h) => tilesNear(h.x, h.z, footprint(h) + C, add)),
      (g) => 'h' + g.map((h) => [h.x, h.z, h.w, h.d, h.r, h.a]),
      true,
    ),
    paths = list(
      st.paths,
      along(0.2, () => VERGE),
      (s) => 'p' + (s.k ?? '') + s.p.join() + beside(s).map((h) => [h.x, h.z, h.w, h.d, h.r, h.a]),
      true,
    ),
    fields = list(
      st.yards.filter(dug),
      (y, add) => outline(y)?.forEach((p) => tilesNear(p[0], p[1], C, add)),
      (y) => 'f' + y.k + y.p.join(),
      false,
    ),
    walls = list(
      st.walls,
      (w, add) => footing(w).forEach((p) => tilesNear(p[0], p[1], 1.5 + C, add)),
      (w) => 'w' + w.p.join(),
      false,
    );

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
      way.fill(0, a, b);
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
  falls = [...rivers.values()].flatMap((r) => r.falls);
  for (const h of houses) if (affected(h)) pad(h.item);
  for (const f of fields) if (affected(f)) till(f.item);
  for (const w of walls) if (affected(w)) clearFor(w.item);
  for (const p of paths) if (affected(p)) tread(p.item);
  return changed;
}
