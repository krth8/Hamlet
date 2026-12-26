import { groundAt, pathAt } from '../core/grid';
import { outside } from '../core/terrain';
import { plot } from '../core/fun';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { shade } from '../world/nature';
import { clear, doors, fenced, housesBy, joined, route, spot, wet, type Spot } from '../world/roads';
import { run, touch } from '../state';
import { being, out, type Being, type Task } from './being';
import type { Chore } from './chores';

/**
 * Where the land falls away close to people children go sledging: up along the side of the track with the sledge behind
 * them, and down again as fast as the hill allows.
 */
export interface Slope {
  /** from the top to where it is level again, a short step apart */
  line: Pt[];
  /** the way up beside it */
  climb: Pt[];
  way: Spot;
  drop: number;
}
const r = Math.random,
  STEP = 0.5,
  MOST = touch ? 2 : 3,
  EACH = touch ? 4 : 7,
  /** how far behind it is pulled, and how high one sits on it */
  ROPE = 0.72,
  SEAT = 0.14,
  TRIES = 200;
let slopes: Slope[] = [],
  tries = 0,
  again = 25,
  best: { s: Slope; score: number } | null = null,
  fresh: Being[] = [],
  count = 0;
export const hills = (): readonly Slope[] => slopes;

const blocked = (x: number, z: number) =>
  wet(x, z) ||
  fenced(x, z) ||
  pathAt(x, z) > 60 ||
  shade(x, z) > 0.3 ||
  housesBy(x, z).some((h) => outside(h, x, z) < 0.8) ||
  st.fun.some((f) => outside(plot(f), x, z) < 0.6) ||
  st.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 0.9);
const STEEP = 0.16,
  steepAt = (x: number, z: number) =>
    Math.hypot(groundAt(x - 0.8, z) - groundAt(x + 0.8, z), groundAt(x, z - 0.8) - groundAt(x, z + 0.8)) / 1.6;
/** Down from a place the way a sledge would go. Null where that is not much of a ride. */
function down([x, z]: Pt): Slope | null {
  const e = 0.8,
    line: Pt[] = [],
    fall = (): [number, number] => [
      (groundAt(x - e, z) - groundAt(x + e, z)) / (2 * e),
      (groundAt(x, z - e) - groundAt(x, z + e)) / (2 * e),
    ];
  let [u, v] = fall(),
    level = 0;
  const steep = steepAt(x, z);
  if (steep < STEEP || steep > 0.8 || blocked(x, z)) return null;
  for (let i = 0; i < 56 && level < 3.5; i++) {
    line.push([x, z]);
    const [a, b] = fall(),
      s = Math.hypot(a, b);
    if (s > 0.85) return null;
    level = s < 0.09 ? level + STEP : 0;
    // it does not turn at once
    u = u * 0.86 + a * 0.14;
    v = v * 0.86 + b * 0.14;
    const l = Math.hypot(u, v) || 1;
    x += (u / l) * STEP;
    z += (v / l) * STEP;
    if (blocked(x, z)) break;
    if (groundAt(x, z) > groundAt(...line[line.length - 1]!) + 0.05) break;
  }
  const n = line.length,
    foot = line[n - 1]!,
    drop = groundAt(...line[0]!) - groundAt(...foot);
  if (n * STEP < 7 || drop < 1.3) return null;
  // no wall or water right ahead
  if (groundAt(...line[n - 4]!) - groundAt(...foot) > 0.55) return null;
  for (const side of [1.5, -1.5]) {
    const climb: Pt[] = [];
    for (let i = n - 1; i >= 0; i -= 3) {
      const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(n - 1, i + 1)]!],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      climb.push([line[i]![0] + ((b[1] - a[1]) / l) * side, line[i]![1] - ((b[0] - a[0]) / l) * side]);
    }
    if ([foot, ...climb].some((p, i, all) => i && !clear(all[i - 1]!, p)) || !clear(climb[climb.length - 1]!, line[0]!))
      continue;
    return { line, climb, way: spot(...foot, 26), drop };
  }
  return null;
}
/** One place each frame, until there have been enough of them to choose from */
function look() {
  let d: Spot | undefined,
    at: Pt = [0, 0],
    far = 0;
  // most of the land is level, and that is soon seen
  for (let i = 0; i < 14; i++) {
    d = doors[Math.floor(r() * doors.length)];
    if (!d) return;
    const a = r() * 6.283;
    far = 5 + r() * 42;
    at = [d.x + Math.cos(a) * far, d.z + Math.sin(a) * far];
    if (steepAt(...at) > STEEP) break;
  }
  const s = down(at);
  if (d && s && !slopes.some((o) => o.line.some((p) => s.line.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 9)))) {
    const score = Math.min(6, s.drop) * 2 + s.line.length * 0.12 - far * 0.12;
    if (score > (best?.score ?? -Infinity) && joined(d, s.way) && route(d, s.way)) best = { s, score };
  }
  if (--tries > 0) return;
  if (best) {
    slopes.push(best.s);
    best = null;
    if (slopes.length < MOST) tries = TRIES;
  }
}

