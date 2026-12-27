import type { Matrix4 } from 'three/webgpu';
import { BOX, TEETH, roofAt } from '../core/castle';
import type { House } from '../core/types';
import { KEEP } from '../core/uses';
import { outside } from '../core/terrain';
import {
  COVER,
  GATE,
  STEPS,
  TOWER,
  runs,
  towerOf,
  type Corner,
  type Fort,
  type Sluice,
  type Stairs,
  type Stretch,
} from '../world/fort';
import * as D from './details';
import { blocks } from './masonry';
import { P, RY, RZ, T, any, begin, faces, ground, mul, now, spot } from './kit';
import { BURNS, setBorn } from './parts';
import { part } from './part';
import { crest, type Plan } from './plan';
import { roof } from './roof';
import { STYLES } from './style';
import { flag, spire } from './tower';

export const IRON = '#4b545b',
  WOOD = '#94785c',
  DARK = '#6d5440',
  CLOTH = ['#d26a58', '#6f9ab5', '#dda94e', '#8f7fb5'];

/** Teeth along the edge of a flat roof, on a frame with z pointing out */
export function teeth(m: Matrix4, x0: number, x1: number, y: number, z: number) {
  const { style, lod } = now,
    len = x1 - x0,
    n = Math.max(1, Math.round(len / 0.78)),
    r = spot(800, Math.round(x0 * 9 + y));
  P(m, 'block', (x0 + x1) / 2, y + 0.2, z, len, 0.42, 0.26, lod ? style.far : style.stone[0]!);
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) / n) * len;
    P(
      m,
      'block',
      x,
      y + 0.6,
      z,
      (len / n) * 0.56,
      0.44,
      0.28,
      lod ? style.far : any(style.stone, r),
      0,
      0,
      0,
      0.95 + r() * 0.1,
    );
    if (!lod) P(m, 'block', x, y + 0.84, z, (len / n) * 0.64, 0.08, 0.36, style.stone[2]!);
  }
  if (lod) return;
  for (let i = 0, k = Math.round(len / 0.52); i < k; i++)
    P(m, 'block', x0 + ((i + 0.5) / k) * len, y - 0.14, z - 0.02, 0.2, 0.26, 0.34, any(style.stone, r), 0, 0.25);
}
/** A long banner hanging down a wall */
export function banner(m: Matrix4, x: number, y: number, z: number, h: number, color: string) {
  P(m, 'box', x, y, z + 0.03, 0.62, 0.06, 0.06, WOOD);
  P(m, 'box', x, y - h / 2, z, 0.5, h, 0.03, color);
  for (const e of [-1, 1]) P(m, 'box', x + e * 0.125, y - h - 0.05, z, 0.24, 0.2, 0.03, color, 0, 0, e * 0.6);
  P(m, 'bud', x, y - h * 0.42, z + 0.025, 0.24, 0.24, 0.03, '#f3e8cf');
  P(m, 'box', x, y - 0.12, z + 0.02, 0.5, 0.05, 0.02, '#f3e8cf');
}
export function torch(m: Matrix4, x: number, y: number, z: number) {
  P(m, 'box', x, y - 0.1, z - 0.05, 0.07, 0.34, 0.07, DARK, 0, 0.35);
  P(m, 'cyl', x, y + 0.07, z + 0.03, 0.17, 0.12, 0.17, IRON);
  P(m, 'glass', x, y + 0.2, z + 0.03, 0.12, 0.17, 0.12, 0, 0, 0, 0.6, BURNS);
}

/** Stones here and there on a plain face, thickest at the foot. Goes along x from x0 to x1. */
function stones(
  m: Matrix4,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z: number,
  low: (x: number) => number,
  seed: number,
) {
  const { style } = now,
    e = Math.sign(z);
  for (const { x, y, w, h, r } of blocks(x0, x1, y0, y1 - 0.12, 820 + seed, [], { unit: 0.27 })) {
    const g = low(x),
      s = r();
    if (y + h / 2 < g - 0.25 || r() > (y < g + 0.6 ? 0.92 : 0.6)) continue;
    P(
      m,
      'block',
      x,
      y,
      z - e * 0.03,
      w - 0.045,
      h - 0.045,
      0.14 + s * 0.13,
      any(style.stone, r),
      (r() - 0.5) * 0.05,
      (r() - 0.5) * 0.05,
      (r() - 0.5) * 0.06,
      0.9 + r() * 0.18,
    );
  }
}

