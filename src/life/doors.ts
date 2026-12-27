import type { Pt } from '../core/types';
import { bezier } from '../core/math';
import { batches } from '../generators/parts';
import { layLeaves, ups } from '../generators/leaf';
import { drawbridges, type Drawbridge } from '../world/moat';
import { doors, type Spot } from '../world/roads';
import type { Door as High } from '../world/upper';
import { calm, run } from '../state';
import type { Being, Look } from './being';

/**
 * Doors open for whoever goes in or out, and close behind them. The grilles of the castle gates are up all day. After
 * dark they are let down, and drawn up for those who come. With drawbridges it is the other way around: they are down all
 * day, are drawn up for the night, and let down for whoever is on the way.
 */
type Four = [x: number, y: number, z: number, far: number];
/** What moves just now, for the shader of doors and grilles in render/parts */
export let ajar: Four[] = [];
/** How far up all grilles are */
export const gates = { up: 1 };
/** Where they hang, noted down when the village is built */
const MOST = 10,
  /** a little past its place, and back */
  OPEN = bezier(0.3, 1.32, 0.55, 1),
  SHUT = bezier(0.55, 0, 0.3, 1),
  /** seconds */
  OPENS = 0.55,
  SHUTS = 0.85,
  WIDE = 1.75;

interface Moving {
  /** where it was last, where it is going, and for how long it has been on its way */
  from: number;
  to: number;
  t: number;
  now: number;
  /** seconds since somebody needed it */
  idle: number;
}
interface Door extends Moving {
  hinges: { x: number; y: number; z: number; side: 1 | -1 }[];
}
interface Gate extends Moving {
  at: [number, number, number];
}
const open = new Map<Spot | High, Door>(),
  raised = new Map<string, Gate>();
let known: readonly Spot[] = [],
  by = new Map<number, Spot[]>(),
  /** doors high up in a castle, which only those who are up there go through */
  highs: readonly High[] = [];
export const hangHigh = (all: readonly High[]) => void (highs = all);
const bridges = new Map<string, Moving & { d: Drawbridge }>();
let over: readonly Drawbridge[] = [];
const cell = (x: number, z: number) => Math.floor(x / 3) * 8192 + Math.floor(z / 3);

const BEASTS = new Set<Look>(['dog', 'cat', 'hen', 'duck', 'sheep', 'goat', 'pig', 'bird', 'moth', 'rabbit']);
/** Which door somebody is on the way through */
function through(b: Being): Spot | High | undefined {
  if (!b.route.length || b.leaving || BEASTS.has(b.look)) return;
  if (b.level) {
    const y = b.level(b.x, b.z),
      far = (d: High) => Math.hypot(b.x - (d.into[0] + d.by[0]) / 2, b.z - (d.into[1] + d.by[1]) / 2);
    return highs.find((d) => Math.abs(d.y - y) < 0.5 && far(d) < 0.95);
  }
  const i = Math.floor(b.x / 3),
    j = Math.floor(b.z / 3),
    end = b.inside ? b.route[b.route.length - 1]! : null;
  for (let p = -1; p < 2; p++)
    for (let q = -1; q < 2; q++)
      for (const d of by.get((i + p) * 8192 + j + q) ?? []) {
        const far = Math.hypot(b.x - d.into![0], b.z - d.into![1]);
        if (end ? far < 1.9 && Math.hypot(end[0] - d.into![0], end[1] - d.into![1]) < 0.6 : far < 0.7) return d;
      }
}
/** Finds the leaves of a door among all that was built. From afar there are none, and nothing to move. */
function hang([x, z]: Pt, y?: number): Door['hinges'] {
  const { matrix: m, count } = batches.door,
    found: number[] = [];
  for (let i = 0; i < count * 16; i += 16)
    if (
      Math.hypot(m[i + 12]! - x, m[i + 14]! - z) < 0.85 &&
      m[i + 5]! > 1.4 &&
      Math.hypot(m[i]!, m[i + 2]!) > 0.3 &&
      (y === undefined || Math.abs(m[i + 13]! - y - 0.72) < 0.4)
    )
      found.push(i);
  const low = Math.min(...found.map((i) => m[i + 13]!)),
    leaves = found.filter((i) => m[i + 13]! < low + 0.4);
  return leaves.map((i) => {
    const other = leaves.find((j) => j !== i),
      right =
        other !== undefined && (m[other + 12]! - m[i + 12]!) * m[i]! + (m[other + 14]! - m[i + 14]!) * m[i + 2]! < 0,
      side = right ? 1 : -1;
    return { x: m[i + 12]! + (side * m[i]!) / 2, y: m[i + 13]!, z: m[i + 14]! + (side * m[i + 2]!) / 2, side };
  });
}
function go(o: Moving, to: number) {
  if (o.to !== to) Object.assign(o, { from: o.now, to, t: 0 });
}
function move(o: Moving, dt: number, opens: number, shuts: number) {
  o.t += dt / (o.to ? opens : shuts);
  o.now = calm || o.t >= 1 ? o.to : o.from + (o.to - o.from) * (o.to ? OPEN : SHUT)(o.t);
}
const fresh = (): Moving => ({ from: 0, to: 0, t: 1, now: 0, idle: 0 });

