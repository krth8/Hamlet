import { curve } from '../core/curves';
import { deckOf, from } from '../core/fun';
import { clearest } from '../core/outlook';
import { pick } from '../core/math';
import type { House, Pt } from '../core/types';
import { CHAPEL, INN, KEEP, MILL } from '../core/uses';
import { st } from '../core/village';
import { FH } from '../generators/style';
import { plans } from '../generators/build';
import { out, type Being } from '../life/being';
import { market } from '../life/goods';
import { THEATRE } from '../core/makers';
import { venues } from '../life/leisure';
import { beings } from '../life/life';
import { weddings } from '../life/wedding';
import { bonfire } from '../life/bonfire';
import { bazaar } from '../life/bazaar';
import { hills, sledging } from '../life/sledge';
import { run } from '../state';
import { view } from '../view';
import type { Rig } from './rig';
import { roomAt, seen, survey, type Scene } from './sight';

export type Kind = 'orbit' | 'glide' | 'follow' | 'close' | 'wide';
/** One take. It says where the camera is each moment, and knows beforehand that nothing will be in the way. */
export interface Shot {
  kind: Kind;
  /** what it is of, so that the same is not shown again soon */
  of: string;
  long: number;
  step(dt: number): Rig;
  /** no longer worth looking at, as when whoever is followed has gone inside */
  over?(): boolean;
  but?: House;
}
const r = Math.random,
  between = (a: number, b: number) => a + (b - a) * r(),
  side = () => (r() < 0.5 ? -1 : 1),
  soft = (t: number) => t * t * (3 - 2 * t),
  /** a tall screen sees less to the sides, so stand further back */
  back = () => (view.w < view.h ? 1.3 : 1);

