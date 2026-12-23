import { EDGE, H, W, groundAt, pathAt, samp } from '../core/grid';
import { hash, pick, rng } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { plans } from '../generators/build';
import { body, world } from '../generators/plan';
import { FH } from '../generators/style';
import { chartWoods, meadow, shade } from '../world/nature';
import { clear, floorAt } from '../world/roads';
import { run } from '../state';
import { being, give, type Being, type Look, type Task } from './being';

/** Where each of the wild ones belongs */
const homes = new Map<string, Pt>(),
  r = Math.random;
let ridges: [x: number, y: number, z: number][] = [];

const near = ([x, z]: Pt, from: number, to: number): Pt => {
  const a = r() * 6.283,
    d = from + r() * (to - from);
  return [x + Math.cos(a) * d, z + Math.sin(a) * d];
};
/** The first of a few places that can be walked straight to */
function somewhere(b: Being, home: Pt, from: number, to: number): Pt[] {
  for (let i = 0; i < 7; i++) {
    const p = near(home, from, to);
    if (clear([b.x, b.z], p)) return [p];
  }
  return [];
}
/** Graze between the trees, looking up now and then */
function graze(b: Being): Task {
  const home = homes.get(b.id)!;
  if (run.light === 2 && r() < 0.6)
    return {
      route: Math.hypot(b.x - home[0], b.z - home[1]) > 4 ? somewhere(b, home, 0, 3) : [],
      act: 'rest',
      time: 15 + r() * 20,
    };
  const mood = r();
  if (mood < 0.55) return { route: somewhere(b, [b.x, b.z], 0.5, 1.8), pace: 0.45, act: 'eat', time: 4 + r() * 6 };
  if (mood < 0.75) return { act: 'stand', time: 2 + r() * 4 };
  return { route: somewhere(b, home, 0, 6), pace: 0.9, act: 'eat', time: 3 + r() * 5 };
}
/** A few hops, a nibble, a few hops */
function hop(b: Being): Task {
  const home = homes.get(b.id)!;
  if (r() < 0.2) return { act: 'rest', time: 4 + r() * 10 };
  return { route: somewhere(b, r() < 0.5 ? home : [b.x, b.z], 0.4, 2.2), pace: 1.3, act: 'eat', time: 1.5 + r() * 5 };
}
/** From one ridge to another, down to pick something up, or a round over the roofs */
function flit(b: Being): Task {
  const home = homes.get(b.id)!,
    mood = r(),
    calm = run.light === 2;
  if (calm && b.up && b.act === 'stand' && !b.route.length) return { act: 'stand', time: 20 + r() * 20, up: b.up };
  if (!calm && mood < 0.3) {
    const c: Pt = [home[0] + (r() - 0.5) * 8, home[1] + (r() - 0.5) * 8],
      way = r() < 0.5 ? 1 : -1,
      a0 = Math.atan2(b.x - c[0], b.z - c[1]),
      R = 6 + r() * 6;
    return {
      route: Array.from({ length: 9 }, (_, i): Pt => {
        const a = a0 + way * (i + 1) * 0.65;
        return [c[0] + Math.sin(a) * R, c[1] + Math.cos(a) * R];
      }),
      pace: 3.4,
      up: 8 + r() * 3,
    };
  }
  const roofs = ridges.filter((q) => Math.hypot(q[0] - home[0], q[2] - home[1]) < 24);
  if (roofs.length && (calm || mood < 0.7)) {
    const q = pick(roofs, r);
    return { route: [[q[0], q[2]]], pace: 3.2, act: 'stand', time: 5 + r() * 14, up: q[1] - floorAt(q[0], q[2]) };
  }
  for (let i = 0; i < 6; i++) {
    const p = near(home, 1, 9);
    if (clear(p, [p[0] + 0.1, p[1]]) && shade(...p) < 0.3)
      return { route: [p], pace: 3, act: 'eat', time: 3 + r() * 7, up: 0 };
  }
  return { route: [near(home, 1, 4)], pace: 2.6, up: 5 };
}
/** From flower to flower. After sunset they are gone. */
function flutter(b: Being): Task {
  const home = homes.get(b.id)!;
  if (run.light === 2) return { inside: true, time: 5 };
  return {
    route: [near([b.x, b.z], 0.3, 1.1), near(home, 0, 3)],
    pace: 0.8,
    time: r() < 0.4 ? 1 + r() * 2 : 0,
    up: 0.35 + r() * 0.8,
  };
}

