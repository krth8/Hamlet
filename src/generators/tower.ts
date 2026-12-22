import type { Matrix4 } from 'three/webgpu';
import type { House } from '../core/types';
import * as D from './details';
import { P, RX, RY, T, any, begin, clear, faces, ground, mul, now, spot } from './kit';
import { UNIT, blocks } from './masonry';
import { setBorn } from './parts';
import type { Plan } from './plan';
import { LAP, roof } from './roof';
import { FH } from './style';
import { storey } from './walls';

/** The angle of a side of the box around the tower that a door stands on */
const angle = ([s, u]: Plan['doors'][number], R: number) =>
  (s * Math.PI) / 2 + Math.asin(Math.max(-0.95, Math.min(0.95, u / R)));
const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function drum(
  m: Matrix4,
  R: number,
  y0: number,
  y1: number,
  open: [a: number, y: number, w: number, h: number][],
) {
  const { style, lod } = now;
  if (lod) return P(m, 'drum', 0, (y0 + y1) / 2, 0, R * 2 + 0.14, y1 - y0, R * 2 + 0.14, style.far);
  P(m, 'cyl', 0, (y0 + y1) / 2, 0, R * 2 - 0.02, y1 - y0, R * 2 - 0.02, style.mortar);
  const around = R * 2 * Math.PI,
    loop = Math.max(1, Math.round(around / UNIT / 5)),
    unit = around / loop / 5,
    gaps = open.flatMap(([a, y, w, h]) =>
      // an opening may lie across the place where the pattern meets itself
      [-1, 0, 1].map((k) => ({ u: (a / (2 * Math.PI) + k) * around, y, w: w + 0.1, h: h + 0.1 })),
    );
  for (const { x, y, w, h, r } of blocks(0, around, y0, y1, now.h.s + 3, gaps, { unit, loop })) {
    const g = mul(m, RY(x / R));
    if (y + h / 2 < -0.25 && y + h / 2 < ground(g, 0, R) - 0.1) continue;
    P(
      g,
      'block',
      0,
      y,
      R - 0.03,
      w - 0.03,
      h - 0.035,
      0.14 + r() * 0.13,
      any(style.stone, r),
      (r() - 0.5) * 0.06,
      (r() - 0.5) * 0.06,
      (r() - 0.5) * 0.07,
      0.9 + r() * 0.2,
    );
  }
}
/** A pointed roof that bends out at the bottom */
export function spire(m: Matrix4, R: number, y0: number, rise: number) {
  const { style, lod } = now,
    f = style.flare,
    y = (t: number) => y0 + rise - (rise * (t * (1 + f) - f * t * t)) / 1;
  if (lod) {
    P(m, 'spire', 0, y0 + rise * 0.55, 0, R * (2 - f * 0.6), rise * 0.9, R * (2 - f * 0.6), now.roof[0]!);
    if (f > 0.3) P(m, 'spire', 0, y0 + rise * 0.17, 0, R * 2.06, rise * 0.36, R * 2.06, now.roof[1]!);
    return;
  }
  P(m, 'cone', 0, y0 + rise * 0.46, 0, R * (1.9 - f * 0.7), rise * 0.92, R * (1.9 - f * 0.7), '#5b4231');
  P(m, 'cyl', 0, y0 + 0.02, 0, R * 1.9, 0.08, R * 1.9, '#5b4231');
  const straw = style.thatch === now.plan.color,
    rows = Math.round(Math.hypot(rise, R) / (straw ? 0.45 : 0.3));
  for (let i = 0; i < rows; i++) {
    const t = (i + 0.5) / rows,
      q = R * t,
      a = Math.atan((rise / R) * (1 + f - 2 * f * t)),
      len = R / rows / Math.cos(a),
      n = Math.max(5, Math.round((q * 6.283) / (straw ? 0.6 : 0.3))),
      r = spot(520, i);
    for (let k = 0; k < n; k++)
      P(
        mul(m, RY(((k + (i % 2) * 0.5) / n) * 6.283), T(0, y(t), q), RX(a - LAP + (r() - 0.5) * 0.07)),
        straw ? 'thatch' : 'tile',
        0,
        0.08 + r() * 0.02,
        (r() - 0.5) * 0.05,
        ((6.283 * q) / n) * (straw ? 1.12 : 0.94 + r() * 0.1),
        straw ? 0.2 : 0.07 + r() * 0.03,
        len * (1.42 + r() * 0.14),
        any(now.roof, r),
        0,
        (r() - 0.5) * 0.12,
        0,
        0.92 + r() * 0.16,
      );
  }
}

