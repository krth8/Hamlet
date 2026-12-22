import { H, W, samp } from '../core/grid';
import { hash, pick, rng } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { plans } from '../generators/build';
import { clear, doors } from '../world/roads';
import { run } from '../state';
import { being, type Being, type Task } from './being';

const homes = new Map<string, Pt>(),
  r = Math.random;
let ducks = new Map<string, Being>();

/** Peck about in front of the house */
function peck(b: Being): Task {
  const home = homes.get(b.id)!;
  if (run.light === 2)
    return {
      route: clear([b.x, b.z], home) && Math.hypot(b.x - home[0], b.z - home[1]) > 1 ? [home] : [],
      act: 'rest',
      time: 10 + r() * 10,
    };
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.283,
      d = 0.5 + r() * (i < 3 ? 1 : 3),
      from = Math.hypot(b.x - home[0], b.z - home[1]) > 3 ? home : ([b.x, b.z] as Pt),
      p: Pt = [from[0] + Math.cos(a) * d, from[1] + Math.sin(a) * d];
    if (clear([b.x, b.z], p)) return { route: [p], pace: r() < 0.2 ? 1.6 : 0.6, act: 'eat', time: 1.5 + r() * 4 };
  }
  return { act: 'eat', time: 2 };
}
/** Ducks go south when the lakes freeze */
const deep = (x: number, z: number) =>
  !run.winter && samp(H, x, z) < -0.22 && samp(W, x, z) < 0.05 && !st.houses.some((h) => outside(h, x, z) < 0.7);
const swim = ([a, b]: Pt, [c, d]: Pt) => {
  const n = Math.ceil(Math.hypot(c - a, d - b) / 0.4);
  for (let i = 1; i <= n; i++) if (!deep(a + ((c - a) * i) / n, b + ((d - b) * i) / n)) return false;
  return true;
};
/** The first one chooses the way and the others come after in a row */
function paddle(b: Being): Task {
  const [flock, i] = b.id.split('_') as [string, string],
    ahead = ducks.get(flock + '_' + (+i - 1)),
    at: Pt = [b.x, b.z];
  if (ahead) {
    const p: Pt = [ahead.x - Math.sin(ahead.a) * 0.62, ahead.z - Math.cos(ahead.a) * 0.62],
      far = Math.hypot(p[0] - b.x, p[1] - b.z);
    if (far > 0.35 && swim(at, p)) return { route: [p], pace: far > 1.5 ? 1 : 0.6, time: 0.1 };
    return { act: r() < 0.3 ? 'eat' : 'stand', time: 0.6 + r() };
  }
  if (run.light === 2 && r() < 0.8) return { act: 'rest', time: 6 + r() * 8 };
  const home = homes.get(b.id)!;
  for (let k = 0; k < 8; k++) {
    const a = r() * 6.283,
      d = 1.5 + r() * 5,
      p: Pt = [home[0] + Math.cos(a) * d, home[1] + Math.sin(a) * d];
    if (swim(at, p)) return { route: [p], pace: 0.5, act: r() < 0.4 ? 'eat' : 'stand', time: 1 + r() * 5 };
  }
  return { act: 'eat', time: 3 };
}

/** Hens around farmhouses and ducks where there is calm water close to people */
export function fowl(old: Map<string, Being>): Being[] {
  homes.clear();
  const out: Being[] = [];
  const add = (
    id: string,
    look: 'hen' | 'duck',
    s: number,
    [x, z]: Pt,
    home: Pt,
    size: number,
    tints: Being['tints'],
  ) => {
    homes.set(id, home);
    const was = old.get(id),
      wrong = was && (look === 'duck' ? !deep(was.x, was.z) : st.houses.some((h) => outside(h, was.x, was.z) < 0.05));
    if (was && wrong) Object.assign(was, { x, z, route: [], here: 0 });
    out.push(was ?? being({ id, look, s, x, z, a: s % 6, size, tints, next: look === 'hen' ? peck : paddle }));
  };
  for (const d of doors) {
    const p = plans.get(d.h!.s)!;
    if (out.length > 40) break;
    if (p.kind !== 'barn' && (p.busy || p.garden < 0)) continue;
    const q = rng(d.h!.s + 5);
    for (let i = 0, n = 2 + Math.floor(q() * 3); i < n; i++)
      add(
        'h' + d.h!.s + '_' + i,
        'hen',
        d.h!.s + i,
        [d.x + (q() - 0.5) * 0.8, d.z + (q() - 0.5) * 0.8],
        [d.x, d.z],
        0.85 + q() * 0.25,
        [pick(['#fbf4e6', '#c98a5c', '#8f6248', '#f0dcb8'], q), '#d9604e', '#e8a94c'],
      );
  }
  const ponds: Pt[] = [];
  for (const h of st.houses) {
    let found: Pt | null = null;
    for (let d = 5; d < 22 && !found; d += 2)
      for (let k = 0; k < 14 && !found; k++) {
        const a = k * 0.4488 + hash(h.s, 4) * 6,
          p: Pt = [h.x + Math.cos(a) * d, h.z + Math.sin(a) * d];
        // enough water around it for a swim
        if ([0, 1, 2, 3, 4, 5].every((e) => deep(p[0] + Math.cos(e) * 1.3, p[1] + Math.sin(e) * 1.3))) found = p;
      }
    if (found && ponds.length < 8 && !ponds.some((p) => Math.hypot(p[0] - found[0], p[1] - found[1]) < 18))
      ponds.push(found);
  }
  for (const p of ponds) {
    const key = 'd' + Math.round(p[0] / 6) + ',' + Math.round(p[1] / 6),
      q = rng(Math.round(p[0] * 7 + p[1]));
    for (let i = 0, n = 3 + Math.floor(q() * 4); i < n; i++) {
      const young = i > 1;
      add(
        key + '_' + i,
        'duck',
        i,
        [p[0] - i * 0.3, p[1]],
        p,
        young ? 0.6 : 1,
        young
          ? ['#f0d77e', '#f0d77e', '#e8a94c']
          : i
            ? ['#c9a685', '#a98463', '#dd9a4c']
            : ['#e9e2d4', '#5f8f74', '#ecb54e'],
      );
    }
  }
  ducks = new Map(out.filter((b) => b.look === 'duck').map((b) => [b.id, b]));
  return out;
}
/** Hens flap off */
export function shoo(all: Being[], x: number, z: number) {
  for (const b of all) {
    const d = Math.hypot(b.x - x, b.z - z);
    if (b.look !== 'hen' || d > 2) continue;
    const a = Math.atan2(b.x - x, b.z - z) + (r() - 0.5),
      p: Pt = [b.x + Math.sin(a) * 1.8, b.z + Math.cos(a) * 1.8];
    if (clear([b.x, b.z], p)) Object.assign(b, { route: [p], pace: 2.4, time: 1 });
  }
}
