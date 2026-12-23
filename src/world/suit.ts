import { curve } from '../core/curves';
import { H, W, samp } from '../core/grid';
import { rng } from '../core/math';
import type { House } from '../core/types';
import {
  BAKERY,
  BARN,
  CHAPEL,
  FISHER,
  FLORIST,
  HOME,
  INN,
  JOINER,
  KEEP,
  MILL,
  POTTER,
  PUB,
  SHOP,
  SMITHY,
  WEAVER,
} from '../core/uses';
import { st } from '../core/village';

/** How far a village reaches */
const REACH = 42;
/** What a village has besides homes: how common it is, and how many houses there must be before it comes */
const MIX: [use: number, weight: number, from: number][] = [
  [PUB, 4, 2],
  [SHOP, 3, 2],
  [BAKERY, 3, 3],
  [SMITHY, 3, 3],
  [FLORIST, 2.2, 4],
  [FISHER, 4, 2],
  [INN, 2, 5],
  [JOINER, 2, 5],
  [WEAVER, 2, 5],
  [POTTER, 2, 6],
  [MILL, 1, 6],
  [CHAPEL, 2.5, 8],
];

function byWater(h: House) {
  for (let a = 0; a < 6.2; a += 0.4)
    for (const d of [4, 7]) {
      const x = h.x + Math.cos(a) * d,
        z = h.z + Math.sin(a) * d;
      if (Math.max(0, samp(W, x, z)) > samp(H, x, z) + 0.15) return true;
    }
  return false;
}

/**
 * What a new house is used for: a home as often as not, and otherwise something the village lacks. Drawn once, when
 * the house is built, so that it stays what it is while others come and go. The player may say otherwise in House.u.
 */
export function suit(h: House): number {
  const size = h.w * h.d,
    long = Math.max(h.w, h.d);
  if (h.u || h.r || size < 8 || size > 40 || (h.n === 1 && long > 6.2)) return 0;
  const r = rng(h.s * 13 + 71),
    near = st.houses.filter(
      (o) => o !== h && !o.r && (o.u ?? o.t) !== undefined && Math.hypot(o.x - h.x, o.z - h.z) < REACH,
    ),
    n = near.length + 1,
    uses = near.map((o) => o.u ?? o.t).filter((u) => u && u !== HOME && u !== BARN && u !== KEEP);
  if (uses.length + 1 > n * 0.55 || r() > 0.82) return 0;
  const trees = st.trees.filter((t) => Math.hypot(t[0] - h.x, t[1] - h.z) < 12).length > 5,
    road = st.paths.some((f) => curve(f.p, 1).some((q) => Math.hypot(q[0] - h.x, q[1] - h.z) < 5)),
    list = MIX.map(([u, weight, from]): [number, number] => {
      const have = uses.filter((o) => o === u).length;
      if (n < from || have * 13 >= n) return [u, 0];
      if (u === FISHER && !byWater(h)) return [u, 0];
      if ((u === CHAPEL && size < 11) || (u === MILL && h.n > 2) || (u === INN && (size < 13 || h.n < 2)))
        return [u, 0];
      return [u, weight * (u === JOINER && trees ? 2 : (u === PUB || u === SHOP || u === INN) && road ? 1.6 : 1)];
    });
  let pick = r() * list.reduce((s, [, w]) => s + w, 0);
  for (const [u, w] of list) if (w && (pick -= w) <= 0) return u;
  return 0;
}