/** Takes go on this much longer than they are shown for, so that the camera still moves while the next one takes over */
export const TAIL = 3.6;
/** A take where the way is known from the beginning. `at` is told how far it has come, from 0 to 1. */
function planned(kind: Kind, of: string, long: number, at: (t: number) => Rig, but?: House): Shot {
  let time = 0;
  return { kind, of, long, but, step: (dt) => at(Math.min(1, (time += dt) / (long + TAIL))) };
}
function fits(s: Scene, at: (t: number) => Rig, but?: House, misses = 0) {
  let aside = 5;
  for (let i = 0; i <= 8; i++) {
    const rig = at(i / 8);
    if (!roomAt(s, rig, but) || (!seen(s, rig, but) && --misses < 0)) return false;
    if (!but) continue;
    // a house is wide: a tree may stand before a corner of it for a while, but not all the time
    const w = Math.max(but.w, but.d) * 0.38;
    for (const e of [-w, w])
      if (!seen(s, { ...rig, x: rig.x + Math.cos(rig.yaw) * e, z: rig.z - Math.sin(rig.yaw) * e }, but)) aside--;
    if (aside < 0) return false;
  }
  return true;
}
/** Which way something faces, and how far to each side of that it still looks good */
type Front = [yaw: number, aside: number];
/** Around a point or a house, up to a quarter of the way. With a `front` it is never seen from behind. */
function around(kind: Kind, of: string, [x, z]: Pt, d: number, pit: number, turn: number, front?: Front, but?: House) {
  const s = survey(x, z, d + 6);
  for (let k = 0; k < 8; k++) {
    const e = side(),
      // straight ahead first, and further to the side when something is in the way there
      mid = front ? front[0] + side() * r() * front[1] * (0.4 + k * 0.09) : r() * 6.283,
      yaw = mid - (e * turn) / 2,
      far = d * back(),
      near = kind === 'close' ? 0.82 : 0.94,
      at = (t: number): Rig => ({ x, z, yaw: yaw + e * turn * t, pit, d: far * (1 - (1 - near) * t) });
    if (fits(s, at, but, kind === 'close' ? 0 : 1)) return planned(kind, of, between(14, 19), at, but);
  }
  return null;
}
const heightOf = (h: House) => h.n * FH + (plans.get(h.s)?.rise ?? 1.5);
/** The side with the door, or the one where they work */
function frontOf(h: House): number {
  const p = plans.get(h.s),
    s = p?.stall && r() < 0.5 ? p.stall.s : (p?.front ?? 0);
  // where a path goes through, both ends are as good
  return h.a + (s * Math.PI) / 2 + (p?.pass && r() < 0.5 ? Math.PI : 0);
}
const FINE = new Set([CHAPEL, INN, KEEP, MILL]);
function orbit(): Shot | null {
  // the finest buildings more often than others
  const all = st.houses.flatMap((h) => Array<House>(FINE.has(plans.get(h.s)?.use ?? 0) || h.r ? 4 : 1).fill(h)),
    h = all.length ? pick(all, r) : null;
  if (!h) return null;
  const size = Math.max(h.w, h.d, (h.r ?? 0) * 2);
  const d = 11 + size + heightOf(h) * 1.1;
  // a round tower looks the same from everywhere
  return around(
    'orbit',
    'h' + h.s,
    [h.x, h.z],
    d,
    between(0.3, 0.5),
    between(0.5, 0.85),
    [frontOf(h), h.r ? 3 : 0.75],
    h,
  );
}
/** Along a road or a brook, low over the ground */
function glide(): Shot | null {
  const lines = [...st.paths, ...st.streams].filter((f) => f.p.length > 1);
  if (!lines.length) return null;
  const f = pick(lines, r),
    p = curve(f.p, 0.5),
    long = between(14, 19),
    // at a walk
    n = Math.min(p.length - 1, Math.round(((long + TAIL) * 1.25) / 0.5) + 16);
  if (n < 36) return null;
  const start = Math.floor(r() * (p.length - n)),
    way = p.slice(start, start + n + 1);
  if (r() < 0.5) way.reverse();
  /** the middle of the stretch around a place, so that bends are taken gently */
  const on = (t: number): Pt => {
    // the ends of the stretch are only there to look ahead to, or it would slow down
    const c = 8 + t * (n - 16);
    let [x, z, all] = [0, 0, 0];
    for (let i = Math.max(0, Math.floor(c) - 8); i <= Math.min(n, Math.ceil(c) + 8); i++) {
      const w = Math.max(0, 1 - Math.abs(i - c) / 8);
      x += way[i]![0] * w;
      z += way[i]![1] * w;
      all += w;
    }
    return [x / all, z / all];
  };
  const [a, b] = [on(0), on(1)],
    [mx, mz] = on(0.5),
    s = survey(mx, mz, n * 0.35 + 22),
    along = Math.atan2(a[0] - b[0], a[1] - b[1]);
  for (let k = 0; k < 6; k++) {
    const yaw = along + side() * between(0.15, 0.9),
      e = side() * 0.25,
      [pit, d] = [between(0.24, 0.42), between(10, 15) * back()],
      at = (t: number): Rig => {
        const [x, z] = on(t);
        return { x, z, yaw: yaw + e * t, pit, d };
      };
    if (fits(s, at, undefined, 1)) return planned('glide', 'l' + f.s, long, at);
  }
  return null;
}
const PEOPLE = /^[pv]/;
/** With someone on their way */
function follow(b?: Being, pull = 1): Shot | null {
  if (!b) {
    const on = beings.filter(
      (o) =>
        out(o) &&
        !o.pose &&
        !o.up &&
        !o.level &&
        (PEOPLE.test(o.id) || ['horse', 'stag', 'doe', 'boat'].includes(o.look)) &&
        length([o.x, o.z], o.route) > 9,
    );
    if (!on.length) return null;
    b = pick(on, r);
  }
  const who = b,
    // where they will be is known
    way: Pt[] = [[who.x, who.z], ...who.route],
    far = Math.min(length(way[0]!, who.route), 16 * Math.max(0.5, who.pace)),
    ahead = walk(way, Math.min(10, far)),
    s = survey(...walk(way, far / 2), far / 2 + 20),
    along = Math.atan2(who.x - ahead[0], who.z - ahead[1]);
  for (let k = 0; k < 6; k++) {
    const yaw = along + side() * (r() < 0.65 ? between(1.5, 2.7) : between(0.4, 1.5)),
      e = side() * 0.014,
      pit = between(0.2, 0.36),
      d = between(8, 11) * pull * back(),
      long = between(12, 18),
      at = (t: number): Rig => {
        const [x, z] = walk(way, far * t);
        return { x, z, yaw: yaw + e * (long + TAIL) * t, pit, d };
      };
    if (!fits(s, at, undefined, 1)) continue;
    let [x, z, time] = [who.x, who.z, 0];
    return {
      ...{ kind: 'follow', of: who.id, long },
      step(dt) {
        const near = 1 - Math.exp(-dt * 2.5);
        // it may have been found a while before it is shown
        if (!time) [x, z] = [who.x, who.z];
        time += dt;
        x += (who.x - x) * near;
        z += (who.z - z) * near;
        return { x, z, yaw: yaw + e * time, pit, d };
      },
      over: () => !out(who) || (time > 5 && !who.route.length && !who.halt),
    };
  }
  return null;
}
const length = (a: Pt, l: Pt[]) =>
  l.reduce((s, q, i) => s + Math.hypot(q[0] - (l[i - 1] ?? a)[0], q[1] - (l[i - 1] ?? a)[1]), 0);