/** A wall around a castle: towers at its corners and a gatehouse wherever a path goes through */
export function fortify(f: Fort, style: number, lod = 0) {
  const w = f.wall,
    foot = Math.min(...f.corners.map((c) => c.low));
  begin(
    { x: 0, z: 0, y: 0, a: 0, w: 1, d: 1, n: 1, s: w.s, c: 0 } as House,
    { style, color: w.c ?? 0, near: [] as Plan['near'] } as Plan,
    lod,
  );
  setBorn(w.born, foot);
  const cloth = CLOTH[w.s % CLOTH.length]!;
  now.door = cloth;
  now.roof = STYLES[style]!.roofs[(w.c ?? 0) % STYLES[style]!.roofs.length]!;
  f.sides.forEach((s, i) => {
    if (f.wood) return stakes(s, i, cloth, w.high);
    curtain(s, i, cloth, w.roof ? COVER : 0, w.high);
    if (w.roof) shelter(s, frameOf(s), runs(f, s));
  });
  // through the gatehouses. Towers have their own, and the parts of the castle too.
  for (const d of f.doors)
    if (d.corner === undefined && d.of === undefined) D.doorAt(mul(T(d.x, 0, d.z), RY(d.a)), 0, d.y, false, 0.66);
  if (f.stairs) steps(f.sides[f.stairs.side]!, f.stairs);
  f.corners.forEach((c, i) => (f.wood ? lookout(c, i, w.s) : turret(f, c, i)));
}
/** x along the stretch, z out of the castle, y as in the world */
const frameOf = (s: Stretch) => mul(T(s.a[0], 0, s.a[1]), RY(Math.atan2(-(s.b[1] - s.a[1]), s.b[0] - s.a[0])));