const dry = (x: number, z: number) => samp(H, x, z) > Math.max(0.35, samp(W, x, z) + 0.1);
const flat = (x: number, z: number) =>
  Math.abs(groundAt(x + 1, z) - groundAt(x - 1, z)) + Math.abs(groundAt(x, z + 1) - groundAt(x, z - 1)) < 1.6;
const alone = (x: number, z: number, d: number) => !st.houses.some((h) => outside(h, x, z) < d);

/** Places of some kind in rings around the village, apart from each other */
function places(most: number, apart: number, seed: number, good: (x: number, z: number) => boolean): Pt[] {
  const out: Pt[] = [],
    from: Pt[] = st.houses.length ? st.houses.filter((_, i) => i % 5 === 0).map((h) => [h.x, h.z]) : [[0, 0]];
  for (const [i, c] of from.entries())
    for (let k = 0; k < 90 && out.length < most; k++) {
      const a = hash(k, seed + i) * 6.283,
        d = 5 + (k / 90) * 42,
        x = Math.round(c[0] + Math.cos(a) * d),
        z = Math.round(c[1] + Math.sin(a) * d);
      if (Math.abs(x) > EDGE - 6 || Math.abs(z) > EDGE - 6 || out.some((p) => Math.hypot(p[0] - x, p[1] - z) < apart))
        continue;
      if (good(x, z)) out.push([x, z]);
    }
  return out;
}

const COATS = ['#b98458', '#a9744c', '#c49368'],
  FUR = ['#b49a7c', '#a1866a', '#d8c6ac', '#8f7a66'],
  FEATHERS: Being['tints'][] = [
    ['#f4efe4', '#dfd8ca', '#e2a24f'],
    ['#8d99a8', '#6f7b8c', '#e2a24f'],
    ['#5b6470', '#48505c', '#d9a05a'],
  ],
  WINGS = ['#f3d27c', '#f0b9a8', '#a9c4e6', '#f6efe0', '#c5aee0'];

