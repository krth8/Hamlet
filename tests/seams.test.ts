import { beforeAll, describe, expect, it } from 'vitest';
import { MENU } from '../src/core/catalog';
import { B, edited, openTile, tilesNear, touched } from '../src/core/grid';
import { WALLED } from '../src/core/made';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import type { Fun, House } from '../src/core/types';
import { BARN, CHAPEL, HOME, INN, PUB, SHOP, SMITHY } from '../src/core/uses';
import { clearVillage, st } from '../src/core/village';
import { buildParts, forgetChunks, lods } from '../src/generators/build';
import { batches, partNames, type PartName } from '../src/generators/parts';

/**
 * Looks for what the eye catches as flicker or as something missing: two surfaces of different colour in the very same
 * plane, and windows that are buried in what stands in front of them.
 */
type V = [number, number, number];
interface Part {
  t: PartName;
  c: V;
  ax: V[];
  s: V;
  col: V;
}
interface Face {
  p: Part;
  n: V;
  d: number;
  q: V[];
}
/** Those whose faces are truly flat, and those that hide what is behind them */
const FLAT = new Set<PartName>(['stone', 'box', 'glass', 'wall', 'slab', 'turf']),
  SOLID = new Set<PartName>([...FLAT, 'block', 'tile', 'thatch']);
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  half = [-0.5, 0.5];
function parts() {
  const out: Part[] = [];
  for (const t of partNames) {
    const { matrix, count } = batches[t];
    if (SOLID.has(t))
      for (let i = 0; i < count; i++) {
        const m = matrix.subarray(i * 16, i * 16 + 16),
          col = [0, 4, 8].map((k): V => [m[k]!, m[k + 1]!, m[k + 2]!]),
          s = col.map((v) => Math.hypot(...v) || 1e-6) as V;
        out.push({
          t,
          s,
          c: [m[12]!, m[13]!, m[14]!],
          ax: col.map((v, k) => v.map((e) => e / s[k]!) as V),
          col: [m[3]!, m[7]!, m[11]!],
        });
      }
  }
  return out;
}
const within = (p: Part, x: V) => {
  const d = add(x, p.c, -1);
  return p.ax.every((a, k) => Math.abs(dot(d, a)) < p.s[k]! / 2 - 0.002);
};
/** What is in every cubic metre */
function space(all: Part[]) {
  const cells = new Map<string, Part[]>();
  for (const p of all) {
    const r = [0, 1, 2].map((k) => p.ax.reduce((s, a, j) => s + Math.abs(a[k]!) * p.s[j]!, 0) / 2),
      [lo, hi] = [-1, 1].map((e) => p.c.map((v, k) => Math.floor(v + e * r[k]!)));
    for (let x = lo![0]!; x <= hi![0]!; x++)
      for (let y = lo![1]!; y <= hi![1]!; y++)
        for (let z = lo![2]!; z <= hi![2]!; z++) {
          const k = [x, y, z].join(),
            l = cells.get(k);
          if (l) l.push(p);
          else cells.set(k, [p]);
        }
  }
  return (x: V, but?: Part) => !!cells.get(x.map(Math.floor).join())?.some((p) => p !== but && within(p, x));
}
function facesOf(p: Part): Face[] {
  return [0, 1, 2].flatMap((k) =>
    half.map((e) => {
      const [a, b] = [(k + 1) % 3, (k + 2) % 3],
        mid = add(p.c, p.ax[k]!, e * p.s[k]!),
        n = p.ax[k]!.map((v) => v * Math.sign(e)) as V,
        corner = (u: number, v: number) => add(add(mid, p.ax[a]!, u * p.s[a]!), p.ax[b]!, v * p.s[b]!);
      return { p, n, d: dot(n, mid), q: [corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5)] };
    }),
  );
}
type P2 = [number, number];
const areaOf = (p: P2[]) =>
  p.reduce((s, q, i) => {
    const r = p[(i + 1) % p.length]!;
    return s + q[0] * r[1] - r[0] * q[1];
  }, 0) / 2;
