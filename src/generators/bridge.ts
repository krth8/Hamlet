import { curve } from '../core/curves';
import { H, W, samp } from '../core/grid';
import { clamp, mix, pick, rng } from '../core/math';
import type { Pt, Rand, Stroke } from '../core/types';
import { frame, put, setBorn } from './parts';
import { STEP, drawbridges } from '../world/moat';
import { MORTAR, ROCK, STONE } from './style';

/** Where a bridge goes and how high it is: along it, `t` runs from 0 to 1 */
/** `high` tells how much it arches */
/** Height of either end, where that is not the ground: a pier that something else goes on from */
export type Ends = [number | undefined, number | undefined];
export function deck(pts: Pt[], high = 1, ends: Ends = [undefined, undefined]) {
  pts = curve(pts, 0.34);
  const n = pts.length,
    L = (n - 1) * 0.34,
    y0 = ends[0] ?? samp(H, ...pts[0]),
    y1 = ends[1] ?? samp(H, ...pts[n - 1]);
  let wl = -9;
  for (const p of pts) {
    const w = samp(W, ...p),
      h = samp(H, ...p);
    if (w > h) wl = Math.max(wl, w);
  }
  if (wl < -5) {
    wl = Math.min(...pts.map((p) => samp(H, ...p)));
  }
  const rise = clamp(L * 0.11, 0.4, 1.7) * high;
  const lift = (t: number) => Math.sin(Math.PI * t);
  const dk = (t: number) =>
    Math.max(mix(y0, y1, t) + rise * lift(t), Math.min(wl + 0.75, mix(y0, y1, t) + 3 * lift(t) + 0.0)) + 0.06;
  return { pts, L, wl, dk };
}
export function bridge(
  line: Pt[],
  seed: number,
  b?: number,
  wood = false,
  wide = 1,
  high = 1,
  far = false,
  ends?: Ends,
) {
  const { pts, L, wl, dk } = deck(line, high, ends),
    n = pts.length,
    wid = 0.72 * wide;
  if (n < 4) return;
  const r = rng(seed);
  setBorn(b);
  if (wood) return timber(pts, r, dk, wide, far);
  const na = Math.max(1, Math.round(L / 4.2)),
    sp = L / na;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1),
      p = pts[i],
      a = pts[Math.max(0, i - 1)],
      c = pts[Math.min(n - 1, i + 1)],
      ry = Math.atan2(c[0] - a[0], c[1] - a[1]),
      y = dk(t),
      g = samp(H, ...p),
      s = t * L,
      mid = (Math.floor(Math.min(s, L - 0.01) / sp) + 0.5) * sp,
      q = (s - mid) / (sp / 2 - 0.38),
      dm = dk(mid / L),
      dl = Math.abs(t - 0.5) * -0.0 + t * 1.1;
    const slope = Math.atan2(dk(Math.min(1, t + 1 / n)) - dk(Math.max(0, t - 1 / n)), 0.68);
    let u = g - 0.3;
    if (Math.abs(q) < 1) u = Math.max(u, wl - 0.15 + (dm - 0.42 - wl + 0.15) * Math.sqrt(1 - q * q));
    u = Math.min(u, y - 0.3);
    frame(p[0], 0, p[1], ry);
    if (far) {
      // whole blocks of stone, two steps long on top
      if (y - 0.05 > u) put('wall', 0, (y + u) / 2, 0, wid * 2 + 0.1, y - u, 0.37, ROCK);
      if (i % 2 === 0)
        for (const e of [-1, 1]) put('box', e * wid, y + 0.17, 0, 0.22, 0.34, 0.76, STONE[2]!, 0, -slope);
      continue;
    }
    if (y - 0.12 > u) put('box', 0, (y - 0.1 + u) / 2, 0, wid * 2 - 0.12, y - 0.1 - u, 0.37, MORTAR, dl);
    for (const e of [-1, 1]) {
      for (let v = y - 0.16, row = 0; v > u - 0.05; v -= 0.23, row++)
        put(
          'block',
          e * (wid - 0.04),
          v,
          row % 2 ? 0.08 : -0.08,
          0.15 + r() * 0.12,
          0.17 + r() * 0.055,
          0.27 + r() * 0.09,
          pick(STONE, r),
          dl + 0.1 + r() * 0.1,
          0,
          0,
          0,
          0.9 + r() * 0.2,
        );
      put(
        'block',
        e * (wid - 0.02),
        y + 0.17,
        0,
        0.2,
        0.3,
        0.345,
        pick(STONE, r),
        dl + 0.25,
        -slope,
        0,
        0,
        0.98 + r() * 0.14,
      );
      if (i % 5 == 0 || i == n - 1)
        put('block', e * (wid - 0.02), y + 0.26, 0, 0.32, 0.62, 0.32, STONE[2], dl + 0.35, 0, 0, 0, 1.05);
    }
    for (const e of [-1, 0, 1])
      put(
        'block',
        e * 0.4 * wide,
        y - 0.02,
        e ? 0.05 : -0.06,
        0.4 * wide,
        0.12,
        0.36,
        pick(STONE, r),
        dl + 0.15,
        -slope,
        0,
        0,
        1.02 + r() * 0.16,
      );
  }
  if (far) return;
  for (let k = 0; k < na; k++) {
    const mid = (k + 0.5) * sp,
      hw = sp / 2 - 0.32,
      hh = dk(mid / L) - 0.36 - wl + 0.12;
    if (hh < 0.25) continue;
    const m = Math.max(7, Math.round(((hw + hh) * 3.14) / 2 / 0.3));
    for (let i = 0; i <= m; i++) {
      const a = (Math.PI * i) / m,
        s = mid - Math.cos(a) * hw,
        t = clamp(s / L, 0, 1),
        j = t * (n - 1),
        f = Math.min(n - 2, j | 0),
        x = mix(pts[f][0], pts[f + 1][0], j - f),
        z = mix(pts[f][1], pts[f + 1][1], j - f),
        ry = Math.atan2(pts[f + 1][0] - pts[f][0], pts[f + 1][1] - pts[f][1]);
      const y = wl - 0.12 + Math.sin(a) * hh;
      if (y > dk(t) - 0.1) continue;
      frame(x, y, z, ry);
      for (const e of [-1, 1])
        put(
          'block',
          e * (wid + 0.03),
          0,
          0,
          0.24,
          0.34,
          0.25,
          STONE[(i * 2) % 5],
          t * 1.1 + 0.3,
          Math.atan2(-Math.cos(a) * hh, Math.sin(a) * hw) * -1 - Math.PI * 0,
          0,
          0,
          1.12,
        );
    }
  }
}

