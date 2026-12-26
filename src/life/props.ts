import { groundAt, pathAt } from '../core/grid';
import { outside } from '../core/terrain';
import { plot } from '../core/fun';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { outline, within } from '../core/yards';
import { shade } from '../world/nature';
import { clear, fenced, wet } from '../world/roads';
import { being, type Being, type Look } from './being';

/** Things that are set out for a while, and open ground to do so on */
let count = 0;
export function prop(
  look: Look,
  [x, z]: Pt,
  { a = 0, size = 1, tints = ['#fff', '#fff', '#fff'], up = 0 }: Partial<Pick<Being, 'a' | 'size' | 'tints' | 'up'>>,
): Being {
  const y = groundAt(x, z) + up,
    b = being({
      ...{ id: 'o' + ++count, look, s: count, x, z, a, size, tints },
      next: () => ({ time: Infinity }),
    });
  b.pose = () => ({ x, y, z, a });
  b.time = Infinity;
  return b;
}
/** What is fenced in or grown not far from a point */
const landBy = (x: number, z: number, far: number) =>
  st.yards
    .filter((y) => y.p.some(([a, b]) => Math.hypot(a - x, b - z) < far + 40))
    .map((y) => ({ p: outline(y) ?? y.p, area: !!outline(y) }));
/** Is all of a round piece of ground open and fairly level? */
export function isOpen(x: number, z: number, wide: number, lands = landBy(x, z, wide)): boolean {
  const high = groundAt(x, z);
  if (st.houses.some((h) => outside(h, x, z) < wide + 0.6) || st.fun.some((f) => outside(plot(f), x, z) < wide + 0.3))
    return false;
  if (st.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < wide)) return false;
  // fences and what is grown behind them
  if (lands.some(({ p, area }) => p.some(([a, b]) => Math.hypot(a - x, b - z) < wide) || (area && within(p, x, z))))
    return false;
  for (let d = 0; d <= wide; d += wide / 4)
    for (let k = 0; k < (d ? 12 : 1); k++) {
      const [u, v] = [x + Math.cos(k * 0.5236) * d, z + Math.sin(k * 0.5236) * d];
      if (wet(u, v) || fenced(u, v) || pathAt(u, v) > 60 || shade(u, v) > 0.3) return false;
      if (Math.abs(groundAt(u, v) - high) > 0.25 + d * 0.2) return false;
    }
  return [0, 1, 2, 3, 4, 5].every((k) =>
    clear([x, z], [x + Math.cos(k * 1.0472) * wide, z + Math.sin(k * 1.0472) * wide]),
  );
}
interface Wish {
  tries?: number;
  /** low where it is good */
  cost?(p: Pt): number;
  ok?(p: Pt): boolean;
}
/**
 * Looks for the best of some open places between two distances from a point, a few of them each time it is asked, since
 * it takes a while. It says undefined until it is done.
 */
export function seek(
  [x, z]: Pt,
  [near, far]: Pt,
  wide: number,
  r: () => number,
  { tries = 60, cost = () => 0, ok = () => true }: Wish = {},
): (many?: number) => Pt | null | undefined {
  const lands = landBy(x, z, far + wide);
  let best = Infinity,
    found: Pt | null = null;
  return (many = 2) => {
    for (; many > 0 && tries > 0; many--, tries--) {
      const a = r() * 6.283,
        d = near + (far - near) * r(),
        p: Pt = [x + Math.cos(a) * d, z + Math.sin(a) * d];
      if (!isOpen(...p, wide, lands)) continue;
      const c = d + cost(p);
      if (c < best && ok(p)) [best, found] = [c, p];
    }
    return tries > 0 ? undefined : found;
  };
}
/** The same at once */
export const openNear = (at: Pt, span: Pt, wide: number, r: () => number, wish?: Wish) =>
  seek(at, span, wide, r, wish)(Infinity) ?? null;
