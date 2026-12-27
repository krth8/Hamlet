import { clear } from '../world/roads';
import { mix } from '../core/math';
import type { Pt } from '../core/types';

/** What someone can be busy with while standing still. The order is known to the shader in render/creatures. */
export const ACTS = [
  'stand',
  'eat',
  'rest',
  'talk',
  'work',
  'wave',
  'sit',
  'craft',
  'fish',
  'sleep',
  'play',
  'swing',
  'lounge',
  'swim',
  'shoot',
  'strum',
  'dance',
  'skate',
  'sow',
  'reap',
  'water',
  'weed',
  'pick',
  'draw',
  'sweep',
  'chop',
  'clap',
  'cheer',
  'bow',
  'juggle',
  'duel',
  'lean',
  'light',
  'scoop',
  'throw',
  'roll',
  'fly',
  'fell',
  'saw',
  'haul',
  'row',
  'milk',
  'groom',
  'steer',
  'pray',
  'read',
  'hoop',
  'plunge',
  'clatter',
  'scrub',
  'beat',
  'mow',
  'rake',
  'pitch',
  'sled',
  'climb',
] as const;
export type Act = (typeof ACTS)[number];
/** What someone has in the right hand. The order is known to render/figures, which has the shape of each. */
export const KITS = [
  'hoe',
  'hammer',
  'rod',
  'axe',
  'sickle',
  'broom',
  'shovel',
  'pole',
  'sword',
  'bucket',
  'can',
  'basket',
  'fish',
  'pick',
  'saw',
  'timber',
  'barrow',
  'stool',
  'crook',
  'book',
  'flowers',
  'brush',
  'stick',
  'sack',
  'game',
  'bag',
  'sheaf',
  'beater',
  'scythe',
  'rake',
  'fork',
  'forkful',
  'pumpkin',
  'gift',
] as const;
export type Kit = (typeof KITS)[number];
/** Long ones are carried over the shoulder, and the others hang from the hand */
export const SHOULDERED: ReadonlySet<Kit> = new Set<Kit>([
  'hoe',
  'rod',
  'axe',
  'pole',
  'shovel',
  'pick',
  'timber',
  'sack',
  'sheaf',
  'scythe',
  'rake',
  'fork',
  'forkful',
]);
/** Work that says by itself what it is done with */
const NEEDS: Partial<Record<Act, Kit>> = { craft: 'hammer', fish: 'rod' };
export const kitOf = (b: Being): Kit | undefined =>
  b.kit ?? (b.route.length || b.halt || b.look === 'guard' ? undefined : NEEDS[b.act]);
export type Look =
  | 'sheep'
  | 'hen'
  | 'duck'
  | 'stag'
  | 'doe'
  | 'rabbit'
  | 'bird'
  | 'moth'
  | 'stork'
  | 'dog'
  | 'cat'
  | 'guard'
  | 'cap'
  | 'dress'
  | 'hat'
  | 'merchant'
  | 'smith'
  | 'priest'
  | 'bride'
  | 'groom'
  | 'sweep'
  | 'child'
  | 'tot'
  | 'archer'
  | 'bard'
  | 'knight'
  | 'rider'
  | 'horse'
  // on the farms, see life/herds
  | 'cow'
  | 'pig'
  | 'goat'
  | 'cob'
  // things that move, see life/leisure
  | 'swing'
  | 'seesaw'
  | 'ribbon'
  | 'arrow'
  | 'ball'
  | 'blaze'
  // and what they play with, see life/toys
  | 'snowman'
  | 'kite'
  | 'string'
  // around a house that is being done up, see life/sites
  | 'scaffold'
  | 'ladder'
  // on the road, see life/carts
  | 'cart'
  | 'coach'
  | 'sacks'
  | 'crates'
  | 'logs'
  | 'blocks'
  | 'wheels'
  | 'kegs'
  | 'plough'
  // see life/church and life/washing
  | 'bell'
  | 'posy'
  | 'wash'
  // see life/wedding, life/sweep, life/storks, life/post and life/toys
  | 'petals'
  | 'soot'
  | 'nest'
  | 'sheet'
  | 'hoop'
  // at the places of work, see life/work
  | 'boat'
  | 'trout'
  | 'hole'
  | 'fir'
  | 'oak'
  | 'stump'
  | 'trunk'
  | 'hoist'
  // in the places of core/trades
  | 'pony'
  | 'pin'
  | 'balloon'
  | 'ship'
  | 'hull'
  // spring cleaning, see life/rugs
  | 'rack'
  | 'rug'
  // through the summer and autumn: life/hay, life/leaves, life/bonfire, life/harvest and life/bathing
  | 'swath'
  | 'stack'
  | 'heap'
  | 'litter'
  | 'pyre'
  | 'stall'
  | 'pumpkins'
  | 'bale'
  | 'tub'
  | 'towel'
  // and through the winter: life/shovel, life/sledge, life/garlands and life/bazaar
  | 'drift'
  | 'sledge'
  | 'garland'
  | 'yule'
  | 'booth'
  | 'brazier'
  | 'gifts';
