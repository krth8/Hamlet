import type { Matrix4 } from 'three/webgpu';
import { P, any, faces, ground, now, spot } from './kit';
import { blocks } from './masonry';
import type { Plan } from './plan';
import type { Wall } from './style';

/** An opening in a side. `arch` rounds its top. */
export interface Gap {
  u: number;
  y: number;
  w: number;
  h: number;
  arch?: boolean;
}
export type Gaps = Record<number, Gap[]>;
export const PASS_TOP = 1.72;

/** The solid inside of a storey, split where a path goes through */
function core(
  m: Matrix4,
  w: number,
  d: number,
  y0: number,
  y1: number,
  color: string,
  pass: Plan['pass'],
  painted = false,
) {
  const t = painted ? 'wall' : 'box';
  if (!pass) return P(m, t, 0, (y0 + y1) / 2, 0, w, y1 - y0, d, color);
  const across = pass.axis ? d : w,
    lo = pass.u - pass.w / 2,
    hi = pass.u + pass.w / 2;
  for (const [a, b] of [
    [-across / 2, lo],
    [hi, across / 2],
  ] as const) {
    const c = (a + b) / 2,
      k = b - a;
    // the walls of the passage are seen from close by
    if (pass.axis) P(m, 'wall', 0, (y0 + y1) / 2, c, w, y1 - y0, k, now.style.far);
    else P(m, 'wall', c, (y0 + y1) / 2, 0, k, y1 - y0, d, now.style.far);
  }
  const y = (PASS_TOP + y1) / 2,
    h = y1 - PASS_TOP;
  if (pass.axis) P(m, 'box', 0, y, pass.u, w, h, pass.w, now.style.wood);
  else P(m, 'box', pass.u, y, 0, pass.w, h, d, now.style.wood);
}

/** The free stretches of a row between the openings */
function runs(len: number, y: number, gaps: Gap[] = []) {
  const cut = gaps
    .filter((g) => Math.abs(y - g.y) < g.h / 2 + 0.03)
    .map((g) => {
      const top = g.y + g.h / 2 - y;
      const half =
        g.arch && top < g.w / 2 ? Math.sqrt(Math.max(0, 1 - (1 - (2 * top) / g.w) ** 2)) * (g.w / 2) : g.w / 2;
      return [g.u - half, g.u + half] as const;
    })
    .sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let u = -len / 2;
  for (const [a, b] of [...cut, [len / 2, len / 2] as const]) {
    if (a - u > 0.05) out.push([u, a]);
    u = Math.max(u, b);
  }
  return out;
}

function rubble(
  m: Matrix4,
  w: number,
  d: number,
  y0: number,
  y1: number,
  gaps: Gaps,
  pass: Plan['pass'],
  patchy: boolean,
) {
  const { style, lod } = now;
  if (lod) {
    core(m, w + 0.12, d + 0.12, y0, patchy ? Math.min(y1, 0.45) : y1, style.far, pass, true);
    if (patchy) core(m, w + 0.04, d + 0.04, 0.4, y1, now.wall, pass);
    return;
  }
  core(m, w - 0.02, d - 0.02, y0, y1, patchy ? now.wall : style.mortar, pass);
  for (const f of faces(m, w, d)) {
    // the corners are shared, so the stones of two sides take turns at reaching around them
    const end = f.len / 2 + 0.05;
    for (const { x, y, w: k, h, r } of blocks(-end, end, y0, y1, now.h.s + f.s * 7, gaps[f.s])) {
      // nothing is seen of the stones under the ground
      if (y + h / 2 < -0.25 && y + h / 2 < ground(f.m, x, 0.1) - 0.1) continue;
      if (patchy && y > 0.5 && Math.abs(x) < f.len / 2 - 0.3)
        if (Math.sin(x * 2.1 + f.s * 3 + now.h.s) * Math.sin(y * 2.6 + f.s) < 0.5) continue;
      P(
        f.m,
        'block',
        x,
        y,
        0,
        k - 0.035,
        h - 0.035,
        // some stand further out of the mortar than others
        0.1 + r() * 0.15,
        any(style.stone, r),
        (r() - 0.5) * 0.06,
        (r() - 0.5) * 0.06,
        (r() - 0.5) * 0.07,
        0.9 + r() * 0.2,
      );
    }
  }
}

