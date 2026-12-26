import { hayAt } from '../core/crops';
import { hash, rng } from '../core/math';
import type { Pt } from '../core/types';
import { COWS, HORSES, SHEEP } from '../core/yards';
import { clear, spot, type Spot } from '../world/roads';
import type { Herd } from '../world/rules';
import { run, touch } from '../state';
import type { Being, Task } from './being';
import type { Chore } from './chores';
import { isOpen, openNear, prop } from './props';

/**
 * In the summer the grass outside a pasture is mown, row by row. It lies there to dry, is raked together and set up in
 * stacks, and those are what the animals live on in the winter.
 */
export interface Meadow {
  /** the pasture it belongs to */
  s: number;
  at: Pt;
  a: number;
  swaths: (Being | null)[];
  stacks: (Being | null)[];
}
const MOST = touch ? 3 : 6,
  WIDE = 4.8,
  /** rows of cut grass, pieces in each, and how far apart they lie */
  ROWS = 5,
  PIECES = 3,
  ACROSS = 1.25,
  LONG = 1.95,
  ALL = ROWS * PIECES,
  STACKS: Pt[] = [
    [-2.1, -3.9],
    [0.1, -4.2],
    [2.2, -3.8],
  ],
  r = Math.random;
let meadows: Meadow[] = [],
  fresh: Being[] = [],
  due = 0;
export const hayfields = (): readonly Meadow[] => meadows;
/** On the ground: `u` across the rows and `v` along them */
const on = (m: Meadow, u: number, v: number): Pt => [
  m.at[0] + Math.cos(m.a) * u + Math.sin(m.a) * v,
  m.at[1] - Math.sin(m.a) * u + Math.cos(m.a) * v,
];
const rowAt = (i: number) => (i - (ROWS - 1) / 2) * ACROSS,
  /** some are a little ahead of others */
  how = (m: Meadow) => hayAt(run.year - (hash(m.s, 5) - 0.5) * 0.08),
  /** where a piece lies. The rows are mown to and fro. */
  piece = (k: number): Pt => {
    const row = Math.floor(k / PIECES),
      n = k % PIECES;
    return [rowAt(row), ((row % 2 ? PIECES - 1 - n : n) - (PIECES - 1) / 2) * LONG + 0.6];
  };

/** Every pasture has its own, where there is room for it. `same` when nothing was built since the last time. */
export function keepHay(herds: readonly Herd[], same: boolean): Being[] {
  if (!same) {
    const eat = herds.filter((h) => [SHEEP, COWS, HORSES].includes(h.k));
    meadows = meadows.filter((m) => eat.some((h) => h.area.yard.s === m.s) && isOpen(...m.at, WIDE));
    for (const { area } of eat) {
      const { p, yard: y } = area;
      if (meadows.length >= MOST) break;
      if (meadows.some((m) => m.s === y.s)) continue;
      const mid = [0, 1].map((k) => p.reduce((s, q) => s + q[k as 0 | 1], 0) / p.length) as Pt,
        size = Math.max(...p.map((q) => Math.hypot(q[0] - mid[0], q[1] - mid[1]))),
        q = rng(y.s),
        at = openNear(mid, [WIDE, size + 20], WIDE, q, {
          tries: 90,
          ok: (o) => !meadows.some((m) => Math.hypot(m.at[0] - o[0], m.at[1] - o[1]) < WIDE * 2 + 1),
        });
      if (at) meadows.push({ s: y.s, at, a: q() * 6.283, swaths: Array(ALL).fill(null), stacks: [null, null, null] });
    }
  }
  due = 0;
  fresh = [];
  return meadows.flatMap((m) => [...m.swaths, ...m.stacks].filter((b) => !!b));
}
export function forgetHay() {
  meadows = [];
  fresh = [];
  due = 0;
}
const DRY = '#cdb768',
  GREEN = '#a9b45c';
