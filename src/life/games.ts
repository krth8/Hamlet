import type { Pt } from '../core/types';
import { clear, wet } from '../world/roads';
import type { Being, Task } from './being';
import { jump, type Heap } from './leaves';
import { newSnowman, raise, type Snowman } from './toys';

/** Children at play around some place */
export interface Game {
  x: number;
  z: number;
  until: number;
  /** whose turn it is to catch the others, or to roll the next ball */
  it: string;
  /** with snow: throw it, or make a snowman of it */
  snow?: boolean;
  man?: Snowman;
  rolling?: boolean;
  /** in the autumn: leaves to jump in */
  heap?: Heap;
}
const r = Math.random,
  hop = (): Task => ({ act: 'play', time: 0.8 + r() * 1.6 }),
  far = (a: Being, b: Being) => Math.hypot(a.x - b.x, a.z - b.z),
  /** room to stop in without a foot in the water */
  dry = (x: number, z: number) =>
    [0, 1, 2, 3].every((k) => !wet(x + Math.cos(k * 1.571) * 0.5, z + Math.sin(k * 1.571) * 0.5)),
  /** straight to a place, if nothing is in the way */
  to = (b: Being, x: number, z: number, pace: number, then: Task = { time: 0.05 }): Task | null =>
    dry(x, z) && clear([b.x, b.z], [x, z]) ? { ...then, route: [[x, z]], pace } : null;

export function newGame(x: number, z: number, now: number, it: string, winter: boolean): Game {
  const man = winter && r() < 0.5 ? newSnowman(x, z, r() * 6.283) : null;
  return man ? { x, z, it, man, until: now + 75 } : { x, z, it, snow: winter, until: now + 35 + r() * 40 };
}
/** What someone in a game does next. `mates` are the others who are there. */
export const move = (b: Being, g: Game, mates: Being[], now: number): Task =>
  g.heap
    ? jump(b, g, g.heap, mates)
    : g.man
      ? build(b, g, g.man, mates, now)
      : g.snow
        ? fight(b, g, mates)
        : tag(b, g, mates);

function tag(b: Being, g: Game, mates: Being[]): Task {
  if (g.it === b.id || !mates.some((o) => o.id === g.it)) {
    g.it = b.id;
    const near = mates.sort((m, n) => far(m, b) - far(n, b))[0];
    if (near) {
      if (far(near, b) < 0.8) {
        g.it = near.id;
        b.say = { what: 'heart', time: 1.2 };
        return hop();
      }
      const run = to(b, near.x, near.z, 2.5);
      if (run) return run;
    }
  } else if (r() < 0.3) return hop();
  for (let i = 0; i < 8; i++) {
    const a = r() * 6.283,
      d = 1 + r() * 3,
      it = mates.find((o) => o.id === g.it),
      [x, z] = [g.x + Math.cos(a) * d, g.z + Math.sin(a) * d];
    // not straight into the arms of who is after them
    if (it && Math.hypot(it.x - x, it.z - z) < 1.6 && i < 6) continue;
    const run = to(b, x, z, 2 + r() * 0.5);
    if (run) return run;
  }
  return hop();
}
/** Pick up snow, throw it at someone, and be gone before it comes back */
function fight(b: Being, g: Game, mates: Being[]): Task {
  const foe = mates.filter((o) => far(o, b) > 0.9 && far(o, b) < 6)[Math.floor(r() * mates.length)] ?? mates[0];
  if (b.act === 'scoop' && foe && far(foe, b) > 0.9)
    return { act: 'throw', time: 1.5 + r() * 1.2, face: [foe.x, foe.z] };
  if (r() < 0.6) return { act: 'scoop', time: 0.7 + r() * 0.5, face: foe && [foe.x, foe.z] };
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.283,
      d = 1.4 + r() * 2.2,
      run = to(b, g.x + Math.cos(a) * d, g.z + Math.sin(a) * d, 2.3);
    if (run) return run;
  }
  return hop();
}
/** One rolls the balls, and the others pat it into shape. Then all of them cheer. */
function build(b: Being, g: Game, m: Snowman, mates: Being[], now: number): Task {
  const face: Pt = [g.x, g.z],
    pat: Task = { act: 'scoop', time: 1 + r() * 2, face };
  if (m.tier > 3) return { act: r() < 0.6 ? 'cheer' : 'clap', time: 1.5 + r(), face };
  if (!mates.some((o) => o.id === g.it)) g.it = b.id;
  if (g.it !== b.id) {
    if (r() < 0.25) return hop();
    const a = r() * 6.283;
    return to(b, g.x + Math.cos(a) * 0.75, g.z + Math.sin(a) * 0.75, 1.3, pat) ?? pat;
  }
  if (g.rolling) {
    g.rolling = false;
    raise(m);
    return { act: 'scoop', time: 0.9 + r() * 0.6, face };
  }
  if (m.tier === 3) {
    raise(m);
    g.until = Math.min(g.until, now + 7);
    return { act: 'pick', time: 1.6, face };
  }
  g.rolling = true;
  // about the place and in to the middle, a shorter way for each ball
  const start = Math.atan2(b.x - g.x, b.z - g.z),
    way = r() < 0.5 ? 1 : -1,
    n = 8 - m.tier * 2,
    route = Array.from({ length: n + 1 }, (_, i): Pt => {
      const a = start + ((i + 1) / n) * 5.2 * way,
        d = i === n ? 0.55 : 1.55;
      return [g.x + Math.sin(a) * d, g.z + Math.cos(a) * d];
    }).filter((p) => clear(p, face));
  return { act: 'roll', route, pace: 0.95, time: 0.1, face };
}
