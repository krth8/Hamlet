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
const GAP = 2,
  /** the great rocks that make a mountainside stand further apart */
  CRAG = 8;
/**
 * Boulders lie where the land is too steep for grass, with rubble at the foot of it. They follow from the shape of the
 * ground alone: sculpt a cliff and they appear, flatten it and they are gone.
 */
export function rocksOf(t: number): Rock[] {
  const [cx, cz] = middle(t),
    open = opened[t],
    high = open ? (x: number, z: number) => samp(H, x, z) : wild,
    houses = st.houses.filter((h) => Math.max(Math.abs(h.x - cx), Math.abs(h.z - cz)) < TILE / 2 + 16),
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
    for (let r = free; r > 0.4; r -= 1.2)
      for (let k = 0; k < 6 + r * 2; k++) {
        const a = (k / (6 + r * 2)) * 6.283;
        if (samp(W, x + Math.cos(a) * r, z + Math.sin(a) * r) > 0.05) return;
      }
    if (houses.some((h) => outside(h, x, z) < 0.9 + size * 0.6)) return;
    out.push({ x, y, z, size, fall, slope });
  };
  const lie = (x: number, z: number, e: number) => {
    const a = (high(x - e, z) - high(x + e, z)) / (2 * e),
      b = (high(x, z - e) - high(x, z + e)) / (2 * e);
    return [Math.hypot(a, b), Math.atan2(a, b)] as const;
  };
  const m = TILE / CRAG;
  for (let j = 0; j < m; j++)
    for (let i = 0; i < m; i++) {
      const from = [cx - TILE / 2 + i * CRAG, cz - TILE / 2 + j * CRAG] as const,
        ends = [0, 1, 2, 3].map((k) => high(from[0] + (k % 2) * CRAG, from[1] + (k >> 1) * CRAG)),
        // a wall takes little room on the map, but is a lot to cover
        tall = Math.max(...ends) - Math.min(...ends) > CRAG * 1.5;
      for (let k = 0; k < (tall ? 7 : 1); k++) {
        const x = from[0] + r() * CRAG,
          z = from[1] + r() * CRAG,
          [chance, big] = [r(), r()],
          wild = alpine(x, z);
        if (wild < 0.12) continue;
        const [slope, fall] = lie(x, z, tall ? 1 : 2.5),
          clump = ss(0.25, 0.55, noise(x * 0.035 + 17, z * 0.035));
        if (chance > ss(0.45, 0.9, slope) * (0.4 + 0.6 * clump) || (k && slope < 1.6)) continue;
        const size = (4 + 11 * big ** 1.6) * (0.55 + 0.45 * ss(0.1, 0.6, wild)) * (0.75 + 0.35 * clump);
        lay(x, z, tall ? size * 0.75 : size, slope, fall);
      }
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = cx - TILE / 2 + (i + r()) * GAP,
        z = cz - TILE / 2 + (j + r()) * GAP,
        chance = r(),
        big = r(),
        y = high(x, z);
      if (y < 0.4) continue;
      const [slope, fall] = lie(x, z, 0.7),
        clump = ss(0.3, 0.7, noise(x * 0.14 + 7, z * 0.14)),
        steep = ss(0.5, 1, slope);
      const beside = (k: number) => [x + (hash(i, j + k * 50) - 0.5) * 2, z + (hash(j, i + k * 70) - 0.5) * 2] as const;
      // among the great ones there is less room for these
      if (
        chance <
        (steep * (0.16 + 0.6 * clump) + 0.3 * ss(1.2, 2.2, slope)) *
          (1 - 0.7 * ss(0.1, 0.5, alpine(x, z))) *
          // and little lies still on a sheer wall
          (1 - 0.85 * ss(2.2, 4, slope))
      ) {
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
