import { groundAt } from '../core/grid';
import { hash } from '../core/math';
import { outside } from '../core/terrain';
import type { House } from '../core/types';
import { BARN, CHAPEL, KEEP, MILL } from '../core/uses';
import { st } from '../core/village';
import { panes, type Pane } from '../generators/fittings';
import { plans } from '../generators/build';
import { shade } from '../world/nature';
import { run, touch } from '../state';
import { being, type Act, type Being } from './being';
import { CLOTH, HEADS, SKIN } from './dress';

/**
 * Lines of washing between the windows of neighbours. Someone leans out and pulls at the line, and the clothes go out
 * over the street one after the other. When they are dry, or it starts to rain, they come in the same way.
 */
export interface Line {
  key: string;
  a: Pane;
  b: Pane;
  long: number;
  /** how far it has been pulled out, and how far it can be */
  out: number;
  full: number;
  /** 1 while it goes out and -1 while it comes in */
  way: -1 | 0 | 1;
  /** seconds until the next thing happens */
  wait: number;
  /** at the window with the washing, and at the one across the street */
  who: (Leaner | null)[];
  ropes: Being[];
  wash: Being[];
}
interface Leaner {
  b: Being;
  /** how far out of the window */
  lean: number;
  stay: number;
}
const MOST = touch ? 8 : 16,
  /** between one piece and the next, and from the wall to the nearest */
  GAP = 0.68,
  NEAR = 0.55,
  /** of the window */
  LOW = 0.16,
  REACH = 0.3,
  r = Math.random,
  LINEN = ['#f3ead6', '#f6f0e2', '#c9d7dc', '#e7c9a4', '#d99a86', '#9db8c4', '#c4cf9f', '#e6bf6c'];
let lines: Line[] = [],
  fresh: Being[] = [],
  clock = 0,
  count = 0;

/** Pairs of windows that look at each other over a street, no more than one for each house */
export function pairs(): { a: Pane; b: Pane; key: string }[] {
  const dwell = st.houses.filter((h) => {
      const p = plans.get(h.s);
      return p && !h.r && ![BARN, CHAPEL, KEEP, MILL].includes(p.use) && p.kind !== 'barn' && panes.get(h.s)?.length;
    }),
    found: { a: Pane; b: Pane; cost: number; hs: [House, House] }[] = [];
  dwell.forEach((h, i) => {
    for (const o of dwell.slice(i + 1)) {
      if (Math.hypot(h.x - o.x, h.z - o.z) > 13 || hash(Math.min(h.s, o.s), Math.max(h.s, o.s) % 997) > 0.8) continue;
      let best: (typeof found)[number] | null = null;
      for (const a of panes.get(h.s)!)
        for (const b of panes.get(o.s)!) {
          const [x, z] = [b.x - a.x, b.z - a.z],
            l = Math.hypot(x, z),
            up = Math.abs(a.y - b.y);
          if (l < 2.3 || l > 6.8 || up > 0.9) continue;
          const straight = Math.min(a.nx * x + a.nz * z, -b.nx * x - b.nz * z) / l,
            cost = l + up * 2 + (1 - straight) * 6;
          if (straight < 0.84 || (best && cost >= best.cost) || !free(a, b)) continue;
          best = { a, b, cost, hs: [h, o] };
        }
      if (best) found.push(best);
    }
  });
  const taken = new Set<House>();
  return found
    .sort((p, q) => p.cost - q.cost)
    .filter(({ hs }) => {
      if (hs.some((h) => taken.has(h))) return false;
      hs.forEach((h) => taken.add(h));
      return true;
    })
    .slice(0, MOST)
    .map(({ a, b }) => ({
      a,
      b,
      key: [a, b].map((p) => [p.x, p.y, p.z].map((v) => v.toFixed(1)).join()).join(),
    }));
}
/** Nothing in the way, and high enough over whoever goes by below */
function free(a: Pane, b: Pane) {
  for (let i = 1; i < 12; i++) {
    const t = i / 12,
      x = a.x + (b.x - a.x) * t,
      z = a.z + (b.z - a.z) * t;
    if (a.y + (b.y - a.y) * t - groundAt(x, z) < 2.5) return false;
    if (shade(x, z) > 0.5 || st.houses.some((h) => outside(h, x, z) < 0.02)) return false;
  }
  return true;
}

