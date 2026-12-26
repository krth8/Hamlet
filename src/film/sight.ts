import { rocksOf } from '../core/rocks';
import { groundAt, tilesNear } from '../core/grid';
import { mix } from '../core/math';
import { outside } from '../core/terrain';
import type { Fun, House } from '../core/types';
import { from, hutOf, isBuilt } from '../core/fun';
import { tradeOf } from '../core/trades';
import { built } from '../core/castle';
import { st } from '../core/village';
import { plans, world } from '../generators/build';
import { stands } from '../generators/trees';
import { FH, TREE } from '../generators/style';
import { standing } from '../world/nature';
import { aimAt, eyeOf, type Rig } from './rig';

/** All that is high enough to be in the way, around a place */
export interface Scene {
  x: number;
  z: number;
  houses: { h: House; low: number; top: number }[];
  /** trees and boulders: round, and free under `low` */
  round: { x: number; z: number; r: number; low: number; top: number }[];
  walls: { ax: number; az: number; bx: number; bz: number; r: number; top: number }[];
}
export function survey(x: number, z: number, reach: number): Scene {
  const by = (p: { x: number; z: number }, more = 0) => Math.hypot(p.x - x, p.z - z) < reach + more,
    round: Scene['round'] = [];
  const tree = (t: { x: number; z: number }, y: number, size: number) =>
    round.push({ x: t.x, z: t.z, r: size * 1.15, low: y + size * 0.8, top: y + size * 3.8 });
  tilesNear(x, z, reach, (t) => {
    for (const [, w] of standing(t)) if (by(w)) tree(w, w.y, w.size);
    for (const k of rocksOf(t))
      // some were taken away when the land was shaped
      if (k.size > 1 && by(k) && Math.abs(groundAt(k.x, k.z) - k.y) < 1)
        round.push({ x: k.x, z: k.z, r: k.size, low: -9, top: k.y + k.size });
  });
  for (const t of st.trees) {
    const [u, v, size] = t;
    // some are hidden by what was built there
    if (by({ x: u, z: v }) && stands(t)) tree({ x: u, z: v }, groundAt(u, v), size * TREE);
  }
  return {
    x,
    z,
    round,
    houses: built()
      .filter((h) => by(h, 8))
      .map((h) => ({
        h,
        // one can go under what hangs out
        low: st.aloft.includes(h) ? h.y - 0.6 : -99,
        top: h.y + h.n * FH + (plans.get(h.s)?.rise ?? 1.5) + 0.3,
      })),
    walls: world.place.forts
      .flatMap((f) => [
        ...f.sides.map((s) => ({
          ...{ ax: s.a[0], az: s.a[1], bx: s.b[0], bz: s.b[1], r: 0.8 },
          top: Math.max(s.ya, s.yb) + (f.wall.roof ? 3 : 1.2),
        })),
        ...f.corners.map((c) => ({
          ax: c.x,
          az: c.z,
          bx: c.x,
          bz: c.z,
          r: 1.7,
          top: c.top + (f.wall.roof ? 4.2 : 2.4) + (f.wall.top ? 3 : 0),
        })),
      ])
      .concat(st.fun.filter((f) => by(f, 6)).flatMap(backOf)),
  };
}
/** The curtain at the back of a stage, and the huts where people work */
function backOf(f: Fun): Scene['walls'] {
  const wall = (u: number, v: number, half: number, r: number, high: number) => {
    const [[ax, az], [bx, bz]] = [from(f, u - half, v), from(f, u + half, v)];
    return [{ ax, az, bx, bz, r, top: groundAt(f.x, f.z) + high }];
  };
  if (isBuilt(f)) {
    const { u, v, w, d } = hutOf(f);
    return wall(u, v, Math.max(0, (w - d) / 2), Math.min(w, d) / 2, tradeOf(f)?.tall[0] ?? 2.6);
  }
  return [];
}
/** Is there something at a point, or closer to it than `room`? */
function solid(s: Scene, x: number, y: number, z: number, room: number, but?: House) {
  if (y < Math.max(0, groundAt(x, z)) + room * 0.6) return true;
  if (
    s.houses.some(
      ({ h, low, top }) => h !== but && y < top + room * 0.5 && y > low - room * 0.5 && outside(h, x, z) < room,
    )
  )
    return true;
  if (s.round.some((o) => y > o.low - room && y < o.top + room && Math.hypot(o.x - x, o.z - z) < o.r + room))
    return true;
  return s.walls.some((w) => {
    if (y > w.top + room) return false;
    const [u, v] = [w.bx - w.ax, w.bz - w.az],
      t = Math.max(0, Math.min(1, ((x - w.ax) * u + (z - w.az) * v) / (u * u + v * v || 1)));
    return Math.hypot(w.ax + u * t - x, w.az + v * t - z) < w.r + room;
  });
}
/** Room for the camera itself */
export function roomAt(s: Scene, r: Rig, but?: House) {
  const [x, y, z] = eyeOf(r);
  // the house that is looked at is not in the way of the view, but one cannot stand in it
  return !solid(s, x, y, z, 0.9) && !(but && outside(but, x, z) < 1);
}
/** Whether what is looked at can be seen */
export function seen(s: Scene, r: Rig, but?: House) {
  const at = aimAt(r),
    [x, y, z] = eyeOf(r, at),
    n = Math.ceil(r.d / 0.7);
  for (let i = 0; i < n * 0.88; i++) {
    const t = i / n;
    if (solid(s, mix(x, r.x, t), mix(y, at, t), mix(z, r.z, t), 0.05, but)) return false;
  }
  return true;
}
