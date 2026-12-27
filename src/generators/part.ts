import type { Matrix4 } from 'three/webgpu';
import { ARCADE, BOX, DOME, EIGHT, GABLE, LID, ONION, ROUND, SLITS, SPIRE, T8, TEETH } from '../core/castle';
import type { House } from '../core/types';
import { CLOTH, IRON, banner, edges, spikes, teeth, torch } from './castle';
import * as D from './details';
import { P, RX, RY, T, any, begin, clear, faces, ground, mul, now, spot } from './kit';
import { blocks } from './masonry';
import { BULBS, setBorn } from './parts';
import type { Plan } from './plan';
import { LAP, roof } from './roof';
import { section } from './section';
import { FH } from './style';
import { drum, flag, spire } from './tower';
import { PASS_TOP, storey, type Gap } from './walls';

/** Where the way up to a flat roof comes out: near the middle, and never under a neighbour */
export const HATCH = 0.95;

/** One flat face of a part, or for a round one a place on it, seen from outside with z pointing out */
interface Side {
  m: Matrix4;
  len: number;
  /** which way it looks */
  a: number;
}
const LOGS = ['#a5805e', '#94714f', '#b58f6b', '#9c7a58'];

/** The faces to put windows in */
function sidesOf(p: Plan): Side[] {
  const { m } = now;
  if (p.part!.form === BOX) return faces(m, p.w, p.d).map((f) => ({ m: f.m, len: f.len, a: (f.s * Math.PI) / 2 }));
  const n = p.part!.form === EIGHT ? 8 : Math.max(5, Math.round((p.r * 2 * Math.PI) / 2.1));
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * 2 * Math.PI;
    return { m: mul(m, RY(a), T(0, 0, p.r)), len: n === 8 ? 2 * p.r * T8 : 1.5, a };
  });
}
/** The angle around a round part of a door on a side of the box around it */
const turnOf = (p: Plan, [s, u]: Plan['doors'][number]) => {
  const a = (s * Math.PI) / 2 + Math.asin(Math.max(-0.95, Math.min(0.95, u / p.r)));
  return p.part!.form === EIGHT ? Math.round(a / (Math.PI / 4)) * (Math.PI / 4) : a;
};
const turned = (a: number) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));