interface Rider {
  hill: Slope;
  until: number;
  sledge: Being;
  /** where the sledge is when it is pulled */
  x: number;
  z: number;
  a: number;
  /** how far down it is and how fast, while on it */
  ride: { at: number; v: number; done: boolean } | null;
}
const riders = new Map<string, Rider>();
export const sledging = () => [...riders.values()].filter((o) => o.ride && !o.ride.done).length;
/** Up and down some times, and home again */
export function sleigh(b: Being, from: Spot): Chore | null {
  if (!run.winter || run.light) return null;
  const hill = slopes
    .filter((s) => Math.hypot(s.way.x - from.x, s.way.z - from.z) < 62)
    .filter((s) => [...riders.values()].filter((o) => o.hill === s).length < EACH)
    .sort(() => r() - 0.5)[0];
  if (!hill) return null;
  const { line, climb } = hill,
    top = line[0]!,
    foot = line[line.length - 1]!,
    dyes = ['#b5432f', '#3f6f8a', '#c8923a', '#6d7f45'];
  putAway(b);
  const o: Rider = { hill, until: run.time + 400, sledge: null!, x: b.x, z: b.z, a: b.a, ride: null };
  o.sledge = being({
    ...{ id: 'sl' + ++count, look: 'sledge', s: count, x: b.x, z: b.z, a: b.a, size: 1 },
    tints: [dyes[count % 4]!, '#fff', '#fff'],
    next: () => ({ time: Infinity }),
  });
  Object.assign(o.sledge, { time: Infinity, inside: true, pose: () => lies(o) });
  riders.set(b.id, o);
  fresh.push(o.sledge);
  const clearAhead = () => ![...riders.values()].some((q) => q !== o && q.hill === hill && q.ride && q.ride.at < 5),
    turn = (last: boolean): Task[] => [
      { route: [...climb, top], pace: 1.15, time: 0.5 + r() * 0.8, face: line[4], hold: () => !clearAhead() },
      {
        ...{ from: top, act: 'sled', time: 0.1, face: line[4] },
        pose: () => ({ x: b.x, y: groundAt(b.x, b.z) + SEAT, z: b.z, a: o.a, pitch: tilt(b.x, b.z, o.a) }),
        hold: () => {
          o.ride ??= { at: 0, v: 0.5, done: false };
          return !o.ride.done && riders.get(b.id) === o;
        },
      },
      { from: foot, act: r() < 0.6 ? 'cheer' : 'stand', time: 0.7 + r(), face: top },
      // out of the way of the next one
      ...(last ? [] : [{ route: [climb[0]!], pace: 1.3, time: r() * 1.5, face: top } satisfies Task]),
    ];
  const n = 3 + Math.floor(r() * 3);
  return {
    to: hill.way,
    foot: true,
    tasks: Array.from({ length: n }, (_, i) => turn(i === n - 1)).flat(),
  };
}
/** They do not go after all */
export function putAway(b: Being) {
  const o = riders.get(b.id);
  if (o) o.sledge.leaving = true;
  riders.delete(b.id);
}
/** How much the ground falls ahead */
const tilt = (x: number, z: number, a: number) => {
  const [u, v] = [Math.sin(a) * 0.35, Math.cos(a) * 0.35];
  return Math.atan2(groundAt(x - u, z - v) - groundAt(x + u, z + v), 0.7);
};
const lies = (o: Rider) => ({ x: o.x, y: groundAt(o.x, o.z), z: o.z, a: o.a, pitch: tilt(o.x, o.z, o.a) });

