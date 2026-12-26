import { groundAt } from '../core/grid';
import { outside } from '../core/terrain';
import { pick } from '../core/math';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { climbs, type Climb } from '../generators/fittings';
import { housesBy, route, spot, wet, type Spot } from '../world/roads';
import { run } from '../state';
import { being, give, type Being, type Task } from './being';
import { SKIN } from './dress';
import { origin } from './visitors';

/** A chimney sweep who goes from village to village. The ladder comes along, and there is soot in the air. */
interface Job {
  s: number;
  climb: Climb;
  /** every point from the ground to the chimney, and how far along each is */
  path: [number, number, number][];
  far: number[];
  who: Being;
  ladder: Being;
  foot: Spot;
  home: Spot;
  at: number;
  to: number;
  todo: Task[];
  phase: 'comes' | 'works' | 'leaves';
}
const r = Math.random,
  SPEED = 0.62;
let job: Job | null = null,
  soot: { b: Being; age: number; x: number; y: number; z: number }[] = [],
  fresh: Being[] = [],
  due = 80,
  count = 0;
export const sweeping = () => job;

const free = ([x, z]: Pt) =>
  !wet(x, z) &&
  !housesBy(x, z).some((h) => outside(h, x, z) < 0.12) &&
  !st.fun.some((f) => Math.hypot(f.x - x, f.z - z) < 2);