const all: Moving = { ...fresh(), from: 1, to: 1, now: 1 };
export function stepDoors(beings: readonly Being[], dt: number) {
  if (doors !== known) {
    known = doors;
    by = new Map();
    for (const d of doors) {
      if (!d.into) continue;
      const k = cell(...d.into);
      if (by.has(k)) by.get(k)!.push(d);
      else by.set(k, [d]);
    }
    // whatever stands open belongs to a door of before
    const was = [...open];
    open.clear();
    for (const [d, o] of was) {
      const now = doors.find(
        (n) => n.into && d.into && Math.hypot(n.into[0] - d.into[0], n.into[1] - d.into[1]) < 0.05,
      );
      if (now) open.set(now, o);
    }
  }
  const night = run.light === 2,
    grilles = batches.grille;
  go(all, night ? 0 : 1);
  // heavy, and let down slowly
  move(all, dt, 2.6, 3.4);
  gates.up = Math.min(1, all.now);
  for (const o of [...open.values(), ...raised.values()]) o.idle += dt;
  stepBridges(beings, night, dt);
  for (const b of beings) {
    const d = through(b);
    if (d) {
      let o = open.get(d);
      if (!o && open.size < MOST - 2) {
        // the wall itself is halfway between
        const hinges = 'y' in d ? hang([(d.into[0] + d.by[0]) / 2, (d.into[1] + d.by[1]) / 2], d.y) : hang(d.into!);
        if (hinges.length) open.set(d, (o = { ...fresh(), hinges }));
      }
      if (o) o.idle = 0;
    }
    if (!night || !b.route.length || b.inside || b.up || b.level || BEASTS.has(b.look)) continue;
    for (let i = 0; i < grilles.count * 16; i += 16) {
      const at: Gate['at'] = [grilles.matrix[i + 12]!, grilles.matrix[i + 13]!, grilles.matrix[i + 14]!];
      if (Math.hypot(at[0] - b.x, at[2] - b.z) > 3.4) continue;
      const k = at.map((v) => v.toFixed(1)).join();
      let o = raised.get(k);
      if (!o && raised.size < 3) raised.set(k, (o = { ...fresh(), at }));
      if (o) o.idle = 0;
    }
  }
  ajar = [];
  for (const [d, o] of open) {
    go(o, o.idle < 0.3 ? 1 : 0);
    move(o, dt, OPENS, SHUTS);
    if (!o.to && o.t >= 1) {
      open.delete(d);
      continue;
    }
    for (const h of o.hinges) ajar.push([h.x, h.y, h.z, h.side * o.now * WIDE || 1e-6]);
  }
  for (const [k, o] of raised) {
    go(o, o.idle < 1.2 ? 1 : 0);
    move(o, dt, 1.5, 3);
    if (!o.to && o.t >= 1) raised.delete(k);
    else ajar.push([...o.at, 10 + Math.min(1, o.now)]);
  }
  ajar.length = Math.min(MOST, ajar.length);
}
/** Whether somebody is on a drawbridge, or on the way to it */
function wants(d: Drawbridge, b: Being) {
  if (!b.route.length || b.inside || b.up || b.level || b.leaving || BEASTS.has(b.look)) return false;
  const [x, z] = [d.x + (Math.sin(d.a) * d.long) / 2, d.z + (Math.cos(d.a) * d.long) / 2],
    far = Math.hypot(b.x - x, b.z - z);
  if (far < d.long / 2 + 0.6) return true;
  // in good time, so that nobody has to wait for it
  return far < 13 && b.route.slice(0, 16).some((p) => Math.hypot(p[0] - x, p[1] - z) < d.long / 2 + 0.3);
}
function stepBridges(beings: readonly Being[], night: boolean, dt: number) {
  if (over !== drawbridges) {
    over = drawbridges;
    const ids = new Set(over.map((d) => d.id));
    for (const id of [...bridges.keys()]) if (!ids.has(id)) (bridges.delete(id), ups.delete(id));
    for (const d of over) {
      const o = bridges.get(d.id);
      if (o) o.d = d;
      else bridges.set(d.id, { ...fresh(), from: +night, to: +night, now: +night, d });
    }
  }
  let any = false;
  for (const [id, o] of bridges) {
    o.idle += dt;
    if (night && beings.some((b) => wants(o.d, b))) o.idle = 0;
    const was = o.now;
    go(o, night && o.idle > 2.5 ? 1 : 0);
    // the chains hold it back, and it never swings past its place
    o.t += dt / (o.to ? 4.5 : 3);
    const k = Math.min(1, o.t);
    o.now = calm || k >= 1 ? o.to : o.from + (o.to - o.from) * k * k * (3 - 2 * k);
    if (o.now === was && ups.has(id)) continue;
    ups.set(id, o.now);
    any = true;
  }
  if (any) layLeaves();
}
export function forgetDoors() {
  bridges.clear();
  ups.clear();
  over = [];

  open.clear();
  raised.clear();
  ajar = [];
}
