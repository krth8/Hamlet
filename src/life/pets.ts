import { hash, pick, rng } from '../core/math';
import type { Pt } from '../core/types';
import { plans } from '../generators/build';
import { clear, doors, route, spot } from '../world/roads';
import { run, touch } from '../state';
import { being, out, type Being, type Task } from './being';

const r = Math.random,
  MOST = touch ? 8 : 16;
/** Where each belongs, and whom it goes with */
const kept = new Map<string, { home: Pt; owner?: Being }>();

const about = (b: Being, [x, z]: Pt, reach: number): Pt | null => {
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.283,
      d = 0.5 + r() * reach,
      p: Pt = [x + Math.cos(a) * d, z + Math.sin(a) * d];
    if (clear([b.x, b.z], p)) return p;
  }
  return null;
};
/** At the heels of whoever it belongs to, and else about the house */
function heel(b: Being): Task {
  const { home, owner: o } = kept.get(b.id)!,
    at: Pt = [b.x, b.z],
    lost = Math.hypot(home[0] - b.x, home[1] - b.z);
  if (o && out(o) && o.look !== 'rider' && Math.hypot(o.x - home[0], o.z - home[1]) < 45) {
    const far = Math.hypot(o.x - b.x, o.z - b.z),
      side = b.s % 2 ? 0.6 : -0.6,
      p: Pt = [o.x - Math.sin(o.a) * 0.5 + Math.cos(o.a) * side, o.z - Math.cos(o.a) * 0.5 - Math.sin(o.a) * side];
    if (far > 1.5) {
      const pace = Math.min(2.8, 0.9 + far * 0.45);
      if (clear(at, p)) return { route: [p], pace, time: 0.1 };
      const way = route(spot(...at), spot(o.x, o.z));
      if (way) return { route: way.slice(0, 8), pace, time: 0.1 };
    }
    // they sit, or work: time for a sniff, or a nap
    if (o.route.length || o.v > 0.2) return { act: 'stand', time: 0.3 };
    if (r() < 0.4) {
      const q = about(b, [o.x, o.z], 1.4);
      if (q) return { route: [q], pace: 1, act: 'eat', time: 1 + r() * 2 };
    }
    return { act: r() < 0.6 ? 'rest' : 'stand', time: 3 + r() * 4 };
  }
  if (lost > 5) {
    const way = clear(at, home) ? [home] : route(spot(...at), spot(...home));
    if (way) return { route: way, pace: 1.7, time: 0.5 };
  }
  return linger(b);
}
/** Mostly asleep on the doorstep */
function linger(b: Being): Task {
  const { home } = kept.get(b.id)!;
  if (r() < (run.light === 2 ? 0.1 : 0.4)) {
    const q = about(b, home, 2.6);
    if (q) return { route: [q], pace: 0.8, act: r() < 0.5 ? 'eat' : 'stand', time: 2 + r() * 4 };
  }
  return { act: r() < 0.7 ? 'rest' : 'stand', time: 8 + r() * 14 };
}

const COATS = [
    ['#a9764a', '#efe0c4'],
    ['#4e443c', '#d9c4a2'],
    ['#d9c8a8', '#f6efdf'],
    ['#8a8178', '#e9e2d4'],
  ],
  FURS = [
    ['#8d8a86', '#efe8da'],
    ['#d08c52', '#f6e6cd'],
    ['#4a423c', '#efe8da'],
    ['#efe6d6', '#e9c9b4'],
  ];
/** A dog in some houses and a cat in others. `folk` are those who live there. */
export function pets(old: Map<string, Being>, folk: Being[]): Being[] {
  kept.clear();
  const list: Being[] = [];
  for (const d of doors) {
    const s = d.h!.s,
      luck = hash(s, 31),
      kind = plans.get(s)!.kind,
      dog = luck < 0.3;
    if (list.length >= MOST || (!dog && luck > 0.55) || kind === 'barn' || kind === 'shed') continue;
    const id = (dog ? 'k' : 'c') + s,
      q = rng(s + 9),
      home: Pt = [d.x, d.z],
      family = folk.filter((b) => b.id.startsWith('p' + s + '_')),
      child = family.find((b) => b.size < 0.8);
    kept.set(id, { home, owner: q() < 0.5 ? (child ?? family[0]) : family[0] });
    const was = old.get(id),
      [coat, belly] = pick(dog ? COATS : FURS, q) as [string, string];
    list.push(
      was ??
        being({
          id,
          look: dog ? 'dog' : 'cat',
          s,
          x: d.x + (q() - 0.5) * 0.7,
          z: d.z + (q() - 0.5) * 0.7,
          a: q() * 6,
          size: 0.9 + q() * 0.2,
          tints: [coat, belly, '#fff'],
          next: dog ? heel : linger,
        }),
    );
  }
  return list;
}
