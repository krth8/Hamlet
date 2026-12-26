import { cropOf, growthOf } from '../core/crops';
import { mix } from '../core/math';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { FIELD, GARDEN, ORCHARD, outline } from '../core/yards';
import { furrows } from '../generators/yard';
import { clear, route, spot, type Spot } from '../world/roads';
import type { Thing } from '../world/rules';
import { run } from '../state';
import type { Act, Kit, Task } from './being';
import { RUG, rugNear } from './rugs';
import { raking } from './leaves';

/** Land someone works on: what grows there, and some places in it. In an orchard those are the trees. */
export interface Land {
  k: number;
  places: Pt[];
  /** a pasture, and not land that is grown on: the yard it is */
  herd?: number;
  /** land that is grown on: the yard it is */
  s?: number;
}
/** Something to go and do, with what is brought along for it and where it ends */
export interface Chore {
  to: Spot;
  tasks: Task[];
  kit?: Kit;
  end?: Spot;
  /** not a place to bring a horse */
  foot?: boolean;
}
const r = Math.random,
  any = <V>(l: readonly V[]) => l[Math.floor(r() * l.length)]!;

type Way = [act: Act, kit: Kit | undefined, least: number, more: number];
/** What there is to do on each kind of land */
const WORK: Record<number, Way[]> = {
  [FIELD]: [
    ['work', 'hoe', 5, 6],
    ['weed', undefined, 5, 6],
  ],
  [GARDEN]: [
    ['water', 'can', 3, 4],
    ['weed', undefined, 6, 7],
    ['work', 'hoe', 4, 5],
  ],
  [ORCHARD]: [
    ['water', 'can', 3, 4],
    ['weed', undefined, 6, 7],
  ],
};
const DIG: Way = ['work', 'hoe', 5, 6],
  SOW: Way = ['sow', undefined, 3, 4],
  REAP: Way = ['reap', 'sickle', 4, 5],
  PICK: Way = ['pick', 'basket', 6, 7];
