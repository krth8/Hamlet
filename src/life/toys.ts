import { groundAt } from '../core/grid';
import { mix } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt } from '../core/types';
import { housesBy, wet } from '../world/roads';
import { run, touch } from '../state';
import { being, out, type Being, type Look, type Pose } from './being';

/**
 * What people play with: balls of snow, snowmen and kites. They follow from what someone is doing, so nobody has to clear
 * up after them.
 */
let toys: Being[] = [],
  /** those that nobody has heard of yet */
  fresh: Being[] = [],
  count = 0;
const r = Math.random,
  WHITE = '#dbe8f7';
function toy(look: Look, x: number, z: number, tint: string, size: number, pose: Pose, second = tint): Being {
  const b = being({
    id: 't' + ++count,
    look,
    s: count,
    x,
    z,
    a: 0,
    size,
    tints: [tint, second, second],
    next: () => ({ time: Infinity }),
  });
  Object.assign(b, { pose, time: Infinity });
  toys.push(b);
  fresh.push(b);
  return b;
}

/* ---- snowmen ---- */
/** The three balls, from the ground up. Known to render/figures. */
export const TIERS = [0.27, 0.2, 0.145] as const;
export interface Snowman {
  b: Being;
  /** how many balls there are, and 4 once it has a face and a hat */
  tier: number;
  /** seconds since anyone did something about it */
  left: number;
}
let men: Snowman[] = [];
const MEN = touch ? 4 : 7;
/** Begin a new one, unless there are enough of them or one stands close by */
export function newSnowman(x: number, z: number, face: number): Snowman | null {
  if (men.length >= MEN || men.some((m) => Math.hypot(m.b.x - x, m.b.z - z) < 5)) return null;
  const y = groundAt(x, z) - 0.04,
    b = toy('snowman', x, z, ['#a8483c', '#48708a', '#c08a35'][count % 3]!, 1, () => ({ x, y, z, a: face })),
    m = { b, tier: 0, left: 0 };
  b.here = 1;
  men.push(m);
  return m;
}
/** The next ball is in place, or the face */
export function raise(m: Snowman) {
  m.tier = Math.min(4, m.tier + 1);
  m.left = 0;
}
function stand(m: Snowman, dt: number) {
  const { b } = m;
  m.left += dt;
  // spring takes it, and so does whoever gave up on it
  const gone = !run.winter || (m.tier < 4 && m.left > 40),
    to = gone ? 0 : m.tier;
  // `step` tells render/creatures how much of it there is
  b.step += Math.max(-dt * 0.45, Math.min(dt * 2.5, to - b.step));
  if (gone && b.step <= 0.01) b.leaving = true;
}

/* ---- balls ---- */
/** In what part of a throw the ball leaves the hand, and how many throws a second. Known to render/creatures. */
export const THROW = 0.75,
  RELEASE = 0.62;
