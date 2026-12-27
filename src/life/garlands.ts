import { groundAt, pathAt, trodden } from '../core/grid';
import { yule } from '../core/crops';
import { outside } from '../core/terrain';
import { BARN, CHAPEL, KEEP, MILL } from '../core/uses';
import { st } from '../core/village';
import { plans } from '../generators/build';
import { panes, type Pane } from '../generators/fittings';
import { flame } from '../generators/lamp';
import { shade } from '../world/nature';
import { housesBy, route, spot, type Spot } from '../world/roads';
import { run, touch } from '../state';
import { being, out, type Being } from './being';
import type { Chore } from './chores';
import { shed } from './lights';
import { comeTo, type Leaner } from './sill';
import { mustTakeIn } from './washing';

/**
 * Fir with a lantern in the middle through the dark time of the year: from one street lamp to the next, and across the
 * street from window to window. Somebody goes from lamp to lamp with a pole, or hauls them out from a window.
 */
type At = [x: number, y: number, z: number];
export interface Garland {
  key: string;
  a: At;
  b: At;
  long: number;
  /** how much of it is up, from the first end */
  up: number;
  look: Being;
  /** the window it is hung from, and who is there */
  from?: { pane: Pane; house: number; who: Leaner | null; wait: number };
  /** until when somebody is on their way with it */
  until: number;
}
const MOST = touch ? 14 : 30,
  r = Math.random;
let all: Garland[] = [],
  count = 0,
  /** whether anybody has been here before */
  known = false,
  lit = '';