/** The rows of a piece of land from the first to the last, as places a few steps apart. For as long as it is as it is. */
const kept = new WeakMap<Land, Pt[][]>();
function rowsOf(land: Land): Pt[][] {
  let rows = kept.get(land);
  if (rows) return rows;
  const y = st.yards.find((o) => o.s === land.s),
    p = y && outline(y);
  rows = (p ? furrows(p) : []).map(([a, b]) => {
    const n = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 1.3));
    return Array.from({ length: n + 1 }, (_, i): Pt => [mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)]);
  });
  kept.set(land, rows);
  return rows;
}
/** Some places next to each other in one row, `far` across the land */
function stretch(land: Land, far: number, most: number): Pt[] {
  const rows = rowsOf(land),
    row = rows[Math.min(rows.length - 1, Math.floor(far * rows.length))];
  if (!row) return [];
  const n = Math.min(row.length, most),
    i = Math.floor(r() * (row.length - n + 1)),
    part = row.slice(i, i + n);
  return r() < 0.5 ? part.reverse() : part;
}
/** What the time of the year asks for just now, and where. Null when it is only to look after what grows. */
function season(land: Land): { way: Way; at: Pt[] } | null | 'rest' {
  const g = growthOf(land.s ?? 0, run.year),
    grain = land.k === FIELD && cropOf(land.s ?? 0) === 'wheat',
    some: { way: Way; at: Pt[] }[] = [];
  if (land.k === ORCHARD) {
    if (g.fruit < 0.9) return null;
    const left = land.places.slice(Math.floor(g.picked * land.places.length));
    return left.length ? { way: PICK, at: left.slice(0, 6) } : 'rest';
  }
  if (g.reaped >= 1) return 'rest';
  if (g.tilled < 1) some.push({ way: DIG, at: stretch(land, g.tilled, 7) });
  if (g.sown > 0 && g.sown < 1) some.push({ way: SOW, at: stretch(land, g.sown, 9) });
  if (g.reaped > 0) some.push({ way: grain ? REAP : PICK, at: stretch(land, g.reaped, 7) });
  const good = some.filter((o) => o.at.length);
  return good.length ? any(good) : null;
}
/** Sheaves are bound where it has been cut, and set up to dry a few steps away */
function sheaves(land: Land): Chore | null {
  const g = growthOf(land.s ?? 0, run.year);
  if (land.k !== FIELD || cropOf(land.s ?? 0) !== 'wheat' || !g.reaped || g.carried >= 1) return null;
  const row = stretch(land, g.carried + (g.reaped - g.carried) * (0.3 + r() * 0.65), 8);
  if (row.length < 4) return null;
  const tasks: Task[] = [];
  for (let i = 0; i + 2 < row.length; i += 2)
    tasks.push(
      { route: [row[i]!], pace: 0.8, act: 'weed', time: 4 + r() * 4 },
      { route: [row[i + 2]!], pace: 0.7, kit: 'sheaf', act: 'stand', time: 1 },
      { act: 'weed', time: 2 + r() * 2 },
    );
  return { to: spot(...row[0]!, 26), tasks };
}
/** Some turns of the same work, each a few steps from the last. In the winter the land rests. */
export function farming(land: Land): Chore | null {
  const { k, places } = land;
  if (run.winter || !places.length) return null;
  const now = season(land);
  if (now === 'rest') return sheaves(land);
  const bind = now?.way === REAP && r() < 0.4 ? sheaves(land) : null;
  if (bind) return bind;
  const [act, kit, least, more] = now?.way ?? any(WORK[k] ?? WORK[FIELD]!),
    left = now ? [] : places.slice(),
    row: Pt[] = now ? now.at : [];
  let at = any(left);
  while (left.length && row.length < 8) {
    // on to the nearest that is not done yet
    left.sort((a, b) => Math.hypot(b[0] - at[0], b[1] - at[1]) - Math.hypot(a[0] - at[0], a[1] - at[1]));
    row.push((at = left.pop()!));
  }
  const tasks = row.flatMap((q, i): Task[] => {
    const a = r() * 6.283,
      stand: Pt = k === ORCHARD ? [q[0] + Math.sin(a) * 1.05, q[1] + Math.cos(a) * 1.05] : q,
      work: Task = {
        route: [stand],
        pace: 0.7,
        act,
        kit,
        time: least + r() * more,
        face: k === ORCHARD ? q : undefined,
      };
    // a little rest on the handle
    return kit === 'hoe' && i === 2 ? [work, { act: 'lean', kit, time: 3 + r() * 4 }] : [work];
  });
  return { to: spot(...row[0]!, now ? 26 : undefined), tasks, kit };
}
/** What there is to do about the house */
export function housework(home: Spot, things: readonly Thing[]): Chore | null {
  const [x, z] = home.into ?? [home.x, home.z],
    l = Math.hypot(home.x - x, home.z - z) || 1,
    [u, v] = [(home.x - x) / l, (home.z - z) / l],
    /** beside the way in, and so far out from it */
    beside = (side: number, far: number): Pt => [home.x + v * side + u * far, home.z - u * side + v * far],
    block = things.find((t) => t.what === 'block' && t.s === home.h?.s),
    want = r();
  if (block && want < (run.winter ? 0.6 : 0.4)) {
    const a = block.a + (r() < 0.5 ? 0 : 3.14),
      at: Pt = [block.x + Math.sin(a) * 0.66, block.z + Math.cos(a) * 0.66],
      way = route(home, spot(...at));
    if (way)
      return {
        to: spot(...at),
        kit: 'axe',
        tasks: [{ route: [at], act: 'chop', kit: 'axe', time: 10 + r() * 12, face: [block.x, block.z] }],
      };
  }
  // spring cleaning: a rug is hung out in front of the house and beaten
  if (run.spring && !run.rain && want < 0.85) {
    const at = beside(want < 0.6 ? 1.1 : -1.1, 1.3),
      rug = beside(want < 0.6 ? 1.1 : -1.1, 1.3 + RUG);
    if (clear([home.x, home.z], at) && clear(at, rug) && !rugNear(...rug))
      return {
        to: home,
        kit: 'beater',
        tasks: [
          { route: [at], pace: 0.8, act: 'beat', kit: 'beater', time: 16 + r() * 16, face: rug },
          { act: 'lean', time: 2 + r() * 3, face: rug },
        ],
      };
  }
  const leaves = want < 0.9 ? raking(home) : null;
  if (leaves) return leaves;
  const water = !run.winter && want > 0.8,
    [act, kit]: [Act, Kit] = water ? ['water', 'can'] : run.winter ? ['scoop', 'shovel'] : ['sweep', 'broom'],
    tasks: Task[] = [];
  let at: Pt = [home.x, home.z];
  for (const [side, far] of water
    ? [
        [0.75, -0.1],
        [-0.75, -0.1],
      ]
    : [
        [0.4, 0.1],
        [-0.4, 0.2],
        [0.2, 0.7],
        [-0.2, 1.1],
      ]) {
    const q = beside(side!, far!);
    if (!clear(at, q)) continue;
    tasks.push({
      route: [q],
      pace: 0.6,
      act,
      kit,
      time: 3 + r() * 4,
      // flowers grow along the wall
      face: water ? [q[0] - u, q[1] - v] : [q[0] + u + (r() - 0.5), q[1] + v + (r() - 0.5)],
    });
    at = q;
  }
  return tasks.length ? { to: home, tasks, kit } : null;
}
/** From lamp to lamp at dusk, each time to the nearest that is still dark */
export function rounds(home: Spot, lamps: readonly { x: number; z: number }[]): Chore | null {
  const left = lamps.filter((l) => Math.hypot(l.x - home.x, l.z - home.z) < 32),
    tasks: Task[] = [];
  let at = home,
    first: Spot | null = null;
  for (let i = 0; i < 14 && left.length && tasks.length < 14; i++) {
    left.sort((a, b) => Math.hypot(b.x - at.x, b.z - at.z) - Math.hypot(a.x - at.x, a.z - at.z));
    const l = left.pop()!,
      far = Math.hypot(at.x - l.x, at.z - l.z) || 1,
      to = spot(l.x + ((at.x - l.x) / far) * 0.75, l.z + ((at.z - l.z) / far) * 0.75),
      way = first && route(at, to);
    if (first && !way) continue;
    if (!first && !route(home, to)) continue;
    tasks.push({
      route: way ?? [[to.x, to.z]],
      pace: 1.1,
      act: 'light',
      kit: 'pole',
      time: 2 + r(),
      face: [l.x, l.z],
    });
    first ??= to;
    at = to;
  }
  return first ? { to: first, tasks, kit: 'pole', end: at } : null;
}
