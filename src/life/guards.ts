import type { Pt } from '../core/types';
import { rng } from '../core/math';
import { GATE, beside, runs, type Fort } from '../world/fort';
import type { Thing } from '../world/rules';
import { run } from '../state';
import { being, type Being, type Task } from './being';

const TABARD = ['#d26a58', '#6f9ab5', '#dda94e', '#8f7fb5'],
  SKIN = ['#f3cdb0', '#d29c74', '#a9744f', '#e8b894', '#7d5439'],
  r = Math.random;
/** What each one is set to do. Looked up anew, since the wall may have changed. */
const posts = new Map<string, () => Task>();
const next = (b: Being) => posts.get(b.id)?.() ?? { time: 5 };

/** Two at every gate, some up on the wall, and one in the yard who trains */
export function guards(forts: Fort[], things: Thing[], old: Map<string, Being>): Being[] {
  posts.clear();
  const out: Being[] = [];
  for (const f of forts) {
    const s = f.wall.s,
      q = rng(s + 3);
    const add = (name: string, at: Pt, task: () => Task, level?: Being['level']) => {
      const id = 'g' + s + '_' + name,
        was = old.get(id),
        skin = SKIN[Math.floor(q() * SKIN.length)]!;
      posts.set(id, task);
      // whoever stood somewhere else is posted anew
      if (was && Math.hypot(was.x - at[0], was.z - at[1]) > 14)
        Object.assign(was, { x: at[0], z: at[1], route: [], here: 0 });
      const b =
        was ??
        being({
          id,
          look: 'guard',
          s: s + out.length,
          x: at[0],
          z: at[1],
          a: q() * 6,
          size: 1,
          tints: [TABARD[s % 4]!, '#aab4bb', skin],
          next,
        });
      b.level = level;
      if (was && level) Object.assign(b, { x: at[0], z: at[1], route: [] });
      out.push(b);
    };
    f.sides.forEach((side, i) => {
      side.gates.forEach((g, k) => {
        for (const e of [-1, 1]) {
          const at = beside(side, g.at + e * (GATE - 0.35), 1.45),
            face = beside(side, g.at + e * GATE, 6);
          add(`gate${i}_${k}_${e}`, at, () => ({
            route: [at],
            pace: 0.8,
            act: r() < 0.12 ? 'talk' : 'stand',
            time: 8 + r() * 16,
            face: r() < 0.8 ? face : beside(side, g.at, 1.5),
          }));
        }
      });
      if (f.wood || side.len < 6.5 || out.length > 26 || i % 2) return;
      // back and forth along the walk, from one tower to the next
      const [from, to] = runs(f, side).reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a), [0, 0]),
        [lo, hi] = [from + 0.5, to - 0.4];
      if (hi - lo < 2) return;
      const walk = (x: number, z: number) => {
        const t =
          ((x - side.a[0]) * (side.b[0] - side.a[0]) + (z - side.a[1]) * (side.b[1] - side.a[1])) / side.len ** 2;
        return side.ya + (side.yb - side.ya) * t + 0.09;
      };
      add(
        'wall' + i,
        beside(side, lo + q() * (hi - lo), -0.12),
        () => {
          const u = lo + r() * (hi - lo);
          return {
            route: [beside(side, u, -0.12)],
            pace: 0.75,
            act: 'stand',
            time: (run.light === 2 ? 3 : 5) + r() * 9,
            face: beside(side, u + r() * 2 - 1, 5),
          };
        },
        walk,
      );
    });
    const dummy = things.find((t) => t.what === 'dummy' && t.s === s);
    if (dummy) {
      const at: Pt = [dummy.x + Math.sin(dummy.a) * 0.75, dummy.z + Math.cos(dummy.a) * 0.75];
      add('yard', at, () => ({
        route: [at],
        pace: 0.9,
        act: run.light === 2 || r() < 0.3 ? 'stand' : 'craft',
        time: 6 + r() * 10,
        face: [dummy.x, dummy.z],
      }));
    }
  }
  return out;
}