/** Where the plaster has come off, the stones behind it show */
function worn(m: Matrix4, w: number, d: number, y0: number, y1: number, gaps: Gaps) {
  const { style, lod } = now;
  if (lod || style.name !== 'tale') return;
  for (const f of faces(m, w, d)) {
    const r = spot(f.s + 51, Math.round(y0 * 3));
    if (r() > 0.55) continue;
    const u = (r() - 0.5) * f.len * 0.8,
      v = y0 + r() * (y1 - y0) * 0.7,
      wide = 0.35 + r() * 0.35;
    for (const b of blocks(-f.len / 2 + 0.2, f.len / 2 - 0.2, y0 + 0.1, y1 - 0.15, now.h.s + f.s * 7, gaps[f.s], {
      unit: 0.19,
    }))
      if (Math.hypot((b.x - u) / 1.3, b.y - v) < wide)
        P(
          f.m,
          'block',
          b.x,
          b.y,
          0,
          b.w - 0.03,
          b.h - 0.03,
          0.05 + b.r() * 0.03,
          any(style.stone, b.r),
          0,
          0,
          (b.r() - 0.5) * 0.06,
          1.04,
        );
  }
}

function plaster(m: Matrix4, w: number, d: number, y0: number, y1: number, gaps: Gaps) {
  const { style, lod } = now;
  P(m, 'box', 0, (y0 + y1) / 2, 0, w, y1 - y0, d, now.wall);
  if (lod > 1) return;
  worn(m, w, d, y0, y1, gaps);
  // dressed stones up the corners
  const step = lod ? 0.6 : 0.3;
  for (const f of faces(m, w, d))
    for (let y = y0, i = 0; y < y1 - 0.1; y += step, i++)
      for (const e of [-1, 1])
        P(
          f.m,
          'block',
          e * (f.len / 2 - (i % 2 ? 0.16 : 0.09)),
          y + step / 2,
          0,
          i % 2 ? 0.38 : 0.24,
          step - 0.02,
          0.12,
          style.stone[2]!,
          0,
          0,
          0,
          0.94 + (i % 3) * 0.05,
        );
}

function timber(m: Matrix4, w: number, d: number, y0: number, y1: number, gaps: Gaps, over: boolean) {
  const { style, lod } = now,
    h = y1 - y0;
  P(m, 'box', 0, y0 + h / 2, 0, w, h, d, now.wall);
  worn(m, w, d, y0, y1, gaps);
  for (const f of faces(m, w, d)) {
    const r = spot(f.s + 11, Math.round(y0)),
      n = Math.max(2, Math.round(f.len / 1.05)),
      pattern = Math.floor(spot(20, Math.round(y0))() * 4 + f.s * 0.5) % 4;
    const beam = (x: number, y: number, a: number, b: number, rz = 0) =>
      P(f.m, 'stone', x, y, 0.03, a, b, 0.13, style.wood, 0, 0, rz, 0.92 + r() * 0.16);
    beam(0, y0 + 0.08, f.len + 0.2, 0.19);
    if (lod > 1) continue;
    beam(0, y1 - 0.07, f.len + 0.16, 0.16);
    const open = gaps[f.s] ?? [],
      free = (u: number, half = 0.08) => !open.some((g) => Math.abs(g.u - u) < g.w / 2 + half);
    for (let i = 0; i <= n; i++) {
      const u = (i / n - 0.5) * f.len;
      if (i % n === 0 || free(u)) beam(u, y0 + h / 2, i % n ? 0.12 : 0.2, h, (r() - 0.5) * 0.03);
    }
    if (lod) continue;
    const bay = f.len / n,
      L = Math.hypot(bay, h * 0.86) * 0.97,
      a = Math.atan2(h * 0.86, bay);
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n - 0.5) * f.len,
        e = u < 0 ? 1 : -1;
      if (!free(u, bay / 2 - 0.1)) {
        // a short cross under the window
        const g = open.find((q) => Math.abs(q.u - u) < bay / 2);
        if (g && pattern % 2 && g.y - g.h / 2 - y0 > 0.4) {
          const k = g.y - g.h / 2 - y0 - 0.2;
          for (const q of [-1, 1]) beam(g.u, y0 + 0.16 + k / 2, Math.hypot(0.7, k), 0.08, q * Math.atan2(k, 0.7));
        }
        continue;
      }
      if (pattern === 0) beam(u, y0 + h / 2, L, 0.11, e * a);
      else if (pattern === 1) for (const q of [-1, 1]) beam(u, y0 + h / 2, L, 0.1, q * a);
      else if (pattern === 2) {
        beam(u, y0 + h * 0.5, bay, 0.1);
        if (i % 2) beam(u, y0 + h * 0.27, Math.hypot(bay, h * 0.4), 0.09, e * Math.atan2(h * 0.4, bay));
      } else for (const q of [-1, 1]) beam(u + q * bay * 0.27, y0 + h * 0.75, 0.62, 0.1, q * 0.85);
    }
    // ends of the floor beams carry the overhang
    if (over)
      for (let i = 0; i <= n * 2; i++)
        P(f.m, 'stone', (i / n / 2 - 0.5) * f.len * 0.98, y0 - 0.09, -0.03, 0.13, 0.15, 0.36, style.wood);
  }
}

