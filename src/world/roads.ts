import { floors, solids } from '../core/fun';
import { about, forgetAbout, gates } from './about';
import { STEPS, TOWER, beside, type Fort } from './fort';
import { drawbridges, planksOf } from './moat';
import { pillars } from '../core/castle';
import { curve } from '../core/curves';
import { H, W, groundAt, samp, trodden } from '../core/grid';
import { outside } from '../core/terrain';
import type { House, Pt, Stroke } from '../core/types';
import { st } from '../core/village';
import { run } from '../state';
import { edge, grown, GARDEN, outline, within } from '../core/yards';
import { OF_ROPE, deck, spans, wayOf, type Ends } from '../generators/bridge';
import { STEEP, boardwalk } from '../generators/path';
import { gateOf } from '../generators/yard';
import { body, edge as edgeOf, offSide, world, type Plan } from '../generators/plan';

/** The paths as something to walk on: points joined to the next ones, across bridges and where paths meet */
interface Node {
  x: number;
  z: number;
  /** `rough`: stairs or planks, which no horse will go on */
  to: [node: number, length: number, rough: boolean][];
  /** up on a bridge, with room below: nothing meets it there */
  high?: boolean;
  /** which part of the net it is in. Between different parts there is no way to ride, */
  net: number;
  /** but there may be one on foot, over the grass. This is the same for all that can be walked to. */
  land: number;
}
/** Somewhere to go */
export interface Spot {
  x: number;
  z: number;
  /** where the way from here meets the net, or -1 */
  node: number;
  /** a door: the last step, in through it */
  into?: Pt;
  h?: House;
}
/** Points by the square they are in, for finding what is close */
class Squares<V extends { x: number; z: number }> {
  private m = new Map<number, V[]>();
  constructor(private size: number) {}
  private key = (i: number, j: number) => i * 8192 + j;
  add(v: V) {
    const k = this.key(Math.floor(v.x / this.size), Math.floor(v.z / this.size)),
      l = this.m.get(k);
    if (l) l.push(v);
    else this.m.set(k, [v]);
  }
  /** Everything within reach, in no order */
  near(x: number, z: number, reach: number): V[] {
    const out: V[] = [],
      n = Math.ceil(reach / this.size),
      i = Math.floor(x / this.size),
      j = Math.floor(z / this.size);
    for (let p = -n; p <= n; p++)
      for (let q = -n; q <= n; q++)
        for (const v of this.m.get(this.key(i + p, j + q)) ?? []) if (Math.hypot(v.x - x, v.z - z) < reach) out.push(v);
    return out;
  }
}

/** What lies over the ground to walk on. `over`: it goes over whatever is there, and not only over water in a path. */
interface Floor {
  x: number;
  z: number;
  y: number;
  over?: boolean;
  /** it hangs, and no horse will go on it */
  ropes?: boolean;
}
const middle = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
let nodes: Node[] = [],
  close = new Squares<Node & { i: number; gate?: boolean }>(2),
  raised = new Squares<Floor>(1),
  fences = new Squares<{ x: number; z: number }>(1);
export let doors: Spot[] = [];
/** Houses by the square they reach into. A town has many, and all but a few are too far away to matter. */
const YARDSTICK = 3,
  none: House[] = [];
let blocks = new Map<number, House[]>();
const block = (i: number, j: number) => i * 8192 + j;
/** Those less than a metre from a point, and maybe some more */
export const housesBy = (x: number, z: number): readonly House[] =>
  blocks.get(block(Math.floor(x / YARDSTICK), Math.floor(z / YARDSTICK))) ?? none;

/** A bridge this high can be walked under */
const HEADROOM = 1.6;
/**
 * Height of what one walks on: a bridge, planks or the ground. Where there is room under a bridge it is the one closest to
 * `was`, which is how high up they are already. Without that it is the bridge.
 */
