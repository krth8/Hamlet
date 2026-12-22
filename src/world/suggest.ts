import { outside } from '../core/terrain';
import type { House } from '../core/types';
import { BAKERY, PUB, SHOP } from '../core/uses';
import { st } from '../core/village';
import type { Crossing } from './place';

/** Around a crossing with enough houses, the closest ones become places to meet, unless they were told what to be. */
export function suggest(crossings: Crossing[]) {
  const out = new Map<House, number>();
  for (const c of crossings) {
    const near = st.houses
      .map((h) => ({ h, d: outside(h, c.x, c.z) }))
      .filter((o) => o.d < 11 && !o.h.r)
      .sort((a, b) => a.d - b.d);
    if (near.length < 4) continue;
    const free = near.filter(({ h }) => !h.u && !out.has(h) && h.w * h.d > 9 && Math.max(h.w, h.d) < 6.2);
    [PUB, SHOP, ...(near.length > 6 ? [BAKERY] : [])].forEach((u) => {
      // one of each around the same square is enough
      if (near.some(({ h }) => (h.u ?? out.get(h)) === u)) return;
      const one = free.shift();
      if (one) out.set(one.h, u);
    });
  }
  return out;
}