function logs(m: Matrix4, w: number, d: number, y0: number, y1: number, gaps: Gaps, pass: Plan['pass']) {
  const { style, lod } = now;
  core(m, w - (lod ? 0 : 0.1), d - (lod ? 0 : 0.1), y0, y1, lod ? now.wall : style.wood, pass);
  if (lod > 1) return;
  const step = lod ? 0.62 : 0.24;
  for (const f of faces(m, w, d))
    for (let y = y0 + (f.s % 2 ? step / 2 : 0), i = 0; y < y1 - 0.05; y += step, i++) {
      const r = spot(f.s + 31, i + Math.round(y0 * 10));
      // notched corners reach past each other
      for (const [a, b] of runs(f.len + 0.5, y + step / 2, gaps[f.s]))
        P(
          f.m,
          'stone',
          (a + b) / 2,
          y + step / 2,
          -0.02,
          b - a,
          lod ? 0.1 : 0.23,
          lod ? 0.16 : 0.22,
          now.wall,
          0,
          0,
          0,
          0.84 + r() * 0.28,
        );
    }
}

function planks(m: Matrix4, w: number, d: number, y0: number, y1: number, gaps: Gaps, pass: Plan['pass']) {
  const { style, lod } = now,
    h = y1 - y0,
    trim = style.name === 'norse' ? style.wood : style.trim;
  core(m, w, d, y0, y1, lod ? now.wall : style.wood, pass);
  for (const f of faces(m, w, d)) {
    if (lod < 2) {
      const n = Math.max(3, Math.round(f.len / (lod ? 0.9 : 0.27))),
        k = f.len / n;
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) / n - 0.5) * f.len,
          shade = 0.84 + spot(f.s + 41, i)() * 0.26,
          thick = 0.09 + (i % 2) * 0.05,
          // a tower has several windows over each other
          open = (gaps[f.s] ?? []).filter((q) => Math.abs(q.u - u) < q.w / 2 - 0.02).sort((q, o) => q.y - o.y),
          ends = [y0, ...open.flatMap((q) => [q.y - q.h / 2, q.y + q.h / 2]), y1];
        for (let c = 0; c < ends.length; c += 2) {
          const [a, b] = [ends[c]!, ends[c + 1]!];
          if (b - a > 0.05)
            P(f.m, 'stone', u, (a + b) / 2, 0.01, lod ? 0.12 : k - 0.015, b - a, thick, now.wall, 0, 0, 0, shade);
        }
      }
      if (!gaps[f.s]?.some((g) => g.y - g.h / 2 < y0 + 0.1))
        P(f.m, 'box', 0, y0 + 0.06, 0.06, f.len + 0.22, 0.17, 0.16, trim);
      P(f.m, 'box', 0, y1 - 0.06, 0.06, f.len + 0.2, 0.14, 0.14, trim);
    }
    P(f.m, 'box', f.len / 2, y0 + h / 2, 0, 0.22, h, 0.22, trim);
  }
}

/** One storey. `foot` is how far it goes down under the floor, always in stone. */
export function storey(
  kind: Wall,
  m: Matrix4,
  w: number,
  d: number,
  y0: number,
  y1: number,
  gaps: Gaps,
  o: { foot?: number; pass?: Plan['pass']; over?: boolean } = {},
) {
  const pass = o.pass ?? null,
    foot = o.foot ?? 0;
  if (kind === 'stone' || kind === 'patchy') return rubble(m, w, d, y0 - foot, y1, gaps, pass, kind === 'patchy');
  const sill = foot ? 0.28 : 0;
  if (foot) rubble(m, w + 0.1, d + 0.1, y0 - foot, y0 + sill, gaps, pass, false);
  if (kind === 'logs') logs(m, w, d, y0 + sill, y1, gaps, pass);
  else if (kind === 'planks') planks(m, w, d, y0 + sill, y1, gaps, pass);
  else if (kind === 'plaster') plaster(m, w, d, y0 + sill, y1, gaps);
  else timber(m, w, d, y0 + sill, y1, gaps, !!o.over);
}
