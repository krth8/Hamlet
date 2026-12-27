import { pick } from '../core/math';
import type { Pt } from '../core/types';
import { run, touch } from '../state';
import { clear, doors, housesBy, roadEnds, route, spot, toWall, wet, type Spot } from '../world/roads';
import { being, give, type Being, type Kit, type Look, type Task } from './being';
import { CLOTH, HEADS, SKIN } from './dress';

/**
 * Those who only follow the road. A long one that leads out of the village at both ends brings people from one end to the
 * other, on foot or on horseback, and they rest by the wayside. One that ends in the village brings some who look around
 * and go back again. They live elsewhere, so they need no beds here, but nobody comes before there is a house to pass.
 */
interface Walk {
  to: Spot;
  rides: boolean;
  pace: number;
  kit?: Kit;
  todo: Task[];
}
const walks = new Map<string, Walk>(),
  r = Math.random,
  /** the least a road must be for anyone to come along it */
  LONG = 24,
  MOST = touch ? 7 : 12;
let here: Being[] = [],
  count = 0,
  due = 4;
const ADULTS: Look[] = ['cap', 'dress', 'cap', 'dress', 'hat', 'merchant'];
const lengthOf = (p: Pt[]) =>
  p.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]) : 0), 0);

/** Ways that lead past, and how long they are */
function ways(): { from: Spot; to: Spot; back: boolean; way: Pt[] }[] {
  const out: ReturnType<typeof ways> = [];
  for (const ends of roadEnds()) {
    const from = pick(ends, r),
      // to the end that is furthest away, and otherwise in among the houses and back
      others = ends.length > 1 ? ends.filter((e) => e !== from) : doors.filter((d) => route(from, d)?.length),
      to = others
        .map((e) => ({ e, d: Math.hypot(e.x - from.x, e.z - from.z) * (0.6 + r() * 0.4) }))
        .sort((a, b) => b.d - a.d)[0]?.e,
      way = to && route(from, to);
    if (way && lengthOf(way) > LONG) out.push({ from, to, back: ends.length < 2, way });
  }
  return out;
}
/** Off the path at a point of the way, to sit down or look around */
function aside(way: Pt[], i: number): Pt | null {
  const [a, b, q] = [way[i - 1]!, way[i + 1]!, way[i]!],
    l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  for (const e of r() < 0.5 ? [1, -1] : [-1, 1]) {
    const to: Pt = [q[0] + ((b[1] - a[1]) / l) * 1.5 * e, q[1] - ((b[0] - a[0]) / l) * 1.5 * e];
    if (clear(q, to)) return to;
  }
  return null;
}
/** The way there, with a rest or two if it is long */
function journey(
  way: Pt[],
  w: Pick<Walk, 'pace' | 'kit' | 'rides'>,
  look: Look,
  lag: number,
  rest?: { i: number; at: Pt },
): Task[] {
  const go = { pace: w.pace, kit: w.kit, look };
  if (!rest) return [{ ...go, route: way, act: 'stand', time: 0.3 }];
  const { i, at } = rest,
    q = way[i]!,
    // those who travel together stand around the same place
    spotBy: Pt = [at[0] + (lag % 2) * 0.8, at[1] + (lag > 1 ? 0.8 : 0)],
    mine = clear(q, spotBy) ? spotBy : at,
    face: Pt = lag ? at : q;
  return [
    { ...go, route: [...way.slice(0, i + 1), mine], act: 'stand', time: 2 + r() * 2, face },
    ...(w.rides
      ? []
      : ([
          look === 'bard'
            ? { act: 'strum', time: 14 + r() * 10, face: q }
            : { act: lag ? 'talk' : pick(['stand', 'talk', 'read'], r), time: 7 + r() * 9, face },
          { act: 'wave', time: 1.8, face: q },
        ] as Task[])),
    { ...go, route: way.slice(i), act: 'stand', time: 0.3 },
  ];
}
function next(b: Being): Task {
  const t = walks.get(b.id)?.todo.shift();
  if (t) return t;
  walks.delete(b.id);
  b.leaving = true;
  return { time: 9 };
}
/** Someone sets out along a road. Empty when there is none that is long enough. */
export function passBy(): Being[] {
  const all = ways();
  if (!all.length) return [];
  const { from, to, back, way } = pick(all, r),
    rideWay = !back && r() < 0.22 ? route(from, to, true) : null,
    rides = !!rideWay && lengthOf(rideWay) > LONG,
    path = rides ? rideWay! : way,
    alone = rides ? 1 : r() < 0.45 ? 1 : 2 + Math.floor(r() * 2),
    n = Math.min(alone, MOST - here.length),
    pace = rides ? 1.6 + r() * 0.25 : 0.85 + r() * 0.2,
    home = back ? route(to, from) : null,
    out: Being[] = [];
  if (back && !home) return [];
  // in the open, some way from either end
  let rest: { i: number; at: Pt } | undefined;
  for (let k = 0; k < 5 && !rest && path.length > 12; k++) {
    const i = Math.floor(path.length * (0.25 + r() * 0.5)),
      at = aside(path, i);
    if (at) rest = { i, at };
  }
  if (r() < 0.25) rest = undefined;
  for (let i = 0; i < n; i++) {
    const child = i === 2,
      look: Look = rides ? 'rider' : child ? 'child' : !i && r() < 0.14 ? 'bard' : pick(ADULTS, r),
      kit: Kit | undefined =
        rides || child || look === 'bard'
          ? undefined
          : pick<Kit | undefined>(['basket', 'stick', 'basket', 'timber', undefined], r),
      w = { rides, pace, kit },
      id = 'vr' + ++count,
      b = being({
        ...{ id, look, s: Math.floor(r() * 9999), x: from.x + (r() - 0.5) * 0.6, z: from.z + (r() - 0.5) * 0.6, a: 0 },
        size: child ? 0.68 : 0.93 + r() * 0.15,
        tints: [pick(CLOTH, r), pick(HEADS, r), pick(SKIN, r)],
        next,
      });
    walks.set(id, {
      ...w,
      to: back ? from : to,
      todo: [
        ...journey(path, w, look, i, rest),
        ...(home
          ? ([
              { act: 'stand', time: 4 + r() * 5 },
              { act: 'wave', time: 2 },
              { route: home, pace, kit, look, time: 0.3 },
            ] as Task[])
          : []),
      ],
    });
    // one after the other
    give(b, { inside: true, time: 0.1 + i * 0.9 });
    out.push(b);
  }
  here.push(...out);
  return out;
}
/** The village may have changed. Whoever finds something in the way goes around it, or is gone. */
export function keepPassers(): Being[] {
  here = here.filter((b) => !b.leaving && walks.has(b.id));
  for (const b of here) {
    const w = walks.get(b.id)!,
      line: Pt[] = [[b.x, b.z], ...b.route, ...w.todo.flatMap((t) => t.route ?? [])],
      shut =
        wet(b.x, b.z) ||
        housesBy(b.x, b.z).some((h) => toWall(h, b.x, b.z) < 0) ||
        line.some((q, i) => i > 0 && !clear(line[i - 1]!, q));
    if (!shut) continue;
    const to = spot(w.to.x, w.to.z),
      way = wet(b.x, b.z) ? null : route(spot(b.x, b.z), to, w.rides);
    w.todo = [];
    if (way) give(b, { route: way, pace: w.pace, kit: w.kit });
    else b.leaving = true;
  }
  return here.filter((b) => !b.leaving);
}
export function stepPassers(all: Being[], dt: number) {
  if ((due -= dt) > 0) return;
  // fewer in the evening, and nobody sets out at night or in the rain
  const quiet = run.light === 2 || run.rain;
  here = here.filter((b) => !b.leaving && walks.has(b.id));
  const come = quiet || !doors.length || here.length >= MOST ? [] : passBy();
  all.push(...come);
  due = come.length ? (14 + r() * 22) * (run.light === 1 ? 1.8 : 1) : 6;
}
export function forgetPassers() {
  here = [];
  walks.clear();
  due = 4;
}