/** The point so far along a line */
function walk(l: Pt[], d: number): Pt {
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1]!, l[i]!],
      n = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d <= n) return n ? [a[0] + ((b[0] - a[0]) * d) / n, a[1] + ((b[1] - a[1]) * d) / n] : a;
    d -= n;
  }
  return l[l.length - 1]!;
}
/** Up to someone who is busy with something, or an animal */
const IDLE = new Set(['stand', 'sleep']);
function close(): Shot | null {
  const all = beings.filter(
    (b) =>
      out(b) &&
      !b.route.length &&
      !b.up &&
      !b.level &&
      (PEOPLE.test(b.id) || b.id[0] === 'j'
        ? !IDLE.has(b.act)
        : ['cow', 'sheep', 'goat', 'pig', 'cob', 'stag', 'doe', 'hen'].includes(b.look)),
  );
  if (!all.length) return null;
  // people first, and wild animals now and then
  const some = all.filter((b) => PEOPLE.test(b.id) || b.id[0] === 'j'),
    b = pick(some.length && r() < 0.75 ? some : all, r),
    near = venues.find((v) => v.k === THEATRE && Math.hypot(v.f.x - b.x, v.f.z - b.z) < 6),
    // faces rather than backs, animals from the side as well, and at a theatre from where one sees the stage
    front: Front = near
      ? [near.f.a, 0.6]
      : [b.face ? Math.atan2(b.face[0] - b.x, b.face[1] - b.z) : b.a, PEOPLE.test(b.id) ? 1.1 : 1.8],
    s = around(
      'close',
      b.id[0] === 'w' ? b.look : b.id,
      [b.x, b.z],
      between(7.5, 9.5),
      between(0.2, 0.36),
      between(0.15, 0.4),
      front,
    );
  // two seconds after they have left there is nothing to see
  let gone = 0;
  return (
    s && {
      ...s,
      over: () => (gone = Math.hypot(b.x - s.step(0).x, b.z - s.step(0).z) > 2.5 || !out(b) ? gone + 1 : 0) > 120,
    }
  );
}
/** The whole of it from some way off */
function wide(): Shot | null {
  const { houses } = st;
  if (!houses.length) {
    const { yaw, pit, d } = clearest(0.24, 60),
      e = side() * 0.16;
    return planned('wide', 'wide', 20, (t) => ({
      x: 0,
      z: 1,
      yaw: yaw + e * (t - 0.5),
      pit,
      d: d * (1.06 - 0.12 * t),
    }));
  }
  const h = pick(houses, r),
    near = houses.filter((o) => Math.hypot(o.x - h.x, o.z - h.z) < 30),
    [x, z] = (['x', 'z'] as const).map((k) => near.reduce((s, o) => s + o[k], 0) / near.length) as Pt,
    size = Math.max(...near.map((o) => Math.hypot(o.x - x, o.z - z))),
    // from where most of them show their front
    fronts = near.map(frontOf),
    [u, v] = [Math.sin, Math.cos].map((f) => fronts.reduce((s, a) => s + f(a), 0)) as Pt;
  return around('wide', 'wide', [x, z], Math.min(64, 28 + size * 1.2), between(0.34, 0.55), 0.35, [
    Math.atan2(u, v),
    1.2,
  ]);
}
/** Whatever is on just now that does not happen every day */
function event(): Shot | null {
  const all: (() => Shot | null)[] = [];
  for (const f of weddings()) {
    const [one] = f.couple,
      chapel = st.houses.find((h) => h.s === f.s);
    if (!out(one)) continue;
    // at the door they are seen from the front of the chapel, and a dance from anywhere
    const front: Front | undefined = chapel && f.phase !== 'dance' ? [frontOf(chapel), 0.8] : undefined;
    all.push(() =>
      f.phase === 'walk' && one.route.length
        ? follow(one, 1.35)
        : around('close', 'feast' + f.phase, [one.x, one.z], 12, 0.34, 0.5, front),
    );
  }
  const fire = bonfire(),
    fair = bazaar(),
    [hill] = hills();
  if (fire?.phase === 'burn') all.push(() => around('close', 'bonfire', fire.at, 14, 0.3, 0.5));
  if (fair?.open && fair.stalls.some((s) => s.b)) all.push(() => around('close', fair.kind, fair.at, 14, 0.36, 0.5));
  if (hill && sledging())
    all.push(() => around('close', 'sledges', hill.line[Math.floor(hill.line.length * 0.6)]!, 14, 0.36, 0.5));
  if (market.until > run.time + 9) all.push(() => around('close', 'market', market.at, 11, 0.34, 0.5));
  for (const v of venues)
    if (v.show?.phase === 'play')
      all.push(() => around('close', 'show' + v.f.s, from(v.f, 0, deckOf(v.f).v), 11.5, 0.34, 0.4, [v.f.a, 0.5]));
  return all.length ? pick(all, r)() : null;
}