/** What a bubble over someone's head shows, in the order they are painted in render/bubbles */
export const SAYS = ['chat', 'cross', 'heart', 'tune'] as const;
export type Say = (typeof SAYS)[number];

/** Exactly where someone is and how far they lean forward, when they are not just standing on the ground */
export type Pose = (b: Being, time: number) => { x: number; y: number; z: number; pitch?: number; a?: number };
/** Something that many are at together: what each of them does next, or null when it is over for them */
export interface Party {
  guests: Being[];
  next(b: Being): Task | null;
}
/** The next thing to do: go somewhere, and then be busy for a while */
export interface Task {
  /** begin right here, wherever they were */
  from?: Pt;
  route?: Pt[];
  /** units a second */
  pace?: number;
  act?: Act;
  time?: number;
  /** a point to turn to on arrival */
  face?: Pt;
  /** out of sight once there, having gone in through a door */
  inside?: boolean;
  /** on horseback, say */
  look?: Look;
  /** for those with wings: how high over the ground, there and on the way */
  up?: number;
  pose?: Pose;
  /** in the hand all the while, on the way there too */
  kit?: Kit;
  /** goes on for as long as this is so, whatever `time` says */
  hold?: () => boolean;
}
/**
 * Anyone who moves about, person or animal. They all walk, turn and keep apart in the same way; only `next`, which
 * decides what to do, differs from one to another.
 */
export interface Being {
  id: string;
  look: Look;
  s: number;
  x: number;
  z: number;
  /** heading, 0 is +z */
  a: number;
  size: number;
  /** colours of the parts that differ from one to another */
  tints: [string, string, string];
  next(b: Being): Task;
  /** height over the ground now, and where it is going */
  up?: number;
  rise?: number;
  /** walks on top of something, at this height */
  level?(x: number, z: number): number;
  /** has to stay in here, however much the others push */
  within?(x: number, z: number): boolean;
  pose?: Pose;
  route: Pt[];
  /** how near the next point it has been, and for how long it has come no nearer */
  jam: [near: number, time: number];
  pace: number;
  /** how fast it turns when that is slower than others do */
  turn?: number;
  act: Act;
  time: number;
  face?: Pt;
  kit?: Kit;
  hold?: () => boolean;
  inside: boolean;
  /** something came up: stop for so many seconds, turn to a point, and then go on */
  halt?: { time: number; act: Act; face: Pt };
  say?: { what: Say; time: number };
  /** speed right now, how far into its stride, and how much it has settled into `act` */
  v: number;
  step: number;
  settled: number;
  /** 0 to 1 while appearing, and back again once `leaving` or inside */
  here: number;
  leaving?: boolean;
}
export const being = (b: Pick<Being, 'id' | 'look' | 's' | 'x' | 'z' | 'a' | 'size' | 'tints' | 'next'>): Being => ({
  ...b,
  route: [],
  jam: [Infinity, 0],
  pace: 1,
  act: 'stand',
  time: 0,
  inside: false,
  v: 0,
  step: 0,
  settled: 0,
  here: 0,
});

const turnTo = (b: Being, x: number, z: number, most: number) => {
  const d = Math.atan2(x - b.x, z - b.z) - b.a,
    off = Math.atan2(Math.sin(d), Math.cos(d));
  b.a += Math.max(-most, Math.min(most, off));
  return Math.abs(off);
};
/** Drop everything and do this instead */
export function give(b: Being, t: Task) {
  if (t.from) [b.x, b.z] = t.from;
  b.pose = t.pose;
  b.route = t.route?.slice() ?? [];
  b.jam = [Infinity, 0];
  b.pace = t.pace ?? 1;
  b.act = t.act ?? 'stand';
  b.time = t.time ?? 0;
  b.face = t.face;
  b.kit = t.kit;
  b.hold = t.hold;
  b.inside = t.inside ?? false;
  if (t.look) b.look = t.look;
  if (t.up !== undefined) b.rise = t.up;
}
export const busyWith = (b: Being) => b.halt?.act ?? b.act;
/** Can be met and spoken to */
export const out = (b: Being) => b.here > 0.9 && !b.leaving && !b.inside;

