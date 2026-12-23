import { H, samp, trodden } from '../core/grid';
import type { Pt, Stroke } from '../core/types';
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
const HIGH = 2.8;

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
  const b = widen(open(widen(open(bones(wall))))),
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
        top: Math.max(...g) + HIGH,
        tower: turn > 0.5 || (turn < 0.02 && !wood),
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
          samp(H, p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t) + HIGH - 0.6 - (p.top + (q.top - p.top) * t),
        );
      }
      p.top += short;
      q.top += short;
    }
  const sides = parts.map(([i, j]): Stretch => {
    const [p, q] = [corners[i]!, corners[j]!],
      len = Math.hypot(q.x - p.x, q.z - p.z),
      gates: Gate[] = [],
      room = Math.min(len / 2, GATE + TOWER * 0.8);
    if (len > ROOM * 2) {
      for (const w of ways([p.x, p.z], [q.x, q.z])) {
        const at = Math.max(room, Math.min(len - room, w.at));
        // a path that runs along the wall is not a way through it
        if (w.wide < 4.5 && !gates.some((g) => Math.abs(g.at - at) < GATE * 2 + 0.3))
          gates.push({ at, y: samp(H, p.x + ((q.x - p.x) * at) / len, p.z + ((q.z - p.z) * at) / len) });
      }
    }
    return { a: [p.x, p.z], b: [q.x, q.z], len, ya: p.top, yb: q.top, gates };
  });
  return { wall, wood, closed: b.closed, p: b.p, corners, sides };
}
/** A point beside a stretch: how far along, and how far outside it */
export const beside = (s: Stretch, along: number, out: number): Pt => {
  const u = (s.b[0] - s.a[0]) / s.len,
    v = (s.b[1] - s.a[1]) / s.len;
  return [s.a[0] + u * along - v * out, s.a[1] + v * along + u * out];
};
