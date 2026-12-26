import { isPart, roofAt } from '../core/castle';
import { H, samp, trodden } from '../core/grid';
import { outside } from '../core/terrain';
import type { House, Pt, Stroke } from '../core/types';
import { st } from '../core/village';
import { PALISADE, bones, stretches, type Bones } from '../core/walls';

export interface Gate {
  /** how far along the stretch */
  at: number;
  /** height of the way through */
  y: number;
}
export interface Stretch {
  a: Pt;
  b: Pt;
  len: number;
  /** heights of the walk on top at either end */
  ya: number;
  yb: number;
  gates: Gate[];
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
}
/** Half of what a gatehouse takes of the wall */
export const GATE = 2,
  /** half of a tower at a corner */
  TOWER = 1.25;
export const HIGH = 2.8,
  /** how much more a roof over the walk needs */
  COVER = 1.75;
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
    return {
      a: [p.x, p.z],
      b: [q.x, q.z],
      len,
      ya: p.top,
      yb: q.top,
      gates,
      in: [hidden(held[i], 0, 1), hidden(held[j], len, -1)],
    };
  });
  return { wall, wood, closed: b.closed, p: b.p, corners, sides };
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