export function stepHay(all: Being[], dt: number) {
  if ((due -= dt) > 0) return;
  due = 0.5;
  for (const m of meadows) {
    const g = how(m),
      put = (l: (Being | null)[], k: number, there: boolean, make: () => Being) => {
        if (there && !l[k]) fresh.push((l[k] = make()));
        else if (!there && l[k]) {
          l[k].leaving = true;
          l[k] = null;
        }
        return l[k];
      };
    for (let k = 0; k < ALL; k++) {
      const b = put(m.swaths, k, g.cut * ALL > k + 0.5 && g.stacked * ALL <= k + 0.5, () =>
        prop('swath', on(m, ...piece(k)), { a: m.a + (hash(m.s, k) - 0.5) * 0.16 }),
      );
      // it is green when it is cut, and dries where it lies
      if (b) b.tints = [g.cut * ALL - k < 3 ? GREEN : DRY, DRY, DRY];
    }
    STACKS.forEach((at, i) => {
      const big = Math.min(1, Math.max(0, g.stacked * 3 - i)) * Math.min(1, Math.max(0, (1 - g.eaten) * 3 - i)),
        b = put(m.stacks, i, big > 0.04, () => prop('stack', on(m, ...at), { a: hash(m.s, i) * 6.283 }));
      if (!b) return;
      b.size = (0.35 + 0.65 * Math.sqrt(big)) * (0.92 + hash(m.s, i + 9) * 0.16);
      b.tints = ['#eccd74', run.winter ? '#e6eef8' : '#f3da8c', '#fff'];
    });
  }
  all.push(...fresh);
  fresh = [];
}
const busy = (m: Meadow) => {
  const g = how(m);
  return g.cut > 0 && g.stacked < 1;
};
/** What there is to do in the hay of a pasture, or in the nearest there is */
export function haying(by: number | Spot): Chore | null {
  if (run.winter || run.rain) return null;
  const near = meadows
      .filter(busy)
      .filter((m) => (typeof by === 'number' ? m.s === by : Math.hypot(m.at[0] - by.x, m.at[1] - by.z) < 45)),
    m = near[Math.floor(r() * near.length)];
  if (!m) return null;
  const g = how(m),
    kinds = [...(g.cut < 1 ? ['mow', 'mow'] : []), ...(g.cut > g.stacked + 0.1 ? ['rake', 'pitch'] : [])],
    what = kinds[Math.floor(r() * kinds.length)],
    /** the pieces that lie there now */
    [a, b] = [Math.ceil(g.stacked * ALL), Math.floor(g.cut * ALL)],
    lies = () => piece(Math.min(ALL - 1, a + Math.floor(r() * Math.max(1, b - a)))),
    tasks: Task[] = [];
  if (what === 'mow') {
    // several of them side by side, each a little behind the last
    const first = Math.min(ROWS - 1, Math.floor(g.cut * ROWS)) + Math.floor(r() * 2),
      end = (PIECES * LONG) / 2;
    for (let i = 0; i < 3; i++) {
      const u = rowAt(Math.min(ROWS, first + i * 0.5)) + 0.2,
        e = i % 2 ? -1 : 1;
      tasks.push(
        { route: [on(m, u, 0.6 - e * end)], pace: 0.9, kit: 'scythe', time: 0.2 },
        { route: [on(m, u, 0.6 + e * end)], pace: 0.38, act: 'mow', kit: 'scythe', time: 0.4 },
        { act: 'lean', kit: 'scythe', time: 2 + r() * 4 },
      );
    }
  } else if (what === 'rake')
    for (let i = 0; i < 5; i++) {
      const [u, v] = lies(),
        side = r() < 0.5 ? 0.85 : -0.85;
      tasks.push({
        ...{ route: [on(m, u + side, v)], pace: 0.8, act: 'rake', kit: 'rake', time: 5 + r() * 5 },
        face: on(m, u, v),
      });
    }
  else if (what === 'pitch') {
    const [u, v] = STACKS[Math.min(2, Math.floor(g.stacked * 3))]!;
    for (let i = 0; i < 4; i++) {
      const p = lies(),
        e = (r() - 0.5) * 1.4;
      tasks.push(
        {
          ...{ route: [on(m, p[0] + 0.7, p[1])], pace: 0.85, act: 'pitch', kit: 'fork', time: 2 + r() * 2 },
          face: on(m, ...p),
        },
        {
          ...{ route: [on(m, u + e, v + 1.35)], pace: 0.75, act: 'pitch', kit: 'forkful', time: 2.5 + r() * 2 },
          face: on(m, u, v),
        },
      );
    }
  } else return null;
  // and a rest in the grass when it is warm
  if (r() < 0.35) tasks.push({ route: [on(m, 3.9, 1 + r())], pace: 0.8, act: 'lounge', time: 14 + r() * 14 });
  const at = tasks[0]!.route![0]!;
  return clear(m.at, at) ? { to: spot(...at, 30), tasks, kit: tasks[0]!.kit, foot: true } : null;
}
