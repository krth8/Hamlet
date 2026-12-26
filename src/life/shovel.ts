import { curve } from '../core/curves';
import { LANES, S, trodden } from '../core/grid';
import { hash } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { doors, fenced, housesBy, spot, wet, type Spot } from '../world/roads';
import { run, touch } from '../state';
import { out, type Being } from './being';
import type { Chore } from './chores';
import { prop } from './props';

/**
 * The snow lies on the streets until somebody takes a shovel to it. How well each place is cleared is kept in a map of all
 * the land, which render/snow shows on the ground. New snow covers it again.
 */
const LANE = S / LANES,
  r = Math.random,
  /** the seconds it takes to clear where one stands, and for snow to cover it when it falls as hard as it can */
  WORK = 2.4,
  COVER = 260,
  WIDE = 1.35,
  MOST = touch ? 18 : 44;
export const cleared = new Uint8Array(LANES * LANES);
/** Another number each time the map has changed, where it did, and whether it did so everywhere */
export let shovelled = 0;
let where: Pt[] = [],
  everywhere = false;
export function takeShovelled() {
  const o = { where, everywhere };
  where = [];
  everywhere = false;
  return o;
}
const cell = (v: number) => Math.floor((v + S / 2) / LANE),
  /** cells that are cleared at all */
  some = new Set<number>();
export const clearedAt = (x: number, z: number) => (cleared[cell(z) * LANES + cell(x)] ?? 0) / 255;
function dig(x: number, z: number, much: number) {
  const n = Math.ceil(WIDE / LANE),
    [i0, j0] = [cell(x), cell(z)];
  for (let j = j0 - n; j <= j0 + n; j++)
    for (let i = i0 - n; i <= i0 + n; i++) {
      if (i < 0 || j < 0 || i >= LANES || j >= LANES) continue;
      const d = Math.hypot((i + 0.5) * LANE - S / 2 - x, (j + 0.5) * LANE - S / 2 - z),
        most = 255 * Math.min(1, Math.max(0, (WIDE + 0.35 - d) / 0.6)),
        k = j * LANES + i;
      if (cleared[k]! >= most) continue;
      cleared[k] = Math.min(most, cleared[k]! + much * 255);
      some.add(k);
    }
}

/** The streets as points a step apart */
let streets: Pt[][] = [];
function survey() {
  streets = st.paths
    .filter((f) => f.k !== 3)
    .map((f) =>
      curve(f.p, 0.5).filter(
        ([x, z], i) =>
          i % 2 === 0 && trodden(x, z) > 90 && !wet(x, z) && !housesBy(x, z).some((h) => outside(h, x, z) < 0.2),
      ),
    );
}
/** Where somebody is on their way to */
let taken: { p: Pt; until: number }[] = [];
/** The nearest piece of street with snow on it, and on along it */
export function shovelling(home: Spot): Chore | null {
  if (!run.winter) return null;
  taken = taken.filter((t) => t.until > run.time);
  let best = Infinity,
    at: [street: Pt[], i: number] | null = null;
  for (const l of streets)
    l.forEach(([x, z], i) => {
      const d = Math.hypot(x - home.x, z - home.z) + r() * 5;
      if (d > 26 || d >= best || clearedAt(x, z) > 0.45 || taken.some((t) => Math.hypot(t.p[0] - x, t.p[1] - z) < 3))
        return;
      [best, at] = [d, [l, i]];
    });
  if (!at) return null;
  const [l, first] = at as [Pt[], number],
    row: Pt[] = [],
    lies = (i: number) => !!l[i] && clearedAt(...l[i]) < 0.6,
    way = lies(first + 1) && (r() < 0.5 || !lies(first - 1)) ? 1 : -1;
  for (let i = first; lies(i) && row.length < 9; i += way) {
    const was = row[row.length - 1];
    if (was && Math.hypot(was[0] - l[i]![0], was[1] - l[i]![1]) > 2) break;
    row.push(l[i]!);
  }
  for (const p of row) taken.push({ p, until: run.time + 70 });
  const ahead = (i: number): Pt => {
    const [a, b] = row.length < 2 ? [[home.x, home.z] as Pt, row[0]!] : i ? [row[i - 1]!, row[i]!] : [row[0]!, row[1]!];
    return [row[i]![0] + (b[0] - a[0]) * 2, row[i]![1] + (b[1] - a[1]) * 2];
  };
  return {
    to: spot(...row[0]!, 26),
    end: spot(...row[row.length - 1]!, 26),
    kit: 'shovel',
    foot: true,
    tasks: row.flatMap((p, i) => [
      { route: [p], pace: 0.6, act: 'scoop' as const, kit: 'shovel' as const, time: 2.6 + r() * 1.2, face: ahead(i) },
      ...(i % 4 === 3 ? [{ act: 'lean' as const, kit: 'shovel' as const, time: 1.5 + r() * 3, face: ahead(i) }] : []),
    ]),
  };
}

