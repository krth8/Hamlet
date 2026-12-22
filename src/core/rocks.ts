import { H, TILE, W, middle, opened, pathAt, samp } from './grid';
import { hash, noise, rng, ss } from './math';
import { outside } from './terrain';
import { st } from './village';
import { alpine, wild } from './wild';

export interface Rock {
  x: number;
  y: number;
  z: number;
  size: number;
  /** direction the ground falls, and how steeply */
  fall: number;
  slope: number;
}
const GAP = 2;
/**
 * Boulders lie where the land is too steep for grass, with rubble at the foot of it. They follow from the shape of the
 * ground alone: sculpt a cliff and they appear, flatten it and they are gone.
 */
export function rocksOf(t: number): Rock[] {
  const [cx, cz] = middle(t),
    open = opened[t],
    high = open ? (x: number, z: number) => samp(H, x, z) : wild,
    houses = st.houses.filter((h) => Math.max(Math.abs(h.x - cx), Math.abs(h.z - cz)) < TILE / 2 + 9),
    r = rng(t * 7919 + 3),
    n = TILE / GAP,
    out: Rock[] = [];
  const lay = (x: number, z: number, size: number, slope: number, fall: number) => {
    const y = high(x, z);
    if (y < 0.4) return;
    if (
      open &&
      (pathAt(x, z) > 20 || samp(W, x, z) > y - 0.1 || pathAt(x + size * 0.5, z) + pathAt(x, z + size * 0.5) > 20)
    )
      return;
    // none in the way of a stream or a waterfall
    const free = size * 0.75 + 0.5;
    if (open && [0, 1, 2, 3, 4, 5].some((k) => samp(W, x + Math.cos(k) * free, z + Math.sin(k) * free) > 0.05)) return;
    if (houses.some((h) => outside(h, x, z) < 0.9 + size * 0.6)) return;
    out.push({ x, y, z, size, fall, slope });
  };
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = cx - TILE / 2 + (i + r()) * GAP,
        z = cz - TILE / 2 + (j + r()) * GAP,
        chance = r(),
        big = r(),
        y = high(x, z);
      if (y < 0.4) continue;
      const a = (high(x - 0.7, z) - high(x + 0.7, z)) / 1.4,
        b = (high(x, z - 0.7) - high(x, z + 0.7)) / 1.4,
        slope = Math.hypot(a, b),
        fall = Math.atan2(a, b),
        clump = ss(0.3, 0.7, noise(x * 0.14 + 7, z * 0.14)),
        steep = ss(0.5, 1, slope);
      const beside = (k: number) => [x + (hash(i, j + k * 50) - 0.5) * 2, z + (hash(j, i + k * 70) - 0.5) * 2] as const;
      if (chance < steep * (0.16 + 0.6 * clump) + 0.3 * ss(1.2, 2.2, slope)) {
        const size = (0.7 + big ** 2 * 1.5) * (0.75 + 0.35 * steep) * (1 + 1.1 * alpine(x, z));
        lay(x, z, size, slope, fall);
        // big ones have smaller ones around them
        for (let k = 1; k < 3; k++)
          if (hash(k + i, j) < 0.5) lay(...beside(k), size * (0.3 + 0.3 * hash(j, k + i)), slope, fall);
      } else if (slope < 0.6 && chance < 0.7) {
        // rubble gathers below steep places
        const foot = [0, 1, 2, 3, 4, 5].some(
          (k) => high(x + Math.cos(k * 1.047) * 1.7, z + Math.sin(k * 1.047) * 1.7) - y > 1.5,
        );
        if (!foot) continue;
        for (let k = 0; k < 3; k++) lay(...beside(k), 0.22 + big * 0.5 * hash(i + k, j), slope, fall);
      }
    }
  return out;
}