interface Opening extends Gap {
  f: number;
}
/** All that opens in one face: doors, the way through, and as many windows as there is room for */
function openings(p: Plan, side: Side, i: number): Opening[] {
  const { part, n } = p,
    out: Opening[] = [],
    box = part!.form === BOX;
  for (const o of p.doors) {
    if (box ? o[0] !== i : turned(turnOf(p, o) - side.a) * p.r > 0.4) continue;
    out.push({ u: box ? o[1] : 0, y: 0.8, w: 1.12, h: 1.8, f: -1 });
  }
  if (box && p.pass && p.pass.axis === i % 2) {
    const u = i === 0 || i === 3 ? p.pass.u : -p.pass.u;
    out.push({ u, y: PASS_TOP / 2 - 0.3, w: p.pass.w, h: PASS_TOP + 0.6, arch: now.style.name !== 'norse', f: -2 });
  }
  const shut = out.slice(),
    { high } = part!;
  for (let f = 0; f < n; f++) {
    // whatever is chosen for the rest, the foot of a tower is hard to get into
    const low = !f && !part!.aloft && n > 1 && part!.open !== ARCADE,
      kind = low ? SLITS : part!.open,
      tall = kind === 0 && part!.top === GABLE && f === n - 1,
      [every, wide, h, y] =
        kind === SLITS
          ? [2.4, 0.16, 0.85, 1.1]
          : kind === ARCADE
            ? [1.35, 0.8, 1, 0.9]
            : tall
              ? [1.35, 0.62, 1.25, 1.1]
              : [1.7, 0.4, 0.95, 1.1],
      k = Math.max(1, Math.floor((side.len - 0.7) / every)),
      w = Math.min(wide, side.len - 0.5);
    if (w < 0.12) continue;
    for (let j = 0; j < k; j++) {
      const u = ((j + 0.5) / k - 0.5) * (side.len - 0.6);
      if (!f && shut.some((g) => Math.abs(g.u - u) < g.w / 2 + w / 2 + 0.25)) continue;
      // beside a door that stands on another face of something round
      if (!f && !box && p.doors.some((o) => turned(turnOf(p, o) - side.a) * p.r < 1.1)) continue;
      if (
        high.some(
          ([t, v, foot]) =>
            Math.abs(foot + 0.85 - f * FH - y) < 0.95 + h / 2 &&
            (part!.form === ROUND
              ? turned(t - side.a) * p.r < 0.6 + w / 2
              : turned(t - side.a) < 0.1 && Math.abs(v - u) < 0.55 + w / 2),
        )
      )
        continue;
      if (clear(side.m, u, f * FH + y, 0.1)) out.push({ u, y: f * FH + y, w, h, f });
    }
  }
  return out;
}
/** The glass and the frames in them */
function windows(p: Plan, side: Side, list: Opening[]) {
  const { style, lod } = now;
  for (const { u, y, w, h, f } of list) {
    if (f < 0) continue;
    if (w > 0.2) {
      if (p.part!.open === ARCADE) {
        D.windowAt(side.m, u, y, w, h, { pointed: true });
        // columns between them carry the arches
        if (!lod)
          for (const e of [-1, 1])
            P(side.m, 'cyl', u + e * (w / 2 + 0.16), y - 0.02, 0.1, 0.13, h, 0.13, style.stone[2]!);
      } else D.windowAt(side.m, u, y, w, h);
      continue;
    }
    P(side.m, 'box', u, y, -0.02, w, h, lod ? 0.2 : 0.08, '#3f3a36');
    if (!lod && style.name !== 'norse')
      for (const e of [-1, 1])
        P(side.m, 'block', u, y + e * (h / 2 + 0.06), 0.04, w + 0.22, 0.13, 0.2, style.stone[2]!);
  }
}

/** Logs that stand side by side around something that is not a box */
function pales(p: Plan, y0: number, y1: number) {
  const { m, lod } = now,
    eight = p.part!.form === EIGHT,
    r = spot(872);
  if (!eight)
    P(m, 'cyl', 0, (y0 + y1) / 2, 0, p.r * 2 - 0.12, y1 - y0, p.r * 2 - 0.12, lod ? now.wall : now.style.wood);
  else
    for (const q of sidesOf(p))
      P(q.m, 'box', 0, (y0 + y1) / 2, -0.2, q.len, y1 - y0, 0.28, lod ? now.wall : now.style.wood);
  if (lod > 1) return;
  const step = lod ? 0.6 : 0.3,
    n = eight ? Math.max(2, Math.round((2 * p.r * T8) / step)) : Math.round((p.r * 2 * Math.PI) / step);
  for (let k = 0; k < (eight ? n * 8 : n); k++) {
    const at = eight
        ? mul(m, RY((Math.floor(k / n) * Math.PI) / 4), T((((k % n) + 0.5) / n - 0.5) * 2 * p.r * T8, 0, p.r - 0.1))
        : mul(m, RY((k / n) * 2 * Math.PI), T(0, 0, p.r - 0.1)),
      low = Math.max(y0, Math.min(0, ground(at, 0, 0.2) - 0.3)),
      w = ((eight ? 2 * p.r * T8 : p.r * 2 * Math.PI) / n) * 1.12;
    P(at, 'trunk', 0, (low + y1) / 2, 0, w, y1 - low, 0.26, any(LOGS, r), 0, r() * 0.3);
  }
}
/** Eight walls of stone */
function octagon(p: Plan, sides: Side[], gaps: Opening[][], y0: number, y1: number) {
  const { style, lod, h } = now;
  sides.forEach((q, i) => {
    P(q.m, lod ? 'wall' : 'box', 0, (y0 + y1) / 2, -0.15, q.len, y1 - y0, 0.3, lod ? style.far : style.mortar);
    if (lod) return;
    const open = gaps[i]!.map((g) => ({ ...g, w: g.w + 0.12, h: g.h + 0.12 }));
    for (const { x, y, w, h: high, r } of blocks(-q.len / 2, q.len / 2, y0, y1, h.s + 3 + i, open)) {
      if (y + high / 2 < -0.25 && y + high / 2 < ground(q.m, x, 0) - 0.1) continue;
      P(
        q.m,
        'block',
        x,
        y,
        -0.03,
        w - 0.03,
        high - 0.035,
        0.14 + r() * 0.13,
        any(style.stone, r),
        (r() - 0.5) * 0.06,
        (r() - 0.5) * 0.06,
        (r() - 0.5) * 0.06,
        0.9 + r() * 0.2,
      );
    }
  });
}

