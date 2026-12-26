import { outside } from '../core/terrain';
import { TEETH, built, crownOf, onTop, partsOf, roofAt, whole } from '../core/castle';
import type { House, Pt } from '../core/types';
import { st } from '../core/village';
import { plans } from '../generators/build';
import { offSide, world } from '../generators/plan';
import { section } from '../generators/section';
import { run } from '../state';
import type { Being, Task } from './being';
import { ask, atHome } from './people';

/**
 * Someone who lives in a castle has the watch: they come up through the trapdoor of a flat roof, or out of the door of
 * what stands on it, go round along the battlements to look out over the land, and go in again. Any flat roof of the
 * castle will do, a bridge between two towers as well. It is never anyone extra.
 */
interface Watch {
  b: Being;
  h: House;
  /** what they look like when they are not on watch */
  was: Being['look'];
  sig: string;
  /** how far up through the trapdoor, from 0 to 1 */
  up: number;
  down: boolean;
  /** they came out of a door, and do not climb */
  door: boolean;
  time: number;
}
const MOST = 6,
  r = Math.random,
  /** how much of someone is under the roof before they come up */
  DEEP = 1.75;
let watches: Watch[] = [],
  /** when there is somebody on each roof the next time */
  due = new Map<number, number>(),
  look = 0;
const sign = (h: House) => [h.x, h.z, h.y, h.w, h.d, h.r, h.a, h.n, h.top, onTop(h).length].join();
/** Height of a flat roof in the world */
const roofOf = (h: House) => roofAt(h) + 0.08;

/** Places to stand along the edge, where nothing taller is in the way */
function posts(h: House, from: Pt): Pt[] {
  const [w, d] = h.r ? [h.r - 0.55, h.r - 0.55] : [h.w / 2 - 0.6, h.d / 2 - 0.6],
    // round the corners of what is round
    k = h.r ? Math.SQRT1_2 : 1,
    all: Pt[] = [];
  if (Math.min(w, d) < 0.45) return [];
  for (const [u, v] of [
    [-w * k, -d * k],
    [0, -d],
    [w * k, -d * k],
    [w, 0],
    [w * k, d * k],
    [0, d],
    [-w * k, d * k],
    [-w, 0],
  ] as const)
    all.push(world(h, u, v));
  return all.filter((p) => free(h, from, p));
}
/** Where they come up, and whether that is through a door */
function wayUp(h: House): { at: Pt; door: boolean } | null {
  const [o, more] = onTop(h);
  if (!o) return { at: [h.x, h.z], door: false };
  const d = !more && plans.get(o.s)?.doors[0];
  return d ? { at: world(o, ...offSide(d[0], d[1], (o.r ?? (d[0] % 2 ? o.w : o.d) / 2) + 0.42)), door: true } : null;
}
const free = (h: House, a: Pt, b: Pt) => {
  const y = roofAt(h),
    tall = built().filter((o) => o !== h && roofAt(o) > y - 0.3 && o.y < y + 1.7);
  return [0, 0.25, 0.5, 0.75, 1].every(
    (k) => !tall.some((o) => outside(o, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k) < 0.35),
  );
};
/** Send one of those at home up on the roof. False when nobody is, or there is no room for them there. */
export function keepWatch(h: House): boolean {
  const way =
      plans.get(h.s)?.part && crownOf(h) === TEETH && section.h !== h && !section.aside.includes(h) ? wayUp(h) : null,
    all = way ? posts(h, way.at) : [];
  let b = null;
  if (all.length) for (const o of [h, ...whole(h)]) if (st.houses.includes(o)) b ??= atHome(o.s);
  if (!b || !way || !all.length || watches.some((o) => o.h.s === h.s)) return false;
  const hatch = way.at,
    o: Watch = { b, h, was: b.look, sig: sign(h), up: way.door ? 1 : 0, down: false, door: way.door, time: 0 },
    on = () => watches.includes(o);
  const rounds: Task[] = [];
  let at = hatch,
    left = all.slice();
  for (let i = 0, n = 3 + Math.floor(r() * 3); i < n && left.length; i++) {
    const near = left.filter((q) => free(h, at, q)),
      to = near[Math.floor(r() * near.length)];
    if (!to) break;
    left = left.filter((q) => q !== to);
    const out: Pt = [to[0] * 6 - h.x * 5, to[1] * 6 - h.z * 5];
    rounds.push({
      route: [to],
      pace: 0.7,
      act: i === 1 && r() < 0.35 ? 'wave' : 'stand',
      time: 5 + r() * 7,
      face: out,
    });
    at = to;
  }
  // back the way they came, if there is something in between
  if (!free(h, at, hatch)) return false;
  const todo: Task[] = [
    { from: hatch, act: 'stand', time: 0.1, hold: () => on() && o.up < 1 },
    ...rounds,
    { route: [hatch], pace: 0.7, act: 'stand', time: 0.1 },
    {
      act: 'stand',
      time: 0.1,
      hold: () => {
        o.down = true;
        return on() && o.up > 0;
      },
    },
  ];
  ask(
    b,
    todo.map((t): Task => ({ ...t, look: 'guard' })),
  );
  b.here = 1;
  b.level = () => roofOf(h) - (1 - o.up * o.up * (3 - 2 * o.up)) * DEEP;
  watches.push(o);
  return true;
}
export function stepWatch(dt: number) {
  for (const o of watches) {
    const { b, h } = o,
      now = built().find((q) => q.s === h.s);
    o.time += dt;
    o.up = o.door ? +!o.down : Math.max(0, Math.min(1, o.up + (o.down ? -dt : dt) * 0.9));
    const over = b.leaving || b.inside || (o.down && !o.up) || o.time > 150 || outside(h, b.x, b.z) > 0.3;
    if (!over && now && sign(now) === o.sig && section.h !== now && !section.aside.includes(now)) continue;
    // home again, or the roof is no longer there
    watches = watches.filter((q) => q !== o);
    delete b.level;
    b.look = o.was;
    if (!b.leaving && !b.inside) {
      b.here = 0;
      ask(b, []);
    }
  }
  if ((look -= dt) > 0) return;
  look = 1;
  for (const h of partsOf()) {
    if (crownOf(h) !== TEETH) continue;
    if (!due.has(h.s)) due.set(h.s, run.time + 6 + r() * 14);
    if (run.time < due.get(h.s)! || run.rain || watches.length >= MOST) continue;
    due.set(h.s, run.time + (keepWatch(h) ? 45 + r() * 60 : 5));
  }
}
export const watching = (): readonly Watch[] => watches;
export function forgetWatch() {
  watches = [];
  due = new Map();
}
