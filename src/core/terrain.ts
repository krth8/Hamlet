import {
  B,
  BLOCKS,
  C,
  CELLS,
  H,
  N,
  PARTS,
  SIDE,
  TILES,
  W,
  WIDE,
  at,
  blockOf,
  blocksIn,
  blocksNear,
  flow,
  gx,
  mask,
  openTile,
  opened,
  samp,
  tileOfBlock,
  version,
  way,
} from './grid';
import { mix, noise, rng, ss } from './math';
import { settle } from './castle';
import { boundsOf, curve, nearBox } from './curves';
import { st } from './village';
import type { Fun, House, Pt, Stroke, Yard } from './types';
import { bones, stretches } from './walls';
import { flats, from, plot, wornIn } from './fun';
import { altered, formOf } from './size';
import { TRADES, tradeOf } from './trades';
import { dug, edge, outline, within } from './yards';

const D = new Float32Array(N * N),
  K = new Int16Array(N * N),
  seen = new Uint32Array(N * N);
let pass = 0;
/** Blocks being redone. Everything else is left as it is. */
const redo = new Uint8Array(BLOCKS * BLOCKS);

/** Nearest curve point for each cell within R of a curve, in the blocks being redone */
function near(pts: Pt[], R: number, fn: (cell: number, dist: number, k: number) => void) {
  const hit: number[] = [];
  pass++;
  for (let k = 0; k < pts.length; k++) {
    const [x, z] = pts[k]!,
      i0 = Math.max(0, Math.ceil(gx(x - R))),
      i1 = Math.min(N - 2, gx(x + R) | 0),
      j0 = Math.max(0, Math.ceil(gx(z - R))),
      j1 = Math.min(N - 2, gx(z + R) | 0);
    let any = 0;
    blocksNear(x, z, R, (b) => (any |= redo[b]!));
    if (!any) continue;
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
  for (const c of hit) if (redo[blockOf(c)]) fn(c, Math.sqrt(D[c]!), K[c]!);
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
/** Half the width at the `k`-th point of its course, which is wide and narrow by where that is, so that it stays so */
const width = (s: Stroke, k: number, [x, z]: Pt) =>
  (0.85 + 0.35 * noise(x * 0.36 + (s.s % 97), z * 0.36)) *
  Math.min(1, 0.55 + k * 0.03) *
  [1, 0.6, 2][s.k ?? 0]! *
  (s.w ?? 1);
/** How far beside its middle a stream shapes the land */
const reachOf = (s: Stroke) => [3.6, 3.2, 5.6][s.k ?? 0]! * Math.max(1, s.w ?? 1);

/** The nearest point of a course */
function closest(p: Pt[], x: number, z: number): [d: number, k: number] {
  let best = 1e9,
    k = 0;
  for (let i = 0; i < p.length; i++) {
    const d = (p[i]![0] - x) ** 2 + (p[i]![1] - z) ** 2;
    if (d < best) [best, k] = [d, i];
  }
  return [Math.sqrt(best), k];
}
/** Do two strokes come close enough to run together? */
function meets(a: Stroke, b: Stroke) {
  const [p, q] = [curve(a.p, 0.25), curve(b.p, 0.25)],
    gap = width(a, 40, a.p[0]!) + width(b, 40, b.p[0]!) + 0.8,
    [m, n] = [boundsOf(p), boundsOf(q)];
  if (m[0]! > n[2]! + gap || n[0]! > m[2]! + gap || m[1]! > n[3]! + gap || n[1]! > m[3]! + gap) return false;
  return p.some((v) => closest(q, ...v)[0] < gap);
}
/** Streams that run together are one water, and are worked out as one */
function waters(): Stroke[][] {
  const left = new Set(st.streams),
    out: Stroke[][] = [];
  for (const s of left) {
    const g = [s];
    left.delete(s);
    for (const a of g)
      for (const b of left)
        if (meets(a, b)) {
          left.delete(b);
          g.push(b);
        }
    out.push(g);
  }
  return out;
}

/** The way a stream takes, downhill. An end that comes near another stream goes all the way into it, and no further. */
function course(s: Stroke, others: Stroke[]): Pt[] {
  let p = curve(s.p, 0.25).slice();
  if (p.length < 3) return [];
  const joins = [0, 1].map((end) => {
    let hit: Pt | null = null;
    for (const o of others) {
      const q = curve(o.p, 0.25),
        wide = width(o, 40, p[end ? p.length - 1 : 0]!),
        line = end ? [...p].reverse() : p;
      // drawn a bit too far, across the other
      let over = -1;
      line.slice(0, 14).forEach((v, i) => {
        if (closest(q, ...v)[0] < wide * 0.6) over = i;
      });
      if (over > 0 && line.length - over > 6) p = end ? p.slice(0, p.length - over) : p.slice(over);
      const tip = (end ? p[p.length - 1] : p[0])!,
        [d, k] = closest(q, ...tip);
      if (d < wide + width(s, 40, tip) + 0.8) hit = q[k]!;
    }
    if (!hit) return false;
    const tip = (end ? p[p.length - 1] : p[0])!,
      n = Math.floor(Math.hypot(hit[0] - tip[0], hit[1] - tip[1]) / 0.25),
      more = Array.from({ length: n }, (_, i): Pt => {
        const t = (i + 1) / n;
        return [mix(tip[0], hit![0], t), mix(tip[1], hit![1], t)];
      });
    p = end ? [...p, ...more] : [...more.reverse(), ...p];
    return true;
  });
  // on flat land it runs into the one it meets, not out of it
  const lift = joins[0] === joins[1] ? 0 : joins[1] ? 0.5 : -0.5;
  if (samp(B, ...p[0]!) + lift < samp(B, ...p[p.length - 1]!)) p.reverse();
  const mouth = p.findIndex((q) => samp(B, ...q) < -0.35);
  if (mouth >= 0) p = p.slice(0, mouth + 1);
  return p.length < 3 ? [] : p;
}
function levels(p: Pt[]): number[] {
  let l: number[] = [],
    m = 1e9;
  for (const q of p) {
    m = Math.min(m, Math.max(0, samp(B, ...q) - 0.28));
    l.push(m);
  }
  // only the roughness goes. A cliff stays a cliff, and the water falls over it.
  for (let n = 0; n < 2; n++)
    l = l.map((v, i) => (l[Math.max(0, i - 1)]! + v * 2 + l[Math.min(l.length - 1, i + 1)]!) / 4);
  return l;
}
/** Bring the water down to `to` from the `k`-th point on. Above it, the stream drops a little faster to get there. */
function lower(l: number[], k: number, to: number) {
  const by = l[k]! - to;
  if (by < 1e-4) return;
  const run = 5 + by * 9;
  for (let i = Math.max(0, Math.ceil(k - run)); i < k; i++) l[i]! -= by * ss(run, 0, k - i);
  for (let i = k; i < l.length; i++) l[i] = Math.min(l[i]!, to);
}
/** All streams of one water. Where two of them touch, the surface is equally high in both. */
function gather(g: Stroke[]): River[] {
  const all = g.map((s) => {
    const p = course(
      s,
      g.filter((o) => o !== s),
    );
    return { s, p, l: levels(p) };
  });
  const ties: [a: number[], i: number, b: number[], k: number][] = [];
  all.forEach((a, n) =>
    all.slice(n + 1).forEach((b) => {
      if (!a.p.length || !b.p.length) return;
      a.p.forEach((q, i) => {
        const [d, k] = closest(b.p, ...q);
        if (d < 0.5 * Math.max(width(a.s, i, q), width(b.s, k, b.p[k]!))) ties.push([a.l, i, b.l, k]);
      });
    }),
  );
  for (let n = 0; n < 4; n++)
    for (const [a, i, b, k] of ties) {
      const to = Math.min(a[i]!, b[k]!);
      lower(a, i, to);
      lower(b, k, to);
    }
  return all.map((a) =>
    finish(
      a.s,
      a.p,
      a.l,
      all.filter((b) => b !== a && b.p.length),
    ),
  );
}
function finish(s: Stroke, p: Pt[], l: number[], others: { s: Stroke; p: Pt[] }[]): River {
  if (!p.length) return { p: [], level: [], rush: [], banks: [], falls: [] };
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
        drops.push({ x: b[0], z: b[1], y: l[k]!, drop, wide: width(s, k, b), a: Math.atan2(b[0] - a[0], b[1] - a[1]) });
    }
    from = -1;
  }
  const stones: Bank[] = [],
    // each stone comes of the place it lies in, and is still there when the stream is bent somewhere else
    chance = (q: Pt, n: number) =>
      rng((Math.round(q[0] * 50) * 7919 + Math.round(q[1] * 50) * 104729 + s.s * 31 + n) | 0);
  for (let k = 3; k < p.length - 2; k++) {
    const R = chance(p[k]!, 0);
    if (R() < 0.42 && l[k]! > 0.12) {
      const a = p[k - 1]!,
        b = p[k + 1]!,
        q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        e = (R() < 0.5 ? -1 : 1) * (width(s, k, p[k]!) + 0.05 + R() * 0.35);
      stones.push([p[k]![0] - ((b[1] - a[1]) / q) * e, p[k]![1] + ((b[0] - a[0]) / q) * e, 0.16 + R() * 0.3, R() * 6]);
    }
  }
  // boulders that the water foams around
  for (let k = 4; k < p.length - 3; k++) {
    const R = chance(p[k]!, 1);
    if (R() > 0.3 * rush[k]! || slope[k]! > 0.7 || l[k]! < 0.12) continue;
    const e = (R() - 0.5) * 1.5 * width(s, k, p[k]!),
      a = R() * 6;
    stones.push([p[k]![0] + Math.cos(a) * e, p[k]![1] + Math.sin(a) * e, 0.4 + R() * 0.4, a]);
  }
  // no stones in the mouth of another stream
  const free = ([x, z]: Bank) =>
    others.every((o) => {
      const [d, k] = closest(o.p, x, z);
      return d > width(o.s, k, o.p[k]!) + 0.1;
    });
  return { p, level: l, rush, banks: stones.filter(free), falls: drops };
}

