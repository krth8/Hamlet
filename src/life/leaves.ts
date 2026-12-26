import { hash } from '../core/math';
import { groundAt } from '../core/grid';
import type { Pt } from '../core/types';
import { shade } from '../world/nature';
import { clear, type Spot } from '../world/roads';
import { run, touch } from '../state';
import { being, out, type Being, type Pose, type Task } from './being';
import type { Chore } from './chores';
import type { Game } from './games';
import { isOpen, prop } from './props';

/** Leaves that are raked together in front of the houses in the autumn, and children who jump in the heaps */
export interface Heap {
  b: Being;
  at: Pt;
  /** how much there is in it, from 0 to 1 */
  big: number;
  /** seconds since anyone did anything about it */
  left: number;
}
const MOST = touch ? 8 : 16,
  HUES = ['#c9772f', '#d59a3a', '#b4552c', '#c98a35'],
  r = Math.random;
let heaps: Heap[] = [],
  flying: { b: Being; age: number }[] = [],
  /** those who are in the air now, and when they come down */
  leaps: { b: Being; h: Heap; at: number }[] = [],
  fresh: Being[] = [],
  count = 0;
export const leafHeaps = (): readonly Heap[] => heaps;
/** One that is worth jumping in, not far away */
export const heapBy = (x: number, z: number, far: number) =>
  run.autumn && !run.rain
    ? heaps.find((h) => h.big > 0.65 && Math.hypot(h.at[0] - x, h.at[1] - z) < far && !h.b.leaving)
    : undefined;