/** A bridge of planks on trestles, with a rail of round poles */
function timber(pts: Pt[], r: Rand, dk: (t: number) => number, wide: number, far: boolean) {
  const n = pts.length,
    wid = 0.74 * wide,
    WOOD = ['#a98a68', '#9c7e5e', '#b89a77', '#8f7458'];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1),
      a = pts[Math.max(0, i - 1)]!,
      c = pts[Math.min(n - 1, i + 1)]!,
      ry = Math.atan2(c[0] - a[0], c[1] - a[1]),
      y = dk(t),
      tilt = -Math.atan2(dk(Math.min(1, t + 1 / n)) - dk(Math.max(0, t - 1 / n)), 0.68),
      dl = t * 1.1;
    frame(pts[i]![0], y, pts[i]![1], ry);
    if (far && i % 2 === 0) {
      put('box', 0, 0, 0, wid * 2 + 0.05, 0.14, 0.76, pick(WOOD, r), 0, tilt, 0, 0, 0.88);
      for (const e of [-1, 1]) put('box', e * wid, 0.62, 0, 0.09, 0.14, 0.76, WOOD[3]!, 0, tilt);
    }
    for (const e of far ? [] : [-0.085, 0.085])
      put(
        'stone',
        (r() - 0.5) * 0.08,
        0,
        e,
        wid * 2 + r() * 0.12,
        0.08,
        0.16,
        pick(WOOD, r),
        dl,
        tilt,
        (r() - 0.5) * 0.05,
        0,
        0.92 + r() * 0.16,
      );
    for (const e of far ? [] : [-1, 1]) {
      put('box', e * (wid - 0.16), -0.13, 0, 0.14, 0.18, 0.37, '#6d5440', dl, tilt);
      for (const h of [0.36, 0.68])
        put('box', e * wid, h, 0, 0.075, 0.075, 0.37, h > 0.5 ? '#a98a68' : '#8f7458', dl + 0.3, tilt);
    }
    if (i % 4 && i !== n - 1) continue;
    for (const e of [-1, 1]) {
      const g = samp(H, pts[i]![0] + Math.cos(ry) * e * wid, pts[i]![1] - Math.sin(ry) * e * wid) - y - 0.25;
      put('trunk', e * wid, (g + 0.86) / 2, 0, 0.17, 0.86 - g, 0.17, '#7d624a', dl + 0.15);
      if (g < -0.9)
        put('box', 0, g * 0.55, 0, wid * 1.9, 0.09, 0.09, '#6d5440', dl + 0.15, 0, 0, e * Math.min(0.5, -g * 0.3));
    }
  }
}

/** The stretches of a path that need a bridge over a stream, but for what a drawbridge goes over */
export function spans(f: Stroke) {
  const out: { p: Pt[]; s: number; ends?: Ends }[] = [];
  const p = curve(f.p, STEP),
    wet = p.map((q) => samp(W, ...q) - samp(H, ...q) > 0.04),
    own = drawbridges.filter((d) => d.path === f.s);
  for (const d of own) for (let i = Math.min(d.from, d.to); i <= Math.max(d.from, d.to); i++) wet[i] = false;
  let a = -1;
  for (let i = 0; i <= p.length; i++) {
    if (wet[i] && a < 0) a = i;
    if (!wet[i] && a >= 0) {
      let e = i;
      while (e < p.length && e < i + 5)
        if (wet[e]) i = e += 1;
        else e++;
      let s = Math.max(0, a - 4),
        z = Math.min(p.length - 1, i + 3);
      // it goes on from the end of a drawbridge
      const before = own.find((d) => d.on && d.to > d.from && d.to >= s && d.to <= a),
        after = own.find((d) => d.on && d.to < d.from && d.to <= z && d.to >= a);
      if (before) s = before.to;
      if (after) z = after.to;
      if (z - s > 4 || before || after)
        out.push({
          p: p.slice(s, z + 1).filter((_, k, l) => k % 4 == 0 || k == l.length - 1),
          s: f.s + a,
          ...((before || after) && { ends: [before && before.tip - 0.07, after && after.tip - 0.07] }),
        });
      a = -1;
    }
  }
  return out;
}
export const autoBridges = (f: Stroke, wood = false, far = false) =>
  spans(f).forEach(({ p, s, ends }) => bridge(p, s, f.born, wood, f.w ?? f.wide, f.h, far, ends));
