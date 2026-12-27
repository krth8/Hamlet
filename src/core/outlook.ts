import { tilesNear } from './grid';
import { woodsOf } from './forest';
import { rocksOf } from './rocks';
import { outlook, wild } from './wild';

/** Somewhere to look from: turned this way, this far up and this far away from the middle */
export interface Stand {
  yaw: number;
  pit: number;
  d: number;
}
/** How much stands in the way of the view */
export function hidden({ yaw, pit, d }: Stand): number {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)],
    far = Math.cos(pit) * d,
    base = Math.max(0, wild(0, 1)) * 0.6,
    eye = Math.max(base + Math.sin(pit) * d, wild(s * far, 1 + c * far) + 0.7),
    // how far the land in view reaches up towards the eye
    line = (u: number) => eye + ((base - eye) * u) / far;
  let sum = 0;
  /** something at a place, this wide and with its top this high */
  const block = (x: number, z: number, top: number, wide: number) => {
    const u = far - x * s - (z - 1) * c,
      aside = Math.max(0, Math.abs(x * c - (z - 1) * s) - wide);
    if (u < -wide || u > far * 0.75) return;
    const ahead = Math.max(u, 1.5);
    if (aside < ahead * 0.4 + 1)
      sum += Math.min(1, Math.max(0, top - line(ahead)) / ahead) * Math.min(1, (2 * wide) / ahead);
  };
  const [mx, mz] = [s * far * 0.65, 1 + c * far * 0.65];
  tilesNear(mx, mz, far * 0.45, (t) => {
    for (const k of woodsOf(t)) block(k.x, k.z, k.y + k.size * 3.6, k.size * 1.1);
    for (const k of rocksOf(t)) if (k.size > 1.5 && !k.tall) block(k.x, k.z, k.y + k.size * 0.6, k.size * 0.6);
  });
  for (let u = 3; u < far * 0.75; u += 3)
    block(s * (far - u), 1 + c * (far - u), wild(s * (far - u), 1 + c * (far - u)), 3);
  return sum;
}
/** The way to look at the land for the first time: as `outlook` says, or a little to the side if something is in the way */
export function clearest(pit: number, d: number): Stand {
  let best: Stand = { yaw: outlook(), pit, d },
    least = Infinity;
  for (const near of [1, 0.8])
    for (const aside of [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4]) {
      const at = { yaw: outlook() + aside, pit, d: d * near },
        cost = hidden(at) + Math.abs(aside) * 0.4 + (1 - near) * 0.5;
      if (cost < least) [best, least] = [at, cost];
      // no need to look any further
      if (least < 0.05) return best;
    }
  return best;
}
