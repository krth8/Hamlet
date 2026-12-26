import { batches, type PartName } from '../generators/parts';

/** What is built, seen from right above: how high the topmost thing is in every small square around some place */
export const ROOFS = 512,
  CELL = 0.2;
export const tops = new Float32Array(ROOFS * ROOFS);
export const NONE = -50;
/** Snow falls through these, or they move */
const OPEN = new Set<PartName>(['glass', 'straw', 'sward', 'leaf', 'bud', 'wheel', 'sail', 'spar', 'trunk', 'cone']);

export function chartRoofs(cx: number, cz: number) {
  for (const _ of charting(cx, cz));
}
/** The same in small steps, so that no frame has to wait for all of it */
export function* charting(cx: number, cz: number) {
  let done = 0;
  tops.fill(NONE);
  const x0 = cx - (ROOFS * CELL) / 2,
    z0 = cz - (ROOFS * CELL) / 2;
  for (const [name, { matrix: m, count }] of Object.entries(batches) as [PartName, (typeof batches)[PartName]][]) {
    if (OPEN.has(name)) continue;
    for (let k = 0; k < count; k++) {
      if (++done % 6000 === 0) yield;
      const o = k * 16,
        x = (m[o + 12]! - x0) / CELL,
        z = (m[o + 14]! - z0) / CELL;
      if (x < 0 || z < 0 || x >= ROOFS || z >= ROOFS) continue;
      // the two sides of it that reach furthest as seen from above, and the third for how thick it is
      let [a, b, c] = [o, o + 4, o + 8];
      const flat = (i: number) => Math.hypot(m[i]!, m[i + 2]!);
      if (flat(a) < flat(b)) [a, b] = [b, a];
      if (flat(b) < flat(c)) [b, c] = [c, b];
      if (flat(a) < flat(b)) [a, b] = [b, a];
      const n = Math.ceil((flat(a) / CELL) * 1.5),
        l = Math.ceil((flat(b) / CELL) * 1.5),
        y = m[o + 13]! + Math.abs(m[c + 1]!) / 2;
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= l; j++) {
          const u = n ? i / n - 0.5 : 0,
            v = l ? j / l - 0.5 : 0,
            p = Math.floor(x + (m[a]! * u + m[b]! * v) / CELL),
            q = Math.floor(z + (m[a + 2]! * u + m[b + 2]! * v) / CELL);
          // the rim stays open, since all that lies beyond the map looks it up there
          if (p < 1 || q < 1 || p >= ROOFS - 1 || q >= ROOFS - 1) continue;
          const h = y + m[a + 1]! * u + m[b + 1]! * v,
            at = q * ROOFS + p;
          if (h > tops[at]!) tops[at] = h;
        }
    }
  }
}
