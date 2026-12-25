import { curve } from './curves';
import { ARCHERY, QUARRY, ashore, from, isWork, landOf, plot } from './fun';
import { SKITTLES, TRADES, WATERMILL } from './trades';
import { H, W, samp } from './grid';
import { outside } from './terrain';
import type { Fun, House, Lamp, Pt } from './types';
import { st } from './village';

/**
 * What things turn towards by themselves: the path they stand at, the water, the hillside or a house close by.
 * Forward is the way that `v` goes in core/fun, (sin a, cos a).
 */
const QUARTER = Math.PI / 2,
  STEP = 0.3;
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** The one of the angles `a`, a quarter turned and so on that is closest to another */
export const squared = (a: number, to: number) => a + Math.round((to - a) / QUARTER) * QUARTER;
/** How far an angle is from another, when a quarter of a turn makes no difference */
export const askew = (a: number, b: number) => Math.abs(squared(a, b) - b);

interface Way {
  /** how far away its middle is, and the angle towards it */
  d: number;
  a: number;
}
/** The nearest path or bridge. Beside it one looks straight across it, whichever way it bends. */
export function wayBy(x: number, z: number, reach: number): Way | null {
  let best = reach,
    found: Way | null = null;
  for (const f of [...st.paths, ...st.bridges]) {
    const p = curve(f.p, STEP);
    if (p.length < 2) continue;
    let near = -1;
    for (let i = 0; i < p.length; i++) {
      const d = Math.hypot(p[i]![0] - x, p[i]![1] - z);
      if (d < best) [best, near] = [d, i];
    }
    if (near < 0) continue;
    const q = p[near]!,
      [b, c] = [p[Math.max(0, near - 4)]!, p[Math.min(p.length - 1, near + 4)]!],
      over = Math.atan2(-(c[1] - b[1]), c[0] - b[0]),
      to = Math.atan2(q[0] - x, q[1] - z),
      turn = Math.cos(to - over);
    // past its end one looks at the end, and on top of it across it
    found = { d: best, a: best > 0.4 && Math.abs(turn) < 0.8 ? to : angle(turn < 0 ? over + Math.PI : over) };
  }
  return found;
}
/** The nearest house, and the angle towards its nearest wall */
function houseBy(x: number, z: number, reach: number, but?: number): (Way & { h: House }) | null {
  let found: (Way & { h: House }) | null = null;
  for (const h of st.houses) {
    const d = h.s === but ? Infinity : outside(h, x, z);
    if (d >= reach) continue;
    reach = d;
    // straight away from the wall, or from its middle for a round one
    const e = 0.05,
      gx = outside(h, x + e, z) - outside(h, x - e, z),
      gz = outside(h, x, z + e) - outside(h, x, z - e);
    found = { d, a: Math.atan2(-gx, -gz), h };
  }
  return found;
}

/** The angle of the nearest place with corners */
function yardBy(x: number, z: number, reach: number, but?: number): number | null {
  let a: number | null = null;
  for (const f of st.fun) {
    if (f.s === but) continue;
    const p = plot(f),
      d = p.r ? Infinity : outside(p, x, z);
    if (d < reach) [reach, a] = [d, f.a];
  }
  return a;
}
/**
 * The angle at which something stands in line with what is around it, with its long side to the path. Null in the open.
 * `out` is how far it is from its middle to its edge, for what is larger than a house.
 */
export function lineUp(x: number, z: number, but?: number, out = 0): number | null {
  const next = houseBy(x, z, 2.5 + out, but);
  if (next && !next.h.r) return next.h.a;
  const way = wayBy(x, z, 7 + out);
  if (way) return way.a;
  const near = houseBy(x, z, 7 + out, but);
  return near && !near.h.r ? near.h.a : yardBy(x, z, 3 + out, but);
}
/** How much further it is from the middle of a place to its front than for one of the usual size */
export function further(f: Pick<Fun, 'k' | 'g' | 'w' | 'd'>): number {
  const [w, d, ahead = 0] = landOf(f);
  return Math.max(0, (d === undefined ? w : d / 2 + ahead) - 4);
}

