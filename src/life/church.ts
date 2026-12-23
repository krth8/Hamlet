import { groundAt } from '../core/grid';
import { outside } from '../core/terrain';
import type { House, Pt } from '../core/types';
import { CHAPEL } from '../core/uses';
import { st } from '../core/village';
import { plans } from '../generators/build';
import { bells } from '../generators/fittings';
import { section } from '../generators/section';
import { clear, doors, joined, route, spot, type Spot } from '../world/roads';
import type { Thing } from '../world/rules';
import { run } from '../state';
import { marry, turn, type Feast } from './wedding';
import { being, give, type Being, type Task } from './being';
import type { Chore } from './chores';

/**
 * A chapel with a priest. Now and then the bell calls people in, and they come out again together. In between the
 * priest sees to the graves, and others come to them with flowers.
 */
interface Parish {
  h: House;
  door: Spot;
  priest: Being;
  bell: Being | null;
  graves: Thing[];
  phase: 'rest' | 'call' | 'mass' | 'leave';
  /** seconds left of it, and gone since it began */
  left: number;
  since: number;
  /** how far the bell swings, 0 to 1 */
  swing: number;
  /** two who marry this time */
  feast?: Feast | null;
}
const r = Math.random,
  SPEED = 3.4,
  /** how many of the services are weddings */
  WED = 0.4,
  LONG = { call: 42, leave: 16 };
let parishes: Parish[] = [],
  posies: { b: Being; left: number }[] = [],
  fresh: Being[] = [],
  clock = 0,
  count = 0;
/** The last stroke of a bell, for whoever listens */
export const toll = { x: 0, z: 0, n: 0 };

const front = (g: Thing, far = 0.95): Pt => [g.x + Math.sin(g.a) * far, g.z + Math.cos(g.a) * far],
  stone = (g: Thing): Pt => [g.x, g.z],
  day = () => run.light === 0;
/** Beside the door, where one greets those who come */
function porch({ door: d }: Parish): Pt {
  const [x, z] = d.into!,
    l = Math.hypot(d.x - x, d.z - z) || 1,
    [u, v] = [(d.x - x) / l, (d.z - z) / l];
  for (const e of [0.85, -0.85]) {
    const q: Pt = [d.x + u * 0.35 + v * e, d.z + v * 0.35 - u * e];
    if (clear([d.x, d.z], q)) return q;
  }
  return [d.x, d.z];
}
/** From wherever the priest is, by way of the door when that is inside */
function way(o: Parish, to: Pt | null): Pt[] {
  const b = o.priest,
    { door } = o,
    indoors = outside(o.h, b.x, b.z) < 0.05,
    from = indoors ? door : spot(b.x, b.z, 26),
    first: Pt[] = indoors ? [[door.x, door.z]] : [];
  if (!to) return indoors ? [] : [...(route(from, door) ?? []), door.into!];
  return [...first, ...(route(from, spot(...to, 30)) ?? []), to];
}
function next(b: Being): Task {
  const o = parishes.find((p) => p.priest === b);
  if (!o) return { time: 5 };
  const street: Pt = [o.door.x * 2 - o.door.into![0], o.door.z * 2 - o.door.into![1]];
  if (o.phase === 'mass' || run.rain || run.light === 2)
    return { route: way(o, null), inside: true, time: 4 + r() * 4, pace: run.rain ? 1.8 : 0.9 };
  if (o.phase !== 'rest') {
    const at = porch(o),
      there = Math.hypot(b.x - at[0], b.z - at[1]) < 0.4;
    return {
      route: there ? [] : way(o, at),
      pace: 1,
      act: there && r() < 0.5 ? 'wave' : r() < 0.5 ? 'talk' : 'stand',
      face: street,
      time: 2 + r() * 2.5,
    };
  }
  const wish = r();
  if (wish < 0.55 && o.graves.length) {
    const g = o.graves[Math.floor(r() * o.graves.length)]!,
      [act, kit, time] = (
        [
          ['pray', undefined, 9],
          ['read', 'book', 12],
          ['water', 'can', 6],
          ['sweep', 'broom', 9],
        ] as const
      )[Math.floor(r() * 4)]!;
    return { route: way(o, front(g)), pace: 0.8, act, kit, time: time + r() * 5, face: stone(g) };
  }
  if (wish < 0.8)
    return { route: way(o, porch(o)), pace: 0.8, act: 'read', kit: 'book', time: 12 + r() * 12, face: street };
  return { route: way(o, null), inside: true, pace: 0.8, time: 10 + r() * 16 };
}
function begin(o: Parish, phase: Parish['phase'], left: number) {
  Object.assign(o, { phase, left, since: 0 });
  if (phase === 'call') o.feast = r() < WED ? marry(o.h.s, o.door) : null;
  else if (o.feast && phase !== 'rest') turn(o.feast, phase === 'mass' ? 'mass' : 'out');
  // a prayer can wait, but not the whole village
  if (!o.priest.halt) give(o.priest, next(o.priest));
}