function curtain(s: Stretch, k: number, cloth: string, cover: number, high = 0) {
  const { style, lod } = now,
    m = frameOf(s),
    top = (x: number) => s.ya + ((s.yb - s.ya) * x) / s.len;
  // the free runs between gates
  const cuts = [
    ...s.gates.map((g) => ({ from: g.at - GATE + 0.1, to: g.at + GATE - 0.1, g, w: null })),
    ...s.sluices.map((w) => ({ from: w.lo, to: w.hi, g: null, w })),
  ].sort((a, b) => a.from - b.from);
  let from = 0;
  for (const cut of [...cuts, null]) {
    const to = cut ? cut.from : s.len,
      n = Math.max(1, Math.round((to - from) / 1.6)),
      bay = (to - from) / n;
    for (let i = 0; i < n && bay > 0.05; i++) {
      const x = from + (i + 0.5) * bay,
        y = top(x),
        low = Math.min(...[-0.5, 0, 0.5].flatMap((e) => [-0.5, 0.5].map((z) => ground(m, x + e * bay, z)))) - 0.4,
        r = spot(840 + k, Math.round(x * 3));
      P(m, 'box', x, (low + y) / 2, 0, bay + 0.01, y - low, 1, lod ? style.far : style.mortar);
      P(m, 'block', x, y + 0.03, -0.05, bay + 0.02, 0.12, 1.16, style.stone[2]!, 0, 0, 0, 0.96 + r() * 0.08);
      teeth(m, x - bay / 2, x + bay / 2, y + 0.06, 0.5);
      if (lod) continue;
      for (const z of [-0.5, 0.5])
        stones(m, x - bay / 2, x + bay / 2, low, y, z, (u) => ground(m, u, z), k * 40 + i * 2 + (z > 0 ? 1 : 0));
      if (i % 2 && bay > 1.2)
        for (let v = y - 1.05; v > (v > y - 1.1 ? -99 : low + 1.6); v -= 2) {
          P(m, 'block', x, v, 0.5, 0.36, 0.8, 0.14, style.stone[2]!);
          P(m, 'box', x, v, 0.56, 0.11, 0.6, 0.06, '#3f3a36');
        }
      // a high wall stands on a wider foot
      if (high > 0.8) {
        const foot = Math.max(low + 0.4, Math.min(ground(m, x, 0.7), ground(m, x, 0.5))) + 0.55;
        P(m, 'block', x, (low + foot) / 2, 0.56, bay + 0.02, foot - low, 0.5, style.stone[i % 5]!, 0, 0, 0, 0.96);
        P(m, 'block', x, foot + 0.05, 0.6, bay + 0.02, 0.14, 0.6, style.stone[2]!, 0.35);
      }
    }
    if (!cut) break;
    const { g, w } = cut;
    if (g) gatehouse(mul(m, T(g.at, 0, 0)), g.y, Math.max(top(g.at) + 1.95, g.y + 3.9) + cover, cloth);
    if (w) overWater(m, w, top);
    from = cut.to;
  }
}
/** How thick a pier between two arches is */
const PIER = 0.8;
/** The wall where water goes under it: arches on piers, or a low drain with bars in it */
function overWater(m: Matrix4, w: Sluice, top: (x: number) => number) {
  const { style, lod } = now,
    fill = lod ? style.far : style.mortar,
    each = (w.hi - w.lo + PIER) / w.arches,
    half = (each - PIER) / 2,
    r = spot(870, Math.round(w.lo * 5));
  for (let i = 0; i < w.arches; i++) {
    const x = w.lo + half + i * each,
      y = top(x),
      // where the arch begins to bend, and how high it goes: round if there is room for that
      foot = w.level + (w.bars ? 0.05 : 0.3),
      rise = Math.max(0.35, Math.min(half, y - 0.6 - foot)),
      crown = foot + rise,
      last = i === w.arches - 1,
      [x0, x1] = [x - half, x + half + (last ? 0 : PIER)];
    P(m, 'box', x, (crown + y) / 2, 0, half * 2, y - crown, 1, fill);
    // the shoulders over the arch
    for (const e of [-1, 1])
      for (let k = 0; k < 5; k++) {
        const a = Math.asin((k + 0.5) / 5),
          wide = half - Math.cos(a) * half;
        if (wide < 0.02) continue;
        P(m, 'box', x + e * (half - wide / 2), foot + ((k + 0.5) / 5) * rise, 0, wide, rise / 5 + 0.01, 0.96, fill);
      }
    if (!last) {
      const at = x + half + PIER / 2,
        low = w.bed - 0.4;
      P(m, 'box', at, (low + y) / 2, 0, PIER, y - low, 1, fill);
      // it parts the water with an edge on both sides
      for (const z of [-0.5, 0.5]) {
        P(
          m,
          'block',
          at,
          (low + foot + 0.1) / 2,
          z,
          PIER * 0.72,
          foot + 0.1 - low,
          PIER * 0.72,
          style.stone[1]!,
          0,
          0.785,
        );
        if (!lod) P(m, 'block', at, foot + 0.12, z * 1.08, PIER * 1.05, 0.14, 0.5, style.stone[2]!);
      }
    }
    P(m, 'block', (x0 + x1) / 2, y + 0.03, -0.05, x1 - x0 + 0.02, 0.12, 1.16, style.stone[2]!);
    teeth(m, x0, x1, y + 0.06, 0.5);
    // bars across a drain, and the points of a grille that is drawn up under an arch
    const bars = Math.max(3, Math.round(half / 0.13));
    for (let k = 0; k < bars; k++) {
      const u = ((k + 0.5) / bars - 0.5) * 2,
        over = foot + Math.sqrt(1 - u * u) * rise,
        low = w.bars ? w.bed - 0.1 : over - 0.3;
      if (lod && k % 2) continue;
      P(m, 'box', x + u * half, (low + over) / 2 + 0.03, 0.2, 0.06, over - low + 0.1, 0.06, IRON);
      if (!w.bars && !lod) P(m, 'cone', x + u * half, low - 0.05, 0.2, 0.1, 0.16, 0.1, IRON, Math.PI);
    }
    if (w.bars) P(m, 'box', x, foot + rise * 0.3, 0.2, half * 1.9, 0.07, 0.08, IRON);
    if (lod) continue;
    for (const z of [-0.5, 0.5]) {
      const over = (u: number) => {
        const k = Math.abs(u - x) / half;
        return k < 1 ? foot + Math.sqrt(1 - k * k) * rise + 0.5 : foot;
      };
      stones(m, x0, x1, foot, y, z, over, 870 + i * 2 + (z > 0 ? 1 : 0));
      // the ring of stones that carries it
      const n = Math.max(7, Math.round((half + rise) * 3.2));
      for (let k = 0; k < n; k++) {
        const a = (Math.PI * (k + 0.5)) / n,
          turn = Math.atan2(Math.sin(a) * half, Math.cos(a) * rise);
        P(
          m,
          'block',
          x + Math.cos(a) * (half + 0.1),
          foot + Math.sin(a) * (rise + 0.1),
          z * 1.04,
          0.34,
          ((half + rise) * Math.PI) / 2 / n + 0.03,
          0.22,
          any(style.stone, r),
          0,
          0,
          turn,
          k === n >> 1 ? 1.12 : 1.03,
        );
      }
    }
  }
}