/** One part of a castle: its walls and what opens in them, how it ends on top, and what carries it */
export function part(h: House, p: Plan, lod = 0) {
  begin(h, p, lod);
  setBorn(h.born, h.y);
  const { style, m } = now,
    { form, top: crown } = p.part!,
    logs = style.name === 'norse',
    // two that stand side by side do not flicker where their roofs meet
    top = p.n * FH + LID + (h.s % 7) * 0.003;
  now.door = CLOTH[h.c % CLOTH.length]!;
  // the parts belong together, whatever each of them came to be painted
  if (logs) now.wall = '#9a7a5c';
  const sides = sidesOf(p),
    open = sides.map((q, i) => openings(p, q, i));
  if (form === BOX)
    for (let f = 0; f < p.n; f++) {
      const y0 = f * FH,
        gaps = Object.fromEntries(
          open.map((l, i) => [
            i,
            l
              .filter((g) => (g.f < 0 ? !f : g.f === f))
              .map((g) => (g.f < 0 ? g : { ...g, w: g.w + 0.22, h: g.h + 0.24 })),
          ]),
        );
      storey(logs ? 'logs' : 'stone', m, p.w, p.d, y0, f === p.n - 1 ? top : y0 + FH, gaps, {
        foot: f ? 0 : p.base,
        pass: f ? null : p.pass,
      });
    }
  else if (logs) pales(p, -p.base, top);
  else if (form === EIGHT) octagon(p, sides, open, -p.base, top);
  else
    drum(
      m,
      p.r,
      -p.base,
      top,
      open.flatMap((l, i) => l.map((g): [number, number, number, number] => [sides[i]!.a, g.y, g.w, g.h])),
    );
  // a band around it shows where the floors are
  const ring = (y: number, high: number, out: number) => {
    const c = logs ? style.wood : style.stone[2]!;
    if (form !== ROUND)
      for (const q of sides) P(q.m, logs ? 'box' : 'block', 0, y, out - 0.04, q.len + out * 2, high, 0.14, c);
    else if (lod) P(m, 'drum', 0, y, 0, p.r * 2 + out * 2, high, p.r * 2 + out * 2, logs ? style.wood : style.far);
    else
      for (let k = 0, n = Math.round((p.r * 6.283) / 0.42); k < n; k++)
        P(
          mul(m, RY((k / n) * 6.283)),
          'block',
          0,
          y,
          p.r + out - 0.05,
          0.46,
          high,
          0.18,
          logs ? c : style.stone[k % 5]!,
        );
  };
  if (!lod) for (let f = 1; f < p.n; f++) ring(f * FH, 0.13, 0.07);
  sides.forEach((q, i) => windows(p, q, open[i]!));
  ways(p, sides);
  outside(p);
  if (p.n > 1 && h.s % 2 === 0 && form === BOX)
    for (const q of sides)
      if (q.len > 3.4)
        for (const e of [-1, 1])
          if (clear(q.m, (e * q.len) / 2 - e * 0.55, top - 1, 0.2))
            banner(q.m, (e * q.len) / 2 - e * 0.55, top - 0.4, 0.17, 1.3, now.door);
  if (p.part!.carry) carry(p, p.part!.carry);
  if (crown === TEETH) return flat(p, sides, top);
  if (crown !== GABLE) ring(top - 0.05, 0.2, 0.12);
  cap(p, top);
}
/** The way out on a roof or a wall, high up */
function outside(p: Plan) {
  for (const [t, u, y] of p.part!.high) {
    const far = p.r || (Math.round(t / (Math.PI / 2)) % 2 ? p.w : p.d) / 2;
    D.doorAt(mul(now.m, RY(t), T(0, 0, far)), u, y, false, 0.72);
  }
}
/** Doors with a torch on either side, and the grille where a path goes through */
function ways(p: Plan, sides: Side[]) {
  const { pass } = p;
  if (pass) {
    const q = sides[pass.axis]!,
      u = pass.axis ? -pass.u : pass.u;
    P(q.m, 'grille', u, PASS_TOP, -0.35, pass.w, PASS_TOP + 0.02, 0.8, IRON);
    for (const e of [-1, 1])
      if (Math.abs(u) + pass.w / 2 + 0.5 < q.len / 2) torch(q.m, u + e * (pass.w / 2 + 0.35), 1.35, 0.16);
  }
  for (const o of p.doors) {
    const box = p.part!.form === BOX,
      m = box ? sides[o[0]]!.m : mul(now.m, RY(turnOf(p, o)), T(0, 0, p.r)),
      u = box ? o[1] : 0;
    if (!clear(m, u, 0.8, 0.3)) continue;
    D.doorAt(m, u, 0, !p.part!.aloft);
    if (box)
      for (const e of [-1, 1]) if (Math.abs(u + e) < sides[o[0]]!.len / 2 - 0.3) torch(m, u + e * 0.8, 1.35, 0.16);
  }
}