const TAKES: [make: () => Shot | null, weight: number, kind?: Kind][] = [
  [event, 4],
  [follow, 3, 'follow'],
  [orbit, 3, 'orbit'],
  [glide, 2.5, 'glide'],
  [close, 3, 'close'],
  [wide, 1, 'wide'],
];
let shown: string[] = [],
  last: Kind | undefined;
/** Try to find something to show. Often there is something in the way, and then it is null: try again. */
export function scout(): Shot | null {
  const all = TAKES.filter(([, , k]) => !k || k !== last);
  let w = r() * all.reduce((s, t) => s + t[1], 0);
  const s = (all.find((t) => (w -= t[1]) < 0) ?? all[0]!)[0]();
  return s && !shown.includes(s.of) ? s : null;
}
/** It is being shown now */
export function show(s: Shot) {
  last = s.kind;
  shown = [...shown, s.of].slice(-Math.min(6, 1 + st.houses.length));
}
export function forgetShown() {
  shown = [];
  last = undefined;
}
/** When nothing better is to be found: where we are, turning slowly */
export function linger(at: Rig): Shot {
  const pit = Math.max(at.pit, 0.35);
  return planned('wide', 'here', 12, (t) => ({
    ...at,
    pit: at.pit + (pit - at.pit) * soft(t),
    yaw: at.yaw + 0.2 * t * t,
  }));
}
