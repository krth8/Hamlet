import { W, H, groundAt, samp } from '../core/grid';
import { TIMES } from '../core/crops';
import { hash } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { perches } from '../generators/fittings';
import { clear, floorAt, housesBy } from '../world/roads';
import { run, touch } from '../state';
import { being, type Being, type Task } from './being';

/** Storks on a few of the roofs. They come back to the same nest every spring, and are gone before there is snow. */
interface Nest {
  x: number;
  y: number;
  z: number;
}
const nests = new Map<string, Nest>(),
  r = Math.random,
  MOST = touch ? 3 : 5,
  APART = 13;

/** Over the ground at the nest */
const high = (n: Nest) => n.y + 0.2 - floorAt(n.x, n.z);
function meadow(n: Nest): Pt | null {
  let grass: Pt | null = null;
  for (let i = 0; i < 14; i++) {
    const a = r() * 6.283,
      d = 6 + r() * 16,
      p: Pt = [n.x + Math.cos(a) * d, n.z + Math.sin(a) * d],
      deep = Math.max(0, samp(W, ...p)) - samp(H, ...p);
    if (housesBy(...p).some((h) => outside(h, ...p) < 1.2) || deep > 0.12 || !clear(p, [p[0] + 0.2, p[1]])) continue;
    // by the water if there is any
    if (deep > -0.5) return p;
    grass ??= p;
  }
  return grass;
}
const later = new Map<string, Task[]>();
function next(b: Being): Task {
  const n = nests.get(b.id),
    t = later.get(b.id)?.shift();
  if (!n) return { time: 5 };
  if (t) return t;
  const home = Math.hypot(b.x - n.x, b.z - n.z) < 0.5,
    second = b.id.endsWith('1'),
    back: Task = { route: [[n.x, n.z]], pace: 3.2, up: high(n), act: 'stand', time: 3 + r() * 4 };
  if (!home) return back;
  // glad to see each other
  const clatter: Task = { act: 'clatter', time: 2.4 + r() * 2, up: high(n) };
  if (run.light === 2 || run.rain) return { act: 'rest', time: 8 + r() * 10, up: high(n) };
  const mood = r();
  if (mood < 0.3) return clatter;
  // one of them always stays with the young
  if (mood < (second ? 0.75 : 0.36)) {
    const p = meadow(n);
    if (p) {
      const steps: Task[] = [];
      let at = p;
      for (let i = 0; i < 4; i++) {
        const q: Pt = [at[0] + (r() - 0.5) * 2.4, at[1] + (r() - 0.5) * 2.4];
        if (!clear(at, q) || samp(W, ...q) - samp(H, ...q) > 0.15) continue;
        steps.push({ route: [q], pace: 0.5, up: 0, act: 'eat', time: 2 + r() * 3 });
        at = q;
      }
      later.set(b.id, [...steps, back, clatter]);
      return { route: [p], pace: 3.2, up: 0, act: 'stand', time: 1.5 + r() * 2 };
    }
  }
  return { act: r() < 0.5 ? 'rest' : 'stand', time: 5 + r() * 9, up: high(n) };
}
const chick = (b: Being): Task => ({ act: r() < 0.4 ? 'clatter' : 'stand', time: 1.5 + r() * 5, up: b.up });

export function keepStorks(old: Map<string, Being>): Being[] {
  nests.clear();
  const list: Being[] = [],
    taken: Nest[] = [];
  for (const h of st.houses) {
    const n = perches.get(h.s);
    if (!n || taken.length >= MOST || hash(h.s, 77) > 0.3) continue;
    if (n.y - groundAt(n.x, n.z) < 3.2 || taken.some((t) => Math.hypot(t.x - n.x, t.z - n.z) < APART)) continue;
    taken.push(n);
    const id = 'sk' + h.s,
      nest =
        old.get(id) ??
        being({
          ...{ id, look: 'nest', s: h.s, x: n.x, z: n.z, a: hash(h.s, 5) * 6, size: 1 },
          tints: ['#fff', '#fff', '#fff'],
          next: () => ({ time: Infinity }),
        });
    Object.assign(nest, { x: n.x, z: n.z, time: Infinity });
    // so that the camera knows it is up there
    nest.pose = () => ({ x: n.x, y: n.y - (nest.up ?? 0), z: n.z, a: nest.a });
    nest.up = n.y - groundAt(n.x, n.z);
    list.push(nest);
    if (run.winter || run.year < TIMES.storks || run.year >= TIMES.gone) continue;
    for (let i = 0; i < 4; i++) {
      const young = i > 1;
      if (young && (run.year < TIMES.chicks || run.year >= TIMES.fledged)) continue;
      const name = id + '_' + i,
        off: Pt = young ? [Math.sin(i * 2.6) * 0.15, Math.cos(i * 2.6) * 0.15] : [0, 0],
        was = old.get(name),
        b =
          was ??
          being({
            ...{
              id: name,
              look: 'stork',
              s: h.s + i,
              x: n.x + off[0],
              z: n.z + off[1],
              a: r() * 6,
              size: young ? 0.42 : 1,
            },
            tints: young ? ['#e9e4da', '#6b6660', '#4e4640'] : ['#f7f3ea', '#2f2b2b', '#d1492f'],
            next: young ? chick : next,
          });
      nests.set(name, n);
      if (!was) b.up = b.rise = high(n);
      // the roof is not as high as it was
      else if (!b.route.length && (b.up ?? 0) > 1) {
        b.rise = high(n);
        if (Math.hypot(b.x - n.x, b.z - n.z) > 0.3) Object.assign(b, { x: n.x + off[0], z: n.z + off[1] });
      }
      if (i !== 1 || hash(h.s, 78) < 0.75) list.push(b);
    }
  }
  return list;
}
