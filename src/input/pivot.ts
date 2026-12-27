import { clamp } from '../core/math';
import type { Rig } from '../film/rig';

/** What the camera turns about, with how high up it is */
export interface Pivot extends Rig {
  y: number;
}
/** How much nearer or further away than the player chose it may come to be by itself */
const [NEARER, FURTHER] = [0.6, 1.5],
  /** looking further out than this, what is in the middle of the picture may be miles away */
  LEVEL = 0.4;
/**
 * After it was moved sideways, what it turns about is put onto the land again: along the line of sight, to what is seen
 * in the middle of the picture. The camera itself stays where it is, so nothing jumps at the edge of a cliff. Only where
 * that would be much nearer or further away than `want` it goes up over a mountain, or down into a valley.
 */
export function settle(r: Pivot, want: number, top: (x: number, z: number) => number) {
  const p = Math.max(r.pit, LEVEL),
    [u, v, w] = [-Math.sin(r.yaw) * Math.cos(p), -Math.sin(p), -Math.cos(r.yaw) * Math.cos(p)],
    under = (t: number) => r.y + v * t <= top(r.x + u * t, r.z + w * t),
    step = Math.max(0.5, r.d / 60),
    // there is always the sea
    last = Math.max(0, r.y) / -v + step;
  let t = -r.d;
  if (under(t)) return void (r.y = top(r.x, r.z));
  while (t < last && !under(t)) t += step;
  let [a, b] = [t - step, t];
  for (let i = 0; i < 7; i++) {
    const m = (a + b) / 2;
    if (under(m)) b = m;
    else a = m;
  }
  r.x += u * b;
  r.z += w * b;
  // half way up a cliff it is what is seen there, and not the top of it
  r.y += v * b;
  r.d = clamp(r.d + b, want * NEARER, want * FURTHER);
}
