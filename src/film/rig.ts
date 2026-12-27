import { groundAt } from '../core/grid';
import { ss } from '../core/math';

/** What the camera looks at, turned this way, this far up and this far away. The same as in input/camera. */
export interface Rig {
  x: number;
  z: number;
  yaw: number;
  pit: number;
  d: number;
}
/** Close up the camera looks at people, and from further away at the ground they stand on */
export const headAt = (d: number) => 1.3 * (1 - ss(10, 26, d));
export const aimAt = (r: Rig) => Math.max(0, groundAt(r.x, r.z)) + headAt(r.d);
/** Where the camera is */
export function eyeOf(r: Rig, y = aimAt(r)): [number, number, number] {
  const c = Math.cos(r.pit) * r.d;
  return [r.x + Math.sin(r.yaw) * c, y + Math.sin(r.pit) * r.d, r.z + Math.cos(r.yaw) * c];
}