/** Each says whether its ball is still in the air */
let flying: (() => boolean)[] = [];
function hurl(b: Being, all: Being[]) {
  const from: Pt = [b.x + Math.sin(b.a) * 0.25, b.z + Math.cos(b.a) * 0.25],
    miss = () => (r() - 0.5) * 0.7,
    to: Pt = [b.face![0] + miss(), b.face![1] + miss()],
    [ya, yb] = [groundAt(...from) + 0.95 * b.size, groundAt(...to) + 0.4],
    long = Math.max(0.3, Math.hypot(to[0] - from[0], to[1] - from[1]) / 7.5),
    since = run.time,
    at = () => Math.min(1, (run.time - since) / long),
    ball = toy('ball', ...from, WHITE, 1.15, () => {
      const k = at();
      return {
        x: mix(from[0], to[0], k),
        y: mix(ya, yb, k) + 4 * k * (1 - k) * 0.35 * long,
        z: mix(from[1], to[1], k),
      };
    });
  ball.here = 1;
  flying.push(() => {
    if (at() < 1) return true;
    ball.leaving = true;
    [ball.x, ball.z] = to;
    hit(b, to, all);
    return false;
  });
}
/** Whoever is hit jumps, and does not mind */
function hit(by: Being, [x, z]: Pt, all: Being[]) {
  const o = all.find(
    (q) => q !== by && q.size < 0.8 && q.id[0] === 'p' && out(q) && Math.hypot(q.x - x, q.z - z) < 0.5,
  );
  if (!o || o.halt || o.pose) return;
  o.halt = { time: 0.9, act: 'play', face: [by.x, by.z] };
  o.say = { what: r() < 0.5 ? 'cross' : 'heart', time: 1.2 };
}
/** Balls that are rolled along, by who does it */
const rolled = new Map<string, { b: Being; big: number; way: number }>();
function roll(who: Being, dt: number) {
  let q = rolled.get(who.id);
  if (!q) {
    q = { b: null!, big: 0.07, way: 0 };
    const own = q;
    q.b = toy('ball', who.x, who.z, WHITE, 1, () => {
      const far = 0.2 + own.big,
        [x, z] = [who.x + Math.sin(who.a) * far, who.z + Math.cos(who.a) * far];
      return { x, y: groundAt(x, z) + own.big * 0.85, z, a: who.a, pitch: own.way };
    });
    rolled.set(who.id, q);
  }
  const on = who.v * dt;
  q.big = Math.min(TIERS[0], q.big + on * 0.034);
  q.way += on / q.big;
  Object.assign(q.b, { x: who.x, z: who.z, size: q.big / 0.055 });
}

/* ---- hoops ---- */
/** Known to render/figures */
export const HOOP = 0.25;
const hoops = new Map<string, { b: Being; way: number }>();
/** It runs ahead of the stick, and wobbles */
function bowl(who: Being, dt: number) {
  let q = hoops.get(who.id);
  if (!q) {
    const own = { b: null! as Being, way: 0 };
    own.b = toy('hoop', who.x, who.z, '#a9794a', 1, () => {
      const far = 0.5 + Math.sin(own.way * 0.7) * 0.06,
        side = 0.1 + Math.sin(own.way * 0.43) * 0.05,
        x = who.x + Math.sin(who.a) * far - Math.cos(who.a) * side,
        z = who.z + Math.cos(who.a) * far + Math.sin(who.a) * side;
      return { x, y: groundAt(x, z) + HOOP, z, a: who.a + Math.sin(own.way * 0.9) * 0.12, pitch: own.way };
    });
    hoops.set(who.id, (q = own));
  }
  q.way += (who.v * dt) / HOOP;
  Object.assign(q.b, { x: who.x, z: who.z });
}

/* ---- kites ---- */
/** Where the wind goes, the same way as the rain and the snow */
const WIND: Pt = [0.94, 0.34],
  DYES = [
    ['#d0573f', '#f0d9a0'],
    ['#3f7fa0', '#f2e4c4'],
    ['#e0a030', '#b04a3a'],
    ['#7d9a4c', '#f2e4c4'],
    ['#8a5f98', '#edc26a'],
  ] as const;