function gatehouse(m: Matrix4, y0: number, y1: number, cloth: string) {
  const { style, lod } = now,
    half = 1.12,
    deep = 1.9,
    arch = y0 + 1.75,
    crown = arch + half,
    side = GATE - half;
  for (const e of [-1, 1]) {
    const x = e * (half + side / 2),
      low = Math.min(...[-1, 1].flatMap((z) => [-0.5, 0.5].map((u) => ground(m, x + u, z)))) - 0.4;
    P(m, 'box', x, (low + y1) / 2, 0, side, y1 - low, deep, lod ? style.far : style.mortar);
    if (!lod)
      for (const z of [-deep / 2, deep / 2])
        stones(m, x - side / 2, x + side / 2, low, y1, z, (u) => ground(m, u, z), 900 + (e + 1) * 2 + (z > 0 ? 1 : 0));
    // corner stones
    for (let y = low + 0.2, i = 0; !lod && y < y1 - 0.2; y += 0.4, i++)
      for (const z of [-1, 1])
        P(
          m,
          'block',
          e * (GATE - (i % 2 ? 0.2 : 0.13)),
          y,
          z * (deep / 2 - (i % 2 ? 0.13 : 0.2)),
          i % 2 ? 0.5 : 0.34,
          0.37,
          i % 2 ? 0.34 : 0.5,
          any(style.stone),
        );
  }
  P(m, 'box', 0, (crown + y1) / 2, 0, half * 2 + 0.02, y1 - crown, deep, lod ? style.far : style.mortar);
  if (!lod) for (const z of [-1, 1]) stones(m, -half, half, crown + 0.25, y1, (z * deep) / 2, () => -Infinity, 910 + z);
  // the shoulders over the arch, and its stones
  for (const e of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const a = ((i + 0.5) / 4) * (Math.PI / 2),
        w = half - Math.cos(a) * half + 0.02,
        h = half / 4;
      P(
        m,
        'box',
        e * (half - w / 2),
        arch + (i + 0.5) * h,
        0,
        w,
        h + 0.02,
        deep - 0.05,
        lod ? style.far : style.mortar,
      );
    }
  if (!lod)
    for (const z of [-1, 1])
      for (let i = 0; i < 11; i++) {
        const a = (Math.PI * (i + 0.5)) / 11;
        P(
          m,
          'block',
          Math.cos(a) * (half + 0.12),
          arch + Math.sin(a) * (half + 0.12),
          z * (deep / 2),
          0.32,
          0.4,
          0.24,
          any(style.stone),
          0,
          0,
          a - Math.PI / 2 + Math.PI / 2,
          1.05,
        );
      }
  // the grille goes up and down in it, see life/doors
  P(m, 'grille', 0, crown, deep / 2 - 0.35, half * 2, crown - y0 + 0.02, 1, IRON);
  P(m, 'block', 0, y1 + 0.03, 0, GATE * 2 + 0.1, 0.12, deep + 0.1, style.stone[2]!);
  const box = faces(m, GATE * 2, deep);
  for (const f of box) teeth(f.m, -f.len / 2, f.len / 2, y1 + 0.06, -0.02);
  for (const s of [0, 2]) {
    const f = box[s]!;
    for (const e of [-1, 1]) {
      banner(f.m, e * (half + side / 2), y1 - 0.45, 0.13, 1.5, cloth);
      torch(f.m, e * (half + 0.3), y0 + 1.45, 0.2);
    }
    // a shield over the way in
    P(f.m, 'stone', 0, y1 - 0.55, 0.06, 0.46, 0.42, 0.12, '#f3e8cf');
    P(f.m, 'cone', 0, y1 - 0.9, 0.06, 0.46, 0.34, 0.12, '#f3e8cf', Math.PI);
    P(f.m, 'box', 0, y1 - 0.6, 0.13, 0.12, 0.5, 0.03, cloth);
    P(f.m, 'box', 0, y1 - 0.55, 0.13, 0.42, 0.12, 0.03, cloth);
  }
  for (const e of [-1, 1]) flag(mul(m, T(e * (GATE - 0.25), 0, 0)), y1 + 0.1);
}