/** Leaves are raked together from all sides on a piece of open ground by the house */
export function raking(home: Spot): Chore | null {
  if (!run.autumn || run.rain) return null;
  let at: Pt | null = heaps.find((h) => h.big < 0.95 && Math.hypot(h.at[0] - home.x, h.at[1] - home.z) < 9)?.at ?? null;
  if (!at && heaps.length >= MOST) return null;
  for (let i = 0; i < 14 && !at; i++) {
    const a = r() * 6.283,
      d = 2.4 + r() * 5,
      p: Pt = [home.x + Math.cos(a) * d, home.z + Math.sin(a) * d];
    // where there are trees there are more leaves
    if (r() < 0.35 && shade(...p) < 0.05) continue;
    if (
      clear([home.x, home.z], p) &&
      isOpen(...p, 1.3) &&
      !heaps.some((h) => Math.hypot(h.at[0] - p[0], h.at[1] - p[1]) < 5)
    )
      at = p;
  }
  if (!at) return null;
  const [x, z] = at,
    tasks: Task[] = [],
    from = r() * 6.283,
    way = r() < 0.5 ? 1 : -1;
  for (let i = 0; i < 5; i++) {
    const a = from + i * way * 1.05,
      stand: Pt = [x + Math.cos(a) * 1.15, z + Math.sin(a) * 1.15];
    if (clear(at, stand))
      tasks.push({ route: [stand], pace: 0.8, act: 'rake', kit: 'rake', time: 6 + r() * 5, face: at });
  }
  return tasks.length
    ? { to: home, kit: 'rake', tasks: [...tasks, { act: 'lean', kit: 'rake', time: 3 + r() * 3 }] }
    : null;
}
/** Up they go, and down again */
export function burst([x, z]: Pt, many = 3) {
  for (let i = 0; i < many; i++) {
    const a = r() * 6.283,
      far = 0.25 + r() * 0.8,
      high = 0.7 + r() * 0.6,
      ground = groundAt(x, z),
      b = being({
        ...{ id: 'lf' + ++count, look: 'litter', s: count, x, z, a, size: 1 + r() * 0.6 },
        tints: [HUES[count % 4]!, HUES[(count + 1) % 4]!, '#fff'],
        next: () => ({ time: Infinity }),
      }),
      p = { b, age: 0 };
    b.here = 1;
    b.time = Infinity;
    b.pose = () => {
      const k = Math.min(1, p.age / 1.9),
        out = 1 - (1 - k) ** 2;
      return {
        x: x + Math.cos(a) * far * out,
        y: ground + 0.08 + high * Math.sin(Math.min(1, k * 1.25) * Math.PI),
        z: z + Math.sin(a) * far * out,
        a: a + p.age * 1.5,
      };
    };
    flying.push(p);
    fresh.push(b);
  }
}
/** In a bow into the middle of it */
const plunge = (from: Pt, to: Pt): Pose => {
  let since = -1;
  const [a, b] = [groundAt(...from), groundAt(...to)];
  return (_, t) => {
    if (since < 0) since = t;
    const k = Math.min(1, (t - since) / 0.6);
    return {
      x: from[0] + (to[0] - from[0]) * k,
      y: a + (b - a) * k + 4 * k * (1 - k) * 0.5 + 0.1 * k,
      z: from[1] + (to[1] - from[1]) * k,
    };
  };
};
/** What a child does at a heap: a run-up, a leap, a while in the leaves, and out again to wait for the next turn */
export function jump(b: Being, g: Game, h: Heap, mates: Being[]): Task {
  if (g.it !== b.id && !mates.some((o) => o.id === g.it)) g.it = '';
  const wait = (): Task => ({ act: r() < 0.6 ? 'cheer' : 'play', time: 0.8 + r() * 1.4, face: h.at }),
    far = Math.hypot(b.x - h.at[0], b.z - h.at[1]);
  // out of it again, to one side
  if (b.pose || far < 0.9) {
    for (let i = 0; i < 8; i++) {
      const a = r() * 6.283,
        to: Pt = [h.at[0] + Math.cos(a) * 2.3, h.at[1] + Math.sin(a) * 2.3];
      if (!clear(h.at, to)) continue;
      if (g.it === b.id) g.it = '';
      return { from: h.at, route: [to], pace: 1.9, act: 'cheer', time: 0.6 + r(), face: h.at };
    }
    return { from: h.at, time: 0.2 };
  }
  if (g.it && g.it !== b.id) return wait();
  if (far > 3 || !clear([b.x, b.z], h.at)) {
    const a = Math.atan2(b.x - h.at[0], b.z - h.at[1]) + (r() - 0.5),
      to: Pt = [h.at[0] + Math.sin(a) * 2.3, h.at[1] + Math.cos(a) * 2.3];
    return clear([b.x, b.z], to) ? { route: [to], pace: 2, time: 0.2, face: h.at } : wait();
  }
  if (far > 1.6) {
    // one at a time
    g.it = b.id;
    const k = 1.35 / far,
      edge: Pt = [h.at[0] + (b.x - h.at[0]) * k, h.at[1] + (b.z - h.at[1]) * k];
    return { route: [edge], pace: 2.6, time: 0.02, face: h.at };
  }
  g.it = b.id;
  leaps.push({ b, h, at: run.time + 0.62 });
  return { act: 'play', time: 2.2 + r() * 1.6, pose: plunge([b.x, b.z], h.at) };
}
/** They land in it, and the leaves fly */
function land(h: Heap, b: Being) {
  h.big = Math.max(0.35, h.big - 0.07);
  h.left = 0;
  burst(h.at, 4);
  b.say = { what: 'heart', time: 1.3 };
}
export function keepLeaves(): Being[] {
  heaps = heaps.filter((h) => !h.b.leaving);
  for (const h of heaps) if (!isOpen(...h.at, 0.6)) h.b.leaving = true;
  fresh = [];
  return [...heaps.map((h) => h.b), ...flying.map((p) => p.b)].filter((b) => !b.leaving);
}
export function forgetLeaves() {
  heaps = [];
  flying = [];
  leaps = [];
  fresh = [];
}
export function stepLeaves(all: Being[], dt: number) {
  if (run.autumn)
    for (const b of all) {
      if (b.act !== 'rake' || !b.face || b.route.length || b.halt || !out(b)) continue;
      const [x, z] = b.face;
      let h = heaps.find((o) => Math.hypot(o.at[0] - x, o.at[1] - z) < 0.4);
      if (!h) {
        if (heaps.length >= MOST) continue;
        const own = prop('heap', [x, z], {
          a: hash(++count, 3) * 6.283,
          tints: [HUES[count % 4]!, HUES[(count + 1) % 4]!, HUES[(count + 2) % 4]!],
        });
        heaps.push((h = { b: own, at: [x, z], big: 0.1, left: 0 }));
        fresh.push(own);
      }
      h.left = 0;
      h.big = Math.min(1, h.big + dt / 28);
    }
  for (const o of leaps) if (run.time >= o.at && o.b.pose) land(o.h, o.b);
  leaps = leaps.filter((o) => run.time < o.at);
  for (const h of heaps) {
    h.left += dt;
    // the wind takes what nobody cares about, and the snow takes the rest
    if (h.left > 420 || !run.autumn) h.big -= dt * (run.autumn ? 0.02 : 0.12);
    h.b.size = 0.3 + 0.75 * Math.sqrt(Math.max(0, h.big));
    if (h.big <= 0) h.b.leaving = true;
  }
  heaps = heaps.filter((h) => !h.b.leaving);
  for (const p of flying) if ((p.age += dt) > 2) p.b.leaving = true;
  flying = flying.filter((p) => !p.b.leaving);
  all.push(...fresh);
  fresh = [];
}