export function floorAt(x: number, z: number, was = Infinity) {
  const low = groundAt(x, z);
  let best = 0.75,
    y = low;
  for (const q of raised.near(x, z, best)) {
    const d = Math.hypot(q.x - x, q.z - z);
    if (d < best && !(q.over && q.y - low > HEADROOM && was < (q.y + low) / 2)) [best, y] = [d, Math.max(q.y, low)];
  }
  return y;
}
const stood = new WeakMap<object, { y: number; time: number }>();
/** The same for somebody who moves about, and stays on or under a bridge the whole way */
export function footOf(who: object, x: number, z: number) {
  const o = stood.get(who),
    y = floorAt(x, z, o && Math.abs(run.time - o.time) < 1 ? o.y : undefined);
  if (o) [o.y, o.time] = [y, run.time];
  else stood.set(who, { y, time: run.time });
  return y;
}
/** On a bridge that hangs */
export const onRopes = (x: number, z: number) => hung.length > 0 && raised.near(x, z, 0.4).some((q) => q.ropes);
/** Out in the middle of each of those, with what one looks at from there */
export let hung: { at: Spot; face: Pt }[] = [];
/** In the water, without a bridge or planks */
export const wet = (x: number, z: number) =>
  Math.max(0, samp(W, x, z)) - samp(H, x, z) > 0.12 && !raised.near(x, z, 0.75).length;
export const fenced = (x: number, z: number) => fences.near(x, z, 0.3).length > 0;
/** Can one walk straight from one point to another, off the path? */
export function clear([a, b]: Pt, [c, d]: Pt) {
  const n = Math.ceil(Math.hypot(c - a, d - b) / 0.25);
  for (let i = 0; i <= n; i++) {
    const x = a + ((c - a) * i) / n,
      z = b + ((d - b) * i) / n;
    if (wet(x, z) || fenced(x, z) || housesBy(x, z).some((h) => outside(h, x, z) < 0.12)) return false;
  }
  return true;
}

/** The same with some room on both sides, for those who come in a flock or cut a corner */
function roomy(a: Pt, b: Pt) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    [u, v] = [((b[1] - a[1]) / l) * 0.45, ((a[0] - b[0]) / l) * 0.45];
  return [0, 1, -1].every((e) => clear([a[0] + u * e, a[1] + v * e], [b[0] + u * e, b[1] + v * e]));
}
/** Ground a horse can walk on, straight from one point to another. `under`: beneath the bridges there is room below. */
export function gentle([a, b]: Pt, [c, d]: Pt, under = false) {
  const l = Math.hypot(c - a, d - b),
    n = Math.max(1, Math.round(l / 0.6));
  let y = floorAt(a, b, under ? -Infinity : undefined);
  for (let i = 1; i <= n; i++) {
    const was = y;
    y = floorAt(a + ((c - a) * i) / n, b + ((d - b) * i) / n, y);
    // the hump of a bridge is nothing to a horse
    const most = raised.near(a, b, 0.75).length ? 1 : STEEP;
    if (Math.abs(y - was) > (most * l) / n + 0.02) return false;
  }
  return true;
}

/** Where one walks along a path: straight over what hangs in ropes, however it was drawn there */
function tread(f: Stroke): Pt[] {
  const p = curve(f.p, 0.5);
  if (f.b !== OF_ROPE || f.k === 3) return p;
  const over = spans(f);
  return p.map((q, i) => {
    const u = i / (p.length - 1),
      s = over.find((o) => u > o.from && u < o.to);
    if (!s) return q;
    const [a, b] = wayOf(s.p, OF_ROPE) as [Pt, Pt],
      t = (u - s.from) / (s.to - s.from);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  });
}

