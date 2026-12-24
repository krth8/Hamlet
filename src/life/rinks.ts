import type { Place } from '../core/fun';
import { H, W, samp } from '../core/grid';
import { hash } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { net, spot } from '../world/roads';

/** After the kinds in core/fun: these come by themselves, where still water freezes close to people */
export const RINK = 1000;
export interface Rink {
  x: number;
  z: number;
  r: number;
  s: number;
  /** where people step onto the ice */
  by: Pt;
  places: Place[];
}
const still = (x: number, z: number, deep = 0.12) =>
  samp(H, x, z) < -deep &&
  samp(W, x, z) < 0.03 &&
  !st.houses.some((h) => outside(h, x, z) < 0.8) &&
  !st.bridges.some((b) => b.p.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.6)) &&
  !st.fun.some((f) => Math.hypot(f.x - x, f.z - z) < 5.5);
const round = (x: number, z: number, r: number) => {
  for (let d = r; d > 0; d -= 1.2)
    for (let a = 0; a < 6.28; a += 1 / d) if (!still(x + Math.sin(a) * d, z + Math.cos(a) * d)) return false;
  return true;
};
/** The nearest shore that people can come to, straight across the ice from the middle */
function landing(x: number, z: number, r: number): Pt | null {
  let best: Pt | null = null,
    near = r + 9;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * 6.283;
    for (let d = r; d < near; d += 0.3) {
      const p: Pt = [x + Math.sin(a) * d, z + Math.cos(a) * d];
      if (samp(H, ...p) < 0.04) {
        if (samp(W, ...p) > 0.03) break;
        continue;
      }
      const q: Pt = [p[0] + Math.sin(a) * 0.5, p[1] + Math.cos(a) * 0.5];
      if (net(spot(...q, 30)) >= 0) [best, near] = [q, d];
      break;
    }
  }
  return best;
}
export function findRinks(): Rink[] {
  const out: Rink[] = [];
  for (const h of st.houses) {
    if (out.length >= 4) break;
    if (out.some((o) => Math.hypot(o.x - h.x, o.z - h.z) < 32)) continue;
    let found: Rink | null = null;
    for (let d = 7; d < 34 && !found; d += 2.5)
      for (let k = 0; k < 20 && !found; k++) {
        const a = (k / 20) * 6.283 + hash(h.s, 6),
          x = Math.round(h.x + Math.sin(a) * d),
          z = Math.round(h.z + Math.cos(a) * d);
        if (!still(x, z)) continue;
        const r = [6.5, 5, 3.8].find((r) => round(x, z, r));
        if (!r || out.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 6)) continue;
        const by = landing(x, z, r);
        if (!by) continue;
        const far = Math.hypot(by[0] - x, by[1] - z),
          n = Math.round(r * 1.4);
        found = {
          ...{ x, z, r, by },
          s: 7e6 + (x + 2000) * 4000 + z + 2000,
          places: Array.from({ length: n }, (_, i): Place => {
            // not all through the same spot
            const e = (i / (n - 1) - 0.5) * 1.2,
              [u, v] = [(by[0] - x) / far, (by[1] - z) / far],
              at: Pt = [by[0] - v * e, by[1] + u * e];
            return { what: 'skate', at, by, face: [x, z] };
          }),
        };
      }
    if (found) out.push(found);
  }
  return out;
}