function turret(f: Fort, c: Corner, i: number) {
  if (c.into) return;
  const m = T(c.x, 0, c.z);
  // a slight bend is only filled in
  if (!c.tower) {
    P(m, 'cyl', 0, (c.low - 0.4 + c.top) / 2, 0, 1.12, c.top - c.low + 0.4, 1.12, now.style.far);
    P(m, 'cyl', 0, c.top + 0.05, 0, 1.26, 0.1, 1.26, now.style.stone[2]!);
    return;
  }
  // the same as any other part of a castle
  const { form = BOX, top = TEETH, c: color = 0 } = f.wall,
    size = TOWER * 2,
    h = towerOf(f, c, i),
    { n } = h,
    lid = roofAt(h),
    plan = {
      ...{ kind: 'tower', style: STYLES.indexOf(now.style), use: KEEP, color, w: size, d: size, r: h.r ?? 0, n },
      ...{
        ridge: 0,
        rise: crest(h),
        front: 0,
        doors: [],
        pass: null,
        near: [],
        at: [0, 0],
        beside: null,
        chimney: null,
      },
      part: {
        ...{ form, top, open: h.open, carry: null, aloft: false, leans: false, side: false },
        high: f.doors.filter((d) => d.corner === i).map((d) => [d.t, d.u, d.y - h.y]),
      },
      base: Math.max(0.2, h.y - c.low + 0.4),
    } as unknown as Plan;
  part(h, plan, now.lod);
  if (top === TEETH && n < 3 && (i + f.wall.s) % 2 === 0) flag(m, lid);
}

