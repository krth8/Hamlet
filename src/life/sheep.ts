import { H, W, samp } from '../core/grid';
import { rng } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { edge, within } from '../core/yards';
import { spots } from '../world/place';
import type { Herd, Thing } from '../world/rules';
import { run } from '../state';
import { being, type Being, type Task } from './being';

/** What each flock knows, by yard */
const flocks = new Map<number, { herd: Herd; things: Thing[] }>();
export const forgetFlocks = () => flocks.clear();

const WOOL = ['#f6eee0', '#f0e6d4', '#faf4e8', '#e9dcc6'];
const flockOf = (b: Being) => +b.id.slice(1).split('_')[0]!;

/** Can a sheep stand here? */
function fits({ herd, things }: { herd: Herd; things: Thing[] }, x: number, z: number) {
  const p = herd.area.p;
  return (
    within(p, x, z) &&
    edge(p, x, z) > 0.45 &&
    samp(H, x, z) > Math.max(0.1, samp(W, x, z) + 0.02) &&
    !st.houses.some((h) => outside(h, x, z) < 0.4) &&
    !things.some((t) => Math.hypot(t.x - x, t.z - z) < (t.what === 'hay' ? 1.15 : 0.7))
  );
}
/** Room to be pushed about in, a little wider than where they choose to stand */
const penned = (b: Being) => (x: number, z: number) => {
  const p = flocks.get(flockOf(b))?.herd.area.p;
  return !p || (within(p, x, z) && edge(p, x, z) > 0.3);
};
function straight(f: { herd: Herd; things: Thing[] }, [a, b]: Pt, [c, d]: Pt) {
  const n = Math.ceil(Math.hypot(c - a, d - b) / 0.4);
  for (let i = 1; i <= n; i++) if (!fits(f, a + ((c - a) * i) / n, b + ((d - b) * i) / n)) return false;
  return true;
}

function next(b: Being): Task {
  const f = flocks.get(flockOf(b))!,
    r = Math.random,
    home = f.herd.home,
    at: Pt = [b.x, b.z],
    /** the first of some places nearby that it can walk straight to */
    find = (x: number, z: number, near: number, far: number): Pt[] => {
      for (let i = 0; i < 9; i++) {
        const a = r() * 6.283,
          d = near + r() * (far - near),
          p: Pt = [x + Math.cos(a) * d, z + Math.sin(a) * d];
        if (straight(f, at, p)) return [p];
      }
      return [];
    };
  // at night, and when it rains, they lie down together by the barn
  if (run.light === 2 || run.rain) {
    const close = Math.hypot(b.x - home[0], b.z - home[1]) < 3.4;
    return { route: close ? [] : find(...home, 0.9, 3), act: 'rest', time: 8 + r() * 14 };
  }
  const mood = r();
  if (mood < 0.1) return { route: find(...home, 0.75, 1), pace: 0.7, act: 'eat', time: 4 + r() * 4, face: home };
  if (mood < 0.72) return { route: find(...at, 0.4, 1.3), pace: 0.35, act: 'eat', time: 3 + r() * 6 };
  if (mood < 0.84) return { act: 'stand', time: 2 + r() * 3 };
  if (mood < 0.9) return { act: 'rest', time: 8 + r() * 10 };
  // off to somewhere in the middle of the others
  const p = f.herd.area.p[Math.floor(r() * f.herd.area.p.length)]!,
    k = 0.25 + r() * 0.5;
  return {
    route: find(home[0] + (p[0] - home[0]) * k, home[1] + (p[1] - home[1]) * k, 0, 1.6),
    pace: 0.75,
    act: 'eat',
    time: 3,
  };
}

/** The sheep there should be. Those already there stay where they are. */
export function sheep(herds: Herd[], things: Thing[], old: Map<string, Being>): Being[] {
  return herds.flatMap((herd) => {
    const s = herd.area.yard.s,
      f = { herd, things: things.filter((t) => within(herd.area.p, t.x, t.z)) },
      r = rng(s),
      start = spots(herd.area, herd.n * 3, 0.7, r).filter((p) => fits(f, ...p));
    flocks.set(s, f);
    return Array.from({ length: herd.n }, (_, i) => {
      const id = 's' + s + '_' + i,
        was = old.get(id),
        [x, z] = start[i] ?? herd.home;
      if (was) {
        if (!fits(f, was.x, was.z)) Object.assign(was, { x, z, route: [], here: 0 });
        return was;
      }
      const lamb = i % 4 === 3,
        dark = r() < 0.12;
      const b = being({
        id,
        look: 'sheep',
        s: s + i,
        x,
        z,
        a: r() * 6.283,
        size: lamb ? 0.62 : 0.9 + r() * 0.2,
        tints: [
          dark ? '#6f6058' : WOOL[Math.floor(r() * WOOL.length)]!,
          dark || r() < 0.4 ? '#4a4038' : '#e6d2b8',
          '#fff',
        ],
        next,
      });
      b.within = penned(b);
      return b;
    });
  });
}
/** Something startled them: they trot off, away from it */
export function startle(all: Being[], x: number, z: number, reach = 2.6) {
  for (const b of all) {
    if (b.look !== 'sheep' || Math.hypot(b.x - x, b.z - z) > reach) continue;
    const f = flocks.get(flockOf(b))!,
      from = Math.atan2(b.x - x, b.z - z);
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const p: Pt = [b.x + Math.sin(from + off) * 2.4, b.z + Math.cos(from + off) * 2.4];
      if (!straight(f, [b.x, b.z], p)) continue;
      Object.assign(b, { route: [p], pace: 2.1, act: 'stand', time: 1.5 + Math.random() * 2, face: [x, z] });
      break;
    }
  }
}