/** What the streams near a cell come to together: total weight, then sums of level, width, reach, flow and speed */
const SUMS = 7,
  slot = new Int32Array(N * N);
/** How softly streams melt together. Lower is softer. */
const MELT = 2.2;
/** Dig the beds of all streams at once. Each counts for more the closer it is, so there is no line where two meet. */
function carve(list: [Stroke, River][]) {
  const cells: number[] = [],
    sums: number[] = [];
  for (const [s, { p, level, rush }] of list) {
    const REACH = reachOf(s);
    near(p, REACH, (c, d, k) => {
      const r = width(s, k, p[k]!),
        w = Math.exp(-MELT * (d - r)) * ss(REACH, REACH - 0.5, d),
        a = p[Math.max(0, k - 2)]!,
        b = p[Math.min(p.length - 1, k + 2)]!,
        q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      if (w <= 0) return;
      if (!slot[c]) {
        slot[c] = cells.push(c);
        for (let i = 0; i < SUMS; i++) sums.push(0);
      }
      const o = (slot[c]! - 1) * SUMS;
      [1, level[k]!, r, REACH, (b[0] - a[0]) / q, (b[1] - a[1]) / q, rush[k]!].forEach(
        (v, i) => (sums[o + i]! += v * w),
      );
    });
  }
  cells.forEach((c, n) => {
    slot[c] = 0;
    const o = n * SUMS,
      w = sums[o]!,
      [L, r, REACH, fx, fz, fast] = [1, 2, 3, 4, 5, 6].map((i) => sums[o + i]! / w) as [
        number,
        number,
        number,
        number,
        number,
        number,
      ],
      // how far from the edge of the water, below 0 in it
      e = -Math.log(w) / MELT;
    let h: number;
    if (e < 0) h = Math.min(H[c]!, L - 0.5 * (1 - Math.max(0, 1 + e / r) ** 2));
    else {
      // the land is left as it is, except close by. A deep cut needs sides that lean out, and a bank over a dip a foot.
      const up = H[c]! - L;
      h = mix(L, H[c]!, ss(0, 1, e / Math.min(REACH - r, up > 0 ? 1 + 0.8 * up : 1.3 - 2 * up)));
      // a low rim that keeps the water in, and slopes away from it
      const rim = ss(0.05, 0.4, B[c]!) * ss(0, 0.03, L) * (1 - ss(0.4, 1.7, e));
      h = mix(h, Math.max(h, L + 0.22 * ss(0, 0.4, e)), rim);
    }
    H[c] = h;
    if (e < 0.5 && L > 0.015 && H[c]! < L + 0.6) {
      W[c] = L;
      if (L > 0.06) mask[c * 4 + 3] = 0;
      const q = (Math.hypot(fx, fz) || 1) / (1 + fast);
      flow[c * 2] = fx / q;
      flow[c * 2 + 1] = fz / q;
    }
    mask[c * 4 + 2] = Math.max(mask[c * 4 + 2]!, 255 * (1 - ss(0, 1.3, e)));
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
    if (!redo[blockOf(c)] || (W[c]! > 0 && d > 0.4)) continue;
    const leave = Math.max(ss(0.9, 1.6, y - B[c]!), ss(0.1, 0.35, -B[c]!));
    H[c] = mix(y, H[c]!, Math.max(ss(0.35, 2.1, d), leave));
    mask[c * 4 + 1] = Math.max(mask[c * 4 + 1]!, 255 * (1 - ss(0, 0.9, d)) * (1 - leave));
  }
}

/** How far beside its middle a path levels the land */
const VERGE = 1.8;
const vergeOf = (s: Stroke) => VERGE * Math.max(1, s.wide ?? 1);
/** Houses close enough to a path to have it paved */
const TOWN = 5;
const beside = (s: Stroke) => {
  const p = curve(s.p, 0.2),
    all = boundsOf(p);
  return st.houses.filter((h) => {
    const far = (h.r || Math.hypot(h.w, h.d) / 2) + TOWN + 0.5;
    if (!nearBox(all, h.x, h.z, far)) return false;
    return p.some((q, i) => i % 4 === 0 && Math.hypot(q[0] - h.x, q[1] - h.z) < far && outside(h, ...q) < TOWN + 0.5);
  });
};
/** How a path lies on the ground, point by point. All of it is found where the point is or close by. */
interface Track {
  p: Pt[];
  /** its height, and how much the hillside is cut to get there */
  y: number[];
  cut: number[];
  /** how far it is to the nearest house */
  away: number[];
  /** what is worn, and how wide */
  sway: Pt[];
  wide: number[];
}
let tracks = new Map<string, Track>();
/** On a hillside a path is cut in, so that it climbs evenly and is level across */
function trackOf(s: Stroke): Track {
  const p = curve(s.p, 0.2),
    n = p.length,
    houses = beside(s),
    away = p.map((q) => distance(houses, ...q)),
    size = s.wide ?? 1,
    raw = p.map((q) => samp(B, ...q));
  const even = (from: number[], times: number) => {
    let v = Float64Array.from(from),
      o = new Float64Array(n);
    for (let k = 0; k < times; k++) {
      for (let i = 0; i < n; i++) o[i] = (v[i ? i - 1 : 0]! + v[i]! * 2 + v[i < n - 1 ? i + 1 : i]!) / 4;
      [v, o] = [o, v];
    }
    return [...v];
  };
  // the ends stay where they are
  const y = even(raw, 60).map((v, i) => mix(raw[i]!, v, ss(0, 8, Math.min(i, n - 1 - i)))),
    cut = even(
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
    ),
    // feet never keep to a line: what is worn sways from side to side, and is now wide, now narrow
    sway = p.map(([x, z], i): Pt => {
      const a = p[Math.max(0, i - 2)]!,
        b = p[Math.min(n - 1, i + 2)]!,
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        off =
          (noise(x * 0.375 + (s.s % 977), z * 0.375) - 0.5) * 0.9 * (1 - cut[i]!) * ss(0, 9, Math.min(i, n - 1 - i));
      return [x - ((b[1] - a[1]) / l) * off, z + ((b[0] - a[0]) / l) * off];
    }),
    wide = p.map(
      ([x, z]) => (0.78 + 0.5 * noise(x * 0.55 + (s.s % 977) + 40, z * 0.55) - (s.k === 2 ? 0 : 0.1)) * size,
    );
  return { p, y, cut, away, sway, wide };
}
/** How far beside its middle the wear of a path can reach */
const wornOf = (s: Stroke) => 1.5 * Math.max(1, s.wide ?? 1);
/** Wear a path into the ground */
function tread(s: Stroke, { p, y, cut, away, sway, wide }: Track) {
  const size = s.wide ?? 1,
    verge = vergeOf(s);
  near(p, verge, (c, d, k) => {
    if (H[c]! <= W[c]! + 0.03) return;
    H[c] = Math.max(
      W[c]! + 0.04,
      mix(H[c]!, y[k]!, cut[k]! * (1 - ss(0.75 * size, verge, d)) * (1 - mask[c * 4 + 2]! / 255)),
    );
    if (d > 1.2 * size) return;
    way[c] = Math.max(way[c]!, 255 * (1 - ss(0.35, 0.95, d / size)));
    // how much of it is paved shares a channel with the streams, which use the lower half
    const paved = s.k === 1 || s.k === 3 ? 0 : s.k === 2 ? 1 : 1 - ss(2.2, TOWN, away[k]!);
    if (mask[c * 4 + 3]! > 150) mask[c * 4 + 3] = Math.min(mask[c * 4 + 3]!, 255 - 94 * paved);
  });
  near(sway, wornOf(s), (c, d, k) => {
    if (H[c]! <= W[c]! + 0.03) return;
    const worn = 1 - ss(0.3, 1.08, d / wide[k]!);
    // where paths meet, the corners are worn round
    mask[c * 4] = 255 - (255 - mask[c * 4]!) * (1 - worn);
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
      if (!redo[blockOf(c)] || !within(p, at(i), at(j)) || H[c]! < Math.max(0.2, W[c]!)) continue;
      mask[c * 4] = Math.max(mask[c * 4]!, 190 * ss(0, 0.5, edge(p, at(i), at(j))));
    }
}

/** People wear down the grass where they sit and play */
function wear(f: Fun) {
  const p = { x: f.x, z: f.z, a: f.a, w: 0, d: 0 },
    bare = wornIn(f),
    far = farOf(f),
    [i0, j0, i1, j1] = [f.x - far, f.z - far, f.x + far, f.z + far].map((v) => Math.round(gx(v)));
  for (let j = Math.max(0, j0!); j <= Math.min(N - 1, j1!); j++)
    for (let i = Math.max(0, i0!); i <= Math.min(N - 1, i1!); i++) {
      const c = j * N + i;
      if (!redo[blockOf(c)] || H[c]! < Math.max(0.2, W[c]!)) continue;
      mask[c * 4] = Math.max(mask[c * 4]!, 200 * bare(...local(p, at(i), at(j))));
    }
}
const PLAY = 5.6,
  /** how far from its middle a place shapes the land */
  farOf = (f: Fun) => {
    const p = plot(f);
    if (!TRADES[f.k ?? 0])
      return Math.max(PLAY, altered(f) ? Math.hypot(p.x - f.x, p.z - f.z) + (p.r || Math.hypot(p.w, p.d) / 2) : 0);
    return Math.hypot(p.x - f.x, p.z - f.z) + (p.r || Math.hypot(p.w, p.d) / 2) + EVEN;
  },
  /** and how far beside level ground it goes over into the land around */
  EVEN = 1.9;
/** Level the ground a place stands on, but not what is under water. Grass stays away from under its walls. */
function level(f: Fun) {
  const all = flats(f);
  if (!all.length) return;
  const far = farOf(f),
    [i0, j0, i1, j1] = [f.x - far, f.z - far, f.x + far, f.z + far].map((v) => Math.round(gx(v))),
    { walls = [], discs = [] } = tradeOf(f)!,
    under = [
      ...walls.map(({ u, v, w, d }) => ({ at: from(f, u, v), w, d, r: undefined })),
      ...discs.map(([u, v, r]) => ({ at: from(f, u, v), w: 0, d: 0, r })),
    ].map(({ at: [x, z], ...o }) => ({ x, z, a: f.a, ...o })),
    cells: [number, number, number, number][] = [];
  let [sum, n] = [0, 0];
  for (let j = Math.max(0, j0!); j <= Math.min(N - 1, j1!); j++)
    for (let i = Math.max(0, i0!); i <= Math.min(N - 1, i1!); i++) {
      const [x, z, c] = [at(i), at(j), j * N + i],
        d = Math.min(...all.map((p) => outside(p, x, z)));
      if (d >= EVEN) continue;
      cells.push([c, d, x, z]);
      if (d < 0 && B[c]! > 0) {
        sum += B[c]!;
        n++;
      }
    }
  const y = Math.max(0.5, n ? sum / n : samp(B, f.x, f.z));
  for (const [c, d, x, z] of cells) {
    if (!redo[blockOf(c)] || (W[c]! > 0 && W[c]! > H[c]!) || B[c]! < 0) continue;
    H[c] = mix(y, H[c]!, ss(0.1, EVEN, d));
    const by = Math.min(1, ...under.map((p) => outside(p, x, z)));
    mask[c * 4 + 1] = Math.max(mask[c * 4 + 1]!, 255 * (1 - ss(0, 0.6, by)));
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

/** What shaped each block the last time, and which state each tile was in */
let done = new Map<number, string>();
const was = new Float64Array(TILES).fill(-1),
  /** something is built or sculpted in the tile */
  busy = new Uint8Array(TILES);
/** Nothing is built or sculpted in the tile, so it can be closed without losing anything. */
export const idle = (t: number) => !busy[t];

/** A long text as a short one */
function brief(text: string) {
  let [a, b] = [7, 11];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = (Math.imul(a, 31) + c) | 0;
    b = (Math.imul(b, 131) + c) | 0;
  }
  return a.toString(36) + b.toString(36);
}
let waterOf = new Map<string, River[]>();

/**
 * Village and sculpted ground to finished ground. Only the blocks where something changed are redone, and the tiles they
 * are in are returned. A stream or a path that is bent in one place is another one only there.
 */
export function rebuildGround(): number[] {
  settle();
  const why = new Map<number, string>(),
    say = (b: number, text: string) => why.set(b, (why.get(b) ?? '') + text + ';');
  /** What shapes the ground, the blocks it reaches, and a text that changes when it does */
  const list = <V>(
    items: V[],
    reach: (v: V, add: (b: number) => void) => void,
    text: (v: V) => string,
    wide: boolean,
    /** for what is long: it says for itself what it is in each block, and is told all that it is */
    tell?: (v: V, sig: string) => void,
  ) =>
    items.map((item) => {
      const blocks = new Set<number>();
      reach(item, (b) => blocks.add(b));
      const tiles = new Set([...blocks].map(tileOfBlock));
      tiles.forEach((t) => openTile(t));
      let sig = text(item);
      // streams and houses look at the ground all along themselves, not just in one block
      if (wide) for (const t of tiles) sig += ':' + version[t];
      if (tell) tell(item, sig);
      else {
        const short = brief(sig);
        for (const b of blocks) say(b, short);
      }
      return { item, blocks };
    });
  const along = (step: number, R: (s: Stroke) => number) => (s: Stroke, add: (b: number) => void) =>
      curve(s.p, step).forEach((p) => blocksNear(p[0], p[1], R(s) + C, add)),
    /** what lies along a line, told to each block it is near */
    each = (name: string, lines: { p: Pt[]; R: number; at: (k: number) => number[] }[]) => {
      const sums = new Map<number, number>();
      lines.forEach(({ p, R, at: numbers }) =>
        p.forEach((q, k) => {
          let h = 17;
          for (const v of [q[0] * 500, q[1] * 500, ...numbers(k)]) h = (Math.imul(h, 16777619) ^ Math.round(v)) | 0;
          blocksNear(q[0], q[1], R + C, (b) => sums.set(b, (Math.imul(sums.get(b) ?? 5, 31) + h) | 0));
        }),
      );
      for (const [b, h] of sums) say(b, name + h);
    };
  const waterNow = new Map<string, River[]>(),
    tracksNow = new Map<string, Track>(),
    ways = new Map<Stroke, Track>(),
    runs = new Map<Stroke, River>();
  const streams = list(
      waters(),
      // two that meet dig a little wider
      (g, add) => g.forEach((s) => along(0.25, (v) => reachOf(v) + 1)(s, add)),
      (g) => 's' + g.map((s) => [s.s, s.k, s.w, s.p].join()),
      true,
      (g, sig) => {
        const all = waterOf.get(sig) ?? gather(g);
        waterNow.set(sig, all);
        g.forEach((s, i) => {
          const { p, level, rush } = all[i]!;
          runs.set(s, all[i]!);
          // a centimetre more or less of water far downstream is nothing to dig for
          each('s', [{ p, R: reachOf(s), at: (k) => [level[k]! * 100, width(s, k, p[k]!) * 200, rush[k]! * 25] }]);
        });
      },
    ),
    houses = list(
      clusters(),
      (g, add) => g.forEach((h) => blocksNear(h.x, h.z, footprint(h) + C, add)),
      (g) => 'h' + g.map((h) => [h.x, h.z, h.w, h.d, h.r, h.a]),
      true,
    ),
    paths = list(
      st.paths,
      along(0.2, vergeOf),
      (s) => 'p' + [s.s, s.k, s.wide, s.p].join() + beside(s).map((h) => [h.x, h.z, h.w, h.d, h.r, h.a]),
      true,
      (s, sig) => {
        const track = tracks.get(sig) ?? trackOf(s),
          { p, y, cut, away, sway, wide } = track;
        tracksNow.set(sig, track);
        ways.set(s, track);
        const kind = (s.k ?? 0) + (s.wide ?? 1) * 100;
        each('p', [
          {
            p,
            R: Math.max(vergeOf(s), wornOf(s) + 0.5),
            at: (k) => [
              kind,
              y[k]! * 200,
              cut[k]! * 100,
              Math.min(away[k]!, TOWN) * 50,
              sway[k]![0] * 200,
              sway[k]![1] * 200,
              wide[k]! * 100,
            ],
          },
        ]);
      },
    ),
    fields = list(
      st.yards.filter(dug),
      (y, add) => {
        const p = outline(y);
        if (p?.length) blocksIn(...boundsOf(p), add);
      },
      (y) => 'f' + y.k + y.p.join(),
      false,
    ),
    plays = list(
      st.fun,
      (f, add) => blocksNear(f.x, f.z, farOf(f) + C, add),
      (f) => 'u' + formOf(f),
      true,
    ),
    walls = list(
      st.walls,
      (w, add) => footing(w).forEach((p) => blocksNear(p[0], p[1], 1.5 + C, add)),
      (w) => 'w' + w.p.join(),
      false,
    );

  const changed = new Set<number>(),
    again: number[] = [];
  redo.fill(0);
  busy.fill(0);
  for (let t = 0; t < TILES; t++) {
    const now = opened[t] ? version[t]! : -1;
    if (now === was[t]) continue;
    was[t] = now;
    changed.add(t);
    if (now < 0) continue;
    for (let j = 0; j < PARTS; j++)
      for (let i = 0; i < PARTS; i++) again.push((Math.floor(t / SIDE) * PARTS + j) * BLOCKS + (t % SIDE) * PARTS + i);
  }
  for (const b of why.keys()) busy[tileOfBlock(b)] = 1;
  for (const b of new Set([...why.keys(), ...done.keys()])) {
    const t = tileOfBlock(b);
    if (why.get(b) === done.get(b) || !opened[t]) continue;
    again.push(b);
    changed.add(t);
  }
  done = why;
  for (const b of again) {
    if (redo[b]) continue;
    redo[b] = 1;
    const [x, z] = [b % BLOCKS, Math.floor(b / BLOCKS)],
      from = (v: number) => Math.floor(v / PARTS) * CELLS + (v % PARTS) * WIDE,
      to = (v: number) => Math.min(from(v) + WIDE, (Math.floor(v / PARTS) + 1) * CELLS);
    for (let j = from(z); j < to(z); j++) {
      const [p, q] = [j * N + from(x), j * N + to(x)];
      H.set(B.subarray(p, q), p);
      W.fill(0, p, q);
      way.fill(0, p, q);
      flow.fill(0, p * 2, q * 2);
      for (let c = p; c < q; c++) {
        mask[c * 4] = mask[c * 4 + 1] = mask[c * 4 + 2] = 0;
        mask[c * 4 + 3] = 255;
      }
    }
  }
  const affected = ({ blocks }: { blocks: Set<number> }) => {
    for (const b of blocks) if (redo[b]) return true;
    return false;
  };
  const dig = streams.filter(affected).flatMap((w) => w.item.map((s): [Stroke, River] => [s, runs.get(s)!]));
  if (dig.length) carve(dig);
  waterOf = waterNow;
  tracks = tracksNow;
  banks = [...runs.values()].flatMap((r) => r.banks);
  falls = [...runs.values()].flatMap((r) => r.falls);
  for (const h of houses) if (affected(h)) pad(h.item);
  for (const f of fields) if (affected(f)) till(f.item);
  for (const f of plays)
    if (affected(f)) {
      level(f.item);
      wear(f.item);
    }
  for (const w of walls) if (affected(w)) clearFor(w.item);
  for (const p of paths) if (affected(p)) tread(p.item, ways.get(p.item)!);
  // those further up follow the ground that the others stand on now
  settle();
  return [...changed].sort((a, b) => a - b);
}