export function tower(h: House, p: Plan, lod = 0) {
  begin(h, p, lod);
  setBorn(h.born, h.y);
  if (now.style.name === 'norse') return stave(p);
  const { style, m } = now,
    tale = style.name === 'tale',
    R = p.r,
    // the storybook tower wears a timbered storey on top
    head = tale && p.n > 1 ? 1 : 0,
    stone = (p.n - head) * FH + (head ? 0 : 0.7),
    top = p.n * FH + (head ? 0.1 : 0.7),
    doors = p.doors.map((o) => angle(o, R)),
    open: [number, number, number, number][] = doors.map((a) => [a, 0.8, 1.1, 1.8]);
  for (let f = 0; f < p.n - head; f++)
    for (let k = 0; k < 3; k++) {
      const a = (doors[0] ?? 0) + k * 2.094 + f * 0.7;
      if (f || !doors.some((o) => Math.abs(turned(o - a)) * R < 1.3)) open.push([a, f * FH + 1.3, 0.62, 0.9]);
    }
  drum(m, R, -p.base, stone, open);
  for (const a of doors) D.doorAt(mul(m, RY(a), T(0, 0, R)), 0);
  for (const [a, y] of open.slice(doors.length)) D.windowAt(mul(m, RY(a), T(0, 0, R)), 0, y, 0.48, 0.72);
  let out = R;
  if (head) {
    out = R + 0.32;
    const n = Math.max(8, Math.round((out * 6.283) / 0.95));
    P(m, 'cyl', 0, stone + FH / 2, 0, out * 2 - 0.1, FH, out * 2 - 0.1, now.wall);
    for (let k = 0; k < n; k++) {
      const g = mul(m, RY((k / n) * 6.283), T(0, 0, out - 0.06)),
        wide = (out * 6.283) / n + 0.06;
      for (const y of [0.08, FH - 0.06]) P(g, 'stone', 0, stone + y, 0, wide, 0.17, 0.14, style.wood);
      if (lod > 1) continue;
      const side = mul(m, RY(((k + 0.5) / n) * 6.283), T(0, 0, out - 0.06));
      P(side, 'stone', 0, stone + FH / 2, 0, 0.14, FH, 0.13, style.wood);
      if (!lod) P(side, 'stone', 0, stone - 0.12, -0.12, 0.13, 0.14, 0.5, style.wood, -0.7);
      if (k % 2 === 0) D.windowAt(mul(g, T(0, 0, 0.02)), 0, stone + 1.05, 0.5, 0.74, { flowers: k % 4 === 0 });
    }
  } else if (lod) P(m, 'drum', 0, top - 0.1, 0, R * 2 + 0.5, 0.24, R * 2 + 0.5, style.far);
  else
    for (let k = 0, n = Math.round((R * 6.283) / 0.4); k < n; k++)
      P(mul(m, RY((k / n) * 6.283)), 'block', 0, top - 0.1, R + 0.1, 0.36, 0.24, 0.34, style.stone[k % 5]!);
  if (!tale && h.s % 3 === 0) {
    // an open top with battlements
    if (lod) P(m, 'drum', 0, top + 0.25, 0, R * 2 + 0.3, 0.5, R * 2 + 0.3, style.far);
    for (let k = 0, n = Math.max(6, Math.round(R * 5)); !lod && k < n; k++) {
      const g = mul(m, RY((k / n) * 6.283));
      P(g, 'block', 0, top + 0.18, R + 0.06, (6.283 * R) / n + 0.02, 0.34, 0.3, any(style.stone));
      P(g, 'block', 0, top + 0.52, R + 0.06, ((6.283 * R) / n) * 0.55, 0.36, 0.3, any(style.stone));
    }
    return flag(m, top - 0.2);
  }
  const reach = out + (tale ? 0.42 : 0.3);
  spire(m, reach, top, p.rise);
  flag(m, top + p.rise);
}

export function flag(m: Matrix4, y: number) {
  P(m, 'trunk', 0, y + 0.6, 0, 0.08, 1.5, 0.08, now.style.wood);
  P(m, 'box', 0.32, y + 1.12, 0, 0.6, 0.32, 0.03, now.door);
}

/** A stepped tower of upright planks, roof above roof, like a stave church */
function stave(p: Plan) {
  const { style, m, lod } = now,
    w = p.r * 1.75,
    doors = p.doors.map(([s, u]) => [s, Math.max(-w / 2 + 0.7, Math.min(w / 2 - 0.7, u))] as const),
    body = p.n > 1 ? p.n - 1 : 1,
    tiers = p.n > 3 ? 3 : 2;
  let y = 0,
    k = w;
  for (let f = 0; f < body; f++) {
    const gaps = Object.fromEntries(
      [0, 1, 2, 3].map((s) => [
        s,
        !f && doors.some((o) => o[0] === s)
          ? [{ u: doors.find((o) => o[0] === s)![1], y: 0.8, w: 1.1, h: 1.8 }]
          : [{ u: 0, y: y + 1.1, w: 0.66, h: 0.94 }],
      ]),
    );
    storey(f ? 'planks' : 'logs', m, k, k, y, y + FH, gaps, { foot: f ? 0 : p.base });
    for (const s of [0, 1, 2, 3])
      if (f || !doors.some((o) => o[0] === s)) D.windowAt(faces(m, k, k)[s]!.m, 0, y + 1.1, 0.52, 0.8);
    y += FH;
  }
  for (const [s, u] of doors) D.doorAt(faces(m, w, w)[s]!.m, u);
  for (let i = 0; i < tiers; i++) {
    const last = i === tiers - 1,
      rise = last ? k * 1.25 : k * 0.62;
    // two crossing gables on each tier
    for (const q of [0, 1])
      roof(mul(m, RY((q * Math.PI) / 2)), k, k, y, { rise, eave: 0.34, end: 0.3, sag: 0, small: !last });
    if (last) return flag(m, y + rise);
    const next = k * 0.56,
      high = i ? 0.75 : 1.05,
      from = y + rise * 0.62;
    storey('planks', m, next, next, from - 0.5, from + high, {});
    if (!lod || lod < 2)
      for (const f of faces(m, next, next))
        if (clear(f.m, 0, from + high / 2, 0.2)) D.windowAt(f.m, 0, from + high * 0.62, 0.34, 0.42);
    y = from + high;
    k = next;
  }
}
