import { BOX, EIGHT, LID, TEETH, isPart, partsOf, roofAt, wallAt } from '../core/castle';
import { curve } from '../core/curves';
import { plot } from '../core/fun';
import { H, W, samp, trodden } from '../core/grid';
import { outside } from '../core/terrain';
import type { House, Pt, Stroke } from '../core/types';
import { st } from '../core/village';
import { KEEP } from '../core/uses';
import { PALISADE, bones, stretches, type Bones } from '../core/walls';
import { FH } from '../generators/style';

export interface Gate {
  /** how far along the stretch */
  at: number;
  /** height of the way through */
  y: number;
}
/** Where water goes under the wall: through a drain with bars in it, or under as many arches as it takes */
export interface Sluice {
  /** where along the stretch it begins and ends */
  lo: number;
  hi: number;
  /** height of the water, and of its bed */
  level: number;
  bed: number;
  arches: number;
  bars: boolean;
}
export interface Stretch {
  a: Pt;
  b: Pt;
  len: number;
  /** heights of the walk on top at either end */
  ya: number;
  yb: number;
  gates: Gate[];
  sluices: Sluice[];
  /** how much of it is inside a part of the castle at either end */
  in: [number, number];
}
export interface Corner {
  x: number;
  z: number;
  /** lowest ground under it */
  low: number;
  top: number;
  tower: boolean;
  /** which way it is turned, in line with the wall */
  a: number;
  /** the wall ends in a part of the castle here, and that is all the tower it needs */
  into?: true;
}
export interface Fort {
  wall: Stroke;
  wood: boolean;
  closed: boolean;
  p: Pt[];
  corners: Corner[];
  sides: Stretch[];
  /** the free runs of the walk, one after the other around it */
  walk: Run[];
  doors: WalkDoor[];
  /** the way up to the walk from the yard */
  stairs: Stairs | null;
}
/** A part of the walk with nothing in the way */
export interface Run {
  side: number;
  lo: number;
  hi: number;
  /** one can go on from its end to the next one: through a tower, a gatehouse, or only around a bend */
  on: boolean;
}
/** A door from the walk into what stands on it */
export interface WalkDoor {
  side: number;
  /** its middle, which way it looks out, and the height of the walk there */
  x: number;
  z: number;
  a: number;
  y: number;
  /** where it is in the wall of a tower, see `wallAt` */
  t: number;
  u: number;
  /** the corner whose tower it is in, or the seed of the part of the castle. Neither: a gatehouse */
  corner?: number;
  of?: number;
}
/** Steps along the inside of the wall */
export interface Stairs {
  side: number;
  /** how far along the stretch they reach the top, and which way they go down from there */
  at: number;
  way: 1 | -1;
  long: number;
  y0: number;
  y1: number;
}
/** Half of what a gatehouse takes of the wall */
export const GATE = 2,
  /** half of a tower at a corner */
  TOWER = 1.25;
export const HIGH = 2.8,
  /** how much more a roof over the walk needs */
  COVER = 1.75;
/** The walk is this much over the height of the wall */
const WALK = 0.09;
const REACH = 2.2;
/** What stands on the ground of a castle, near a place on a wall */
const by = (x: number, z: number): House | undefined => {
  let far = REACH,
    out: House | undefined;
  for (const h of st.houses) {
    const d = isPart(h) ? outside(h, x, z) : Infinity;
    if (d < far) [far, out] = [d, h];
  }
  return out;
};
/** A corner that is close to a part of the castle is in it, so that the wall and the castle are one */
function into(b: Bones): { p: Pt[]; held: (House | undefined)[] } {
  const held = b.p.map((q) => by(...q)),
    p = b.p.map((q, i): Pt => {
      const h = held[i];
      if (!h) return q;
      const l = Math.hypot(h.x - q[0], h.z - q[1]) || 1,
        [u, v] = [(h.x - q[0]) / l, (h.z - q[1]) / l];
      let t = 0;
      while (t < l && outside(h, q[0] + u * t, q[1] + v * t) > -0.5) t += 0.1;
      return [q[0] + u * t, q[1] + v * t];
    });
  // never two in one place
  const keep = p.map(
    (q, i) => !i || !held[i] || held[i] !== held[i - 1] || Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]) > 1,
  );
  return { p: p.filter((_, i) => keep[i]), held: held.filter((_, i) => keep[i]) };
}

