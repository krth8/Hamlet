import { plot } from '../core/fun';
import { felled, keyOf } from '../world/felled';
import { fun, groundUnder } from './fun';
import { curve } from '../core/curves';
import { H, W, pathAt, samp, trodden } from '../core/grid';
import { banks, outside } from '../core/terrain';
import { localStyle, st } from '../core/village';
import type { House, Pt, Stroke, Tree, Yard } from '../core/types';
import { grown, outline } from '../core/yards';
import { meetings, survey, type Place } from '../world/place';
import { suit } from '../world/suit';
import { answer, type Answer, type Thing } from '../world/rules';
import { autoBridges, bridge } from './bridge';
import { form } from './forms';
import { house } from './house';
import { lamp } from './lamp';
import { path } from './path';
import { offSide, world as outTo, plan, type Plan } from './plan';
import { F, batches, partNames, put, setBorn, type PartName } from './parts';
import { STONE } from './style';
import { tower } from './tower';
import { thing } from './things';
import { fortify, keep } from './castle';
import { fort } from '../world/fort';
import { KEEP } from '../core/uses';
import { interior } from './inside';
import { carve, section } from './section';
import { trees } from './trees';
import { gateOf, yard } from './yard';

/** Each house, bridge and clump of trees is a cached chunk. Only chunks whose signature changed are generated again. */
interface Piece {
  n: number;
  a: Float32Array;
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
/** Detail level by seed, for buildings and all that is drawn as a line. Missing means full detail. */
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
      if (b > a) c.d[k] = { n: b - a, a: m.matrix.slice(a * 16, b * 16) };
      if (b > a || old?.d[k]) changedFrom[k] = Math.min(changedFrom[k], a);
    }
  } else {
    for (const k of partNames) {
      const q = c.d[k],
        m = batches[k];
      if (!q || at[k] + q.n > m.cap) continue;
      m.matrix.set(q.a, at[k] * 16);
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
/** All that a yard looks at: the ground, the paths and the houses along it, and all over it when it is grown on */
function under(y: Yard) {
  let h = 7;
  const look = (x: number, z: number) => {
    const by = st.houses.some((o) => outside(o, x, z) < 0.12)
      ? 1
      : st.houses.some((o) => outside(o, x, z) < 0.5)
        ? 2
        : 3;
    h =
      (Math.imul(h, 31) +
        Math.round(samp(H, x, z) * 50) * 7 +
        Math.round(samp(W, x, z) * 50) +
        trodden(x, z) * 3 +
        by) |
      0;
  };
  for (const q of curve(y.p, 0.3)) look(...q);
  const p = grown(y) && outline(y);
  if (!p) return h;
  const xs = p.map((q) => q[0]),
    zs = p.map((q) => q[1]);
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.7)
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.7) look(x, z);
  return h;
}
/** Style of the building closest to a line */
function styleBy(s: Stroke, reach: number) {
  let best: House | null = null;
  for (const [i, q] of curve(s.p, 0.5).entries())
    if (i % 4 === 0)
      for (const h of st.houses) {
        const d = outside(h, ...q);
        if (d < reach) [reach, best] = [d, h];
      }
  return best?.k ?? localStyle(...s.p[0]!);
}
/** What the rules made of the village the last time */
export let world: Answer & { place: Place } = {
  place: { areas: [], crossings: [], forts: [], steps: [] },
  things: [],
  herds: [],
};
/** Bridges are made of what the houses around them are: wood among log houses, stone elsewhere */
export function wooden(s: Stroke, k = s.k) {
  if (k) return k === 2;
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
        (felled.has(keyOf(t)) ? 'c' : '') +
        (st.houses.some((h) => outside(h, x, z) < 0.7 * t[2]) ? 'h' : '') +
        (st.fun.some((f) => outside(plot(f), x, z) < -0.2) ? 'f' : '') +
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
          put('block', x, y + s * 0.15, z, s * 1.3, s * 0.8, s, STONE[((a * 9) | 0) % 5], 0, 0.2, a, 0.1, 0.85);
      }
    });
  }
  const away = (s: number) => (lods.get(s) ?? 0) > 0;
  for (const b of st.bridges)
    chunk('b' + b.s, [away(b.s), b.p, b.born, wooden(b), b.w, b.h].join() + '|' + along(b.p, 0.34), () =>
      bridge(b.p, b.s, b.born, wooden(b), b.w, b.h, away(b.s)),
    );
  for (const p of st.paths)
    chunk(
      'p' + p.s,
      [away(p.s), p.p, p.born, p.k, wooden(p, p.b ?? 0), p.w, p.h].join() + '|' + along(p.p, 0.3),
      () => {
        if (p.k !== 3) autoBridges(p, wooden(p, p.b ?? 0), away(p.s));
        path(p, away(p.s));
      },
    );
  for (const l of st.lamps)
    chunk('l' + l.s, [l.x, l.z, l.k, l.born, Math.round(samp(H, l.x, l.z) * 50)].join(), () => lamp(l));
  for (const f of st.fun) chunk('u' + f.s, [f.x, f.z, f.a, f.k, f.born, groundUnder(f)].join(), () => fun(f));
  plans.clear();
  const crossings = meetings();
  // houses from before, or put there by a scene
  for (const h of st.houses) h.t ??= suit(h);
  for (const h of st.houses) {
    const open = section.h === h,
      lod = open ? 0 : (lods.get(h.s) ?? 0);
    const p = plan(h);
    plans.set(h.s, p);
    const sig = [lod, h.x, h.z, h.a, h.born, h.y.toFixed(3), JSON.stringify(p), open && section.sides].join(),
      room = [h.x, h.z, h.a, h.y.toFixed(3), JSON.stringify(p), section.front, section.since].join(),
      sketch = (globalThis as { sketches?: Record<number, string> }).sketches?.[h.s],
      make = () =>
        sketch ? form(h, p, sketch) : h.r ? tower(h, p, lod) : p.use === KEEP ? keep(h, p, lod) : house(h, p, lod);
    chunk('h' + h.s, sig, open ? () => carve(h, p, make) : make);
    if (open) chunk('inside', room, () => interior(h, p));
  }
  for (const y of st.yards) {
    const style = y.k ? 0 : styleBy(y, 14);
    chunk('y' + y.s, [away(y.s), y.p, y.k, y.born, style, under(y), gateOf(y)].join(), () => yard(y, style, away(y.s)));
  }
  const forts = st.walls.filter((w) => w.p.length > 1).map(fort);
  for (const f of forts) {
    const lod = lods.get(f.wall.s) ?? 0,
      // log houses have no stone to lend
      style = f.wood ? 2 : styleBy(f.wall, 10) === 0 ? 0 : 1;
    chunk(
      'w' + f.wall.s,
      [lod, style, f.wall.born, JSON.stringify([f.corners, f.sides])].join() + '|' + along(f.p, 0.8),
      () => fortify(f, style, lod),
    );
  }
  const place = survey(
    st.houses.filter((h) => plans.get(h.s)?.kind === 'barn'),
    crossings,
    forts,
    st.houses.flatMap((h) => {
      const p = plans.get(h.s)!;
      return p.doors.map(([s, u]) => outTo(h, ...offSide(s, u, (p.r || (s % 2 ? p.w : p.d) / 2) + 0.55)));
    }),
  );
  world = { place, ...answer(place) };
  const cells = new Map<string, Thing[]>();
  for (const t of world.things) {
    const k = 'x' + Math.floor(t.x / 6) + '_' + Math.floor(t.z / 6);
    if (cells.has(k)) cells.get(k)!.push(t);
    else cells.set(k, [t]);
  }
  for (const [k, l] of cells)
    chunk(k, l.map((t) => [...Object.values(t), Math.round(samp(H, t.x, t.z) * 50)].join()).join(';'), () =>
      l.forEach(thing),
    );
  cache = next;
}