/** Steps of stone along the inside of the wall, up to the walk */
function steps(s: Stretch, { at, way, long, y0, y1 }: Stairs) {
  const { style, lod } = now,
    m = mul(frameOf(s), T(at, 0, STEPS.out)),
    wide = STEPS.half * 2,
    r = spot(895),
    low = (x: number) => Math.min(ground(m, x, 0), ground(m, x, -STEPS.half)) - 0.35,
    slab = (x: number, l: number, y: number) => {
      const g = low(x);
      if (y - 0.1 > g)
        P(
          m,
          lod ? 'wall' : 'box',
          x,
          (y - 0.1 + g) / 2,
          0.02,
          l + 0.01,
          y - 0.1 - g,
          wide,
          lod ? style.far : style.mortar,
        );
      P(m, 'block', x, y - 0.06, 0, l + 0.05, 0.14, wide + 0.06, lod ? style.far : any(style.stone, r));
    };
  slab(0, STEPS.landing * 2, y1);
  const n = Math.max(3, Math.round((y1 - y0) / 0.21)),
    deep = (long - STEPS.landing) / n;
  for (let i = 0; i < n; i++)
    slab(way * (STEPS.landing + (i + 0.5) * deep), deep, y1 - ((i + 1) * (y1 - y0)) / (n + 1));
  // the same stones as the wall behind it, under the line of the steps
  const [x0, x1] = [Math.min(-way * STEPS.landing, way * long), Math.max(-way * STEPS.landing, way * long)];
  if (!lod)
    for (const { x, y, w, h, r: q } of blocks(x0, x1, Math.min(low(x0), low(x1)), y1 - 0.12, 896, [], { unit: 0.27 })) {
      const t = Math.max(0, x * way + w / 2 - STEPS.landing) / (long - STEPS.landing);
      if (y + h / 2 > y1 + (y0 - y1) * t - 0.1 || q() > 0.75) continue;
      P(
        m,
        'block',
        x,
        y,
        -STEPS.half + 0.02,
        w - 0.045,
        h - 0.045,
        0.14 + q() * 0.1,
        any(style.stone, q),
        0,
        0,
        0,
        0.92 + q() * 0.16,
      );
    }
  if (!lod) {
    const end = mul(m, T(-way * STEPS.landing, 0, 0), RY((-way * Math.PI) / 2));
    stones(end, -STEPS.half, STEPS.half, low(-way * STEPS.landing), y1, 0.02, () => -Infinity, 77);
  }
  // a rail on the side of the yard
  const z = -STEPS.half + 0.05,
    rail = (x0: number, h0: number, x1: number, h1: number) => {
      const l = Math.hypot(x1 - x0, h1 - h0);
      P(
        m,
        'stone',
        (x0 + x1) / 2,
        (h0 + h1) / 2 + 0.72,
        z,
        l + 0.06,
        0.07,
        0.08,
        style.wood,
        0,
        0,
        Math.atan2(h1 - h0, x1 - x0),
      );
      if (!lod)
        for (const [x, h] of [
          [x0, h0],
          [x1, h1],
        ] as const)
          P(m, 'stone', x, h + 0.36, z, 0.08, 0.76, 0.08, style.wood);
    };
  rail(-way * STEPS.landing * 0.9, y1, way * STEPS.landing, y1);
  rail(way * STEPS.landing, y1, way * (long - 0.1), y0 + 0.1);
}
/** Posts and a roof over the walk, from one tower to the next */
function shelter(s: Stretch, m: Matrix4, all: [number, number][]) {
  const { style } = now;
  for (const [a, b] of all) {
    const len = b - a;
    if (len < 1.2) continue;
    const y = (x: number) => s.ya + ((s.yb - s.ya) * x) / s.len + 0.06,
      n = Math.max(1, Math.round(len / 1.9)),
      g = mul(m, T((a + b) / 2, y((a + b) / 2), 0), RZ(Math.atan2(s.yb - s.ya, s.len)));
    for (let i = 0; i <= n; i++) {
      const x = a + 0.12 + (i / n) * (len - 0.24);
      for (const z of [-0.46, 0.46]) {
        P(m, 'stone', x, y(x) + COVER / 2, z, 0.13, COVER, 0.13, style.wood);
        if (now.lod) continue;
        for (const e of [-1, 1])
          if (i + e >= 0 && i + e <= n)
            P(m, 'stone', x + e * 0.2, y(x) + COVER - 0.24, z, 0.08, 0.55, 0.08, style.wood, 0, 0, e * -0.8);
      }
    }
    for (const z of [-0.46, 0.46]) P(g, 'stone', 0, COVER, z, len, 0.13, 0.15, style.wood);
    roof(g, len, 1.05, COVER + 0.05, { rise: 0.75, eave: 0.28, end: 0.02, sag: 0, small: true });
  }
}