/** Deer at the edge of the forest, rabbits in the open, birds over the roofs and butterflies where flowers grow */
export function wildlife(old: Map<string, Being>): Being[] {
  homes.clear();
  chartWoods();
  ridges = st.houses.flatMap((h) => {
    const p = plans.get(h.s);
    if (!p || p.kind === 'shed' || h.r) return [];
    const top = h.y + h.n * FH + p.rise + 0.1,
      b = body(h, p),
      along = (p.ridge ? p.d : p.w) / 2 - 0.5;
    return [-0.8, -0.2, 0.55].map((k): [number, number, number] => {
      const [x, z] = p.ridge ? world(b, 0, k * along) : world(b, k * along, 0);
      return [x, top, z];
    });
  });
  const out: Being[] = [];
  const add = (
    id: string,
    look: Look,
    s: number,
    [x, z]: Pt,
    home: Pt,
    size: number,
    tints: Being['tints'],
    next: Being['next'],
  ) => {
    homes.set(id, home);
    const was = old.get(id);
    if (was && !was.up && (!dry(was.x, was.z) || !alone(was.x, was.z, 0.1)))
      Object.assign(was, { x, z, route: [], here: 0 });
    out.push(was ?? being({ id, look, s, x, z, a: (s % 60) / 10, size, tints, next }));
  };
  const name = (k: string, p: Pt) => k + p[0] + ',' + p[1] + '_';
  for (const p of places(
    3,
    26,
    11,
    (x, z) =>
      dry(x, z) && flat(x, z) && alone(x, z, 9) && pathAt(x, z) < 20 && shade(x, z) > 0.12 && shade(x, z) < 0.75,
  )) {
    const q = rng(p[0] * 31 + p[1]);
    for (let i = 0, n = 2 + Math.floor(q() * 3); i < n; i++)
      add(
        name('w', p) + i,
        i ? 'doe' : 'stag',
        i * 7 + 1,
        [p[0] + (q() - 0.5) * 3, p[1] + (q() - 0.5) * 3],
        p,
        i === 2 ? 0.6 : i ? 0.92 : 1.05,
        [pick(COATS, q), '#f0e2c9', '#8a6a4c'],
        graze,
      );
  }
  for (const p of places(
    5,
    14,
    23,
    (x, z) =>
      dry(x, z) && flat(x, z) && alone(x, z, 3) && pathAt(x, z) < 20 && shade(x, z) < 0.3 && meadow(x, z) > 0.45,
  )) {
    const q = rng(p[0] * 17 + p[1]);
    for (let i = 0, n = 2 + Math.floor(q() * 2); i < n; i++) {
      const fur = pick(FUR, q);
      add(
        name('k', p) + i,
        'rabbit',
        i * 5 + 2,
        [p[0] + q() * 2 - 1, p[1] + q() * 2 - 1],
        p,
        0.8 + q() * 0.35,
        [fur, '#f6eee0', '#e8b4a4'],
        hop,
      );
    }
  }
  for (const p of places(4, 13, 37, (x, z) => !run.winter && dry(x, z) && meadow(x, z) > 0.62 && shade(x, z) < 0.3)) {
    const q = rng(p[0] * 7 + p[1]);
    for (let i = 0; i < 3; i++)
      add(
        name('b', p) + i,
        'moth',
        i * 3,
        [p[0] + q() * 2 - 1, p[1] + q() * 2 - 1],
        p,
        0.8 + q() * 0.4,
        [pick(WINGS, q), '#5a4a42', '#fff'],
        flutter,
      );
  }
  const flocks: Pt[] = [];
  for (const h of st.houses)
    if (flocks.length < 4 && !flocks.some((f) => Math.hypot(f[0] - h.x, f[1] - h.z) < 26)) {
      flocks.push([h.x, h.z]);
      const q = rng(h.s + 77),
        kind = pick(FEATHERS, q);
      for (let i = 0, n = 3 + Math.floor(q() * 3); i < n; i++)
        add(
          'f' + h.s + '_' + i,
          'bird',
          i * 11,
          [h.x + q() * 6 + 4, h.z + q() * 6 - 3],
          [h.x, h.z],
          0.85 + q() * 0.3,
          kind,
          flit,
        );
    }
  return out;
}

const SHY: Partial<Record<Look, [reach: number, pace: number, far: number]>> = {
  stag: [4.5, 4.2, 7],
  doe: [4.5, 4.2, 7],
  rabbit: [2.4, 3.6, 3.5],
  bird: [1.6, 3.6, 5],
};
/** Away from there, in whatever direction is open */
export function scatter(all: Being[], x: number, z: number, more = 1) {
  for (const b of all) {
    const shy = SHY[b.look];
    if (!shy || b.leaving || (b.up ?? 0) > 0.4) continue;
    const d = Math.hypot(b.x - x, b.z - z);
    if (d > shy[0] * more || (b.route.length && b.pace >= shy[1])) continue;
    const from = Math.atan2(b.x - x, b.z - z);
    for (const off of [0, 0.5, -0.5, 1, -1, 1.7, -1.7]) {
      const p: Pt = [b.x + Math.sin(from + off) * shy[2], b.z + Math.cos(from + off) * shy[2]];
      if (b.look !== 'bird' && !clear([b.x, b.z], p)) continue;
      give(b, {
        route: [p],
        pace: shy[1],
        act: 'stand',
        time: b.look === 'bird' ? 0 : 2 + r() * 3,
        face: [x, z],
        up: b.look === 'bird' ? 5 : 0,
      });
      break;
    }
  }
}
let look = 0;
/** They keep away from people */
export function wary(all: Being[], dt: number) {
  if ((look -= dt) > 0) return;
  look = 0.4;
  const folk = all.filter((b) => b.id[0] === 'p' && b.here > 0.5 && !b.inside);
  const wild = all.filter((b) => SHY[b.look]);
  if (wild.length) for (const p of folk) scatter(wild, p.x, p.z);
}