let charted = new Map<number, Plan>();
export function chart(plans: Map<number, Plan>, forts: Fort[] = []) {
  charted = plans;
  nodes = [];
  close = new Squares(2);
  raised = new Squares(1);
  fences = new Squares(1);
  blocks = new Map();
  for (const h of st.houses) {
    const R = (h.r ?? Math.hypot(h.w, h.d) / 2) + 1,
      to = (v: number) => Math.floor(v / YARDSTICK);
    for (let i = to(h.x - R); i <= to(h.x + R); i++)
      for (let j = to(h.z - R); j <= to(h.z + R); j++) {
        const k = block(i, j),
          l = blocks.get(k);
        if (l) l.push(h);
        else blocks.set(k, [h]);
      }
  }
  hung = [];
  const raise = (line: Pt[], high: number | undefined, ends: Ends | undefined, ropes: boolean, over = false) => {
    const { pts, dk } = deck(line, high, ends, ropes);
    if (pts.length > 3)
      pts.forEach(([x, z], i) => raised.add({ x, z, y: dk(i / (pts.length - 1)) + 0.04, over, ropes }));
  };
  for (const f of st.paths)
    if (f.k === 3) {
      const { p, y } = boardwalk(f);
      p.forEach(([x, z], i) => raised.add({ x, z, y: y[i]! + 0.06 }));
    } else for (const s of spans(f)) raise(s.p, f.h, s.ends, f.b === OF_ROPE);
  for (const d of drawbridges) for (const q of planksOf(d)) raised.add(q);
  for (const b of st.bridges) raise(b.p, b.h, undefined, b.k === OF_ROPE, true);
  const gates: [at: Pt, area: Pt[]][] = [];
  for (const y of st.yards) {
    if (grown(y) && y.k !== GARDEN) continue;
    const area = outline(y),
      p = curve(y.k === GARDEN && area ? [...area, area[0]!] : y.p, 0.25),
      ring = y.k === GARDEN || area,
      way = gateOf(y),
      gate = way && middle(...way);
    if (gate) gates.push([gate, area!]);
    for (const [x, z] of p)
      if (trodden(x, z) < 70 && !(gate && Math.hypot(gate[0] - x, gate[1] - z) < 0.62)) fences.add({ x, z });
    const a = p[0]!,
      b = p[p.length - 1]!,
      gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
    // the ends are joined
    if (ring && gap < 12)
      for (let t = 0; t < gap; t += 0.25) {
        const x = a[0] + ((b[0] - a[0]) * t) / gap,
          z = a[1] + ((b[1] - a[1]) * t) / gap;
        if (trodden(x, z) < 70) fences.add({ x, z });
      }
  }

  for (const h of st.aloft) for (const [x, z] of pillars(h)) fences.add({ x, z });
  for (const f of st.fun) {
    for (const q of floors(f)) raised.add(q);
    for (const [x, z] of solids(f)) fences.add({ x, z });
  }
  // walls are thick, and only gates lead through
  for (const f of forts) {
    for (const s of f.sides)
      for (let t = 0; t <= s.len; t += 0.25)
        if (!s.gates.some((g) => Math.abs(g.at - t) < (f.wood ? 1.15 : 1)))
          for (const o of f.wood ? [0] : [-0.35, 0, 0.35]) {
            const [x, z] = beside(s, t, o);
            fences.add({ x, z });
          }
    if (f.stairs) {
      const { side, at, way, long } = f.stairs;
      for (let t = -STEPS.landing; t < long - 0.2; t += 0.25)
        for (const o of [-1, 0, 1]) {
          const [x, z] = beside(f.sides[side]!, at + way * t, STEPS.out + o * STEPS.half);
          fences.add({ x, z });
        }
    }
    for (const c of f.corners)
      if (c.tower)
        for (let i = -4; i <= 4; i++)
          for (let j = -4; j <= 4; j++) {
            const [u, v] = [(i / 4) * TOWER, (j / 4) * TOWER];
            fences.add({
              x: c.x + Math.cos(c.a) * u + Math.sin(c.a) * v,
              z: c.z - Math.sin(c.a) * u + Math.cos(c.a) * v,
            });
          }
  }

  forgetAbout();
  const link = (a: number, b: number, planks = false, under = false) => {
    const m = nodes[a]!,
      n = nodes[b]!,
      d = Math.hypot(m.x - n.x, m.z - n.z),
      rough = planks || !gentle([m.x, m.z], [n.x, n.z], under);
    m.to.push([b, d, rough]);
    n.to.push([a, d, rough]);
  };
  for (const [strokes, reach] of [
    [st.paths, 0.95],
    [st.bridges, 1.9],
  ] as const)
    for (const f of strokes) {
      const first = nodes.length,
        p = strokes === st.bridges ? curve(wayOf(f.p, f.k), 0.5) : tread(f);
      let last = -1;
      p.forEach(([x, z], k) => {
        const shut = wet(x, z) || housesBy(x, z).some((h) => outside(h, x, z) < -0.15 && !plans.get(h.s)?.pass);
        if (shut) return void (last = -1);
        const i = nodes.length,
          end = k === 0 || k === p.length - 1;
        const own = strokes === st.bridges,
          high = own && floorAt(x, z) - groundAt(x, z) > HEADROOM,
          ropes = raised.near(x, z, 0.4).some((q) => q.ropes && !q.over === !own);
        nodes.push({ x, z, to: [], net: -1, land: -1, ...(high && { high }) });
        if (last >= 0) link(last, i, ropes || (!own && f.k === 3), !own);
        if (own && f.k === OF_ROPE && k === p.length >> 1) {
          const [c, d] = p[k - 1] ?? [x, z];
          hung.push({ at: { x, z, node: i }, face: [x + (d - z) * 9, z - (c - x) * 9] });
        }
        // other paths, or the same one further back
        const others = close
          .near(x, z, end ? Math.max(reach, 1.3) : 0.95)
          .filter((o) => !o.high && (o.i < first || i - o.i > 5))
          .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
        if (others[0] && !high) link(others[0].i, i, false, !own);
        close.add(Object.assign(nodes[i]!, { i }));
        last = i;
      });
    }
  // in through the gates of gardens, and out again
  for (const [[x, z], area] of gates) {
    let way: Pt = [0, 0];
    for (let k = 0; k < 16; k++) {
      const q: Pt = [Math.cos(k * 0.3927), Math.sin(k * 0.3927)];
      // straight in
      if (edge(area, x + q[0], z + q[1]) > edge(area, x + way[0], z + way[1]) && within(area, x + q[0], z + q[1]))
        way = q;
    }
    const [u, v] = way,
      from: Pt = [x - u * 0.8, z - v * 0.8],
      by = close
        .near(...from, 14)
        .sort((a, b) => Math.hypot(a.x - from[0], a.z - from[1]) - Math.hypot(b.x - from[0], b.z - from[1]))
        .filter((_, i) => i < 6 || i % 8 === 0)
        .slice(0, 16),
      near = by.find((n) => roomy(from, [n.x, n.z])) ?? by.find((n) => clear(from, [n.x, n.z])),
      i = nodes.length;
    for (const [q, w] of [from, [x + u, z + v]] as Pt[]) nodes.push({ x: q, z: w, to: [], net: -1, land: -1 });
    link(i, i + 1);
    if (near) link(near.i, i);
    for (const k of [i, i + 1]) close.add(Object.assign(nodes[k]!, { i: k, gate: true }));
  }
  const label = (as: 'net' | 'land') =>
    nodes.forEach((n, i) => {
      if (n[as] >= 0) return;
      const all = [i];
      n[as] = i;
      for (const a of all)
        for (const [b] of nodes[a]!.to)
          if (nodes[b]![as] < 0) {
            nodes[b]![as] = i;
            all.push(b);
          }
    });
  label('net');
  if (sew(link)) {
    for (const n of nodes) n.net = -1;
    label('net');
  }
  across();
  label('land');
  doors = st.houses.flatMap((h) => {
    const p = plans.get(h.s);
    if (!p) return [];
    return p.doors.slice(0, 1).map(([s, u]) => {
      const half = (s % 2 ? p.w : p.d) / 2,
        b = body(h, p),
        [x, z] = world(b, ...offSide(s, u, edgeOf(p, s) + 0.55));
      return { ...spot(x, z, 26), into: world(b, ...offSide(s, u, half - 0.25)), h };
    });
  });
}
/** Roads are often drawn a piece at a time. Ends this near to another piece were meant to meet it. */
const SEAM = 4;
/** Join the pieces, so that carts and riders come along as well. True if there were any. */
function sew(link: (a: number, b: number) => void) {
  // nets that are one by now
  const one = new Map<number, number>(),
    root = (n: number): number => (one.has(n) ? root(one.get(n)!) : n);
  let any = false;
  nodes.forEach((n, i) => {
    if (n.to.length > 1) return;
    const other = close
      .near(n.x, n.z, SEAM)
      .filter((o) => root(o.net) !== root(n.net) && !o.gate && !o.high)
      .sort((a, b) => Math.hypot(a.x - n.x, a.z - n.z) - Math.hypot(b.x - n.x, b.z - n.z))
      .find((o) => clear([n.x, n.z], [o.x, o.z]));
    if (!other) return;
    link(i, other.i);
    one.set(root(n.net), root(other.net));
    any = true;
  });
  return any;
}
/** A piece that ends right beside the next one is no end of the road: it goes on ahead from there */
function goesOn(i: number) {
  let [was, at] = [-1, i];
  // which way it points, a little back from the end
  for (let k = 0; k < 5; k++) {
    const on = nodes[at]!.to.find(([j]) => j !== was)?.[0];
    if (on === undefined) break;
    [was, at] = [at, on];
  }
  const n = nodes[i]!,
    [u, v] = [n.x - nodes[at]!.x, n.z - nodes[at]!.z],
    l = Math.hypot(u, v) || 1;
  return close.near(n.x, n.z, SEAM).some((o) => {
    const [x, z] = [o.x - n.x, o.z - n.z];
    return o.i !== i && o.net === n.net && x * u + z * v > 0.45 * l * Math.hypot(x, z);
  });
}
/** Where roads end out in the open, by the part of the net they are in. This is where travellers come from. */
export function roadEnds(): Spot[][] {
  const by = new Map<number, Spot[]>();
  nodes.forEach((n, node) => {
    if (n.to.filter(([j]) => nodes[j]!.net === n.net).length !== 1 || wet(n.x, n.z)) return;
    if (st.houses.some((h) => outside(h, n.x, n.z) < 3)) return;
    if (goesOn(node)) return;
    const s = { x: n.x, z: n.z, node };
    if (by.has(n.net)) by.get(n.net)!.push(s);
    else by.set(n.net, [s]);
  });
  return [...by.values()];
}
/** From one part of the net to the next nearest ones, over the grass. No road, so it is on foot only. */
function across() {
  const size = new Map<number, number>();
  for (const n of nodes) size.set(n.net, (size.get(n.net) ?? 0) + 1);
  if (size.size < 2) return;
  const main = [...size].reduce((a, b) => (b[1] > a[1] ? b : a))[0],
    pairs = new Map<string, [d: number, i: number, j: number][]>();
  nodes.forEach((n, i) => {
    if (n.high || n.net === main || (i % 5 && n.to.length > 1)) return;
    const best = new Map<number, [number, number, number]>();
    for (const o of close.near(n.x, n.z, 26)) {
      const d = Math.hypot(o.x - n.x, o.z - n.z);
      if (!o.high && o.net !== n.net && d < (best.get(o.net)?.[0] ?? 1e9)) best.set(o.net, [d, i, o.i]);
    }
    for (const [to, way] of best) {
      const k = Math.min(to, n.net) + ',' + Math.max(to, n.net);
      if (pairs.has(k)) pairs.get(k)!.push(way);
      else pairs.set(k, [way]);
    }
  });
  for (const l of pairs.values()) {
    const found = l
      .sort((a, b) => a[0] - b[0])
      .slice(0, 10)
      .find(([, i, j]) => {
        const [a, b]: Pt[] = [i, j].map((k): Pt => [nodes[k]!.x, nodes[k]!.z]);
        return roomy(a!, b!) && gentle(a!, b!);
      });
    if (!found) continue;
    const [d, i, j] = found;
    // as rough as stairs, and a little more
    nodes[i]!.to.push([j, d * (GRASS / 1.5), true]);
    nodes[j]!.to.push([i, d * (GRASS / 1.5), true]);
  }
}
/** How far it is to the walls of a house. One can be under its roof without being in it. */
export const toWall = (h: House, x: number, z: number) => {
  const p = charted.get(h.s);
  return outside(p ? body(h, p) : h, x, z);
};
/** A place with its way to the net, if there is one near */
export function spot(x: number, z: number, reach = 14): Spot {
  const nearest = (r: number) =>
      close
        .near(x, z, r)
        .map((n) => ({ n, d: Math.hypot(n.x - x, n.z - z) }))
        // only who stands on a high bridge gets anywhere along it
        .filter(({ n, d }) => !n.high || d < 0.6)
        .sort((a, b) => a.d - b.d),
    open = ({ n }: { n: Node }) => clear([x, z], [n.x, n.z]);
  // most stand close to a path, and need not look through all there is
  const by = nearest(Math.min(4, reach)).slice(0, 6).find(open);
  if (by) return { x, z, node: by.n.i };
  const l = nearest(reach)
    .filter(({ n }, i) => n.gate || i < 6 || i % 12 === 0)
    .slice(0, 16);
  return { x, z, node: l.find(open)?.n.i ?? -1 };
}
export const net = (s: Spot) => (s.node < 0 ? -1 : nodes[s.node]!.net);
/** Whether one can walk from one to the other, over the grass between their paths if need be */
export const joined = (a: Spot, b: Spot) => a.node >= 0 && b.node >= 0 && nodes[a.node]!.land === nodes[b.node]!.land;
/** A step in the grass is as long as so many on a path, and nobody walks further than this without one */
const GRASS = 1.6,
  ACROSS = 60;

