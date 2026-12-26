import { groundAt } from '../core/grid';
import { hash, mix } from '../core/math';
import type { Pt } from '../core/types';
import { run } from '../state';
import { being, out, type Being, type Look, type Pose } from './being';

/** Rugs that hang over a bar in front of a house in the spring, for as long as somebody beats them */
interface Rug {
  rack: Being;
  b: Being;
  /** where whoever beats it stands */
  by: Pt;
}
/** How far in front of whoever beats it */
export const RUG = 0.72;
/** How high the bar is, and how many blows a second. Known to render/figures and render/creatures. */
export const BAR = 1.02,
  BLOWS = 5.2;
const rugs = new Map<string, Rug>(),
  DYES = ['#a8483c', '#4f7388', '#7c8a4a', '#8a5a78', '#b5792f'] as const;
let fresh: Being[] = [],
  count = 0;
/** Is there one so close that there is no room for another? */
export const rugNear = (x: number, z: number) => [...rugs.values()].some((q) => Math.hypot(q.b.x - x, q.b.z - z) < 2.5);

function hang(who: Being): Rug {
  const [x, z] = who.face!,
    a = Math.atan2(who.x - x, who.z - z),
    y = groundAt(x, z),
    dyed = DYES[Math.floor(hash(who.s, 12) * DYES.length)]!,
    make = (look: Look, pose: Pose) => {
      const b = being({
        ...{ id: 'rg' + ++count, look, s: count, x, z, a, size: 1, tints: [dyed, dyed, dyed] },
        next: () => ({ time: Infinity }),
      });
      Object.assign(b, { pose, time: Infinity });
      fresh.push(b);
      return b;
    };
  return {
    by: [x + Math.sin(a) * RUG, z + Math.cos(a) * RUG],
    rack: make('rack', () => ({ x, y, z, a })),
    // it gives way to every blow, in time with the arm
    b: make('rug', (_, t) => ({
      ...{ x, y: y + BAR, z, a },
      pitch: 0.13 * Math.max(0, Math.sin((t + ((who.s % 97) / 100) * 9) * BLOWS - 0.5)) * Math.min(1, who.settled),
    })),
  };
}
export const keepRugs = (): Being[] => [...rugs.values()].flatMap((q) => [q.rack, q.b]);
export function forgetRugs() {
  rugs.clear();
  fresh = [];
}
export function stepRugs(all: Being[], dt: number) {
  const at = new Set<string>();
  for (const b of all) {
    // it hangs there while they lean on the beater and look at it, too
    if (!b.face || b.route.length || !out(b) || !(b.act === 'beat' || (b.act === 'lean' && rugs.has(b.id)))) continue;
    at.add(b.id);
    if (!rugs.has(b.id) && !run.rain) rugs.set(b.id, hang(b));
    // back again after a step aside for somebody
    const by = rugs.get(b.id)?.by,
      k = Math.min(1, dt * 4);
    if (by) Object.assign(b, { x: mix(b.x, by[0], k), z: mix(b.z, by[1], k) });
  }
  for (const [id, q] of rugs)
    if (!at.has(id)) {
      q.b.leaving = q.rack.leaving = true;
      rugs.delete(id);
    }
  all.push(...fresh);
  fresh = [];
}