/** A place on a line, `far` out from the first window. It hangs a little. */
function on(o: Line, far: number) {
  const t = far / o.long,
    { a, b } = o;
  return {
    x: a.x + a.nx * 0.2 * (1 - t) + (b.x + b.nx * 0.2 - a.x) * t,
    y: a.y - LOW + (b.y - a.y) * t - 0.28 * t * (1 - t) * o.long,
    z: a.z + a.nz * 0.2 * (1 - t) + (b.z + b.nz * 0.2 - a.z) * t,
  };
}
const make = (look: Being['look'], s: number, tint: string, second = tint) => {
  const b = being({
    id: 'w' + ++count,
    look,
    s,
    x: 0,
    z: 0,
    a: 0,
    size: 1,
    tints: [tint, second, second],
    next: () => ({ time: Infinity }),
  });
  b.time = Infinity;
  return b;
};
function hang(a: Pane, b: Pane, key: string): Line {
  const s = Math.round(Math.abs(a.x * 31 + a.z * 77)),
    long = Math.hypot(b.x + b.nx * 0.2 - a.x - a.nx * 0.2, b.z + b.nz * 0.2 - a.z - a.nz * 0.2),
    o: Line = {
      ...{ key, a, b, long, out: 0, way: 0, wait: 6 + r() * 25, who: [null, null], ropes: [], wash: [] },
      full: long - NEAR,
    };
  const [p, q] = [on(o, 0), on(o, long)],
    a0 = Math.atan2(q.x - p.x, q.z - p.z),
    [x, z] = [(p.x + q.x) / 2, (p.z + q.z) / 2];
  // it runs over a wheel at each end and back again
  for (const high of [0, 0.09]) {
    const b = make('string', s, '#e6d9bd');
    Object.assign(b, { x, z, up: p.y - groundAt(p.x, p.z), size: Math.hypot(long, q.y - p.y) });
    b.pose = () => ({
      ...{ x: p.x, z: p.z, a: a0, pitch: -Math.atan2(q.y - p.y, long) },
      y: groundAt(p.x, p.z) + high,
    });
    o.ropes.push(b);
  }
  const n = Math.max(1, Math.floor((o.full - NEAR) / GAP) + 1);
  for (let i = 0; i < n; i++) {
    const b = make('wash', s + i * 7, LINEN[Math.floor(hash(s, i) * LINEN.length)]!);
    // which of the shapes in render/figures
    b.step = 1 + Math.floor(hash(i, s) * 4);
    b.inside = true;
    b.pose = () => {
      const at = on(o, Math.max(0.1, o.out - i * GAP));
      return { x: at.x, y: groundAt(at.x, at.z), z: at.z, a: a0 };
    };
    o.wash.push(b);
  }
  return o;
}
/** Someone comes to the window */
function lean(o: Line, k: 0 | 1): Leaner {
  const p = k ? o.b : o.a,
    s = Math.round(Math.abs(p.x * 53 + p.z * 19)),
    b = make(hash(s, 3) < 0.7 ? 'dress' : 'cap', s, CLOTH[s % CLOTH.length]!),
    l: Leaner = { b, lean: 0, stay: 3 };
  b.tints = [CLOTH[s % CLOTH.length]!, HEADS[s % HEADS.length]!, SKIN[s % SKIN.length]!];
  b.a = Math.atan2(p.nx, p.nz);
  b.pose = () => {
    // the feet stay on the floor inside
    const e = l.lean * l.lean * (3 - 2 * l.lean),
      far = -0.9 + e * 0.72;
    return { x: p.x + p.nx * far, y: p.y - 0.6, z: p.z + p.nz * far, a: b.a, pitch: 0.12 + e * 0.36 };
  };
  Object.assign(b, { x: p.x + p.nx * 0.2, z: p.z + p.nz * 0.2, here: 1 });
  o.who[k] = l;
  fresh.push(b);
  return l;
}

