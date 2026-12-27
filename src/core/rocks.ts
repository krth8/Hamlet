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
  /** for a bundle of pillars in a cliff: how high they are, down from `y`, where they end */
  tall?: number;
}
const GAP = 2,
  /** the great rocks that make a mountainside stand further apart */
  CRAG = 7,
  /** and the pillars that a cliff is made of stand this close */
  PILLAR = 3;
/** From this size on they are the rounded blocks that a mountainside is made of */
export const GREAT = 2.2;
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
  /** Nothing else is there */
  const vacant = (x: number, z: number, y: number, size: number) => {
    if (
      open &&
      (pathAt(x, z) > 20 || samp(W, x, z) > y - 0.1 || pathAt(x + size * 0.5, z) + pathAt(x, z + size * 0.5) > 20)
    )
      return false;
    // none in the way of a stream or a waterfall
    const free = size * 0.75 + 0.5;
    for (let r = free; r > 0.4; r -= 1.2)
      for (let k = 0; k < 6 + r * 2; k++) {
        const a = (k / (6 + r * 2)) * 6.283;
        if (samp(W, x + Math.cos(a) * r, z + Math.sin(a) * r) > 0.05) return false;
      }
    return !houses.some((h) => outside(h, x, z) < 0.9 + size * 0.6);
  };
  const lay = (x: number, z: number, size: number, slope: number, fall: number) => {
    const y = high(x, z);
    if (y >= 0.4 && vacant(x, z, y, size)) out.push({ x, y, z, size, fall, slope });
  };
  const lie = (x: number, z: number, e: number) => {
    const a = (high(x - e, z) - high(x + e, z)) / (2 * e),
      b = (high(x, z - e) - high(x, z + e)) / (2 * e);
    return [Math.hypot(a, b), Math.atan2(a, b)] as const;
  };
  /** A great one is not to stand out over the edge, where the land is level and somebody may walk */
  const fits = (x: number, z: number, size: number, fall: number) => {
    const [u, v] = [Math.sin(fall), Math.cos(fall)];
    for (; size > GREAT; size *= 0.8)
      if (
        [-0.62, 0.5].every((k) => {
          const [a, b] = [x + u * size * k, z + v * size * k];
          return lie(a, b, 0.8)[0] > 0.45 && (!open || pathAt(a, b) < 20);
        })
      )
        break;
    return size;
  };
  const m = TILE / CRAG;
  for (let j = 0; j < m; j++)
    for (let i = 0; i < m; i++) {
      const from = [cx - TILE / 2 + i * CRAG, cz - TILE / 2 + j * CRAG] as const,
        ends = [0, 1, 2, 3].map((k) => high(from[0] + (k % 2) * CRAG, from[1] + (k >> 1) * CRAG)),
        rise = Math.max(...ends) - Math.min(...ends),
        // a wall takes little room on the map, but is a lot to cover
        many = rise > CRAG ? 2 : 1;
      for (let k = 0; k < many; k++) {
        const x = from[0] + r() * CRAG,
          z = from[1] + r() * CRAG,
          [chance, big] = [r(), r()],
          // what is raised by hand is a mountainside too when it is high enough
          wild = Math.max(alpine(x, z), 0.8 * ss(3.5, 9, rise));
        if (wild < 0.12) continue;
        const [slope, fall] = lie(x, z, 1.2),
          clump = ss(0.25, 0.55, noise(x * 0.05 + 17, z * 0.05));
        // most of them lie at the foot of the pillars, or where it is not steep enough for those
        if (chance > ss(0.5, 0.9, slope) * (0.25 + 0.6 * clump) * (1 - 0.75 * ss(1.1, 1.8, slope))) continue;
        const size = (3.2 + 7 * big ** 1.7) * (0.55 + 0.45 * ss(0.1, 0.6, wild)) * (0.8 + 0.3 * clump);
        lay(x, z, fits(x, z, size, fall), slope, fall);
      }
    }
  const c = TILE / PILLAR;
  for (let j = 0; j < c; j++)
    for (let i = 0; i < c; i++) {
      const x = cx - TILE / 2 + (i + 0.15 + r() * 0.7 + (j % 2) * 0.3) * PILLAR,
        z = cz - TILE / 2 + (j + 0.15 + r() * 0.7) * PILLAR,
        [chance, big, up] = [r(), r(), r()],
        [slope, fall] = lie(x, z, 1);
      if (slope < 0.95) continue;
      const [u, v] = [Math.sin(fall), Math.cos(fall)],
        // some stretches are bare rock, or have grass on them
        clump = noise(x * 0.07 + 31, z * 0.07 + 5);
      if (chance > ss(0.95, 1.35, slope) * ss(0.08, 0.26, clump + 0.3 * ss(1.2, 2, slope))) continue;
      const size = 3 + 3.2 * big ** 2.5,
        /** the land this far out from the middle */
        down = (k: number, side = 0) => high(x + u * k + v * side, z + v * k - u * side),
        here = high(x, z),
        low = Math.min(down(size * 0.75), down(size * 0.45, size * 0.4), down(size * 0.45, -size * 0.4)),
        above = down(-size * 0.5);
      // too low for a cliff
      if (above - low < 2.6) continue;
      // up to the land behind it and no higher where that is level, so that one can walk to the edge. Elsewhere some
      // stand out like teeth.
      const level = lie(x - u * size * 0.6, z - v * size * 0.6, 0.6)[0] < 0.6,
        behind = Math.max(0, above - here),
        top = level
          ? here + behind * (1 - 0.35 * up ** 3) - 0.12
          : here + behind * 0.5 + up ** 2 * Math.min(size * 0.7, (above - low) * 0.45);
      if (!vacant(x, z, here, size * 0.8)) continue;
      // some push out from the cliff and others draw back, several together, which makes ribs and clefts in it
      const push = (noise(x * 0.16 + 9, z * 0.16 + 40) - 0.5) * size * 0.7 + (r() - 0.5) * 0.8;
      out.push({ x: x + u * push, y: top, z: z + v * push, size, fall, slope, tall: top - low + 1.4 });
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
        steep = ss(0.5, 1, slope),
        /** in a high wall the great ones do it, and these are only what lies between them */
        wall =
          slope > 0.9
            ? ss(
                3,
                7,
                high(x - Math.sin(fall) * 3, z - Math.cos(fall) * 3) -
                  high(x + Math.sin(fall) * 3, z + Math.cos(fall) * 3),
              )
            : 0;
      const beside = (k: number) => [x + (hash(i, j + k * 50) - 0.5) * 2, z + (hash(j, i + k * 70) - 0.5) * 2] as const;
      // among the great ones there is less room for these
      if (
        chance <
        (steep * (0.16 + 0.6 * clump) + 0.3 * ss(1.2, 2.2, slope)) *
          (1 - 0.7 * Math.max(wall, ss(0.1, 0.5, alpine(x, z)))) *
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