interface Kite {
  b: Being;
  line: Being;
  /** 0 on the ground, 1 high up */
  lift: number;
}
const kites = new Map<string, Kite>();
/** No more of them than the sky has room for */
export const kiteRoom = () => kites.size < (touch ? 3 : 5);
/** Where someone with a kite looks */
export const downwind = (x: number, z: number): Pt => [x + WIND[0] * 9, z + WIND[1] * 9];
function fly(who: Being, dt: number, on: boolean) {
  let k = kites.get(who.id);
  if (!k) {
    if (!on) return;
    const [one, two] = DYES[Math.abs(who.s) % DYES.length]!,
      still = () => ({ x: who.x, y: groundAt(who.x, who.z), z: who.z });
    k = {
      b: toy('kite', who.x, who.z, one, 1.6, still, two),
      line: toy('string', who.x, who.z, '#efe6d2', 1, still),
      lift: 0,
    };
    kites.set(who.id, k);
  }
  k.lift = Math.max(0, Math.min(1, k.lift + (on ? dt / 6 : -dt / 2.5)));
  if (!on && !k.lift) {
    k.b.leaving = k.line.leaving = true;
    kites.delete(who.id);
    return;
  }
  const t = run.time,
    e = k.lift * k.lift * (3 - 2 * k.lift),
    s = who.s % 50,
    gust = Math.sin(t * 0.7 + s) + Math.sin(t * 1.9 + s * 2) * 0.4,
    side = (Math.sin(t * 0.45 + s * 3) * 1.5 + Math.sin(t * 1.3 + s) * 0.35) * e,
    far = 0.5 + e * (4.4 + gust * 0.35),
    ground = groundAt(who.x, who.z),
    hand = { x: who.x + Math.sin(who.a) * 0.24, y: ground + 0.92 * who.size, z: who.z + Math.cos(who.a) * 0.24 },
    x = hand.x + WIND[0] * far - WIND[1] * side,
    z = hand.z + WIND[1] * far + WIND[0] * side,
    high = 0.5 + e * (4.6 + gust * 0.45 - Math.abs(side) * 0.25),
    [dx, dy, dz] = [x - hand.x, ground + high - hand.y, z - hand.z],
    a = Math.atan2(-dx, -dz);
  // `up` lets the camera know that it is not on the ground
  Object.assign(k.b, {
    x,
    z,
    up: high,
    pose: () => ({ x, y: ground, z, a: a + Math.cos(t * 0.45 + s * 3) * 0.35, pitch: -0.4 - gust * 0.12 }),
  });
  Object.assign(k.line, {
    x: hand.x,
    z: hand.z,
    size: Math.hypot(dx, dy, dz),
    pose: () => ({ ...hand, a: Math.atan2(dx, dz), pitch: -Math.atan2(dy, Math.hypot(dx, dz)) }),
  });
}

/** Everything that is played with now, less what was built over */
export function keepToys(): Being[] {
  for (const m of men)
    if (wet(m.b.x, m.b.z) || housesBy(m.b.x, m.b.z).some((h) => outside(h, m.b.x, m.b.z) < 0.3)) m.b.leaving = true;
  men = men.filter((m) => !m.b.leaving);
  fresh = [];
  return toys.filter((b) => !b.leaving);
}
export function forgetToys() {
  toys = [];
  fresh = [];
  men = [];
  flying = [];
  rolled.clear();
  hoops.clear();
  kites.clear();
}
export function stepToys(all: Being[], dt: number) {
  const who = new Map<string, Being>();
  for (const b of all) {
    if (b.act === 'roll' && b.route.length && !b.halt && out(b)) {
      roll(b, dt);
      who.set(b.id, b);
    } else if (b.act === 'hoop' && out(b)) {
      bowl(b, dt);
      who.set(b.id, b);
    } else if (b.act === 'fly' && !b.route.length && out(b)) {
      fly(b, dt, true);
      who.set(b.id, b);
    } else if (b.act === 'throw' && !b.route.length && !b.halt && b.face && b.settled > 0.8 && out(b)) {
      // the same swing of the arm as in render/creatures
      const at = (run.time + ((b.s % 97) / 100) * 9) * THROW - RELEASE;
      if (Math.floor(at) !== Math.floor(at - dt * THROW)) hurl(b, all);
    }
  }
  for (const [id, q] of rolled)
    if (!who.has(id)) {
      q.b.leaving = true;
      rolled.delete(id);
    }
  for (const [id, q] of hoops)
    if (!who.has(id)) {
      q.b.leaving = true;
      hoops.delete(id);
    }
  if (kites.size) for (const b of all) if (kites.has(b.id) && !who.has(b.id)) fly(b, dt, false);
  for (const [id, k] of kites)
    if (!all.some((b) => b.id === id)) {
      k.b.leaving = k.line.leaving = true;
      kites.delete(id);
    }
  flying = flying.filter((f) => f());
  for (const m of men) stand(m, dt);
  all.push(...fresh);
  fresh = [];
  men = men.filter((m) => !m.b.leaving);
  toys = toys.filter((b) => !b.leaving);
}
