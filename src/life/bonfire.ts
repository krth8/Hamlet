import { samp, W } from '../core/grid';
import type { Pt } from '../core/types';
import { DAY } from '../clock';
import { run, touch } from '../state';
import { clear, joined, route, spot, type Spot } from '../world/roads';
import { groundAt } from '../core/grid';
import { hash } from '../core/math';
import { give, out, type Being, type Party, type Task } from './being';
import type { Chore } from './chores';
import { homeOf, isChild, isFree, join, residents } from './people';
import { isOpen, prop, seek } from './props';

/**
 * At midsummer wood is piled up on open ground, by the water where there is some. In the evening somebody sets it alight,
 * and everybody nearby comes to dance around it and sit in the warmth until it has burnt down.
 */
export interface Bonfire extends Party {
  at: Pt;
  way: Spot;
  phase: 'pile' | 'gather' | 'burn' | 'over';
  since: number;
  /** how much of the wood is there, and how high the flames are */
  full: number;
  heat: number;
  pyre: Being;
  blaze: Being | null;
  /** what each has done already, and until when they sit out the dance */
  did: Map<Being, string>;
  sits: Map<Being, number>;
}
const r = Math.random,
  WIDE = 4.6,
  /** how far from the middle they dance, and sit */
  RING = 2.45,
  OUTER = 3.75,
  MOST = touch ? 16 : 26,
  LONG = 190,
  MIDSUMMER = [1.15, 1.95] as const;
let now: Bonfire | null = null,
  fresh: Being[] = [],
  /** the time of the next one, and seconds until somebody looks for a place for it */
  next = 0,
  look = 2;
export const bonfire = (): Bonfire | null => now;
/** A number that is another one each time a fire is lit or has gone out, for those who draw light and smoke */
export let flames = 0;
let alight: { s: number; x: number; z: number; at: () => [number, number, number] }[] = [];
export const glow = () => alight;
const summer = () => run.year >= MIDSUMMER[0] && run.year < MIDSUMMER[1];

