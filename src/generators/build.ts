import { curve } from '../core/curves';
import { H, W, pathAt, samp } from '../core/grid';
import { banks, outside } from '../core/terrain';
import { st } from '../core/village';
import type { Pt, Stroke, Tree } from '../core/types';
import { autoBridges, bridge } from './bridge';
import { house } from './house';
import { lamp } from './lamp';
import { path } from './path';
import { plan, type Plan } from './plan';
import { F, batches, partNames, put, setBorn, type PartName } from './parts';
import { STONE } from './style';
import { tower } from './tower';
import { trees } from './trees';

/** Each house, bridge and clump of trees is a cached chunk. Only chunks whose signature changed are generated again. */
interface Piece {
  n: number;
  a: Float32Array[];
}
interface Chunk {
  sig: string;
  d: Partial<Record<PartName, Piece>>;
  at: Record<PartName, number>;
}
let cache = new Map<string, Chunk>(),
  next = cache;
/** First changed instance per part. The renderer uploads from there. */
export const changedFrom = {} as Record<PartName, number>;
/** Detail level per building, by seed. Missing means full detail. */
export const lods = new Map<number, number>();
/** What was decided for each building the last time, by seed */
export const plans = new Map<number, Plan>();
export const forgetChunks = () => cache.clear();

function chunk(key: string, sig: string, fn: () => void) {
  const old = cache.get(key),
    at = {} as Record<PartName, number>;
  for (const k of partNames) at[k] = batches[k].count;
  let c = old;
  if (!c || c.sig !== sig) {
    fn();
    c = { sig, d: {}, at };
    for (const k of partNames) {
      const m = batches[k],
        a = at[k],
        b = m.count;
      if (b > a) c.d[k] = { n: b - a, a: m.arrays.map(([arr, size]) => arr.slice(a * size, b * size)) };
      if (b > a || old?.d[k]) changedFrom[k] = Math.min(changedFrom[k], a);
    }
  } else {
    for (const k of partNames) {
      const q = c.d[k],
        m = batches[k];
      if (!q || at[k] + q.n > m.cap) continue;
      m.arrays.forEach(([arr, size], i) => arr.set(q.a[i]!, at[k] * size));
      m.count += q.n;
      if (c.at[k] !== at[k]) changedFrom[k] = Math.min(changedFrom[k], at[k]);
    }
    c.at = at;
  }
  next.set(key, c);
}
const along = (p: Pt[], step: number) => {
  let h = 7;
  for (const q of curve(p, step))
    h = (Math.imul(h, 31) + Math.round(samp(H, ...q) * 50) * 7 + Math.round(samp(W, ...q) * 50)) | 0;
  return h;
};
/** Bridges are made of what the houses around them are: wood among log houses, stone elsewhere */
function wooden(s: Stroke) {
  if (s.k) return s.k === 2;
  const [x, z] = s.p[s.p.length >> 1]!;
  let near = 14,
    style = 0;
  for (const h of st.houses) {
    const d = outside(h, x, z);
    if (d < near) [near, style] = [d, h.k ?? 0];
  }
  return style === 2;
}
/** Village data in, building parts out. */
export function buildParts() {
  next = new Map();
  for (const k of partNames) {
    batches[k].count = 0;
    changedFrom[k] = Infinity;
  }
  const clump = new Map<string, Tree[]>();
  for (const t of st.trees) {
    const k = 't' + Math.floor(t[0] / 6) + '_' + Math.floor(t[1] / 6);
    const l = clump.get(k);
    if (l) l.push(t);
    else clump.set(k, [t]);
  }
  for (const [k, l] of clump) {
    let g = '';
    for (const t of l) {
      const x = t[0],
        z = t[1];
      g +=
        t +
        ',' +
        Math.round(samp(H, x, z) * 50) +
        (samp(W, x, z) > 0 ? 'w' : '') +
        (st.houses.some((h) => outside(h, x, z) < 0.7 * t[2]) ? 'h' : '') +
        (pathAt(x, z) > 90 ? 'p;' : ';');
    }
    chunk(k, g, () => trees(l));
  }
  {
    let g = '';
    for (const [x, z] of banks)
      g += x.toFixed(2) + Math.round(samp(H, x, z) * 50) + (st.houses.some((h) => outside(h, x, z) < 0.1) ? 'h' : ',');
    chunk('banks', g, () => {
      F.identity();
      setBorn();
      for (const [x, z, s, a] of banks) {
        const y = samp(H, x, z);
        if (!st.houses.some((h) => outside(h, x, z) < 0.1))
          put('stone', x, y + s * 0.15, z, s * 1.3, s * 0.8, s, STONE[((a * 9) | 0) % 5], 0, 0.2, a, 0.1, 0.85);
      }
    });
  }
  for (const b of st.bridges)
    chunk('b' + b.s, [b.p, b.born, wooden(b)].join() + '|' + along(b.p, 0.34), () =>
      bridge(b.p, b.s, b.born, wooden(b)),
    );
  for (const p of st.paths)
    chunk('p' + p.s, [p.p, p.born, p.k, wooden(p)].join() + '|' + along(p.p, 0.3), () => {
      if (p.k !== 3) autoBridges(p, wooden(p));
      path(p);
    });
  for (const l of st.lamps)
    chunk('l' + l.s, [l.x, l.z, l.k, l.born, Math.round(samp(H, l.x, l.z) * 50)].join(), () => lamp(l));
  plans.clear();
  for (const h of st.houses) {
    const lod = lods.get(h.s) ?? 0;
    const p = plan(h);
    plans.set(h.s, p);
    chunk('h' + h.s, [lod, h.x, h.z, h.a, h.born, h.y.toFixed(3), JSON.stringify(p)].join(), () =>
      h.r ? tower(h, p, lod) : house(h, p, lod),
    );
  }
  cache = next;
}