const RAYS = 32;
const ray = (k: number): [a: number, s: number, c: number] => {
  const a = (k / RAYS) * Math.PI * 2;
  return [a, Math.sin(a), Math.cos(a)];
};
const wet = (x: number, z: number) => samp(H, x, z) < Math.max(0, samp(W, x, z)) - 0.02;
/** Out over the water: towards the nearest from land, and away from the shore for what is held over it */
function seaward(x: number, z: number): number | null {
  const here = wet(x, z);
  for (let d = 0.5; d < 45; d += d < 8 ? 0.5 : 1.5) {
    let [u, v] = [0, 0];
    for (let k = 0; k < RAYS; k++) {
      const [, s, c] = ray(k);
      if (wet(x + s * d, z + c * d) !== here) [u, v] = [u + s, v + c];
    }
    if (Math.hypot(u, v) > 0.01) return here ? Math.atan2(-u, -v) : Math.atan2(u, v);
  }
  return null;
}
/** With its back to the steepest rise around */
function downhill(x: number, z: number): number | null {
  const y = samp(H, x, z);
  let [u, v] = [0, 0];
  for (let k = 0; k < RAYS; k++) {
    const [, s, c] = ray(k);
    let rise = 0;
    for (const d of [3, 6, 10, 15, 22]) rise = Math.max(rise, (samp(H, x + s * d, z + c * d) - y) / (d + 4));
    // the steep ones count for the most
    [u, v] = [u + s * rise ** 3, v + c * rise ** 3];
  }
  return Math.hypot(u, v) > 0.01 ? Math.atan2(-u, -v) : null;
}
/** Which way a place of leisure or work looks at a point, if there is anything there to look at */
export function facing(f: Pick<Fun, 'k' | 'g' | 'w' | 'd'>, x: number, z: number, look: number): number | null {
  const out = ashore(f) || f.k === WATERMILL ? seaward(x, z) : null,
    own =
      f.k === QUARRY || TRADES[f.k ?? 0]?.needs === 'cliff'
        ? downhill(x, z)
        : // a mill has its wheel to the side
          out !== null && f.k === WATERMILL
          ? out - QUARTER
          : out;
  if (own !== null) return own;
  const reach = 9 + further(f),
    to = wayBy(x, z, reach)?.a ?? houseBy(x, z, reach)?.a ?? null;
  if (to === null) return null;
  // nobody shoots or bowls across a path
  return f.k === ARCHERY || f.k === SKITTLES ? to + (Math.cos(to + QUARTER - look) > 0 ? QUARTER : -QUARTER) : to;
}

/** The place, not the house, that a lamp stands at */
function placeBy(x: number, z: number, reach: number): number | null {
  let a: number | null = null;
  for (const f of st.fun) {
    const d = outside(plot(f), x, z);
    if (d >= reach) continue;
    reach = d;
    const [u, v]: Pt = isWork(f) ? from(f, 0, -0.5) : [f.x, f.z];
    a = Math.atan2(u - x, v - z);
  }
  return a;
}
/**
 * The way a lamp holds its light, as it is turned in generators/lamp: as it was turned by hand, or else out over the
 * path, away from the wall it stands at, or towards what is near.
 */
export function lampTurn(l: Lamp): number {
  if (l.a !== undefined) return l.a;
  const wall = houseBy(l.x, l.z, 1.1),
    to = wayBy(l.x, l.z, 4)?.a ?? (wall ? wall.a + Math.PI : (placeBy(l.x, l.z, 5) ?? houseBy(l.x, l.z, 6)?.a ?? null));
  // its arm goes out to the side
  return to === null ? l.s % 7 : angle(to - QUARTER);
}
