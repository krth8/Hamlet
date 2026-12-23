import type { Pane } from '../generators/fittings';
import { ask, atHome } from './people';
import { run } from '../state';
import type { Act, Being, Kit, Task } from './being';

/** Someone who lives in a house leans out of one of its windows. It is always one of the family, and never anyone extra. */
export interface Leaner {
  b: Being;
  /** how far out of the window, 0 to 1 */
  lean: number;
  /** seconds left of it */
  stay: number;
  /** inside again, and off to do something else */
  gone: boolean;
  task: Task;
}
let all: Leaner[] = [];
/** Whoever is at home comes to the window. Null when nobody is. */
export function comeTo(p: Pane, house: number, act: Act, stay: number, kit?: Kit, who?: Being): Leaner | null {
  const b = who ?? atHome(house);
  if (!b) return null;
  const l: Leaner = { b, lean: 0, stay, gone: false, task: {} },
    a = Math.atan2(p.nx, p.nz);
  l.task = ask(b, [
    {
      from: [p.x + p.nx * 0.2, p.z + p.nz * 0.2],
      act,
      kit,
      time: 0,
      pose: () => {
        // the feet stay on the floor inside
        const e = l.lean * l.lean * (3 - 2 * l.lean),
          far = -0.9 + e * 0.72;
        return { x: p.x + p.nx * far, y: p.y - 0.6, z: p.z + p.nz * far, a, pitch: 0.12 + e * 0.36 };
      },
      hold: () => !l.gone,
    },
  ]);
  b.a = a;
  // comes and goes behind the wall
  b.here = 1;
  all.push(l);
  return l;
}
export const leaners = (): readonly Leaner[] => all;
/** Once a frame, before those who use it look at how far it has come */
export function stepSills(dt: number) {
  for (const l of all) {
    // called away, or they have moved
    if (!l.b.pose || l.b.leaving || l.b.inside) {
      l.gone = true;
      continue;
    }
    l.stay -= dt;
    // nobody hangs about in the rain
    if (run.rain && l.stay > 0 && l.b.act !== 'haul') l.stay = 0;
    l.lean = Math.max(0, Math.min(1, l.lean + (l.stay > 0 ? dt : -dt) * 1.4));
    if (l.stay <= 0 && !l.lean) {
      l.gone = true;
      l.b.here = 0;
    }
  }
  all = all.filter((l) => !l.gone);
}
export function forgetSills() {
  all = [];
}