/** A roof to walk on, with battlements or sharpened logs around it */
function flat(p: Plan, sides: Side[], top: number) {
  const { m, h, style } = now,
    { form } = p.part!,
    logs = style.name === 'norse',
    color = logs ? '#b08c66' : style.stone[3]!,
    open = section.h?.s === h.s,
    small = Math.min(p.w, p.d);
  if (form === BOX) P(m, 'box', 0, top + 0.02, 0, p.w, 0.1, p.d, color);
  // one looks down into it
  else if (open) void 0;
  else if (form === EIGHT)
    for (let k = 0; k < 4; k++)
      P(mul(m, RY((k * Math.PI) / 4)), 'box', 0, top + 0.02 + k * 0.001, 0, 2 * p.r * T8, 0.1, p.r * 2, color);
  else P(m, 'cyl', 0, top + 0.02, 0, p.r * 2, 0.1, p.r * 2, color);
  const n = Math.max(7, Math.round((p.r * 2 * Math.PI) / 0.8)),
    rim =
      form === ROUND
        ? Array.from({ length: n }, (_, k) => ({
            m: mul(m, RY((k / n) * 2 * Math.PI), T(0, 0, p.r)),
            len: (2 * Math.PI * p.r) / n,
          }))
        : sides;
  for (const q of rim) {
    const round = form === ROUND,
      free = round ? (clear(q.m, 0, top + 0.5, -0.05) ? [[-q.len / 2, q.len / 2]] : []) : edges(q.m, q.len, top);
    for (const [a, b] of free as [number, number][])
      if (logs) spikes(q.m, a, b, top);
      else teeth(q.m, a, b, top + 0.02, -0.02);
  }
  // a trapdoor to come up through
  if (small > 2 && !open && clear(m, 0, top + 0.3, 0)) {
    P(m, 'box', 0, top + 0.1, 0, HATCH, 0.1, HATCH, '#7a5b41');
    for (const e of [-1, 1]) P(m, 'box', e * 0.26, top + 0.155, 0, 0.07, 0.03, HATCH, IRON);
  }
  // a tower is seen from afar
  if (small < 3.4 && p.n > 2) {
    const k = p.r ? p.r * 0.62 : 0,
      g = mul(m, T(k || p.w / 2 - 0.2, 0, k || p.d / 2 - 0.2));
    if (clear(g, 0, top + 0.5, 0)) flag(g, top + 0.25);
  }
}