/** The village may have changed. Lines that can hang where they did stay as they are. */
export function keepWash(): Being[] {
  const first = !lines.length;
  lines = pairs().map(({ a, b, key }) => {
    const was = lines.find((o) => o.key === key);
    if (was) return was;
    const o = hang(a, b, key);
    // when we come to a village some of it is out already
    if (first && run.light < 2 && !run.rain && hash(Math.round(a.x * 9), Math.round(a.z * 9)) < 0.6)
      Object.assign(o, { out: o.full, wait: 20 + r() * 80 });
    return o;
  });
  return all();
}
const all = () => lines.flatMap((o) => [...o.ropes, ...o.wash, ...o.who.flatMap((w) => (w ? [w.b] : []))]);
export function forgetWash() {
  lines = [];
  fresh = [];
}
export const washing = (): readonly Line[] => lines;
export function stepWash(beings: Being[], dt: number) {
  clock += dt;
  const bad = run.rain || run.light === 2;
  for (const o of lines) {
    // nobody leaves it out in the rain, though it may take them a moment to notice
    if (bad && o.out && !o.way) o.wait = Math.min(o.wait, 1 + (o.long % 1) * 6);
    if ((o.wait -= dt) <= 0 && !o.way) {
      if (o.out) o.way = -1;
      else if (!bad) o.way = 1;
    }
    if (bad && o.way > 0) o.way = -1;
    const her = o.way ? (o.who[0] ?? lean(o, 0)) : o.who[0];
    if (o.way && her) {
      her.stay = 3 + r() * 5;
      if (her.lean > 0.95) {
        // hand over hand
        o.out += o.way * dt * (bad ? 0.75 : 0.42) * (0.25 + 1.1 * Math.max(0, Math.sin(clock * 3.6)));
        if (o.out >= o.full || o.out <= 0) {
          o.out = Math.max(0, Math.min(o.full, o.out));
          o.way = 0;
          o.wait = o.out ? 70 + r() * 90 : 40 + r() * 80;
          // a word with the neighbour, now that they are at it
          if (!bad && r() < 0.45) {
            her.stay = 12 + r() * 9;
            (o.who[1] ?? lean(o, 1)).stay = her.stay - 1.5;
          }
        }
      }
    }
    o.who.forEach((w, k) => {
      if (!w) return;
      const works = !k && !!o.way,
        both = o.who.every((q) => q && q.lean > 0.8);
      if (!works) w.stay -= dt;
      w.lean = Math.max(0, Math.min(1, w.lean + (w.stay > 0 ? dt : -dt) * 1.4));
      const act: Act = works ? 'haul' : both ? 'talk' : 'stand';
      if (w.b.act !== act) Object.assign(w.b, { act, settled: 0 });
      if (!w.b.say && w.lean > 0.9 && r() < dt * (both ? 0.35 : 0.1))
        w.b.say = { what: both ? (r() < 0.75 ? 'chat' : 'heart') : 'tune', time: 1.8 };
      if (w.stay <= 0 && !w.lean) {
        w.b.leaving = true;
        // out of sight at once, being indoors
        w.b.here = 0;
        o.who[k] = null;
      }
    });
    o.wash.forEach((b, i) => {
      const far = o.out - i * GAP;
      b.inside = far < NEAR * 0.8;
      const at = on(o, Math.max(0.1, far));
      Object.assign(b, { x: at.x, z: at.z, up: at.y - groundAt(at.x, at.z) });
    });
  }
  beings.push(...fresh.filter((b) => !beings.includes(b)));
  fresh = [];
}
