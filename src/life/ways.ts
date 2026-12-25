import { STOP, tradeOf } from '../core/trades';
import { from as within } from '../core/fun';
import type { Fun } from '../core/types';
import { st } from '../core/village';
import { net, spot, type Spot } from '../world/roads';

/**
 * How far it is from one place to another for those who live here: on foot, or with the coach where there are stops at
 * both ends. Everything that asks what is within reach asks here, so a stop brings the whole line closer.
 */
export interface Stop {
  f: Fun;
  x: number;
  z: number;
  /** where the horse comes to a halt */
  way: Spot;
}
type At = { x: number; z: number };
/** nobody takes the coach for less than this, and nobody walks further than that to a stop */
const WORTH = 65,
  TO_STOP = 75,
  /** a metre with the coach is as tiring as so much of one on foot, and the wait as so many of them */
  RIDING = 0.18,
  WAIT = 12;
/** What `far` as the crow flies is on foot */
export const BENDS = 1.25;
export let lines: Stop[][] = [];
/** Where the coaches go: all the stops that hang together, in turn, always on to the nearest */
export function chartStops() {
  const nets = new Map<number, Stop[]>();
  for (const f of st.fun) {
    if (f.k !== STOP || !tradeOf(f)) continue;
    const way = spot(...within(f, 0, 2.1), 9),
      n = net(way);
    if (n < 0) continue;
    nets.set(n, [...(nets.get(n) ?? []), { f, x: f.x, z: f.z, way }]);
  }
  lines = [...nets.values()].flatMap((all) => {
    if (all.length < 2) return [];
    const rest = all.sort((a, b) => a.x + a.z - b.x - b.z),
      line = [rest.shift()!];
    while (rest.length) {
      const o = line[line.length - 1]!;
      rest.sort((a, b) => far(a, o) - far(b, o));
      line.push(rest.shift()!);
    }
    return [line];
  });
}
const far = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z);
export const onFoot = (a: At, b: At) => far(a, b) * BENDS;
/** Which stops to use, and what that comes to in metres on foot. Null when it is just as well to walk. */
export function via(a: At, b: At): { line: Stop[]; get: Stop; off: Stop; cost: number } | null {
  const walk = onFoot(a, b);
  if (walk < WORTH) return null;
  let best: ReturnType<typeof via> = null;
  for (const line of lines) {
    const [get, off] = [a, b].map((p) => line.reduce((m, s) => (far(s, p) < far(m, p) ? s : m))) as [Stop, Stop];
    if (get === off) continue;
    const [u, v] = [onFoot(a, get), onFoot(off, b)];
    if (Math.max(u, v) > TO_STOP) continue;
    const cost = u + v + WAIT + onFoot(get, off) * RIDING;
    if (cost < walk * 0.75 && cost < (best?.cost ?? Infinity)) best = { line, get, off, cost };
  }
  return best;
}
/** In metres on foot, the best way there is */
export const away = (a: At, b: At) => via(a, b)?.cost ?? onFoot(a, b);