/** A golden ball, on whatever is round on top */
const ball = (m: Matrix4, y: number, size: number) => P(m, 'bud', 0, y, 0, size, size * 1.2, size, '#e0a040');

/** A pointed roof, a dome, an onion or a gable */
function cap(p: Plan, top: number) {
  const { m, style, lod, h } = now,
    { form, top: crown, leans, side } = p.part!,
    [w, d] = [p.w, p.d];
  if (crown === GABLE) {
    const [r, a, b] = p.ridge ? [mul(m, RY(Math.PI / 2)), d, w] : [m, w, d];
    roof(r, a, b, top, { rise: p.rise, sag: 0 });
    if (p.chimney) D.chimneyAt(m, p.chimney[0], p.chimney[1], top + p.rise * 0.5, p.chimney[2]);
    return;
  }
  if (crown === SPIRE) {
    if (form !== BOX) spire(m, p.r + 0.3, top, p.rise, form === EIGHT ? 8 : 0);
    else {
      // half of it is in the wall that it leans on
      const deep = leans ? d * 2 : d,
        g = leans ? mul(m, T(0, 0, -d / 2)) : m,
        [r, a, b] = w >= deep ? [g, w, deep] : [mul(g, RY(Math.PI / 2)), deep, w];
      roof(r, a, b, top, { rise: p.rise, hip: 1, eave: 0.32, sag: 0 });
    }
    if (!leans && (!side || h.s % 2)) flag(m, top + p.rise - 0.1);
    return;
  }
  const onion = crown === ONION,
    foot = top + 0.42,
    k = onion ? 0.86 : 0.94,
    [a, b] = [w * k, d * k],
    high = p.rise - 0.42,
    small = Math.min(w, d);
  P(m, 'cyl', 0, top + 0.2, 0, w * 0.9, 0.5, d * 0.9, lod ? style.far : style.stone[2]!);
  bulb(m, onion ? 'onion' : 'dome', a, b, foot, high);
  if (!onion && small > 3) {
    const y = foot + high;
    P(m, 'cyl', 0, y + 0.18, 0, small * 0.16, 0.6, small * 0.16, style.stone[2]!);
    P(m, 'dome', 0, y + 0.48 + small * 0.06, 0, small * 0.21, small * 0.12, small * 0.21, now.roof[1]!);
    ball(m, y + 0.55 + small * 0.12, 0.24);
  } else ball(m, foot + high, 0.24);
  // the corners of a box are left over
  if (form === BOX)
    for (const e of [-1, 1])
      for (const q of [-1, 1]) {
        const g = mul(m, T(e * (w / 2 - 0.22), 0, q * (d / 2 - 0.22)));
        if (!clear(g, 0, top + 0.4, 0)) continue;
        P(g, 'block', 0, top + 0.3, 0, 0.4, 0.7, 0.4, style.stone[2]!);
        P(g, 'cone', 0, top + 0.98, 0, 0.5, 0.7, 0.5, now.roof[0]!);
      }
}
/** A round roof under tiles, as wide as `w` and `d` at its foot */
function bulb(m: Matrix4, kind: 'dome' | 'onion', w: number, d: number, y0: number, high: number) {
  const { lod, style, plan } = now;
  if (lod) return P(m, kind, 0, y0 + high / 2, 0, w, high, d, now.roof[0]!);
  P(m, kind, 0, y0 + high / 2 - 0.05, 0, w - 0.1, high - 0.04, d - 0.1, '#5b4231');
  // along the curve from the top down, evenly
  const line = [...BULBS[kind]].reverse(),
    wide = Math.min(w, d),
    len = [0];
  for (let i = 1; i < line.length; i++)
    len.push(len[i - 1]! + Math.hypot((line[i]![0] - line[i - 1]![0]) * wide, (line[i]![1] - line[i - 1]![1]) * high));
  const all = len.at(-1)!,
    straw = style.thatch === plan.color,
    rows = Math.max(4, Math.round(all / (straw ? 0.45 : 0.3)));
  for (let j = 0; j < rows; j++) {
    const s = ((j + 0.5) / rows) * all,
      i = Math.max(
        1,
        len.findIndex((l) => l >= s),
      ),
      t = (s - len[i - 1]!) / (len[i]! - len[i - 1]!),
      [q0, v0] = line[i - 1]!,
      [q1, v1] = line[i]!,
      q = q0 + (q1 - q0) * t,
      y = y0 + (v0 + (v1 - v0) * t) * high,
      a = Math.atan2((v0 - v1) * high, (q1 - q0) * wide),
      around = 2 * Math.PI * q * wide,
      n = Math.max(5, Math.round((around * (w + d)) / 2 / wide / (straw ? 0.6 : 0.3))),
      r = spot(530, j);
    for (let k = 0; k < n; k++) {
      const f = ((k + (j % 2) * 0.5) / n) * 2 * Math.PI;
      P(
        mul(
          m,
          T(Math.sin(f) * q * w, y, Math.cos(f) * q * d),
          RY(Math.atan2(Math.sin(f) / w, Math.cos(f) / d)),
          RX(a - LAP + (r() - 0.5) * 0.06),
        ),
        straw ? 'thatch' : 'tile',
        0,
        0.03 + r() * 0.02,
        0,
        (around / n) * ((w + d) / 2 / wide) * (0.98 + r() * 0.1),
        straw ? 0.2 : 0.07 + r() * 0.03,
        (all / rows) * (1.36 + r() * 0.12),
        any(now.roof, r),
        0,
        (r() - 0.5) * 0.1,
        0,
        0.92 + r() * 0.16,
      );
    }
  }
}