/** What two flat shapes have in common */
function common(a: P2[], b: P2[]) {
  if (areaOf(b) < 0) b = [...b].reverse();
  b.forEach((p, i) => {
    const q = b[(i + 1) % b.length]!,
      side = (r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    a = a.flatMap((c, j) => {
      const e = a[(j + 1) % a.length]!,
        [s, t] = [side(c), side(e)],
        k = s / (s - t),
        cut: P2[] = s >= 0 !== t >= 0 ? [[c[0] + (e[0] - c[0]) * k, c[1] + (e[1] - c[1]) * k]] : [];
      return s >= 0 ? [c, ...cut] : cut;
    });
  });
  return a;
}
/** Everything that is wrong with what has been built */
function flaws() {
  const all = parts(),
    filled = space(all),
    out: string[] = [],
    say = (p: V) => p.map((v) => v.toFixed(2)).join(' '),
    planes = new Map<string, Face[]>();
  for (const p of all)
    if (FLAT.has(p.t))
      for (const f of facesOf(p)) {
        const k = f.n.map((v) => Math.round(v * 50)).join();
        if (f.n[1] > -0.7) planes.set(k, [...(planes.get(k) ?? []), f]);
      }
  for (const l of planes.values()) {
    l.sort((a, b) => a.d - b.d);
    l.forEach((a, i) => {
      for (let j = i + 1; j < l.length && l[j]!.d - a.d < 0.0025; j++) {
        const b = l[j]!,
          other = Math.max(...a.p.col.map((v, k) => Math.abs(v - b.p.col[k]!)));
        if (other < 0.1 || dot(a.n, b.n) < 0.99998) continue;
        const flat: V = Math.abs(a.n[1]) < 0.9 ? [a.n[2], 0, -a.n[0]] : [1, 0, 0],
          u = flat.map((v) => v / Math.hypot(...flat)) as V,
          v: V = [a.n[1] * u[2] - a.n[2] * u[1], a.n[2] * u[0] - a.n[0] * u[2], a.n[0] * u[1] - a.n[1] * u[0]],
          [p, q] = [a, b].map((f) => f.q.map((x): P2 => [dot(x, u), dot(x, v)])),
          both = common(p!, q!);
        if (Math.abs(areaOf(both)) < 0.12) continue;
        const mid = [0, 1].map((k) => both.reduce((s, x) => s + x[k]!, 0) / both.length) as P2,
          at = ([s, t]: P2, o: number) => add(add(add([0, 0, 0], u, s), v, t), a.n, a.d + o),
          seen = [mid, ...both.map((x): P2 => [(x[0] + mid[0]) / 2, (x[1] + mid[1]) / 2])].filter((x) =>
            [0.015, 0.05, 0.1, 0.17, 0.25].every((o) => !filled(at(x, o))),
          );
        if (seen.length > 1) out.push(`${a.p.t} and ${b.p.t} in one plane at ${say(at(mid, 0))}`);
      }
    });
  }
  // bars and leads across a window hide nothing
  const covered = space(all.filter((p) => [...p.s].sort((a, b) => a - b)[1]! > 0.1)),
    spots = [-0.36, -0.13, 0.13, 0.36];
  for (const p of all) {
    const k = p.s.indexOf(Math.min(...p.s)),
      [a, b] = [(k + 1) % 3, (k + 2) % 3];
    // the dark behind a door is meant to be hidden
    if (p.t !== 'glass' || p.s[k]! > 0.15 || p.s[a]! * p.s[b]! < 0.12 || Math.max(...p.s) > 1.4) continue;
    const hidden = [-1, 1].map(
      (e) =>
        spots
          .flatMap((u) => spots.map((v): P2 => [u, v]))
          .filter(([u, v]) =>
            [p.s[k]! / 2 + 0.008, 0.08, 0.12, 0.16, 0.28, 0.4].some((o) =>
              covered(add(add(add(p.c, p.ax[a]!, u * p.s[a]!), p.ax[b]!, v * p.s[b]!), p.ax[k]!, e * o), p),
            ),
          ).length,
    );
    if (Math.min(...hidden) > 13) out.push(`a window hidden at ${say(p.c)}`);
  }
  return out;
}

beforeAll(() => {
  startLand(false);
  tilesNear(0, 0, 40, (t) => {
    openTile(t);
    edited[t] = 1;
  });
  B.fill(1.5);
  tilesNear(0, 0, 40, touched);
  rebuildGround();
});
function look(seed: number, put: () => void) {
  return [0, 1].flatMap((lod) => {
    forgetChunks();
    clearVillage();
    st.trees.length = 0;
    lods.clear();
    lods.set(seed, lod);
    put();
    rebuildGround();
    buildParts();
    return flaws().map((s) => `${lod ? 'from afar' : 'close by'}: ${s}`);
  });
}
describe('nothing flickers, and every window is seen', () => {
  it.each(Object.values(MENU).flat())('in place %i, small or large and of every material', (k) => {
    for (const m of WALLED.has(k) ? [0, 1, 2, 3] : [0])
      for (const size of [{}, { w: 99, d: 99 }]) {
        const f: Fun = { x: 0, z: 0, a: 0, s: 7, k, ...(m && { m }), ...size };
        expect(
          look(7, () => st.fun.push(f)),
          JSON.stringify(f),
        ).toEqual([]);
      }
  });
  it.each([
    [HOME, [5, 12, 40, 900]],
    [PUB, [5, 77]],
    [INN, [5]],
    [SHOP, [77]],
    [SMITHY, [5]],
    [BARN, [5]],
    [CHAPEL, [5, 77]],
  ])('in houses for use %i', (u, seeds) => {
    for (const k of [0, 1, 2])
      for (const s of seeds)
        for (const [w, d, n] of [
          [4, 3.6, 2],
          [5, 4, 1],
          [6.5, 4.4, 3],
          [9, 5.5, 2],
        ] as const) {
          const h: House = { x: 0, z: 0, a: 0, y: 0, w, d, n, s, k, u, c: s % 4 };
          expect(
            look(s, () => st.houses.push(h)),
            JSON.stringify(h),
          ).toEqual([]);
        }
  });
});