/** Looking for a place, a little at a time */
let hunt: ReturnType<typeof seek> | null = null;
function search() {
  const homes = residents().flatMap((b) => homeOf(b) ?? []),
    home = homes[Math.floor(r() * homes.length)];
  if (!home || homes.length < 6) return;
  const water = ([x, z]: Pt) => {
      for (let d = 6; d < 13; d += 2)
        for (let k = 0; k < 8; k++) {
          const [u, v] = [x + Math.cos(k * 0.785) * d, z + Math.sin(k * 0.785) * d];
          if (samp(W, u, v) - groundAt(u, v) > 0.3) return true;
        }
      return false;
    },
    reach = (p: Pt) => {
      const to = spot(p[0] + OUTER, p[1], 26);
      return joined(home, to) && !!route(home, to);
    };
  hunt = seek([home.x, home.z], [8, 34], WIDE, r, { cost: (p) => (water(p) ? -22 : 0), ok: reach });
}
function lay(at: Pt) {
  const pyre = prop('pyre', at, { a: r() * 6.283, size: 0.3 });
  now = {
    ...{ at, way: spot(at[0] + OUTER, at[1], 26), phase: 'pile', since: 0, full: 0.1, heat: 0, pyre, blaze: null },
    ...{ guests: [], did: new Map(), sits: new Map() },
    next: (b) => (now ? around(now, b) : null),
  };
  fresh.push(pyre);
}
/** More wood on it, from home */
export function stacking(home: Spot): Chore | null {
  const f = now;
  if (f?.phase !== 'pile' || f.full >= 1 || Math.hypot(home.x - f.at[0], home.z - f.at[1]) > 55) return null;
  const a = r() * 6.283,
    by: Pt = [f.at[0] + Math.cos(a) * 1.5, f.at[1] + Math.sin(a) * 1.5];
  return {
    to: f.way,
    foot: true,
    kit: 'timber',
    tasks: [
      { route: [...circle(f, [f.way.x, f.way.z], a), by], pace: 0.9, kit: 'timber', time: 0.4, face: f.at },
      {
        ...{ act: 'pitch', time: 2.2, face: f.at },
        hold: () => {
          if (now === f && f.phase === 'pile') f.full = Math.min(1, f.full + 0.14);
          return false;
        },
      },
      { route: circle(f, by, 0), pace: 0.9 },
    ],
  };
}
/** The way there, as far as to where people sit: nobody walks on through the flames to get to the other side */
function upTo(f: Pick<Bonfire, 'at'>, from: Pt, way: Pt[]): Pt[] {
  const done: Pt[] = [];
  let [x, z] = from;
  for (const [u, v] of way) {
    const n = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / 0.4));
    for (let i = 1; i <= n; i++) {
      const p: Pt = [x + ((u - x) * i) / n, z + ((v - z) * i) / n];
      if (Math.hypot(p[0] - f.at[0], p[1] - f.at[1]) < OUTER) return [...done, p];
    }
    done.push([u, v]);
    [x, z] = [u, v];
  }
  return done;
}
/** Around the fire and never through it: from where somebody is to an angle, at the distance of those who sit */
function circle(f: Party & Pick<Bonfire, 'at'>, [x, z]: Pt, to: number): Pt[] {
  const from = Math.atan2(z - f.at[1], x - f.at[0]),
    turn = Math.atan2(Math.sin(to - from), Math.cos(to - from)),
    n = Math.max(1, Math.ceil(Math.abs(turn) / 0.5));
  return Array.from({ length: n }, (_, i): Pt => {
    const a = from + (turn * (i + 1)) / n;
    return [f.at[0] + Math.cos(a) * OUTER, f.at[1] + Math.sin(a) * OUTER];
  });
}
function around(f: Bonfire, b: Being): Task | null {
  const i = f.guests.indexOf(b),
    n = f.guests.length,
    child = isChild(b),
    was = f.did.get(b),
    { at } = f;
  if (f.phase === 'over') {
    const home = homeOf(b);
    if (!home || !out(b) || was === 'gone' || Math.hypot(b.x - at[0], b.z - at[1]) > OUTER + 1) return null;
    f.did.set(b, 'gone');
    return { route: circle(f, [b.x, b.z], Math.atan2(home.z - at[1], home.x - at[0])), pace: 1.1 };
  }
  if (!was) {
    f.did.set(b, 'come');
    const home = homeOf(b)!,
      [u, v] = home.into ?? [home.x, home.z],
      from = b.inside && Math.hypot(b.x - u, b.z - v) < 0.6 ? home : spot(b.x, b.z, 26),
      way = route(from, f.way);
    return way
      ? {
          route: upTo(f, [from.x, from.z], way),
          pace: child ? 1.9 : 1.2 + r() * 0.2,
          kit: i ? undefined : 'pole',
          time: 0.1,
        }
      : null;
  }
  // the first one there has the torch
  if (!i && was === 'come') {
    f.did.set(b, 'light');
    const a = Math.atan2(b.z - at[1], b.x - at[0]);
    return {
      ...{ route: [[at[0] + Math.cos(a) * 1.55, at[1] + Math.sin(a) * 1.55]], pace: 0.8, act: 'light', kit: 'pole' },
      ...{ time: 3, face: at },
      hold: () => {
        kindle(f);
        return false;
      },
    };
  }
  const here = Math.atan2(b.z - at[1], b.x - at[0]),
    far = Math.hypot(b.x - at[0], b.z - at[1]),
    plays = !child && i % 9 === 1,
    dances = f.phase === 'burn' && !plays && run.time > (f.sits.get(b) ?? 0);
  if (dances && was === 'dance') {
    if (r() < 0.035) {
      f.sits.set(b, run.time + 14 + r() * 26);
      f.did.set(b, 'rest');
    }
    // on around the fire, all the same way
    const a = here + 0.3,
      to: Pt = [at[0] + Math.cos(a) * RING, at[1] + Math.sin(a) * RING];
    if (r() < 0.05 && !b.say) b.say = { what: r() < 0.6 ? 'tune' : 'heart', time: 1.6 };
    return { route: clear([b.x, b.z], to) ? [to] : [], pace: child ? 1 : 0.85, act: 'dance', time: 0.1, face: at };
  }
  if (dances && r() < 0.6 && f.guests.filter((o) => f.did.get(o) === 'dance').length < n * 0.65) {
    f.did.set(b, 'dance');
    return {
      route: [[at[0] + Math.cos(here) * RING, at[1] + Math.sin(here) * RING]],
      pace: 1,
      act: 'dance',
      time: 0.1,
    };
  }
  const own = (i / n) * 6.283 + hash(b.s, 4) * 0.2,
    mine: Pt = [at[0] + Math.cos(own) * OUTER, at[1] + Math.sin(own) * OUTER],
    there = Math.hypot(b.x - mine[0], b.z - mine[1]) < 0.5;
  f.did.set(b, 'rest');
  const what: Task = plays
    ? { act: 'strum', look: 'bard', time: 8 }
    : f.phase === 'gather'
      ? { act: r() < 0.6 ? 'talk' : 'stand', time: 2 + r() * 3 }
      : {
          act: child ? (r() < 0.5 ? 'cheer' : 'clap') : r() < 0.55 ? 'sit' : r() < 0.6 ? 'clap' : 'talk',
          time: 6 + r() * 9,
        };
  return {
    ...what,
    route: there ? [] : far < RING + 0.6 ? circle(f, [b.x, b.z], own) : [...circle(f, [b.x, b.z], own)],
    pace: 1,
    face: at,
  };
}
function kindle(f: Bonfire) {
  if (now !== f || f.phase !== 'gather') return;
  Object.assign(f, { phase: 'burn', since: 0 });
  f.blaze = prop('blaze', f.at, { size: 0.3, up: 0.25 });
  fresh.push(f.blaze);
  const [x, z] = f.at,
    y = groundAt(x, z);
  // as much light as several lamps, all the way around
  alight = [0, 1, 2].map((k) => ({
    ...{ s: f.pyre.s + 0.25 + k * 1000, x, z },
    at: () => [x + Math.cos(k * 2.094) * 0.5, y + 1.7 + k * 0.3, z + Math.sin(k * 2.094) * 0.5],
  }));
  flames++;
  for (const b of f.guests) if (out(b)) b.say = { what: 'heart', time: 2 };
}
function end(f: Bonfire) {
  if (f.phase === 'over') return;
  Object.assign(f, { phase: 'over', since: 0 });
  next = run.time + DAY * 1.6;
  if (alight.length) flames++;
  alight = [];
}
export function keepBonfire(): Being[] {
  fresh = [];
  if (!now) return [];
  // something was built on it
  if (now.phase !== 'over' && !isOpen(...now.at, 2)) end(now);
  return [now.pyre, ...(now.blaze ? [now.blaze] : [])];
}
export function forgetBonfire() {
  now = null;
  hunt = null;
  fresh = [];
  next = 0;
  look = 2;
  if (alight.length) flames++;
  alight = [];
}
export function stepBonfire(all: Being[], dt: number) {
  if (!summer()) next = 0;
  if (!now) {
    if (!summer() || run.rain || run.light === 2 || run.time < next) hunt = null;
    else if (hunt) {
      const at = hunt();
      if (at) lay(at);
      if (at !== undefined) hunt = null;
    } else if ((look -= dt) <= 0) {
      look = 6;
      search();
    }
  } else {
    const f = now,
      { pyre, blaze } = f;
    f.since += dt;
    if (f.phase !== 'over' && (run.rain || !summer() || (f.phase === 'pile' && run.light === 2))) end(f);
    if (f.phase === 'pile') {
      // whatever is missing is brought when it gets dark
      if (run.light === 1) f.full = Math.min(1, f.full + dt / 14);
      if (run.light === 1 && f.full >= 1) {
        const near = residents()
          .filter((b) => {
            const h = homeOf(b);
            return (
              h && isFree(b) && b.kit !== 'pole' && Math.hypot(h.x - f.at[0], h.z - f.at[1]) < 60 && joined(h, f.way)
            );
          })
          .sort((a, b) => +isChild(a) - +isChild(b) || r() - 0.5);
        // at least one who may handle fire, and then some of each. Somebody still has to see to the lamps.
        f.guests = [...near.slice(0, 2), ...near.slice(2).sort(() => r() - 0.5)].slice(
          0,
          Math.min(MOST, Math.ceil(near.length * 0.75)),
        );
        if (f.guests.length < 4 || isChild(f.guests[0]!)) end(f);
        else {
          Object.assign(f, { phase: 'gather', since: 0 });
          for (const b of f.guests) join(b, f);
        }
      }
    }
    // it is lit even if the one with the torch never got there
    if (f.phase === 'gather' && f.since > 70) kindle(f);
    if (f.phase === 'burn' && f.since > LONG) end(f);
    const burning = f.phase === 'burn';
    f.heat = Math.max(0, Math.min(1, f.heat + (burning ? dt / 9 : -dt / 14)));
    // it sinks together while it burns
    const left = burning ? 1 - (f.since / LONG) * 0.45 : f.phase === 'over' && blaze ? 0.55 : f.full;
    pyre.size = 0.3 + 0.7 * left;
    if (blaze) {
      blaze.size = 0.2 + 3.1 * f.heat * (burning ? 1 - 0.35 * (f.since / LONG) : 0.65);
      if (!f.heat && !burning) {
        blaze.leaving = true;
        f.blaze = null;
      }
    }
    if (f.phase === 'over') {
      for (const b of f.guests) if (out(b) && b.hold && !b.route.length) give(b, { time: 0.2 });
      if (f.since > 40) {
        pyre.leaving = true;
        now = null;
      }
    }
  }
  all.push(...fresh);
  fresh = [];
}