/** Snow that is thrown up behind them */
let spray: { b: Being; age: number }[] = [];
function puff(o: Rider) {
  const e = r() < 0.5 ? 1 : -1,
    x = o.x - Math.sin(o.a) * 0.4 + Math.cos(o.a) * 0.2 * e,
    z = o.z - Math.cos(o.a) * 0.4 - Math.sin(o.a) * 0.2 * e,
    y = groundAt(x, z),
    b = being({
      ...{ id: 'sp' + ++count, look: 'soot', s: count, x, z, a: r() * 6, size: 0.12 },
      tints: ['#e3ecf7', '#fff', '#fff'],
      next: () => ({ time: Infinity }),
    }),
    p = { b, age: 0 };
  Object.assign(b, { time: Infinity, here: 1 });
  b.pose = () => ({ x, y: y + 0.08 + p.age * 0.5 * (1 - p.age), z, a: b.a });
  spray.push(p);
  fresh.push(b);
}
export function keepSledges(same: boolean): Being[] {
  fresh = [];
  if (!same) {
    slopes = slopes.filter(
      (s) => !s.line.some((p) => blocked(...p)) && !s.climb.some((p) => wet(...p) || fenced(...p)),
    );
    for (const s of slopes) s.way = spot(...s.line[s.line.length - 1]!, 26);
    best = null;
  }
  if (!same && slopes.length < MOST) tries = TRIES;
  return [...[...riders.values()].map((o) => o.sledge), ...spray.map((p) => p.b)];
}
export function forgetSledges() {
  slopes = [];
  riders.clear();
  spray = [];
  fresh = [];
  best = null;
  tries = TRIES;
}
export function stepSledges(all: Being[], dt: number) {
  if (run.winter && tries > 0) look();
  // there may be a hill that nobody has noticed yet
  else if (run.winter && !slopes.length && (again -= dt) <= 0) {
    again = 25;
    tries = TRIES;
  }
  if (riders.size) {
    const who = new Map(all.filter((b) => riders.has(b.id)).map((b) => [b.id, b]));
    for (const [id, o] of riders) {
      const b = who.get(id),
        { sledge } = o;
      if (!b || b.leaving || !slopes.includes(o.hill) || run.time > o.until || !run.winter) {
        sledge.leaving = true;
        riders.delete(id);
        continue;
      }
      const seen = out(b);
      if (sledge.inside && seen) {
        // right behind them as they come out of the door
        Object.assign(o, { x: b.x - Math.sin(b.a) * 0.3, z: b.z - Math.cos(b.a) * 0.3, a: b.a });
      }
      sledge.inside = !seen;
      if (b.act === 'sled' && b.pose && o.ride) {
        const { line } = o.hill,
          q = o.ride,
          long = (line.length - 1) * STEP,
          i = Math.min(line.length - 2, Math.floor(q.at / STEP)),
          [p, n] = [line[i]!, line[i + 1]!],
          k = Math.min(1, q.at / STEP - i),
          falls = (groundAt(...p) - groundAt(...n)) / STEP,
          left = long - q.at;
        q.v = Math.max(0.7, q.v + (falls * 6.5 - 0.35 - 0.05 * q.v * q.v) * dt);
        // heels in the snow at the end of it
        q.v = Math.min(q.v, 0.6 + Math.sqrt(2 * 2.6 * Math.max(0, left)));
        q.at = Math.min(long, q.at + q.v * dt);
        if (q.at >= long - 0.03 && !q.done) {
          q.done = true;
          if (r() < 0.5) b.say = { what: 'heart', time: 1.4 };
        }
        b.x = o.x = p[0] + (n[0] - p[0]) * k;
        b.z = o.z = p[1] + (n[1] - p[1]) * k;
        const ahead = line[Math.min(line.length - 1, i + 3)]!,
          to = Math.atan2(ahead[0] - o.x, ahead[1] - o.z);
        if (i < line.length - 4) o.a += Math.atan2(Math.sin(to - o.a), Math.cos(to - o.a)) * Math.min(1, dt * 8);
        b.a = o.a;
        if (q.v > 2 && r() < dt * q.v * 2.2 && spray.length < 40) puff(o);
      } else {
        if (b.act !== 'sled') o.ride = null;
        const [dx, dz] = [b.x - o.x, b.z - o.z],
          d = Math.hypot(dx, dz);
        if (d > ROPE) {
          o.x += (dx / d) * (d - ROPE);
          o.z += (dz / d) * (d - ROPE);
          const to = Math.atan2(dx, dz);
          o.a += Math.atan2(Math.sin(to - o.a), Math.cos(to - o.a)) * Math.min(1, dt * 7);
        }
      }
      Object.assign(sledge, { x: o.x, z: o.z, a: o.a });
      // the rope is short in the hands of whoever sits there, see render/creatures
      sledge.step += ((b.act === 'sled' ? 1 : 0) - sledge.step) * Math.min(1, dt * 6);
      // and home again, where it is put away
      if (b.inside && !b.route.length && run.time > o.until - 340) {
        sledge.leaving = true;
        riders.delete(id);
      }
    }
  }
  for (const p of spray) {
    p.age += dt * 1.5;
    p.b.size = 0.12 + p.age * 0.3;
    if (p.age > 0.8) p.b.leaving = true;
  }
  spray = spray.filter((p) => !p.b.leaving);
  all.push(...fresh);
  fresh = [];
}