/* ---- what is thrown to the side ---- */
let drifts: { b: Being; big: number }[] = [],
  fresh: Being[] = [];
export const heapsOfSnow = () => drifts.length;
function throwTo(x: number, z: number, a: number, much: number) {
  const near = drifts.find((o) => Math.hypot(o.b.x - x, o.b.z - z) < 2);
  if (near) {
    near.big = Math.min(1, near.big + much * 0.6);
    return;
  }
  const side = r() < 0.5 ? 1 : -1;
  for (const e of [side, -side])
    for (let d = 0.9; d < 3; d += 0.3) {
      const [u, v] = [x + Math.cos(a) * d * e, z - Math.sin(a) * d * e];
      if (trodden(u, v) > 25) continue;
      if (
        wet(u, v) ||
        fenced(u, v) ||
        housesBy(u, v).some((h) => outside(h, u, v) < 0.35) ||
        doors.some((q) => Math.hypot(q.x - u, q.z - v) < 1.3) ||
        drifts.some((o) => Math.hypot(o.b.x - u, o.b.z - v) < 1.5)
      )
        break;
      if (drifts.length >= MOST) drifts.shift()!.b.leaving = true;
      const b = prop('drift', [u, v], { a: a + (r() - 0.5) * 0.4, size: 0.3 });
      drifts.push({ b, big: much });
      fresh.push(b);
      return;
    }
}
let known = false;
/** `same` when nothing was built since the last time */
export function keepShovel(same: boolean): Being[] {
  if (!same) survey();
  fresh = [];
  // when we come to a village in the snow, most of it has been cleared
  if (!known && run.winter)
    streets.forEach((l, k) =>
      l.forEach(([x, z], i) => {
        if (hash(k * 7 + 3, Math.floor(i / 9)) > 0.65) return;
        dig(x, z, 1);
        const to = l[i + 1] ?? l[i - 1];
        if (i % 9 === 4 && to) throwTo(x, z, Math.atan2(to[0] - x, to[1] - z), 0.5 + hash(k, i) * 0.5);
      }),
    );
  if (!known) {
    shovelled++;
    everywhere = true;
  }
  known = true;
  for (const { b } of drifts)
    if (trodden(b.x, b.z) > 60 || wet(b.x, b.z) || housesBy(b.x, b.z).some((h) => outside(h, b.x, b.z) < 0.2))
      b.leaving = true;
  drifts = drifts.filter((o) => !o.b.leaving);
  fresh = [];
  return drifts.map((o) => o.b);
}
export function forgetShovel() {
  cleared.fill(0);
  some.clear();
  streets = [];
  taken = [];
  drifts = [];
  fresh = [];
  known = false;
  everywhere = true;
  shovelled++;
}
/** how long each has thrown snow to the same heap */
const loads = new Map<string, number>();
let due = 0,
  /** how much has fallen since it was last seen to */
  gone = 0;
export function stepShovel(all: Being[], dt: number) {
  if (run.winter)
    for (const b of all) {
      if (b.act !== 'scoop' || b.kit !== 'shovel' || b.route.length || b.halt || !b.face || !out(b)) continue;
      if (trodden(b.x, b.z) < 60) continue;
      const a = Math.atan2(b.face[0] - b.x, b.face[1] - b.z),
        at: Pt = [b.x + Math.sin(a) * 0.4, b.z + Math.cos(a) * 0.4];
      if (clearedAt(...at) < 0.98) {
        dig(...at, dt / WORK);
        const load = (loads.get(b.id) ?? 0) + dt;
        loads.set(b.id, load % 3);
        if (load >= 3) throwTo(b.x, b.z, a, 0.35);
        if (!where.some((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < 0.5)) where.push(at);
      }
    }
  if ((due -= dt) <= 0) {
    due = 0.5;
    if (where.length) shovelled++;
  }
  // new snow, or none at all any more
  const melts = !run.winter;
  if (some.size && (melts || run.falls)) {
    gone += dt * (melts ? 8 : run.pour);
    if (gone > COVER / 32) {
      const less = (gone * 255) / COVER;
      gone = 0;
      for (const k of some) if (!(cleared[k] = Math.max(0, cleared[k]! - less))) some.delete(k);
      everywhere = true;
      shovelled++;
    }
  }
  for (const o of drifts) {
    if (melts) o.big -= dt / 25;
    o.b.size = 0.25 + 0.75 * Math.sqrt(Math.max(0, o.big));
    if (o.big <= 0) o.b.leaving = true;
  }
  drifts = drifts.filter((o) => !o.b.leaving);
  all.push(...fresh);
  fresh = [];
}
