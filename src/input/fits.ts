import { curve } from '../core/curves';
import { B, EDGE, H, W, pathAt, samp } from '../core/grid';
import { mix } from '../core/math';
import { joined, outside } from '../core/terrain';
import { TALLEST, buried, family, isAloft, isPart, reachOf } from '../core/castle';
import type { House, Pt, Stroke } from '../core/types';
import { st } from '../core/village';
import { grown, outline, within } from '../core/yards';
import { wayOf } from '../generators/bridge';
import { world } from '../generators/plan';
import { covers } from './things';
import type { Need } from './wraith';

const wet = (x: number, z: number, deep = 0.04) =>
  samp(W, x, z) - samp(H, x, z) > deep || -samp(B, x, z) > Math.max(0.02, deep);
const size = (h: House): Pt => (h.r ? [h.r * 2, h.r * 2] : [h.w, h.d]);
/** Points all over a house, and `more` metres out from its walls */
function over(h: House, more = 0): Pt[] {
  const [w, d] = size(h),
    out: Pt[] = [];
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++)
      if (!h.r || Math.hypot(i, j) < 2.3) out.push(world(h, (i / 4) * (w + 2 * more), (j / 4) * (d + 2 * more)));
  return out;
}
const share = (p: Pt[], f: (x: number, z: number) => boolean) => p.filter((q) => f(...q)).length / (p.length || 1);

/** The ground a house will level for itself */
export const levelOf = (h: House) => {
  const y = over(h).map((q) => Math.max(0, samp(B, ...q)));
  return Math.max(0.55, y.reduce((a, b) => a + b, 0) / y.length);
};
/**
 * What is missing where a house is held, or null when it can stand there. They may grow together, stand on cellars and
 * reach out over the water on stilts, but not lie on top of each other, out on the open water or down a precipice.
 */
export function fitHouse(h: House): Need | null {
  if (Math.abs(h.x) > EDGE || Math.abs(h.z) > EDGE) return 'land';
  if (isPart(h) && reachOf(h) > TALLEST) return 'room';
  // up there only the castle itself can be in the way
  if (isAloft(h)) return buried(h, family(h)) ? 'room' : null;
  const mine = over(h),
    others = st.houses.filter((o) => o.s !== h.s && Math.hypot(o.x - h.x, o.z - h.z) < 20);
  for (const o of others)
    if (share(mine, (x, z) => outside(o, x, z) < 0) > 0.6 || share(over(o), (x, z) => outside(h, x, z) < 0) > 0.6)
      return 'room';
  if (st.fun.some((f) => share(mine, (x, z) => covers(f, x, z)) > 0.1)) return 'room';
  // over water it is reached from the shore, or from the house it is built onto
  if (!mine.some((q) => !wet(...q)) && !over(h, 3).some((q) => !wet(...q)) && !others.some((o) => joined(h, o)))
    return 'shore';
  const y = levelOf(h),
    lie = mine.map((q) => Math.max(0, samp(B, ...q)));
  return y - Math.min(...lie) > 5.4 || Math.max(...lie) - y > 3.6 ? 'level' : null;
}
/** A bridge goes from land to land, over water, a hollow or a path */
export function fitBridge(f: Stroke): Need | null {
  const p = curve(wayOf(f.p, f.k), 0.34),
    n = p.length;
  if (n < 4) return 'banks';
  // it may as well begin at the door of a house, or at the water's edge
  const lands = ([x, z]: Pt) =>
    st.houses.some((h) => outside(h, x, z) < 0.6) ||
    [0, 1, 2, 3, 4, 5, 6, 7].some((k) => !wet(x + Math.sin(k * 0.785) * 0.8, z + Math.cos(k * 0.785) * 0.8));
  if (!lands(p[0]!) || !lands(p[n - 1]!)) return 'banks';
  const [a, b] = [samp(H, ...p[0]!), samp(H, ...p[n - 1]!)];
  return p.some((q, i) => {
    const t = i / (n - 1);
    return wet(...q) || mix(a, b, t) - samp(H, ...q) > 0.6 || (t > 0.2 && t < 0.8 && pathAt(...q) > 90);
  })
    ? null
    : 'banks';
}
/** Fences, and what is grown inside them, need dry land that is not built on */
export function fitYard(f: Stroke): Need | null {
  let p = curve(f.p, 0.4).slice();
  const area = grown(f) && outline(f);
  if (area) {
    const [x0, z0, x1, z1] = [Math.min, Math.max].flatMap((g) => [0, 1].map((k) => g(...area.map((q) => q[k]!)))) as [
      number,
      number,
      number,
      number,
    ];
    p = [];
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 12; j++) {
        const q: Pt = [mix(x0, x1, (i + 0.5) / 12), mix(z0, z1, (j + 0.5) / 12)];
        if (within(area, ...q)) p.push(q);
      }
  }
  if (share(p, (x, z) => wet(x, z, 0.3)) > 0.4) return 'land';
  return share(p, (x, z) => st.houses.some((h) => outside(h, x, z) < 0)) > 0.4 ? 'room' : null;
}
/** What is missing for a line of some sort */
export const fitLine = (key: string, f: Stroke): Need | null =>
  key === 'bridges' ? fitBridge(f) : key === 'yards' ? fitYard(f) : null;