const never = (): Task => ({ time: Infinity });
/** Someone comes to do the chimney of this house. False when it cannot be climbed, or nobody can get there. */
export function sendSweep(s: number): boolean {
  const c = climbs.get(s);
  if (!c || job) return false;
  const [ex, ey, ez] = c.path[0]!,
    // out from the wall, where the ladder stands
    foot: Pt = [ex + c.nx * 0.3, ez + c.nz * 0.3],
    before: Pt = [ex + c.nx * 0.8, ez + c.nz * 0.8];
  if (!free(foot) || !free(before)) return false;
  const y0 = groundAt(...foot);
  if (ey - y0 > 9 || ey - y0 < 1) return false;
  const to = spot(...before),
    home = origin(to),
    way = home && route(home, to);
  if (!home || !way) return false;
  const path: Job['path'] = [[foot[0], y0, foot[1]], [foot[0], ey - 0.1, foot[1]], ...c.path],
    far = [0];
  for (let i = 1; i < path.length; i++)
    far.push(far[i - 1]! + Math.hypot(...path[i]!.map((v, k) => v - path[i - 1]![k]!)));
  const id = 'vs' + ++count,
    who = being({
      id,
      look: 'sweep',
      s: count * 7,
      x: home.x,
      z: home.z,
      a: 0,
      size: 1,
      tints: ['#3d3a3a', '#2c2a2b', pick(SKIN, r)],
      next: () => (job?.who === who ? next(job) : ((who.leaving = true), { time: 9 })),
    }),
    ladder = being({
      id: id + 'l',
      look: 'ladder',
      s: count,
      x: foot[0],
      z: foot[1],
      a: 0,
      size: 1,
      tints: ['#fff', '#fff', '#fff'],
      next: never,
    }),
    a = Math.atan2(c.nx, c.nz),
    // the rungs are a little in front of its middle
    [lx, lz] = [foot[0] - c.nx * 0.24, foot[1] - c.nz * 0.24];
  Object.assign(ladder, {
    pose: () => ({ x: lx, y: y0, z: lz, a }),
    up: 0,
    step: ey - y0,
    time: Infinity,
    inside: true,
  });
  job = { s, climb: c, path, far, who, ladder, foot: to, home, at: 0, to: 0, todo: [], phase: 'comes' };
  give(who, { route: way, pace: 1.1, kit: 'brush', time: 0.5, face: foot });
  fresh.push(who, ladder);
  return true;
}
/** Where along it they are now */
function place(j: Job) {
  let i = 1;
  while (i < j.far.length - 1 && j.far[i]! < j.at) i++;
  const [a, b] = [j.path[i - 1]!, j.path[i]!],
    k = Math.max(0, Math.min(1, (j.at - j.far[i - 1]!) / (j.far[i]! - j.far[i - 1]! || 1)));
  return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k };
}
function next(j: Job): Task {
  const t = j.todo.shift();
  if (t) return t;
  const { who, climb: c } = j,
    top = j.far[j.far.length - 1]!;
  if (j.phase === 'comes') {
    j.phase = 'works';
    j.ladder.inside = false;
    const pose = () => ({ ...place(j), a: Math.atan2(-c.nx, -c.nz) }),
      go = (to: number): Task => ({
        act: 'draw',
        pose,
        time: 0.1,
        hold: () => {
          j.to = to;
          return Math.abs(j.at - to) > 0.02;
        },
      }),
      foot: Pt = [j.path[0]![0], j.path[0]![2]];
    j.todo = [
      { route: [foot], pace: 0.7, time: 0.1 },
      go(top),
      { act: 'plunge', kit: 'brush', pose, time: 14 + r() * 8 },
      { act: 'wave', pose, time: 2.5 },
      go(0),
    ];
    return { act: 'stand', kit: 'brush', time: 1.6, face: foot };
  }
  // down again, and on to the next village
  j.phase = 'leaves';
  j.ladder.leaving = true;
  // the paths may be others than when they came
  const back = route(spot(who.x, who.z), spot(j.home.x, j.home.z));
  job = null;
  return { route: back ?? [], pace: 1.1, kit: 'brush', time: 0.1 };
}
/** They stop when the house is not what it was */
export function keepSweep(all: Map<string, Being>): Being[] {
  fresh = [];
  if (job) {
    const c = climbs.get(job.s);
    if (!c || JSON.stringify(c) !== JSON.stringify(job.climb)) {
      job.ladder.leaving = job.who.leaving = true;
      job = null;
    }
  }
  const left = [...all.values()].filter(
    (b) => b.id.startsWith('vs') && !b.leaving && b !== job?.who && b !== job?.ladder,
  );
  return [...(job ? [job.who, job.ladder] : []), ...left.filter((b) => b.look === 'sweep'), ...soot.map((p) => p.b)];
}
export function forgetSweep() {
  job = null;
  soot = [];
  fresh = [];
  due = 80;
}
let puff = 0;
export function stepSweep(all: Being[], dt: number) {
  if (job) {
    const j = job,
      d = j.to - j.at,
      most = dt * SPEED * (run.rain ? 1.6 : 1);
    if (j.who.pose) {
      j.at += Math.max(-most, Math.min(most, d));
      const p = place(j);
      Object.assign(j.who, { x: p.x, z: p.z });
      if (j.who.act === 'plunge' && (puff -= dt) <= 0) {
        puff = 0.45 + r() * 0.4;
        const [x, y, z] = j.climb.top,
          b = being({
            ...{ id: 'so' + ++count, look: 'soot', s: count, x, z, a: r() * 6, size: 0.3 },
            tints: ['#6a6560', '#fff', '#fff'],
            next: never,
          }),
          q = { b, age: 0, x, y, z };
        b.time = Infinity;
        b.here = 1;
        b.pose = () => ({ x: q.x + q.age * 0.28, y: q.y + 0.2 + q.age * 0.55, z: q.z + q.age * 0.1, a: b.a });
        soot.push(q);
        fresh.push(b);
      }
    }
  } else if ((due -= dt) <= 0) {
    due = 20;
    if (!run.rain && run.light === 0 && climbs.size) {
      const l = st.houses.filter((h) => climbs.has(h.s));
      for (let i = 0; i < 2 && l.length; i++)
        if (sendSweep(l.splice(Math.floor(r() * l.length), 1)[0]!.s)) {
          due = 150 + r() * 160;
          break;
        }
    }
  }
  for (const p of soot) {
    p.age += dt;
    p.b.size = 0.2 + p.age * 0.35;
    if (p.age > 1.7) p.b.leaving = true;
  }
  soot = soot.filter((p) => !p.b.leaving);
  all.push(...fresh);
  fresh = [];
}
