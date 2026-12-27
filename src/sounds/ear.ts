import { clamp } from '../core/math';

/** Where the player listens from: the place the camera looks at, and how it is there */
export interface Ear {
  x: number;
  z: number;
  /** how far away the camera is, and which way it looks */
  d: number;
  yaw: number;
  light: number;
  winter?: boolean;
  autumn?: boolean;
  spring?: boolean;
  /** how hard it rains, 0 to 1 */
  rain?: number;
}
export interface Spot {
  x: number;
  z: number;
}
/** A sound with a place: how loud, from 0 to 1, how far to the left or right, and how much the air has taken from it */
export interface Heard {
  loud: number;
  pan: number;
  dull: number;
}
export const NONE: Heard = { loud: 0, pan: 0, dull: 0 };
/** Numbers for all of it, to be tried by hand in `#dev` */
export const EARS = {
  /** how far everything is heard: along the ground, and from above */
  reach: 1,
  carry: 1,
  nature: 1,
  animals: 1,
  people: 1,
  work: 1,
};
/** From this high up a sound is gone altogether, in times its `carry` */
const GONE = 5;
/**
 * How well something is heard. It is silent `reach` metres to the side of where the camera looks. With the camera
 * `carry` metres away it is half as strong, and it fades out before five times that. So a talk is heard only right
 * beside it, and a church bell over the whole village.
 */
export function from(e: Ear, x: number, z: number, reach: number, carry: number): Heard {
  const high = e.d / (carry * EARS.carry);
  if (high >= GONE) return NONE;
  const [dx, dz] = [x - e.x, z - e.z],
    side = Math.hypot(dx, dz) / (reach * EARS.reach);
  if (side >= 1) return NONE;
  const up = Math.min(1, (GONE - high) / 3) / (1 + high * high);
  return {
    loud: (1 - side) ** 2 * up,
    pan: clamp((Math.cos(e.yaw) * dx - Math.sin(e.yaw) * dz) / (9 + e.d * 0.45), -0.8, 0.8),
    dull: clamp(side * 0.5 + high * 0.3, 0, 1),
  };
}
/** The loudest of these, and a few more that can be heard */
export function near(e: Ear, spots: Iterable<Spot>, reach: number, carry: number, most = 5): Heard[] {
  if (e.d >= carry * EARS.carry * GONE) return [];
  const out: Heard[] = [];
  for (const o of spots) {
    const h = from(e, o.x, o.z, reach, carry);
    if (h.loud > 0.004) out.push(h);
  }
  return out.sort((a, b) => b.loud - a.loud).slice(0, most);
}
