import { samp, H } from '../core/grid';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { growthOf } from '../core/crops';
import { FIELD, outline } from '../core/yards';
import { furrows } from '../generators/yard';
import { clamp } from '../core/math';
import { clear, floorAt, gentle, housesBy, route, spot, wet, type Spot } from '../world/roads';
import { outside } from '../core/terrain';
import { run, touch } from '../state';
import { being, give, type Being, type Task } from './being';
import { borrow, comeBack, horseOf } from './herds';

/** A horse out of its pasture and before the plough, and whoever leads it */
export interface Team {
  yard: number;
  field: number;
  who: Being;
  horse: Being;
  plough: Being;
  phase: 'come' | 'lead' | 'work' | 'home' | 'over';
  come: Pt[];
  way: Pt[];
  back: Pt[];
  rows: Pt[];
  /** the way the plough points */
  a: number;
  /** the last step the horse was shown */
  last: Pt;
  since: number;
}
const r = Math.random,
  /** from the middle of the horse to the plough, and on to whoever holds it */
  BEHIND = 1.62,
  HANDLES = 0.92,
  MOST = touch ? 1 : 2;
let teams: Team[] = [],
  fresh: Being[] = [],
  clock = 0,
  count = 0;

/** Up one furrow and down another, with room to turn around in between */
function furrow(yard: number): Pt[] | null {
  const y = st.yards.find((o) => o.s === yard),
    p = y && y.k === FIELD && outline(y);
  if (!p) return null;
  const all = furrows(p).filter(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 3.5);
  if (all.length < 2) return null;
  const gap = Math.min(3, all.length - 1),
    // on from where they have come
    first = Math.floor(Math.min(0.999, growthOf(yard, run.year).tilled) * (all.length - gap)),
    rows = all.filter((_, i) => i >= first && !((i - first) % gap)).slice(0, 4),
    out: Pt[] = [];
  rows.forEach(([a, b], i) => {
    const [from, to] = i % 2 ? [b, a] : [a, b],
      n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 1.2);
    if (i) {
      // around at the end, in a half circle
      const [u, v] = out[out.length - 1]!,
        m: Pt = [(u + from[0]) / 2, (v + from[1]) / 2],
        half = Math.hypot(from[0] - u, from[1] - v) / 2,
        l = Math.hypot(to[0] - from[0], to[1] - from[1]),
        [c, d] = [(from[0] - to[0]) / l, (from[1] - to[1]) / l];
      for (const k of [0.5, 1.05, 1.57, 2.1, 2.65])
        out.push([
          m[0] + (u - m[0]) * Math.cos(k) + c * half * Math.sin(k),
          m[1] + (v - m[1]) * Math.cos(k) + d * half * Math.sin(k),
        ]);
    }
    for (let k = 0; k <= n; k++)
      out.push([from[0] + ((to[0] - from[0]) * k) / n, from[1] + ((to[1] - from[1]) * k) / n]);
  });
  return out.every((q, i) => !i || clear(out[i - 1]!, q)) ? out : null;
}
/** In the spring somebody takes a horse from its pasture to a field nearby. Null: not now. */
export function harness(yard: number, who: Being, from: Spot): Team | null {
  if (!run.spring || run.rain || run.light !== 0 || teams.length >= MOST || teams.some((t) => t.yard === yard))
    return null;
  const horse = horseOf(yard);
  if (!horse) return null;
  const here = spot(horse.x, horse.z, 30),
    fields = st.yards
      .filter((y) => y.k === FIELD && !teams.some((t) => t.field === y.s) && growthOf(y.s, run.year).tilled < 1)
      .map((y) => ({ y, far: Math.hypot(y.p[0]![0] - horse.x, y.p[0]![1] - horse.z) }))
      .filter((o) => o.far < 45)
      .sort((a, b) => a.far - b.far),
    y = fields[0]?.y,
    rows = y && furrow(y.s),
    there = rows && route(from, here);
  if (!there) return null;
  const to = spot(...rows[0]!, 26),
    end = spot(...rows[rows.length - 1]!, 26),
    way = route(here, to),
    back = route(end, here),
    /** no stairs */
    easy = (l: Pt[]) => l.every((q, i) => !i || gentle(l[i - 1]!, q));
  if (!way || !back || !easy([[here.x, here.z], ...way]) || !easy(back)) return null;
  const [p, q] = [rows[0]!, rows[1]!],
    a = Math.atan2(q[0] - p[0], q[1] - p[1]),
    id = 'j' + ++count,
    plough = being({
      ...{ id, look: 'plough', s: count, x: p[0], z: p[1], a, size: 1, tints: ['#fff', '#fff', '#fff'] },
      next: () => ({ time: Infinity }),
    });
  plough.time = Infinity;
  plough.pose = () => ({ x: plough.x, y: floorAt(plough.x, plough.z), z: plough.z, a: t.a });
  fresh.push(plough);
  borrow(yard, horse);
  // it waits where it is until somebody comes
  give(horse, { act: 'eat', time: Infinity });
  const t: Team = {
    ...{
      yard,
      field: y!.s,
      who,
      horse,
      plough,
      phase: 'come',
      come: there,
      way,
      back,
      rows,
      a,
      last: [horse.x, horse.z],
    },
    since: clock,
  };
  teams.push(t);
  // beside the horse, and not into it
  const l = there[there.length - 2] ?? ([from.x, from.z] as Pt),
    d = Math.hypot(l[0] - horse.x, l[1] - horse.z) || 1;
  if (d > 1) there[there.length - 1] = [horse.x + ((l[0] - horse.x) / d) * 0.9, horse.z + ((l[1] - horse.z) / d) * 0.9];
  return t;
}
/** What whoever has the horse does next. Null: it is home again. */
export function plod(t: Team, b: Being): Task | null {
  const { horse } = t;
  if (!teams.includes(t)) return null;
  switch (t.phase) {
    case 'come':
      t.phase = 'lead';
      return { route: t.come, pace: 1.05, act: 'groom', time: 4, face: [horse.x, horse.z] };
    case 'lead':
      t.phase = 'work';
      t.last = [b.x, b.z];
      give(horse, { time: Infinity });
      return { route: t.way, pace: 0.95, act: 'stand', time: 1 };
    case 'work': {
      t.phase = 'home';
      horse.turn = 1.5;
      give(horse, { route: t.rows.slice(1), pace: 0.72, act: 'stand', time: Infinity });
      return {
        act: 'steer',
        time: 1,
        hold: () => horse.route.length > 0 && clock < t.since + 400 && teams.includes(t),
        pose: () => {
          const [x, z] = handles(t);
          return { x, z, y: samp(H, x, z), a: t.a };
        },
      };
    }
    case 'home': {
      t.phase = 'over';
      delete horse.turn;
      t.plough.leaving = true;
      t.last = [b.x, b.z];
      give(horse, { time: Infinity });
      return { from: handles(t), route: t.back, pace: 0.95, act: 'groom', time: 3, face: [horse.x, horse.z] };
    }
    case 'over':
      unharness(t);
      return null;
  }
}
const handles = (t: Team): Pt => [
  t.plough.x - Math.sin(t.a) * HANDLES + Math.cos(t.a) * 0.02,
  t.plough.z - Math.cos(t.a) * HANDLES - Math.sin(t.a) * 0.02,
];
export function unharness(t: Team) {
  if (!teams.includes(t)) return;
  teams = teams.filter((o) => o !== t);
  t.plough.leaving = true;
  delete t.horse.turn;
  comeBack(t.yard, t.horse);
}
/** Those at it now. Where something was built in their way, they are gone. */
export function keepTeams(folk: Being[]): Being[] {
  fresh = [];
  for (const t of teams) {
    const field = st.yards.some((y) => y.s === t.field && y.k === FIELD),
      shut = [...t.way, ...t.rows].some(([x, z]) => wet(x, z) || housesBy(x, z).some((h) => outside(h, x, z) < -0.35));
    if (!field || shut || !folk.includes(t.who) || horseOf(t.yard) !== t.horse) unharness(t);
    // the pastures are charted anew
    else borrow(t.yard, t.horse);
  }
  return teams.map((t) => t.plough);
}
export function forgetTeams() {
  teams = [];
  fresh = [];
}
export function stepTeams(all: Being[], dt: number) {
  clock += dt;
  if (fresh.length) all.push(...fresh);
  fresh = [];
  for (const t of teams) {
    const { horse, who, plough } = t;
    if (who.leaving || horse.leaving || clock > t.since + 700) {
      unharness(t);
      continue;
    }
    if (t.phase === 'work' || t.phase === 'over') {
      // it is led, and walks where they have walked
      const gap = Math.hypot(who.x - horse.x, who.z - horse.z);
      if (Math.hypot(who.x - t.last[0], who.z - t.last[1]) > 0.4) {
        t.last = [who.x, who.z];
        horse.route.push([who.x, who.z]);
      }
      horse.pace = clamp((gap - 1.35) * 1.3, 0, 1.5);
      if (gap < 1.4 && !who.route.length) horse.route = [];
    }
    if (t.phase === 'home') {
      const far = Math.hypot(horse.x - plough.x, horse.z - plough.z);
      if (far > BEHIND) {
        // it is drawn after the horse
        t.a = Math.atan2(horse.x - plough.x, horse.z - plough.z);
        plough.x = horse.x - Math.sin(t.a) * BEHIND;
        plough.z = horse.z - Math.cos(t.a) * BEHIND;
        Object.assign(plough, { v: horse.v, a: t.a });
      }
      if (who.act === 'steer') {
        const [x, z] = handles(t),
          v = far > BEHIND - 0.05 ? horse.v : 0;
        who.step += v * dt * 7;
        Object.assign(who, { x, z, a: t.a, v });
      }
    }
  }
}