/** The least from a corner to the middle of a gate. A tower may lean on the gatehouse, but not stand in the way. */
const ROOM = 2.55;
/** Where along the line from q to o paths cross it, and how wide they are there */
function ways(q: Pt, o: Pt): { at: number; wide: number }[] {
  const l = Math.hypot(o[0] - q[0], o[1] - q[1]),
    n = Math.max(1, Math.ceil(l / 0.25)),
    out: { at: number; wide: number }[] = [];
  for (let s = 0, from = -1; s <= n + 1; s++) {
    const t = s / n,
      on = s <= n && trodden(q[0] + (o[0] - q[0]) * t, q[1] + (o[1] - q[1]) * t) > 70;
    if (on && from < 0) from = s;
    if (on || from < 0) continue;
    out.push({ at: (((from + s - 1) / 2) * l) / n, wide: ((s - from) * l) / n });
    from = -1;
  }
  return out;
}
/** Wider than this, water goes under arches one can row through, and there are bars in no more than a brook's drain */
const BROOK = 2.6,
  /** how wide one arch can be, and all of them */
  ARCH = 5.2,
  LAKE = 18;
/** Where the line from q to o goes over water, between `from` and `to` along it */
function sluices(q: Pt, o: Pt, from: number, to: number): Sluice[] {
  const l = Math.hypot(o[0] - q[0], o[1] - q[1]),
    step = 0.2,
    out: Sluice[] = [],
    /** how the water stands across the wall there: it may come at a slant */
    look = (t: number) => {
      let [level, bed] = [-Infinity, Infinity];
      for (const e of [-0.5, 0, 0.5]) {
        const [x, z] = [
            q[0] + ((o[0] - q[0]) * t) / l - ((o[1] - q[1]) / l) * e,
            q[1] + ((o[1] - q[1]) * t) / l + ((o[0] - q[0]) / l) * e,
          ],
          [w, h] = [samp(W, x, z), samp(H, x, z)];
        if (w - h > 0.04) level = Math.max(level, w);
        bed = Math.min(bed, h);
      }
      return { level, bed };
    };
  let now: { lo: number; level: number; bed: number } | null = null;
  for (let t = from; t <= to + step; t += step) {
    const { level, bed } = t <= to ? look(t) : { level: -Infinity, bed: 0 };
    if (level > -Infinity) {
      now ??= { lo: t, level, bed };
      now.level = Math.max(now.level, level);
      now.bed = Math.min(now.bed, bed);
      continue;
    }
    if (now) {
      const lo = Math.max(from, now.lo - 0.25),
        hi = Math.min(to, t - step + 0.25),
        wide = hi - lo;
      // a wall that is built out into a lake stands on its bed
      if (wide > 0.7 && wide < LAKE)
        out.push({ ...now, lo, hi, arches: Math.max(1, Math.ceil(wide / ARCH - 0.15)), bars: wide < BROOK });
    }
    now = null;
  }
  return out;
}
/** Where a path crosses too close to a corner for a gatehouse, the corner is left out and the wall runs straight on */
function widen(b: Bones): Bones {
  const p = b.p.slice(),
    least = b.closed ? 4 : 2;
  for (let k = 0; k < 8 && p.length > least; k++) {
    let out = -1;
    for (const [i, j] of stretches({ ...b, p })) {
      const [q, o] = [p[i]!, p[j]!],
        l = Math.hypot(o[0] - q[0], o[1] - q[1]),
        tight = ways(q, o).find((w) => Math.min(w.at, l - w.at) < ROOM - 0.4);
      if (!tight) continue;
      // the ends of an open wall stay
      const ends = (c: number) => !b.closed && (c === 0 || c === p.length - 1),
        near = tight.at < l / 2 ? i : j,
        c = ends(near) ? i + j - near : near;
      if (ends(c)) continue;
      out = c;
      break;
    }
    if (out < 0) break;
    p.splice(out, 1);
  }
  return { ...b, p };
}
/** A path never ends at a tower: one along a straight stretch steps aside, and a corner is cut off to make room for a gate */
function open(b: Bones): Bones {
  const touched = ([x, z]: Pt, u: number, v: number, r: number) => {
    for (let t = -r; t <= r; t += 0.25) if (trodden(x + u * t, z + v * t) > 70) return true;
    return false;
  };
  const p = b.p.flatMap((q, i): Pt[] => {
    const before = b.p[i - 1] ?? (b.closed ? b.p.at(-1)! : null),
      after = b.p[i + 1] ?? (b.closed ? b.p[0]! : null);
    if (!before || !after) return [q];
    const way = (to: Pt) => {
      const l = Math.hypot(to[0] - q[0], to[1] - q[1]);
      return [(to[0] - q[0]) / l, (to[1] - q[1]) / l, l] as const;
    };
    const [u, v, l] = way(before),
      [s, t, m] = way(after);
    if (Math.abs(u * t - v * s) < 0.02) return touched(q, s, t, 3.2) ? [] : [q];
    if (!touched(q, u, v, ROOM - 0.4) && !touched(q, s, t, ROOM - 0.4)) return [q];
    const [k, n] = [Math.min(4.2, l * 0.45), Math.min(4.2, m * 0.45)];
    // too tight a corner to cut: leave it out altogether
    if (Math.hypot(u * k - s * n, v * k - t * n) < ROOM * 2 + 0.05 && b.p.length > (b.closed ? 4 : 2)) return [];
    return [
      [q[0] + u * k, q[1] + v * k],
      [q[0] + s * n, q[1] + t * n],
    ];
  });
  return { ...b, p };
}
/** How a drawn wall stands on the ground as it is now, and where paths go through it */
export function fort(wall: Stroke): Fort {
  const lines = widen(open(widen(open(bones(wall))))),
    { p: points, held } = into(lines),
    b: Bones = { p: points, closed: lines.closed && points.length > 2 },
    high = HIGH + (wall.high ?? 0),
    wood = wall.k === PALISADE,
    around = ([x, z]: Pt, r: number) =>
      [0, 1, 2, 3, 4, 5, 6, 7].map((k) => samp(H, x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r)),
    corners: Corner[] = b.p.map((p, i) => {
      const g = [samp(H, ...p), ...around(p, 1.2)],
        before = b.p[i - 1] ?? (b.closed ? b.p.at(-1)! : null),
        after = b.p[i + 1] ?? (b.closed ? b.p[0]! : null);
      const on = after ?? before ?? [p[0] + 1, p[1]];
      let turn = 9;
      if (before && after) {
        const d = Math.atan2(after[1] - p[1], after[0] - p[0]) - Math.atan2(p[1] - before[1], p[0] - before[0]);
        turn = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
      }
      // a straight joint is where a long stretch was parted, and wants a tower. A slight bend does not.
      return {
        x: p[0],
        z: p[1],
        low: Math.min(...g),
        top: Math.max(...g) + high,
        tower: !held[i] && (turn > 0.5 || (turn < 0.02 && !wood)),
        ...(held[i] && { into: true as const }),
        a: Math.atan2(p[1] - on[1], on[0] - p[0]),
      };
    }),
    parts = stretches(b);
  // the walk on top is even, so where the ground rises in between the ends rise too
  for (let k = 0; k < 4; k++)
    for (const [i, j] of parts) {
      const [p, q] = [corners[i]!, corners[j]!],
        n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.8);
      let short = 0;
      for (let s = 0; s <= n; s++) {
        const t = s / n;
        short = Math.max(
          short,
          samp(H, p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t) + high - 0.6 - (p.top + (q.top - p.top) * t),
        );
      }
      p.top += short;
      q.top += short;
    }
  const sides = parts.map(([i, j]): Stretch => {
    const [p, q] = [corners[i]!, corners[j]!],
      len = Math.hypot(q.x - p.x, q.z - p.z),
      gates: Gate[] = [],
      room = Math.min(len / 2, GATE + TOWER * 0.8),
      hidden = (h: House | undefined, from: number, way: number) => {
        let t = 0;
        while (
          h &&
          t < len / 2 &&
          outside(h, p.x + ((q.x - p.x) * (from + way * t)) / len, p.z + ((q.z - p.z) * (from + way * t)) / len) < 0
        )
          t += 0.1;
        return t;
      };
    if (len > ROOM * 2) {
      for (const w of ways([p.x, p.z], [q.x, q.z])) {
        const at = Math.max(room, Math.min(len - room, w.at));
        // a path that runs along the wall is not a way through it
        if (w.wide < 4.5 && !gates.some((g) => Math.abs(g.at - at) < GATE * 2 + 0.3))
          gates.push({ at, y: samp(H, p.x + ((q.x - p.x) * at) / len, p.z + ((q.z - p.z) * at) / len) });
      }
    }
    // between the towers and the gatehouses, which stand on the bottom
    const free: [number, number][] = [],
      ends = [p, q].map((c) => (c.tower ? TOWER : 0.55)) as [number, number];
    let from = Math.max(ends[0], hidden(held[i], 0, 1)) + 0.1;
    for (const g of [...gates].sort((a, b) => a.at - b.at)) {
      free.push([from, g.at - GATE - 0.05]);
      from = g.at + GATE + 0.05;
    }
    free.push([from, len - Math.max(ends[1], hidden(held[j], len, -1)) - 0.1]);
    return {
      a: [p.x, p.z],
      b: [q.x, q.z],
      len,
      ya: p.top,
      yb: q.top,
      gates,
      sluices: free.flatMap(([lo, hi]) => (hi > lo ? sluices([p.x, p.z], [q.x, q.z], lo, hi) : [])),
      in: [hidden(held[i], 0, 1), hidden(held[j], len, -1)],
    };
  });
  const f: Fort = { wall, wood, closed: b.closed, p: b.p, corners, sides, walk: [], doors: [], stairs: null };
  if (!wood) {
    walkOn(f, parts);
    f.stairs = stairsOf(f);
  }
  return f;
}
/** The tower on a corner, as a part of a castle like any other */
export function towerOf({ wall }: Pick<Fort, 'wall'>, c: Corner, i: number): House {
  const { form = BOX, top = TEETH, high = 0, roof, c: color = 0, born } = wall,
    lid = c.top + 2 + (roof ? COVER : 0),
    n = Math.max(1, Math.floor((lid - c.low - LID) / FH)),
    size = TOWER * 2;
  return {
    ...{ x: c.x, z: c.z, y: lid - LID - n * FH, a: c.a, n, s: wall.s + i * 7, c: color, k: 1, u: KEEP, top, born },
    ...(form ? { w: 0, d: 0, r: TOWER * 1.08 } : { w: size, d: size }),
    ...(form === EIGHT && { e: 1 }),
    open: high > 1 ? 0 : 1,
  } as House;
}
export const walkAt = (s: Stretch, along: number) => s.ya + ((s.yb - s.ya) * along) / s.len + WALK;
/** Finds the free runs of the walk, the doors where it meets something, and where one can go on */
function walkOn(f: Fort, parts: [number, number][]) {
  const towers = f.corners.map((c, i) => (c.tower ? towerOf(f, c, i) : null)),
    castle = partsOf(),
    r3 = (v: number) => Math.round(v * 1000) / 1000;
  /** the door at the end of a run, if there is anything to go into */
  const door = (side: number, at: number, way: 1 | -1): WalkDoor | null => {
    const s = f.sides[side]!,
      y = walkAt(s, at),
      along = Math.atan2(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    if (s.gates.some((g) => Math.abs(g.at - way * GATE - at) < 0.02)) {
      const [x, z] = beside(s, at, 0);
      return { side, x, z, a: along + (way > 0 ? Math.PI : 0), y, t: 0, u: 0 };
    }
    for (let t = -0.1; t < 1.7; t += 0.05) {
      const [x, z] = beside(s, at + way * t, 0),
        corner = parts[side]!.findIndex((c) => towers[c] && outside(towers[c]!, x, z) < 0),
        o = corner < 0 ? castle.find((h) => outside(h, x, z) < 0 && h.y < y + 0.1 && roofAt(h) > y) : undefined,
        h = corner < 0 ? o : towers[parts[side]![corner]!]!;
      if (!h) continue;
      const w = roofAt(h) > y + 1.8 ? wallAt(h, x, z) : null;
      return (
        w && {
          ...{ side, x: w.x, z: w.z, a: w.a, y, t: r3(w.t), u: r3(w.u) },
          ...(o ? { of: o.s } : { corner: parts[side]![corner]! }),
        }
      );
    }
    return null;
  };
  const ends: { lo: WalkDoor | null; hi: WalkDoor | null }[] = [];
  f.sides.forEach((s, side) => {
    for (const [lo, hi] of runs(f, s)) {
      if (hi - lo < 0.5) continue;
      f.walk.push({ side, lo, hi, on: false });
      ends.push({ lo: door(side, lo, -1), hi: door(side, hi, 1) });
    }
  });
  f.walk.forEach((run, k) => {
    const next = f.walk[k + 1] ?? (f.closed && f.walk.length > 1 ? f.walk[0]! : null),
      { hi } = ends[k]!,
      { lo } = ends[(k + 1) % ends.length]!;
    if (!next || (next.side !== run.side && (run.side + 1) % f.sides.length !== next.side)) return;
    // around a bend there is nothing to go through
    const open = !hi && !lo && next.side !== run.side && f.sides[run.side]!.len - run.hi < 0.05 && next.lo < 0.05;
    run.on = open || (!!hi && !!lo && hi.of === lo.of && hi.corner === lo.corner);
  });
  for (const { lo, hi } of ends) for (const d of [lo, hi]) if (d) f.doors.push(d);
}
/** Half of the width of the steps, and how far from the middle of the wall they are */
export const STEPS = { half: 0.44, out: -0.95, landing: 0.5 };
/** Somewhere along the inside of the wall with room for steps down to the yard */
function stairsOf(f: Fort): Stairs | null {
  if (f.walk.reduce((l, r) => l + r.hi - r.lo, 0) < 5) return null;
  const fences = st.yards.flatMap((y) => curve(y.p, 0.4)),
    free = ([x, z]: Pt) =>
      samp(W, x, z) - samp(H, x, z) < 0.02 &&
      samp(H, x, z) > 0.05 &&
      trodden(x, z) < 60 &&
      !st.houses.some((h) => outside(h, x, z) < 0.35) &&
      !st.fun.some((o) => outside(plot(o), x, z) < 0.1) &&
      !st.trees.some((t) => Math.hypot(t[0] - x, t[1] - z) < 0.6) &&
      !fences.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.5);
  for (const r of [...f.walk].sort((a, b) => b.hi - b.lo - (a.hi - a.lo))) {
    const s = f.sides[r.side]!;
    if (r.hi - r.lo < 2.4) break;
    for (const k of [0.5, 0, 1, 0.25, 0.75])
      for (const way of [1, -1] as const) {
        const at = r.lo + 0.6 + (r.hi - r.lo - 1.2) * k,
          y1 = walkAt(s, at);
        let long = 3,
          y0 = 0;
        for (let i = 0; i < 4; i++) {
          y0 = samp(H, ...beside(s, at + way * long, STEPS.out));
          long = STEPS.landing + Math.max(0.5, y1 - y0) * 0.95;
        }
        const end = at + way * (long + 0.7);
        if (y1 - y0 < 1 || end < 0.4 || end > s.len - 0.4) continue;
        let ok = true;
        for (let t = -STEPS.landing; ok && t <= long + 0.8; t += 0.4) {
          const x = at + way * t;
          ok =
            !s.gates.some((g) => Math.abs(g.at - x) < GATE + 0.3) &&
            [-0.75, -1.5].every((o) => free(beside(s, x, o))) &&
            // no tower or wall that comes in at an angle
            !f.corners.some((c) => c.tower && Math.hypot(...minus(beside(s, x, STEPS.out), c)) < TOWER * 1.42 + 0.5);
        }
        if (ok) return { side: r.side, at, way, long, y0, y1 };
      }
  }
  return null;
}
const minus = (p: Pt, c: { x: number; z: number }): Pt => [p[0] - c.x, p[1] - c.z];
/** How high the wall or its steps are under a point, or null for one that is on the ground */
export function footing(f: Fort, x: number, z: number): number | null {
  let out: number | null = null,
    near = 0.62;
  for (const s of f.sides) {
    const [u, v] = [(s.b[0] - s.a[0]) / s.len, (s.b[1] - s.a[1]) / s.len],
      [p, q] = [x - s.a[0], z - s.a[1]],
      along = p * u + q * v,
      off = Math.abs(q * u - p * v);
    if (off < near && along > -1.3 && along < s.len + 1.3)
      [near, out] = [off, walkAt(s, Math.max(0, Math.min(s.len, along)))];
  }
  const { stairs } = f;
  // across a tower from one stretch to the next
  if (out === null) for (const c of f.corners) if (!f.wood && Math.hypot(x - c.x, z - c.z) < 1.5) out = c.top + WALK;
  if (out !== null || !stairs) return out;
  const s = f.sides[stairs.side]!,
    [u, v] = [(s.b[0] - s.a[0]) / s.len, (s.b[1] - s.a[1]) / s.len],
    [p, q] = [x - s.a[0], z - s.a[1]],
    down = (p * u + q * v - stairs.at) * stairs.way,
    off = q * u - p * v;
  if (off < STEPS.out - STEPS.half - 0.15 || off > 0 || down < -STEPS.landing - 0.2 || down > stairs.long) return null;
  const k = Math.max(0, down - STEPS.landing) / (stairs.long - STEPS.landing);
  return stairs.y1 + (stairs.y0 - stairs.y1) * k;
}
/** A point beside a stretch: how far along, and how far outside it */
export const beside = (s: Stretch, along: number, out: number): Pt => {
  const u = (s.b[0] - s.a[0]) / s.len,
    v = (s.b[1] - s.a[1]) / s.len;
  return [s.a[0] + u * along - v * out, s.a[1] + v * along + u * out];
};

/** The free runs along the walk of a stretch: between its towers, its gatehouses and whatever of the castle stands on it */
export function runs(f: Fort, s: Stretch): [number, number][] {
  const end = (p: Pt) => (f.corners.some((c) => c.tower && c.x === p[0] && c.z === p[1]) ? TOWER : 0),
    stop: [number, number][] = [
      [-1, Math.max(end(s.a), s.in[0])],
      ...s.gates.map((g): [number, number] => [g.at - GATE, g.at + GATE]),
      [s.len - Math.max(end(s.b), s.in[1]), s.len + 1],
    ];
  const y = Math.min(s.ya, s.yb);
  for (const h of st.houses) {
    if (!isPart(h) || roofAt(h) < y) continue;
    let from: number | null = null;
    for (let t = 0; t <= s.len; t += 0.25) {
      const on = outside(h, ...beside(s, t, 0)) < 0.4;
      if (on) from ??= t;
      if (from !== null && (!on || t + 0.25 > s.len)) {
        stop.push([from, t]);
        from = null;
      }
    }
  }
  stop.sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let at = 0;
  for (const [a, b] of stop) {
    if (a > at) out.push([at, a]);
    at = Math.max(at, b);
  }
  return out;
}