/** How fast the legs go for the way that is covered. The longer they are, the fewer steps it takes. */
const STRIDE: Partial<Record<Look, number>> = {
  rider: 3.5,
  horse: 3.5,
  stag: 4.6,
  doe: 4.6,
  cow: 4.2,
  cob: 3.5,
  goat: 6,
};
/** Move everyone on. Returns those who are still there. */
export function live(all: Being[], dt: number): Being[] {
  for (const b of all) {
    const hidden = b.leaving || (b.inside && !b.route.length);
    b.here = Math.max(0, Math.min(1, b.here + (hidden ? -dt : dt) * 2.5));
    if (b.leaving) continue;
    if (b.say && (b.say.time -= dt) <= 0) delete b.say;
    const to = b.route[0];
    let want = 0;
    if (b.halt) {
      turnTo(b, ...b.halt.face, dt * 5);
      if ((b.halt.time -= dt) <= 0) delete b.halt;
    } else if (to) {
      const far = Math.hypot(to[0] - b.x, to[1] - b.z),
        last = b.route.length === 1;
      // whoever had to push their way out goes on doing so for a few steps, see `apart`
      if (far < b.jam[0] - 0.02) b.jam = [far, stuck(b) ? Math.min(b.jam[1], STUCK + 2) - dt : 0];
      else b.jam[1] += dt;
      // close enough, when somebody else is in the way and no corner is cut
      if (far < (last ? 0.12 : 0.45) || (b.jam[1] > 1.5 && far < 1.2 && (last || clear([b.x, b.z], b.route[1]!)))) {
        b.route.shift();
        b.jam = [Infinity, 0];
      } else {
        const off = turnTo(b, ...to, dt * (b.turn ?? 4.5));
        want = off > 1.2 ? 0 : b.pace * Math.cos(off) * (last ? Math.min(1, 0.25 + far) : 1);
      }
    } else {
      if (b.face) turnTo(b, ...b.face, dt * 3);
      b.time -= dt;
      if (b.time <= 0 && !b.hold?.()) give(b, b.next(b));
    }
    if (b.rise !== undefined) {
      // up at once, and down to land at the very end
      const left = to ? Math.hypot(to[0] - b.x, to[1] - b.z) : 0,
        high = b.route.length ? Math.max(b.rise, Math.min(left * 0.8, b.look === 'moth' ? 0 : 3.5)) : b.rise;
      b.up = mix(b.up ?? 0, high, Math.min(1, dt * (b.look === 'moth' ? 1.2 : 2.2)));
      if (b.up < 0.02) b.up = 0;
    }
    b.v = mix(b.v, want, Math.min(1, dt * 7));
    b.settled = mix(b.settled, b.route.length && !b.halt ? 0 : 1, Math.min(1, dt * 5));
    b.x += Math.sin(b.a) * b.v * dt;
    b.z += Math.cos(b.a) * b.v * dt;
    b.step += (b.v * dt * (STRIDE[b.look] ?? 7)) / b.size;
  }
  apart(all, dt);
  return all.filter((b) => b.here > 0 || !b.leaving);
}
const STUCK = 3,
  stuck = (b: Being) => b.route.length > 0 && b.jam[1] > STUCK;
/** Nobody stands inside anybody else. Whoever is walking gives way. */
function apart(all: Being[], dt: number) {
  const cells = new Map<number, Being[]>();
  for (const b of all) {
    if (b.here < 0.5 || b.up || b.level || b.pose) continue;
    const i = Math.floor(b.x),
      j = Math.floor(b.z);
    for (let p = -1; p < 2; p++)
      for (let q = -1; q < 2; q++)
        for (const o of cells.get((i + p) * 4096 + j + q) ?? []) {
          const x = b.x - o.x,
            z = b.z - o.z,
            d = Math.hypot(x, z) || 0.01,
            room = 0.3 * (girth(b) + girth(o));
          if (d >= room) continue;
          const push = ((room - d) / d) * Math.min(1, dt * 5) * 0.5,
            // unless they are stuck between those who stand there: then it is the others who have to move
            [p1, p2] =
              stuck(b) !== stuck(o)
                ? [+!stuck(b), +!stuck(o)]
                : [b.v > 0.1 || o.v < 0.1 ? 1 : 0, o.v > 0.1 || b.v < 0.1 ? 1 : 0];
          shove(b, x * push * p1, z * push * p1);
          shove(o, -x * push * p2, -z * push * p2);
        }
    const k = i * 4096 + j;
    if (cells.has(k)) cells.get(k)!.push(b);
    else cells.set(k, [b]);
  }
}
function shove(b: Being, x: number, z: number) {
  if (b.within?.(b.x + x, b.z + z) === false) return;
  b.x += x;
  b.z += z;
}
const GIRTH: Partial<Record<Look, number>> = {
  ...{
    sheep: 1.2,
    rider: 1.5,
    horse: 1.5,
    stag: 1.5,
    doe: 1.5,
    dog: 0.5,
    cat: 0.5,
    cow: 1.75,
    cob: 1.7,
    pig: 1,
    goat: 0.95,
  },
};
const girth = (b: Being) => (GIRTH[b.look] ?? 0.8) * b.size;