/** An arch from one pillar to the next, on a frame with x along it and z through it */
function arch(m: Matrix4, wide: number, high: number, deep: number, seed: number) {
  const { style, lod } = now,
    half = wide / 2,
    r = spot(890, seed),
    n = 5;
  P(m, 'box', 0, -0.12, 0, wide, 0.26, deep, lod ? style.far : style.mortar);
  for (const e of [-1, 1])
    for (let i = 0; i < n; i++) {
      // what is left over the arch, in steps
      const t = (i + 0.5) / n,
        w = half - half * Math.sqrt(Math.max(0, 1 - t * t)),
        y = -high + t * (high - 0.24);
      P(m, 'box', e * (half - w / 2), y, 0, w + 0.03, (high - 0.24) / n + 0.02, deep, lod ? style.far : style.mortar);
    }
  if (lod) return;
  const k = Math.max(5, Math.round((half + high) / 0.42));
  for (const z of [-1, 1])
    for (let i = 0; i < k; i++) {
      const a = (Math.PI * (i + 0.5)) / k,
        rise = high - 0.24;
      P(
        m,
        'block',
        Math.cos(a) * (half - 0.02),
        -high + Math.sin(a) * rise + 0.1,
        z * (deep / 2),
        (Math.PI * (half + rise)) / 2 / k + 0.04,
        0.26,
        0.16,
        any(style.stone, r),
        0,
        0,
        // it lies along the curve
        Math.atan2(Math.cos(a) * rise, -Math.sin(a) * half),
      );
    }
}
/** What carries a part that hangs out over nothing */
function carry(p: Plan, { how, high, posts = [] }: NonNullable<Plan['part']>['carry'] & object) {
  const { m, style, lod } = now,
    [w, d] = [p.w, p.d],
    logs = style.name === 'norse',
    stone = (k: number) => style.stone[k % 5]!;
  if (how === 'foot') {
    // it grows out of the wall, ring by ring
    if (logs) P(m, 'cone', 0, -high / 2, 0, p.r * 1.86, high, p.r * 1.86, style.wood, Math.PI);
    const n = Math.max(2, Math.round(high / 0.34));
    for (let i = 0; !logs && i < n; i++) {
      const t = 1 - (i + 0.5) / n,
        size = p.r * 2 * (0.12 + 0.88 * Math.sqrt(t));
      P(m, 'drum', 0, -((i + 0.5) / n) * high, 0, size, high / n + 0.01, size, style.far, 0, 0, 0, 1 + (i % 2) * 0.06);
    }
    for (let k = 0, q = Math.round(p.r * 5); logs && !lod && k < q; k++)
      P(
        mul(m, RY((k / q) * 6.283)),
        'stone',
        0,
        -high * 0.45,
        p.r * 0.5,
        0.13,
        Math.hypot(high, p.r) * 0.95,
        0.13,
        LOGS[k % 4]!,
        Math.atan2(p.r, high),
      );
    return;
  }
  if (how === 'span') {
    if (!logs) return arch(mul(m, RY(Math.PI / 2)), d, high, w - 0.1, 0);
    for (const e of [-1, 1]) {
      P(m, 'trunk', e * (w / 2 - 0.25), -0.16, 0, 0.36, d, 0.36, LOGS[1]!, Math.PI / 2);
      for (const z of [-1, 1])
        P(m, 'stone', e * (w / 2 - 0.25), -0.6, z * (d / 2 - 0.5), 0.15, 1.4, 0.15, style.wood, z * 0.9);
    }
    return;
  }
  if (how === 'brackets') {
    const n = Math.max(2, Math.round(w / 0.95));
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) - 0.5) * (w - 0.36);
      if (logs)
        P(m, 'stone', x, -0.42, 0.08, 0.16, Math.hypot(d, 0.9) * 0.9, 0.16, style.wood, Math.atan2(d * 0.8, 0.9));
      else
        for (const [k, out] of [0.94, 0.66, 0.38].entries())
          if (high > k * 0.3)
            P(m, 'block', x, -k * 0.3 - 0.15, -d / 2 + (d * out) / 2, 0.36, 0.31, d * out, stone(k + i));
    }
    return;
  }
  for (const [i, [u, v, drop, land]] of posts.entries()) {
    const deep = drop + (land ? 0.35 : 0);
    if (logs) {
      P(m, 'trunk', u, -deep / 2, v, 0.42, deep, 0.42, LOGS[i % 4]!);
      for (const [x, z] of [
        [1, 0],
        [-1, 0],
        [0, -1],
      ] as const) {
        if (Math.abs(u + x) > w / 2) continue;
        P(m, 'stone', u + x * 0.4, -0.5, v + z * 0.4, 0.13, 1.15, 0.13, style.wood, z * 0.78, 0, -x * 0.78);
      }
      continue;
    }
    P(m, 'wall', u, -deep / 2, v, 0.62, deep, 0.62, style.far);
    P(m, 'block', u, -drop + 0.14, v, 0.84, 0.42, 0.84, stone(i));
    P(m, 'block', u, -high - 0.02, v, 0.8, 0.16, 0.8, style.stone[2]!);
  }
  if (logs) return;
  /** from pillar to pillar along the front, and back to the wall at the sides */
  const front = posts.filter((q) => q[1] > d / 2 - 0.5).map((q) => q[0]);
  for (let i = 1; i < front.length; i++)
    arch(mul(m, T((front[i]! + front[i - 1]!) / 2, 0, d / 2 - 0.35)), front[i]! - front[i - 1]! - 0.5, high, 0.56, i);
  for (const e of [-1, 1]) {
    const row = [-d / 2, ...posts.filter((q) => Math.abs(q[0] - e * (w / 2 - 0.35)) < 0.02).map((q) => q[1])];
    for (let i = 1; i < row.length; i++)
      arch(
        mul(m, T(e * (w / 2 - 0.35), 0, (row[i]! + row[i - 1]!) / 2), RY(Math.PI / 2)),
        Math.max(0.4, row[i]! - row[i - 1]! - 0.4),
        high,
        0.56,
        i + 10 * e,
      );
  }
}
