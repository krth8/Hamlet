import type { Pt } from '../core/types';
import { FIELD, GARDEN, ORCHARD } from '../core/yards';
import { clear, route, spot, type Spot } from '../world/roads';
import type { Thing } from '../world/rules';
import { run } from '../state';
import type { Act, Kit, Task } from './being';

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
}
const r = Math.random,
  any = <V>(l: readonly V[]) => l[Math.floor(r() * l.length)]!;

type Way = [act: Act, kit: Kit | undefined, least: number, more: number];
/** What there is to do on each kind of land */
const WORK: Record<number, Way[]> = {
  [FIELD]: [
    ['work', 'hoe', 5, 6],
    ['sow', undefined, 3, 4],
    ['reap', 'sickle', 4, 5],
  ],
  [GARDEN]: [
    ['water', 'can', 3, 4],
    ['weed', undefined, 6, 7],
    ['work', 'hoe', 4, 5],
  ],
  [ORCHARD]: [['pick', 'basket', 6, 7]],
};
/** Some turns of the same work, each a few steps from the last. In the winter the land rests. */
export function farming({ k, places }: Land): Chore | null {
  if (run.winter || !places.length) return null;
  const [act, kit, least, more] = any(WORK[k] ?? WORK[FIELD]!),
    left = places.slice(),
    row: Pt[] = [];
  let at = any(left);
  while (left.length && row.length < 5) {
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
  return { to: spot(...row[0]!), tasks, kit };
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