/** Sharpened logs side by side */
function stakes(s: Stretch, k: number, cloth: string, high = 0) {
  const { lod } = now,
    m = frameOf(s),
    n = Math.round(s.len / (lod ? 0.62 : 0.31)),
    r = spot(880, k),
    logs = ['#a5805e', '#94714f', '#b58f6b', '#9c7a58'];
  const free = (x: number, room: number) => !s.gates.some((g) => Math.abs(g.at - x) < room),
    over = (x: number) => s.sluices.find((w) => x > w.lo && x < w.hi);
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n) * s.len;
    if (!free(x, 1.35)) continue;
    const dry = ground(m, x, 0),
      wet = over(x),
      // over water they hang from the beams, and end a little over it
      y = wet ? wet.level + 0.75 : dry,
      h = 2.05 + high + r() * 0.3 - (wet ? 0.55 : 0),
      w = (s.len / n) * (1.05 + r() * 0.1),
      c = any(logs, r);
    P(m, 'trunk', x, y + h / 2 - 0.2, (r() - 0.5) * 0.05, w, h + 0.4, 0.32, c, 0, r() * 6);
    if (wet) P(m, 'cone', x, y - 0.5, 0, w * 0.9, 0.3, 0.28, c, Math.PI);
    P(m, 'cone', x, y + h + 0.14, 0, w * 0.92, 0.36, 0.3, '#d9bd92');
  }
  const bays = Math.max(1, Math.round(s.len / 1.6));
  for (let i = 0; i < bays; i++) {
    const [x0, x1] = [(i / bays) * s.len, ((i + 1) / bays) * s.len],
      x = (x0 + x1) / 2;
    if (!free(x, 1.35 + (x1 - x0) / 2)) continue;
    const [y0, y1] = [x0, x1].map((u) => Math.max(ground(m, u, 0), (over(u)?.level ?? -99) + 0.2)) as [number, number];
    for (let h = 0.7; h < 1.6 + high; h += 0.85)
      for (const z of [-0.2, 0.2])
        P(
          m,
          'box',
          x,
          (y0 + y1) / 2 + h,
          z,
          Math.hypot(x1 - x0, y1 - y0) + 0.05,
          0.12,
          0.08,
          DARK,
          0,
          0,
          Math.atan2(y1 - y0, x1 - x0),
        );
  }
  for (const w of s.sluices) {
    // posts in the water, and a beam that carries the rest
    const n = Math.max(1, Math.round((w.hi - w.lo) / 2.4)),
      y = w.level + 0.62;
    for (let i = 0; i <= n; i++) {
      const x = w.lo + ((w.hi - w.lo) * i) / n,
        low = Math.min(w.bed, ground(m, x, 0)) - 0.4;
      P(m, 'trunk', x, (low + y + 0.5) / 2, 0.24, 0.24, y + 0.5 - low, 0.24, logs[1]!);
    }
    P(m, 'trunk', (w.lo + w.hi) / 2, y, 0.24, 0.24, w.hi - w.lo + 0.7, 0.24, logs[2]!, 0, 0, Math.PI / 2);
  }
  for (const g of s.gates) {
    const q = mul(m, T(g.at, g.y, 0));
    for (const e of [-1, 1]) {
      P(q, 'trunk', e * 1.3, 1.45 + high / 2, 0, 0.38, 3.7 + high, 0.38, logs[1]!);
      P(q, 'cone', e * 1.3, 3.42 + high, 0, 0.38, 0.4, 0.38, '#d9bd92');
      torch(q, e * 1.3, 1.75, 0.25);
      // the leaves stand open
      const d = mul(q, T(e * 1.12, 0, -0.1), RY(e * 1.25));
      for (let i = 0; i < 4; i++) P(d, 'stone', -e * (0.13 + i * 0.26), 1.05, 0, 0.25, 2, 0.1, logs[i % 4]!);
      for (const h of [0.45, 1.65]) P(d, 'box', -e * 0.52, h, 0.07, 1, 0.12, 0.05, IRON);
    }
    P(q, 'trunk', 0, 2.75 + high, 0, 0.3, 3.3, 0.3, logs[2]!, 0, 0, Math.PI / 2);
    banner(q, 0, 2.6 + high, 0.16, 0.7, cloth);
  }
}
/** A platform on four legs at the corner of a palisade */
function lookout(c: Corner, i: number, seed: number) {
  const m = T(c.x, 0, c.z);
  if (!c.tower) return;
  const y = c.top + 0.1,
    w = 0.85;
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const h = y + 1.75 - c.low + 0.4;
      P(m, 'trunk', a * w, c.low - 0.4 + h / 2, b * w, 0.22, h, 0.22, WOOD);
    }
  P(m, 'box', 0, y, 0, w * 2 + 0.4, 0.14, w * 2 + 0.4, '#b08c66');
  const f = faces(m, w * 2 + 0.2, w * 2 + 0.2);
  for (const q of f) {
    P(q.m, 'box', 0, y + 0.62, 0, q.len, 0.1, 0.09, WOOD);
    for (let k = 0; !now.lod && k < 6; k++)
      P(q.m, 'stone', ((k + 0.5) / 6 - 0.5) * q.len, y + 0.33, 0, 0.26, 0.55, 0.06, k % 2 ? '#a5805e' : '#b58f6b');
    const long = Math.min(2.4, y - c.low - 0.4);
    if (!now.lod)
      for (const e of [-1, 1])
        P(
          q.m,
          'box',
          0,
          y - 0.2 - long / 2,
          -0.08,
          0.09,
          Math.hypot(long, w * 1.8),
          0.07,
          DARK,
          0,
          0,
          e * Math.atan2(w * 1.8, long),
        );
  }
  spire(m, w * 1.6, y + 1.7, 1.25);
  if ((i + seed) % 2 === 0) flag(m, y + 2.95);
}

