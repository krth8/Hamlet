import { plot } from './fun';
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
  /** how far its foot leans in, where the wall is so sheer that it would hang in the air */
  tuck?: number;
}
const GAP = 2,
  /** the great rocks that make a mountainside stand further apart */
  CRAG = 7,
  /** and the pillars that a cliff is made of stand this close */
  PILLAR = 3,
  /** and the small ones along the edge of it this close */
  RIM = 0.9;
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
    plots = st.fun.filter((f) => Math.max(Math.abs(f.x - cx), Math.abs(f.z - cz)) < TILE / 2 + 20).map((f) => plot(f)),
    r = rng(t * 7919 + 3),
    n = TILE / GAP,
    out: Rock[] = [];
  /**
   * Nothing else is there, for a rock whose top is at `top`. Where the land is higher than that the rock is inside the
   * hill, so it may stand right under a path or a house along the edge, but never stick up through one or lie on one.
   */
  const vacant = (x: number, z: number, top: number, wide: number) => {
    const full = wide + 0.4,
      here = high(x, z);
    for (let d = 0; d <= full; d += Math.max(0.7, full / 4)) {
      const n = d ? 6 + Math.round(d * 2) : 1;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.283,
          [u, v] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
        // none in the way of a stream or a waterfall. One far below the wall it stands in may run past its foot.
        const wet = samp(W, u, v);
        if (wet > 0.05 && (wet > here - 1.5 || d < full * 0.45)) return false;
        if (!open || high(u, v) > top + 0.1) continue;
        if (
          pathAt(u, v) > 15 ||
          houses.some((h) => outside(h, u, v) < 0.7) ||
          plots.some((p) => outside(p, u, v) < 0.2)
        )
          return false;
      }
    }
    return true;
  };
  /** The largest that has room there, or 0: beside a path there are small ones, and not none */
  const room = (x: number, z: number, top: number, size: number, least: number, wide: number) => {
    for (let k = size; k >= least; k *= 0.72) if (vacant(x, z, top, k * wide)) return k;
    return 0;
  };
  const lay = (x: number, z: number, size: number, slope: number, fall: number) => {
    const y = high(x, z);
    if (y < 0.4 || (open && (pathAt(x, z) > 15 || samp(W, x, z) > y - 0.1))) return;
    const k = room(x, z, y + size * 0.4, size, Math.min(size, 0.9), 0.62);
    if (k) out.push({ x, y, z, size: k, fall, slope });
  };
  const lie = (x: number, z: number, e: number) => {
    const a = (high(x - e, z) - high(x + e, z)) / (2 * e),
      b = (high(x, z - e) - high(x, z + e)) / (2 * e);
    return [Math.hypot(a, b), Math.atan2(a, b)] as const;
  };
  /** How far up it is from here to where the land is level again, as far as that matters */
  const over = (x: number, z: number, fall: number) => {
    const [u, v] = [Math.sin(fall), Math.cos(fall)],
      y = high(x, z);
    let up = 0;
    for (const k of [0.8, 1.6, 2.6, 4, 6, 9]) {
      const next = high(x - u * k, z - v * k) - y;
      if (next < up + 0.25) break;
      up = next;
    }
    return up;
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
        many = rise > CRAG ? 3 : 1;
      for (let k = 0; k < many; k++) {
        const x = from[0] + r() * CRAG,
          z = from[1] + r() * CRAG,
          [chance, big] = [r(), r()],
          // what is raised by hand is a mountainside too when it is high enough
          wild = Math.max(alpine(x, z), 0.8 * ss(3.5, 9, rise));
        if (wild < 0.12) continue;
        const [slope, fall] = lie(x, z, 1.2),
          clump = ss(0.25, 0.55, noise(x * 0.05 + 17, z * 0.05)),
          up = over(x, z, fall),
          // what has come down lies where the wall ends
          foot = ss(5, 14, up) * (1 - ss(0.7, 1.2, slope));
        // most of them lie at the foot of the pillars, or where it is not steep enough for those
        if (
          chance > Math.max(ss(0.5, 0.9, slope) * (0.25 + 0.6 * clump) * (1 - 0.75 * ss(1.1, 1.8, slope)), foot * 0.75)
        )
          continue;
        const size = (3.2 + 7 * big ** 1.7) * (0.55 + 0.45 * ss(0.1, 0.6, wild)) * (0.8 + 0.3 * clump);
        // small ones up by the edge, and the great ones further down
        lay(x, z, Math.min(foot > 0.3 ? size * 0.8 : fits(x, z, size, fall), 1.1 + up * 0.8), slope, fall);
      }
    }
  /** A bundle of pillars, with its top at `top` or at most so far up */
  const stand = (x: number, z: number, top: number, size: number, least: number, slope: number, fall: number) => {
    const k = room(x, z, top, size, least, 0.66);
    if (!k) return;
    const [u, v] = [Math.sin(fall), Math.cos(fall)],
      low = Math.min(...[-0.4, 0, 0.4].map((e) => high(x + (u - v * e) * k * 0.75, z + (v + u * e) * k * 0.75)));
    if (top - low <= 0.5) return;
    const tall = Math.min(top - low + Math.min(1.4, k * 0.5), k * 3.4);
    // how far out the wall has come where it ends
    let deep = 0;
    while (deep < k && high(x + u * deep, z + v * deep) > top - tall) deep += k * 0.12;
    const tuck = Math.min(0.42, Math.atan(Math.max(0, k * 0.72 - deep) / tall));
    out.push({ x, y: top, z, size: k, fall, slope, tall, ...(tuck > 0.02 && { tuck }) });
  };
  const c = TILE / PILLAR;
  for (let j = 0; j < c; j++)
    for (let i = 0; i < c; i++) {
      // nearly all of a sheer wall is in a few of these, so there are more of them to each
      const at = [cx - TILE / 2 + (i + (j % 2) * 0.3) * PILLAR, cz - TILE / 2 + j * PILLAR] as const,
        many = open && lie(at[0] + PILLAR / 2, at[1] + PILLAR / 2, PILLAR / 2)[0] > 2.2 ? 2 : 1;
      for (let e = 0; e < many; e++) {
        const x = at[0] + (0.15 + r() * 0.7) * PILLAR,
          z = at[1] + (0.15 + r() * 0.7) * PILLAR,
          [chance, big, up] = [r(), r(), r()],
          [slope, fall] = lie(x, z, 1);
        if (slope < 0.95) continue;
        const [u, v] = [Math.sin(fall), Math.cos(fall)],
          // some stretches are bare rock, or have grass on them, but never of a high wall
          clump = noise(x * 0.07 + 31, z * 0.07 + 5),
          here = high(x, z),
          above = over(x, z, fall),
          below = here - high(x + u * 3, z + v * 3);
        // the edge has its own, see below
        if (above + below < 2.6 || above < 2.5) continue;
        if (
          chance >
          ss(0.95, 1.35, slope) * ss(0.08, 0.26, clump + 0.3 * ss(1.2, 2, slope) + 0.3 * ss(5, 10, above + below))
        )
          continue;
        const size = (3 + 3.2 * big ** 2.5) * (0.75 + 0.6 * ss(5, 20, above + below)),
          behind = Math.max(0, high(x - u * size * 0.5, z - v * size * 0.5) - here),
          // some stand out like teeth, but only well below the edge, which is left to the small ones
          top = Math.min(
            here + behind * 0.5 + up ** 2 * Math.min(size * 0.7, (behind + below) * 0.45),
            here + above - 1.3 - size * 0.12 - up * 1.4,
          ),
          // some push out from the cliff and others draw back, several together, which makes ribs and clefts in it
          push = (noise(x * 0.16 + 9, z * 0.16 + 40) - 0.5) * size * 0.7 + (r() - 0.5) * 0.8;
        // so close under the edge that there is only room for a small one
        if (top < here - 2.5) continue;
        stand(x + u * push, z + v * push, top, Math.min(size, 1.8 + above * 0.9), 1.5, slope, fall);
      }
    }
  // from every place along an edge and down the wall below it: small ones first, whose tops are a step below where one
  // walks, and larger and larger ones the further down
  // Out in the wild, where nobody stands beside them, they are fewer and coarser.
  const s = Math.round(TILE / (open ? RIM : 3.4)),
    gap = TILE / s,
    coarse = open ? 1 : 2;
  for (let j = 0; j < s; j++)
    for (let i = 0; i < s; i++) {
      const x = cx - TILE / 2 + (i + 0.2 + r() * 0.6) * gap,
        z = cz - TILE / 2 + (j + 0.2 + r() * 0.6) * gap,
        luck = r() * 1e6,
        [slope, fall] = lie(x, z, 1.4);
      if (slope < 0.7) continue;
      const [u, v] = [Math.sin(fall), Math.cos(fall)],
        edge = high(x, z),
        at = (k: number) => high(x + u * k, z + v * k);
      if (edge - at(1.5) < 1.3 || edge - at(3) < 3.6 || at(-1.1) - edge > 0.7) continue;
      const own = rng(luck);
      let down = 0.12 + own() * 0.7;
      for (let k = 0.2; k < 18; k += 0.35) {
        const y = at(k);
        // a ledge, or the foot of it
        if (k > 1.2 && y - at(k + 1.2) < 0.7) break;
        while (y <= edge - down) {
          const most = Math.min(6, (coarse + 0.36 * down) * (0.8 + own() * 0.5)),
            [a, b] = [x + u * (k + 0.1), z + v * (k + 0.1)],
            size = room(a, b, edge - down, most, 0.7, 0.66) || 1;
          // they are as many as there is room for: the larger the fewer
          if (own() < (1.9 * coarse) / size) stand(a, b, edge - down, size, 0.7, slope, fall);
          down += size * (0.7 + own() * 0.5);
        }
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
        (steep * (0.26 + 0.55 * clump) + 0.3 * ss(1.2, 2.2, slope)) *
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
