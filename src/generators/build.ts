import { plot } from '../core/fun';
import { stageOf } from '../core/crops';
import { run } from '../state';
import { formOf } from '../core/size';
import { TRADES } from '../core/trades';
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
import { OF_ROPE, OF_STONE, OF_WOOD, autoBridges, bridge, type Made } from './bridge';
import { house } from './house';
import { lamp } from './lamp';
import { lampTurn } from '../core/facing';
import { path } from './path';
import { body, edge, offSide, world as outTo, plan, type Plan } from './plan';
import { dark } from './fittings';
import { F, batches, partNames, put, setBorn, setDim, type PartName } from './parts';
import { STONE } from './style';
import { thing } from './things';
import { fortify } from './castle';
import { part } from './part';
import { fort } from '../world/fort';
import { drawbridges, seekDrawbridges } from '../world/moat';
import { seekDoors } from '../world/upper';
import { layLeaves } from './leaf';
import { CHAPEL } from '../core/uses';
import { built, inFront } from '../core/castle';
import { interior } from './inside';
import { furnish, hasRooms, shellsOf } from './rooms';
import { carve, carveRooms, section } from './section';
import { trees } from './trees';
import { gateOf, yard, type Rows } from './yard';

/** Each house, bridge and clump of trees is a cached chunk. Only chunks whose signature changed are generated again. */
interface Piece {
  n: number;
  a: Float32Array;
}
interface Chunk {
  sig: string;
  lod: string;
  d: Partial<Record<PartName, Piece>>;
  /** where it lies among all the parts, or nothing when it is not among them now */
  at?: Record<PartName, number>;
  /** the same in the other details it has been seen in, so going back and forth costs nothing */
  also?: Map<string, Chunk>;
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

/** So many other details of a thing are kept. A field looks a little different all through the year. */
const KEEPS = 5;
function chunk(key: string, lod: string, rest: string, fn: () => void) {
  const old = cache.get(key),
    at = {} as Record<PartName, number>,
    sig = lod + ',' + rest;
  for (const k of partNames) at[k] = batches[k].count;
  let c = old;
  if (old && old.sig !== sig) {
    // another detail of the same thing, unless the thing itself has changed
    c = old.also?.get(lod);
    if (c?.sig !== sig) c = undefined;
    else {
      c.also = old.also!.set(old.lod, old);
      old.also = old.at = undefined;
    }
  }
  if (!c) {
    fn();
    c = { sig, lod, d: {}, at };
    if (old && old.lod !== lod && old.sig.slice(old.lod.length) === sig.slice(lod.length)) {
      c.also = (old.also ?? new Map<string, Chunk>()).set(old.lod, old);
      old.also = old.at = undefined;
      if (c.also.size > KEEPS) c.also.delete(c.also.keys().next().value!);
    }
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
      if (!c.at && old?.d[k]) changedFrom[k] = Math.min(changedFrom[k], at[k]);
      if (!q || at[k] + q.n > m.cap) continue;
      m.count += q.n;
      // it lies there already
      if (c.at?.[k] === at[k] && changedFrom[k] > at[k]) continue;
      m.matrix.set(q.a, at[k] * 16);
      changedFrom[k] = Math.min(changedFrom[k], at[k]);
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
const ends = (l: number[]) => [Math.min(...l), Math.max(...l)] as const;
/** All that a yard looks at: the ground, the paths and the houses along it, and all over it when it is grown on */
function under(y: Yard) {
  let h = 7;
  // only the houses that can be near it are asked, since there are many places to look at
  const line = curve(y.p, 0.3),
    p = grown(y) && outline(y),
    all = p ? [...line, ...p] : line,
    [x0, x1] = ends(all.map((q) => q[0])),
    [z0, z1] = ends(all.map((q) => q[1])),
    near = st.houses.filter((o) => {
      const far = (o.r ?? Math.hypot(o.w, o.d) / 2) + 1;
      return o.x > x0 - far && o.x < x1 + far && o.z > z0 - far && o.z < z1 + far;
    });
  const look = (x: number, z: number) => {
    const by = near.some((o) => outside(o, x, z) < 0.12) ? 1 : near.some((o) => outside(o, x, z) < 0.5) ? 2 : 3;
    h =
      (Math.imul(h, 31) +
        Math.round(samp(H, x, z) * 50) * 7 +
        Math.round(samp(W, x, z) * 50) +
        trodden(x, z) * 3 +
        by) |
      0;
  };
  for (const q of line) look(...q);
  if (!p) return h;
  const xs = p.map((q) => q[0]),
    zs = p.map((q) => q[1]);
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.7)
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.7) look(x, z);
  return h;
}
/** Style of the building closest to a line */
export function styleBy(s: Stroke, reach: number) {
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
  if (k) return k !== OF_STONE;
  const [x, z] = s.p[s.p.length >> 1]!;
  let near = 14,
    style = 0;
  for (const h of st.houses) {
    const d = outside(h, x, z);
    if (d < near) [near, style] = [d, h.k ?? 0];
  }
  return style === 2;
}
export const bridgeOf = (s: Stroke, k = s.k): Made => (k === OF_ROPE ? k : wooden(s, k) ? OF_WOOD : OF_STONE);
/** All chunks of the last build in their order. `lod` is asked anew when only the detail changed, and `sig` is the rest. */
let steps: { key: string; lod: () => unknown; sig: string; fn: () => void }[] = [];
function step(key: string, sig: string, fn: () => void, lod: () => unknown = () => '') {
  steps.push({ key, lod, sig, fn });
  chunk(key, '' + lod(), sig, fn);
}
function begin() {
  next = new Map();
  for (const k of partNames) {
    batches[k].count = 0;
    changedFrom[k] = Infinity;
  }
}
/**
 * Some came nearer or went further away, and nothing else has changed: the same parts again, in the detail they need.
 * Once `most` milliseconds have gone to making new ones, the rest stay as they are. True when there are any of those.
 */
export function detailParts(most = Infinity) {
  let spent = 0,
    left = false;
  begin();
  for (const { key, lod, sig, fn } of steps) {
    const old = cache.get(key),
      want = '' + lod(),
      made = old && (old.lod === want || old.also?.has(want));
    if (old && !made && spent > most) {
      left = true;
      chunk(key, old.lod, sig, fn);
      continue;
    }
    const t = made ? 0 : performance.now();
    chunk(key, want, sig, fn);
    if (!made) spent += performance.now() - t;
  }
  cache = next;
  layLeaves();
  return left;
}
let stages = '';
/** Whether anything has grown so much that it looks different since the last time this was asked */
export function hasGrown() {
  const was = stages;
  stages = st.yards.map((y) => (grown(y) ? stageOf(y.s, run.year).toFixed(2) : '')).join();
  return was !== stages;
}
/** Village data in, building parts out. */
export function buildParts() {
  steps = [];
  begin();
  // houses from before, or put there by a scene
  for (const h of st.houses) h.t ??= suit(h);
  // walls and houses are planned before anything is built, since the ways over water start at their gates
  const forts = st.walls.filter((w) => w.p.length > 1).map(fort);
  seekDoors(forts);
  plans.clear();
  for (const h of built()) plans.set(h.s, plan(h));
  seekDrawbridges(forts, plans);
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
    step(k, g, () => trees(l));
  }
  {
    let g = '';
    for (const [x, z] of banks)
      g += x.toFixed(2) + Math.round(samp(H, x, z) * 50) + (st.houses.some((h) => outside(h, x, z) < 0.1) ? 'h' : ',');
    step('banks', g, () => {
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
    step(
      'b' + b.s,
      [b.p, b.born, bridgeOf(b), b.w, b.h].join() + '|' + along(b.p, 0.34),
      () => bridge(b.p, b.s, b.born, bridgeOf(b), b.w, b.h, away(b.s)),
      () => away(b.s),
    );
  for (const p of st.paths)
    step(
      'p' + p.s,
      [p.p, p.born, p.k, bridgeOf(p, p.b ?? 0), p.w, p.h, p.wide].join() +
        '|' +
        along(p.p, 0.3) +
        drawbridges.map((d) => (d.path === p.s ? [d.from, d.to, d.tip, d.on].join() : '')).join(''),
      () => {
        if (p.k !== 3) autoBridges(p, bridgeOf(p, p.b ?? 0), away(p.s));
        path(p, away(p.s));
      },
      () => away(p.s),
    );
  for (const l of st.lamps)
    step('l' + l.s, [l.x, l.z, l.k, lampTurn(l), l.born, Math.round(samp(H, l.x, l.z) * 50)].join(), () => lamp(l));
  for (const f of st.fun) {
    const open = section.f === f && hasRooms(f),
      lod = () => (open ? 0 : (lods.get(f.s) ?? 0)),
      where = [...formOf(f), f.m, groundUnder(f)].join(),
      make = () => fun(f, lod());
    step(
      'u' + f.s,
      [where, f.born, open && section.sides].join(),
      open ? () => carveRooms(shellsOf(f), make) : make,
      () => (TRADES[f.k ?? 0] ? lod() : ''),
    );
    if (open) step('inside', [where, section.front, section.yaw, section.since].join(), () => furnish(f));
  }
  const crossings = meetings();
  section.aside = section.h ? inFront(section.h, section.sides) : [];
  for (const h of built()) {
    const open = section.h === h,
      gone = section.aside.includes(h),
      lod = () => (open ? 0 : (lods.get(h.s) ?? 0));
    const p = plans.get(h.s)!;
    const sig = [
        h.x,
        h.z,
        h.a,
        h.born,
        h.y.toFixed(3),
        JSON.stringify(p),
        open && [section.sides, section.aside.map((o) => [o.s, o.x, o.y, o.z, o.w, o.r, o.d, o.n])],
        gone,
      ].join(),
      room = [h.x, h.z, h.a, h.y.toFixed(3), JSON.stringify(p), section.front, section.since].join(),
      make = () => {
        // nobody has lit anything in there
        setDim(dark.has(h.s) ? 0.05 : 1);
        if (p.part) part(h, p, lod());
        else house(h, p, lod());
        setDim(1);
      };
    step(
      'h' + h.s,
      sig,
      gone ? () => {} : open ? () => carve(h, p, make) : make,
      () => lod() + (dark.has(h.s) ? 'd' : ''),
    );
    if (open) step('inside', room, () => interior(h, p));
  }
  for (const y of st.yards) {
    const style = y.k ? 0 : styleBy(y, 14),
      gate = gateOf(y),
      kept: Rows = new Map();
    step(
      'y' + y.s,
      [y.p, y.k, y.born, style, under(y), gate].join(),
      () => yard(y, style, away(y.s), gate, kept),
      // what grows there follows the year
      () => [+away(y.s), grown(y) ? stageOf(y.s, run.year).toFixed(2) : ''].join(),
    );
  }
  for (const f of forts) {
    const lod = () => lods.get(f.wall.s) ?? 0,
      // log houses have no stone to lend
      style = f.wood ? 2 : styleBy(f.wall, 10) === 0 ? 0 : 1;
    step(
      'w' + f.wall.s,
      [
        style,
        f.wall.born,
        f.wall.high,
        f.wall.form,
        f.wall.top,
        f.wall.c,
        f.wall.roof,
        JSON.stringify([f.corners, f.sides, f.doors, f.stairs]),
      ].join() +
        '|' +
        along(f.p, 0.8),
      () => fortify(f, style, lod()),
      lod,
    );
  }
  const place = survey(
    st.houses.filter((h) => plans.get(h.s)?.kind === 'barn'),
    crossings,
    forts,
    st.houses.flatMap((h) => {
      const p = plans.get(h.s)!;
      return p.doors.map(([s, u]) => outTo(body(h, p), ...offSide(s, u, edge(p, s) + 0.55)));
    }),
    st.houses.filter((h) => plans.get(h.s)?.use === CHAPEL),
  );
  world = { place, ...answer(place) };
  const cells = new Map<string, Thing[]>();
  for (const t of world.things) {
    const k = 'x' + Math.floor(t.x / 6) + '_' + Math.floor(t.z / 6);
    if (cells.has(k)) cells.get(k)!.push(t);
    else cells.set(k, [t]);
  }
  for (const [k, l] of cells)
    step(k, l.map((t) => [...Object.values(t), Math.round(samp(H, t.x, t.z) * 50)].join()).join(';'), () =>
      l.forEach(thing),
    );
  cache = next;
  layLeaves();
}