/** Where a flat roof has an open edge: not where a neighbour stands on it, or carries on at the same height */
export function edges(m: Matrix4, len: number, top: number): [number, number][] {
  const n = Math.max(2, Math.round(len / 0.2)),
    out: [number, number][] = [];
  let from: number | null = null;
  for (let i = 0; i <= n; i++) {
    const e = i < n ? mul(m, T(((i + 0.5) / n - 0.5) * len, 0, -0.05)).elements : null,
      free =
        !!e &&
        !now.plan.near.some(
          (b) =>
            outside(b, e[12]!, e[14]!) < 0.02 &&
            b.top > e[13]! + top - 0.45 &&
            (b.foot ?? -Infinity) < e[13]! + top + 0.6,
        ),
      x = (i / n - 0.5) * len;
    if (free && from === null) from = x;
    if (free || from === null) continue;
    if (x - from > 0.55) out.push([from, x]);
    from = null;
  }
  return out;
}
/** Sharpened logs along the edge of a flat roof */
export function spikes(m: Matrix4, x0: number, x1: number, y: number) {
  const n = Math.max(2, Math.round((x1 - x0) / (now.lod ? 0.6 : 0.3))),
    w = (x1 - x0) / n,
    r = spot(870, Math.round(x0 * 9 + y)),
    logs = ['#a5805e', '#94714f', '#b58f6b', '#9c7a58'];
  for (let i = 0; i < n; i++) {
    const h = 0.72 + r() * 0.1,
      x = x0 + (i + 0.5) * w;
    P(m, 'trunk', x, y + h / 2 - 0.25, 0.02, w * 1.08, h + 0.5, 0.26, any(logs, r), 0, r() * 6);
    P(m, 'cone', x, y + h + 0.11, 0.02, w * 0.9, 0.24, 0.24, '#d9bd92');
  }
  P(m, 'box', (x0 + x1) / 2, y + 0.42, -0.12, x1 - x0, 0.1, 0.07, DARK);
}
