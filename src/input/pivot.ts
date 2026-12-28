import { clamp, mix, ss } from '../core/math';
import { eyeOf, type Rig } from '../film/rig';

/** What the camera turns about, with how high up it is */
export interface Pivot extends Rig {
  y: number;
}
type Top = (x: number, z: number) => number;
/** How much nearer or further away than the player chose it may come to be by itself */
const [NEARER, FURTHER] = [0.6, 1.5],
  /** how far it goes down or up for every metre it is moved, where the land falls away under it or rises before it */
  [SINK, CLIMB] = [0.5, 2.5],
  /** how far ahead of the camera there may be a wall to get over, and how much higher something has to be to count */
  [AHEAD, WALL] = [30, 1.5],
  /** it begins this early: a wall so many metres higher for every metre there is left to it */
  EARLY = 1,
  /** how far over such a wall the camera goes when it comes from far away */
  CLEAR = 3;
/** Down among the houses it follows the land, 1, and from further away it keeps its height whatever it passes over, 0 */
export const nearby = (d: number) => 1 - ss(24, 60, d);
/**
 * It was moved `gone` metres sideways, and goes just as far as the hand did. From close by its height follows the land,
 * little by little: beyond the edge of a cliff it hovers out into the air and sinks, and at the foot of one it climbs.
 * From far away it stays as high up as it is. Only the camera itself is always lifted in time over what is in its way.
 */
export function hover(r: Pivot, mx: number, mz: number, top: Top) {
  const gone = Math.hypot(mx, mz),
    [x, up, z] = eyeOf(r, 0);
  if (!gone) return;
  const near = nearby(r.d),
    at = clamp(top(r.x, r.z), r.y - gone * SINK * near, r.y + gone * CLIMB * near);
  let to = at;
  // forwards it is what it looks at that comes there first, and at the foot of a mountain one is to see the foot
  const back = mx * Math.sin(r.yaw) + mz * Math.cos(r.yaw) > gone * 0.3;
  for (let s = 0, last = back ? AHEAD : AHEAD * (1 - near); s < last; s += 2)
    to = Math.max(to, top(x + (mx / gone) * s, z + (mz / gone) * s) - up - mix(-CLEAR, WALL, near) - s * EARLY);
  r.y = Math.max(at, Math.min(to, r.y + gone * CLIMB));
}
/**
 * Before it is turned or looked at closer up, what hovers is put onto what is seen in the middle of the picture. The
 * camera itself stays where it is, so nothing is seen of it. Says no where that is much nearer or further away than
 * `want`, which only matters close by: from far away it takes whatever is seen, up to `most` metres off.
 */
export function settle(r: Pivot, want: number, top: Top, most = Infinity) {
  const [u, v, w] = [-Math.sin(r.yaw) * Math.cos(r.pit), -Math.sin(r.pit), -Math.cos(r.yaw) * Math.cos(r.pit)],
    under = (t: number) => r.y + v * t <= top(r.x + u * t, r.z + w * t),
    step = Math.max(0.5, r.d / 60),
    near = nearby(want),
    least = want * NEARER * near,
    furthest = Math.min(most, want * mix(8, FURTHER, near)),
    last = furthest - r.d;
  let t = -r.d;
  if (under(t)) return false;
  while (t < last && !under(t)) t += step;
  let [a, b] = [t - step, t];
  if (!under(b)) return false;
  for (let i = 0; i < 7; i++) {
    const m = (a + b) / 2;
    if (under(m)) b = m;
    else a = m;
  }
  if (r.d + b < least || r.d + b > furthest) return false;
  r.x += u * b;
  r.z += w * b;
  // half way up a cliff it is what is seen there, and not the top of it
  r.y += v * b;
  r.d += b;
  return true;
}