export function keepChurch(things: Thing[], old: Map<string, Being>): Being[] {
  const graves = things.filter((t) => t.what === 'grave');
  parishes = st.houses.flatMap((h): Parish[] => {
    const door = doors.find((d) => d.h === h);
    if (plans.get(h.s)?.use !== CHAPEL || !door?.into) return [];
    const was = parishes.find((o) => o.h.s === h.s),
      hangs = bells.get(h.s),
      id = 'c' + h.s,
      priest =
        old.get(id) ??
        being({
          id,
          look: 'priest',
          s: h.s + 3,
          x: door.into[0],
          z: door.into[1],
          a: 0,
          size: 1.02,
          tints: ['#3f3d49', '#b9b0a0', ['#f3cdb0', '#d29c74', '#e8b894', '#a9744f'][h.s % 4]!],
          next,
        }),
      o: Parish = {
        ...(was ?? { phase: 'rest', left: 25 + r() * 50, since: 0, swing: 0 }),
        h,
        door,
        priest,
        bell: null,
        graves: graves.filter((g) => Math.hypot(g.x - h.x, g.z - h.z) < 30),
      };
    if (!old.has(id)) give(priest, { inside: true, time: 2 + r() * 4 });
    // built in the way of whoever was out there
    else if (st.houses.some((q) => q !== h && outside(q, priest.x, priest.z) < -0.2))
      give(priest, { from: door.into, inside: true, time: 3 });
    if (hangs) {
      const bell =
        old.get(id + '_bell') ??
        being({
          id: id + '_bell',
          look: 'bell',
          s: h.s,
          x: hangs.x,
          z: hangs.z,
          a: 0,
          size: hangs.w,
          tints: ['#e0b257', '#6d5440', '#fff'],
          next: () => ({ time: Infinity }),
        });
      Object.assign(bell, {
        x: hangs.x,
        z: hangs.z,
        size: hangs.w,
        time: Infinity,
        // `up` lets the camera know that it is not on the ground
        up: hangs.y - groundAt(hangs.x, hangs.z),
        pose: () => ({
          x: hangs.x,
          y: groundAt(hangs.x, hangs.z),
          z: hangs.z,
          a: hangs.a,
          pitch: (parishes.find((p) => p.h.s === h.s)?.swing ?? 0) * 0.62 * Math.sin(clock * SPEED),
        }),
      });
      o.bell = bell;
    }
    return [o];
  });
  posies = posies.filter((p) => graves.some((g) => Math.hypot(g.x - p.b.x, g.z - p.b.z) < 1));
  return [...parishes.flatMap((o) => (o.bell ? [o.priest, o.bell] : [o.priest])), ...posies.map((p) => p.b)];
}
export function forgetChurch() {
  parishes = [];
  posies = [];
  fresh = [];
}
export function stepChurch(all: Being[], dt: number) {
  clock += dt;
  for (const o of parishes) {
    o.since += dt;
    if ((o.left -= dt) <= 0) {
      if (o.phase === 'rest') {
        if (day() && !run.rain) begin(o, 'call', LONG.call);
        else o.left = 15 + r() * 25;
      } else if (o.phase === 'call') begin(o, 'mass', 26 + r() * 10);
      else if (o.phase === 'mass') begin(o, 'leave', LONG.leave);
      else begin(o, 'rest', 170 + r() * 130);
    }
    const rings = (o.phase === 'call' && o.left > 5) || (o.phase === 'leave' && !!o.feast);
    o.swing = Math.max(0, Math.min(1, o.swing + (rings ? dt / 2.5 : -dt / 5)));
    if (o.bell) o.bell.inside = section.h === o.h;
    // the clapper strikes at the end of each swing
    const at = (clock * SPEED) / Math.PI - 0.5;
    if (o.swing > 0.35 && Math.floor(at) !== Math.floor(at - (dt * SPEED) / Math.PI))
      Object.assign(toll, { x: o.h.x, z: o.h.z, n: toll.n + 1 });
  }
  for (const p of posies) if ((p.left -= dt) <= 0) p.b.leaving = true;
  posies = posies.filter((p) => !p.b.leaving);
  all.push(...fresh);
  fresh = [];
}
/** For whoever comes to look: the next service is about to begin */
export function hasten(s: number) {
  const o = parishes.find((p) => p.h.s === s);
  if (o?.phase === 'rest') o.left = 0;
}
export const chapels = (): ReadonlySet<number> => new Set(parishes.map((p) => p.h.s));
/** Where the bell calls now, if that is not far, and how long one stays there */
export function called(from: Spot, home: Spot) {
  const o = parishes.find(
    (p) =>
      p.phase === 'call' &&
      p.left > 7 &&
      // those who are asked to a wedding know it already
      !p.feast &&
      p.h !== home.h &&
      Math.hypot(p.h.x - from.x, p.h.z - from.z) < 42 &&
      joined(p.door, from),
  );
  if (!o) return null;
  // they come out one after the other
  const late = r() * 7,
    { s } = o.h,
    now = () => parishes.find((p) => p.h.s === s);
  return {
    door: o.door,
    face: porch(o),
    stay: () => {
      const p = now();
      return !!p && !run.rain && (p.phase === 'call' || p.phase === 'mass' || (p.phase === 'leave' && p.since < late));
    },
  };
}
/** To a grave with flowers, or just to stand there for a while */
export function mourning(home: Spot): Chore | null {
  const o = parishes.find((p) => p.graves.length && Math.hypot(p.h.x - home.x, p.h.z - home.z) < 45);
  if (!o || run.rain) return null;
  const g = o.graves[Math.floor(r() * o.graves.length)]!,
    at = front(g),
    to = spot(...at, 30),
    face = stone(g),
    pray: Task = { act: 'pray', time: 8 + r() * 10, face };
  if (r() < 0.3) return { to, tasks: [{ ...pray, route: [at], pace: 0.8 }] };
  const lay = () => {
    const [x, z] = front(g, 0.42);
    if (!posies.some((p) => Math.hypot(p.b.x - x, p.b.z - z) < 0.2) && posies.length < 24) {
      const b = being({
        id: 'cf' + ++count,
        look: 'posy',
        s: count,
        x,
        z,
        a: g.a + (r() - 0.5),
        size: 1,
        tints: [
          ['#e8788a', '#f3c14e', '#d65a4a', '#b983c9'][count % 4]!,
          ['#f5efe4', '#f0d2d8', '#fbe7a8'][count % 3]!,
          '#fff',
        ],
        next: () => ({ time: Infinity }),
      });
      b.time = Infinity;
      b.pose = () => ({ x, y: groundAt(x, z), z, a: b.a });
      posies.push({ b, left: 110 + r() * 120 });
      fresh.push(b);
    }
    return false;
  };
  return {
    to,
    kit: 'flowers',
    tasks: [
      { route: [at], pace: 0.8, act: 'stand', kit: 'flowers', time: 1.4, face },
      { act: 'weed', time: 2.8, face, hold: lay },
      pray,
    ],
  };
}