export const garlands = (): readonly Garland[] => all;
/** How much one hangs in the middle, for its length. Known to render/creatures. */
export const SAG = 0.045;
/** How far below the cord the candle in the lantern is, see `garland` in render/figures */
const CANDLE = 0.38;
const at = ({ a, b }: { a: At; b: At }, t: number): At => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
function hang(a: At, b: At, key: string): Garland {
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]),
    pitch = -Math.atan2(b[1] - a[1], long),
    turn = Math.atan2(b[0] - a[0], b[2] - a[2]),
    look = being({
      ...{ id: 'gl' + ++count, look: 'garland', s: count, size: 1, a: turn },
      ...{ x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2 },
      tints: ['#fff', '#fff', '#fff'],
      next: () => ({ time: Infinity }),
    });
  look.time = Infinity;
  look.pose = () => ({ x: a[0], y: a[1], z: a[2], a: turn, pitch });
  return { key, a, b, long: Math.hypot(long, b[1] - a[1]), up: 0, look, until: 0 };
}
/** High enough for whoever goes by under the lantern, and for riders where there is a road */
function free(a: At, b: At, long: number) {
  for (let i = 1; i < 12; i++) {
    const t = i / 12,
      [x, y, z] = at({ a, b }, t);
    if (y - long * SAG * 4 * t * (1 - t) - (i === 6 ? 0.35 : 0) - groundAt(x, z) < (pathAt(x, z) > 90 ? 2.15 : 1.4))
      return false;
    if (shade(x, z) > 0.4 || housesBy(x, z).some((h) => outside(h, x, z) < 0.15)) return false;
  }
  return true;
}
interface Place {
  a: At;
  b: At;
  key: string;
  pane?: Pane;
  house?: number;
}
/** Between windows that look at each other over a street, one after the other along it */
function across(): Place[] {
  const dwell = st.houses.flatMap((h) => {
      const p = plans.get(h.s),
        up = (panes.get(h.s) ?? []).filter((q) => q.f);
      return p && !h.r && ![BARN, CHAPEL, KEEP, MILL].includes(p.use) && up.length ? [{ h, up }] : [];
    }),
    likely: { a: Pane; b: Pane; hs: [number, number]; cost: number }[] = [],
    found: Place[] = [];
  dwell.forEach(({ h, up }, i) => {
    for (const o of dwell.slice(i + 1)) {
      if (Math.hypot(h.x - o.h.x, h.z - o.h.z) > 20) continue;
      for (const a of up)
        for (const b of o.up) {
          const [x, z] = [b.x - a.x, b.z - a.z],
            l = Math.hypot(x, z),
            off = Math.abs(a.y - b.y),
            straight = Math.min(a.nx * x + a.nz * z, -b.nx * x - b.nz * z) / l;
          if (l < 3 || l > 11 || off > 1.6 || straight < 0.78) continue;
          const street = Math.max(...[0.3, 0.5, 0.7].map((t) => trodden(a.x + x * t, a.z + z * t)));
          if (street > 60) likely.push({ a, b, hs: [h.s, o.h.s], cost: l * 0.4 + off * 2 + (1 - straight) * 8 });
        }
    }
  });
  likely.sort((p, q) => p.cost - q.cost);
  const end = (p: Pane): At => [p.x + p.nx * 0.14, p.y + 0.42, p.z + p.nz * 0.14];
  for (const { a, b, hs } of likely) {
    if (found.length >= MOST) break;
    const [p, q] = [end(a), end(b)],
      [x, , z] = at({ a: p, b: q }, 0.5);
    if (found.some((o) => Math.hypot((o.a[0] + o.b[0]) / 2 - x, (o.a[2] + o.b[2]) / 2 - z) < 4.5)) continue;
    if (!free(p, q, Math.hypot(q[0] - p[0], q[2] - p[2]))) continue;
    found.push({ a: p, b: q, key: [...p, ...q].map((v) => v.toFixed(1)).join(), pane: a, house: hs[0] });
  }
  return found;
}
function places(): Place[] {
  const lamps = st.lamps
      .filter((l) => !l.k)
      .map((l) => {
        const [x, y, z] = flame(l);
        return { s: l.s, at: [x, y + 0.34, z] as At, n: 0 };
      }),
    pairs = lamps
      .flatMap((l, i) => lamps.slice(i + 1).map((o) => ({ l, o, d: Math.hypot(l.at[0] - o.at[0], l.at[2] - o.at[2]) })))
      .filter((p) => p.d > 3 && p.d < 11)
      .sort((p, q) => p.d - q.d),
    found = across();
  for (const { l, o, d } of pairs) {
    if (found.length >= MOST) break;
    if (l.n > 1 || o.n > 1 || !free(l.at, o.at, d)) continue;
    l.n++;
    o.n++;
    found.push({ a: l.at, b: o.at, key: [l, o].map((q) => q.s + ':' + q.at.map((v) => v.toFixed(1))).join() });
  }
  return found.slice(0, MOST);
}
/** Up with the fir on the next pair of lamps */
export function decking(home: Spot): Chore | null {
  if (!yule(run.year)) return null;
  const far = (g: Garland) => Math.hypot(g.a[0] - home.x, g.a[2] - home.z),
    g = all
      .filter((o) => !o.from && o.up < 0.5 && o.until < run.time && far(o) < 45)
      .sort((p, q) => far(p) - far(q))[0];
  if (!g) return null;
  const [u, v] = [(g.b[0] - g.a[0]) / g.long, (g.b[2] - g.a[2]) / g.long],
    // a step to the side of each lamp
    by = (p: At, e: number) => spot(p[0] + u * e - v * 0.35, p[2] + v * e + u * 0.35, 26),
    [one, two] = [by(g.a, 0.5), by(g.b, -0.5)],
    way = route(one, two);
  if (!way) return null;
  g.until = run.time + 160;
  return {
    to: one,
    foot: true,
    kit: 'pole',
    end: two,
    tasks: [
      { act: 'light', kit: 'pole', time: 4 + r() * 2, face: [g.a[0], g.a[2]] },
      { route: way, pace: 0.6, act: 'light', kit: 'pole', time: 4 + r() * 2, face: [g.b[0], g.b[2]] },
    ],
  };
}
/** Asked again whenever something was built or the season turned */
export function keepGarlands(): Being[] {
  const old = new Map(all.map((g) => [g.key, g]));
  if (yule(run.year))
    all = places().map(({ a, b, key, pane, house }) => {
      const was = old.get(key);
      if (was) return was;
      const g = hang(a, b, key);
      if (pane && house !== undefined) g.from = { pane, house, who: null, wait: 4 + r() * 60 };
      // when we come to a village they are up already
      if (!known) g.up = 1;
      return g;
    });
  known = true;
  return all.map((g) => g.look);
}
export function forgetGarlands() {
  all = [];
  known = false;
  lit = '';
  shed('garlands', []);
}
export function stepGarlands(beings: Being[], dt: number) {
  if (!all.length) return;
  const on = yule(run.year);
  for (const g of all) {
    if (!on) g.up -= dt / 6;
    else if (g.from && g.up < 1) {
      const f = g.from;
      if (f.who?.gone) f.who = null;
      if ((f.wait -= dt) <= 0 && !mustTakeIn(f.house) && !f.who) {
        f.who = comeTo(f.pane, f.house, 'haul', 4);
        f.wait = 8;
      }
      if (f.who) {
        f.who.stay = Math.max(f.who.stay, 1.5);
        if (f.who.lean > 0.9) g.up = Math.min(1, g.up + dt / 9);
      }
    } else if (!g.from && g.up < 1 && g.until > run.time) {
      // it comes along with whoever carries the other end
      const [mx, mz] = [(g.a[0] + g.b[0]) / 2, (g.a[2] + g.b[2]) / 2],
        near = beings.find(
          (b) => b.kit === 'pole' && b.act === 'light' && out(b) && Math.hypot(b.x - mx, b.z - mz) < g.long / 2 + 1.2,
        );
      if (near) {
        const [x, z] = [g.b[0] - g.a[0], g.b[2] - g.a[2]],
          t = ((near.x - g.a[0]) * x + (near.z - g.a[2]) * z) / (x * x + z * z);
        g.up = Math.max(g.up, Math.min(1, t + 0.08));
      }
    }
    const up = Math.max(0, Math.min(1, g.up));
    // how long it is and how much of that is up, in one number for the shader
    g.look.step = Math.round(up * 100) * 100 + g.long;
    if (!up && !on) g.look.leaving = true;
  }
  if (!on) all = all.filter((g) => !g.look.leaving);
  const shine = all.filter((g) => g.up > 0.9),
    now = shine.map((g) => g.key).join();
  if (now === lit) return;
  lit = now;
  shed(
    'garlands',
    shine.map((g) => {
      const [x, y, z] = at(g, 0.5);
      return { s: g.look.s + 0.75, x, z, at: () => [x, y - g.long * SAG - CANDLE, z] };
    }),
  );
}