/**
 * The way from one spot to another along the paths, or straight over the grass when they are a long way around. Null: no
 * way.
 * On horseback stairs, steep slopes and planks are out of the question; on foot they are only a little longer.
 */
export function route(from: Spot, to: Spot, ride = false): Pt[] | null {
  const [a, b]: [Pt, Pt] = [
      [from.x, from.z],
      [to.x, to.z],
    ],
    // within a yard one goes around what stands there, not out to the road and back
    near = !ride && Math.hypot(a[0] - b[0], a[1] - b[1]) < 14 && !clear(a, b) && about(a, b),
    way = near || along(from, to, ride);
  if (way || ride) return way;
  // behind a corner in a yard: in from its edge, or out to it, or both
  for (const g of gates(b, a)) {
    const there = along(from, spot(...g.at), false);
    if (there) return [...there, ...g.way];
  }
  for (const g of gates(a, b)) {
    // the same way, the other way around
    const out = [...g.way.slice(0, -1).reverse(), g.at],
      on = along(spot(...g.at), to, false);
    if (on) return [...out, ...on];
    for (const h of gates(b, g.at)) {
      const across = along(spot(...g.at), spot(...h.at), false);
      if (across) return [...out, ...across, ...h.way];
    }
  }
  return null;
}
function along(from: Spot, to: Spot, ride: boolean): Pt[] | null {
  const a: Pt = [from.x, from.z],
    b: Pt = [to.x, to.z],
    direct = Math.hypot(a[0] - b[0], a[1] - b[1]),
    // a short way up a bank is nothing to those on foot
    open = direct < (ride ? 9 : ACROSS) && clear(a, b) && ((!ride && direct < 9) || gentle(a, b)),
    straight: Pt[] | null = open ? [b] : null;
  if (from.node < 0 || to.node < 0 || (ride ? net(from) !== net(to) : !joined(from, to))) return straight;
  const legs = [from, to].reduce((s, q) => s + Math.hypot(q.x - nodes[q.node]!.x, q.z - nodes[q.node]!.z), 0),
    /** no way along the paths may cost more than this, or the grass is better */
    limit = open ? (direct - legs) * GRASS : Infinity;
  if (limit <= 0 || (open && direct < 2)) return straight;
  if (ride) for (const s of [from, to]) if (!gentle([s.x, s.z], [nodes[s.node]!.x, nodes[s.node]!.z])) return straight;
  // from the end to the beginning, so that the way comes out in order
  const goal = nodes[from.node]!,
    cost = new Map([[to.node, 0]]),
    next = new Map<number, number>(),
    done = new Set<number>(),
    heap: [number, number][] = [[0, to.node]];
  const push = (v: [number, number]) => {
      let i = heap.push(v) - 1;
      while (i && heap[(i - 1) >> 1]![0] > v[0]) {
        heap[i] = heap[(i - 1) >> 1]!;
        i = (i - 1) >> 1;
      }
      heap[i] = v;
    },
    pop = () => {
      const top = heap[0]!,
        v = heap.pop()!;
      if (!heap.length) return top;
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c + 1 < heap.length && heap[c + 1]![0] < heap[c]![0]) c++;
        if (c >= heap.length || heap[c]![0] >= v[0]) break;
        heap[i] = heap[c]!;
        i = c;
      }
      heap[i] = v;
      return top;
    };
  while (heap.length) {
    const [, i] = pop();
    if (i === from.node) break;
    if (done.has(i)) continue;
    done.add(i);
    for (const [j, d, rough] of nodes[i]!.to) {
      if (rough && ride) continue;
      const c = cost.get(i)! + (rough ? d * 1.5 : d);
      if (c >= (cost.get(j) ?? 1e9)) continue;
      const least = c + Math.hypot(nodes[j]!.x - goal.x, nodes[j]!.z - goal.z);
      if (least > limit) continue;
      cost.set(j, c);
      next.set(j, i);
      push([least, j]);
    }
  }
  if (from.node !== to.node && !next.has(from.node)) return straight;
  const line: Pt[] = [];
  for (let i: number | undefined = from.node; i !== undefined; i = next.get(i)) line.push([nodes[i]!.x, nodes[i]!.z]);
  // everyone keeps to the right, so that those who meet can pass
  const out: Pt[] = line.flatMap(([x, z], i): Pt[] => {
    const [a, b] = line[Math.max(0, i - 1)]!,
      [c, d] = line[Math.min(line.length - 1, i + 1)]!,
      l = Math.hypot(c - a, d - b) || 1;
    // every other point will do, but not where they are far apart and one would cut a corner
    if (i % 2 && i < line.length - 1 && l < 1.4) return [];
    // over the grass there may be no more room than for one
    const k = l < 2.4 ? 0.24 : 0;
    return [[x - ((d - b) / l) * k, z + ((c - a) / l) * k]];
  });
  // the way on to the path and off it was found clear to its middle, and may not be so to the side
  if (!clear(a, out[0]!)) out[0] = line[0]!;
  if (!clear(out[out.length - 1]!, b)) out[out.length - 1] = line[line.length - 1]!;
  out.push([to.x, to.z]);
  return out;
}
export const lengthOf = (p: Pt[]) =>
  p.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]) : 0), 0);
