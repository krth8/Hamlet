import type { Matrix4 } from 'three/webgpu';
import { P, RX, RY, RZ, T, any, clear, ground, mul, now, spot } from './kit';
import { BURNS } from './parts';
import { leanRoof, roof } from './roof';

export interface WindowOptions {
  shutters?: boolean;
  flowers?: boolean;
  /** ends in a point, as in a chapel */
  pointed?: boolean;
}
const LEAVES = ['#6a9440', '#7fa64c', '#5b8438'],
  PETALS = ['#e8788a', '#f3c14e', '#f0ece0', '#d65a4a', '#b983c9'];

/** A window on a wall frame, in the manner of the style */
export function windowAt(m: Matrix4, u: number, y: number, w = 0.56, h = 0.78, o: WindowOptions = {}) {
  if (!clear(m, u, y, 0.25)) return;
  const { style, lod } = now,
    { trim, name } = style;
  if (o.pointed) {
    // two halves of an arch lean on each other
    // from afar the wall is painted on a face that stands further out, and the glass must not lie in it
    const z = lod ? 0.08 : 0.02;
    P(m, 'glass', u, y, z, w, h, 0.08, 0);
    P(m, 'glass', u, y + h / 2, z - 0.015, w * 0.7, w * 0.7, 0.08, 0, 0, 0, Math.PI / 4);
    const stone = name === 'norse' ? trim : style.stone[2]!;
    for (const s of [-1, 1]) {
      P(m, 'block', u + s * (w / 2 + 0.05), y, 0.07, 0.13, h, 0.2, stone);
      P(m, 'block', u + s * w * 0.29, y + h / 2 + w * 0.29, 0.07, 0.13, w * 0.88, 0.2, stone, 0, 0, s * 0.74);
    }
    P(m, 'block', u, y - h / 2 - 0.05, 0.09, w + 0.3, 0.11, 0.26, stone);
    if (lod) return;
    P(m, 'box', u, y + 0.08, 0.06, 0.035, h + w * 0.75, 0.05, '#4d4b48');
    for (const k of [-0.22, 0.12, 0.42]) P(m, 'box', u, y + k, 0.06, w, 0.03, 0.05, '#4d4b48');
    return;
  }
  if (lod) {
    P(m, 'box', u, y, 0.05, w + 0.16, h + 0.16, 0.16, trim);
    P(m, 'glass', u, y, 0.12, w, h, 0.05, 0);
    if (lod === 1 && o.flowers) P(m, 'box', u, y - h / 2 - 0.05, 0.2, w, 0.2, 0.18, '#7d9a4a');
    return;
  }
  P(m, 'glass', u, y, 0.01, w, h, 0.08, 0);
  if (name === 'tale') {
    // small panes in lead, set on their points
    const step = 0.2;
    for (const e of [-1, 1])
      for (let c = -Math.floor((w + h) / 2 / step) * step; c < (w + h) / 2; c += step) {
        // the stretch of the line y = e * x + c inside the window
        const lo = Math.max(-w / 2, Math.min((-h / 2 - c) * e, (h / 2 - c) * e)),
          hi = Math.min(w / 2, Math.max((-h / 2 - c) * e, (h / 2 - c) * e)),
          x = (lo + hi) / 2;
        if (hi - lo > 0.05)
          P(
            m,
            'box',
            u + x,
            y + e * x + c,
            0.05,
            (hi - lo) * Math.SQRT2,
            0.016,
            0.02,
            '#4d4b48',
            0,
            0,
            (e * Math.PI) / 4,
          );
      }
    P(m, 'box', u, y, 0.05, 0.05, h, 0.07, trim);
  } else {
    const bars = Math.max(1, Math.round(w / 0.3) - 1);
    for (let i = 1; i <= bars; i++)
      P(m, 'box', u + (i / (bars + 1) - 0.5) * w, y, 0.045, name === 'stone' ? 0.03 : 0.05, h, 0.07, trim);
    P(m, 'box', u, y + 0.08, 0.05, w, 0.045, 0.07, trim);
  }
  if (name === 'stone') {
    P(m, 'block', u, y + h / 2 + 0.1, 0.04, w + 0.36, 0.2, 0.2, style.stone[2]!);
    P(m, 'block', u, y - h / 2 - 0.05, 0.07, w + 0.24, 0.1, 0.24, style.stone[2]!);
    for (const s of [-1, 1]) P(m, 'box', u + (s * w) / 2, y, 0.05, 0.07, h, 0.1, trim);
  } else {
    for (const s of [-1, 1]) P(m, 'box', u + (s * w) / 2, y, 0.06, 0.09, h + 0.06, 0.13, trim);
    P(m, 'box', u, y - h / 2, 0.09, w + 0.26, 0.09, 0.22, trim);
    if (name === 'norse') {
      P(m, 'box', u, y + h / 2 + 0.05, 0.08, w + 0.34, 0.14, 0.16, trim);
      P(m, 'box', u, y + h / 2 + 0.17, 0.08, w * 0.6, 0.12, 0.12, trim);
    } else
      for (const s of [-1, 1])
        P(m, 'box', u + s * w * 0.25, y + h / 2 + 0.05, 0.07, w * 0.58, 0.1, 0.14, trim, 0, 0, -s * 0.3);
  }
  if (o.shutters)
    for (const s of [-1, 1]) {
      const x = u + s * (w / 2 + 0.2);
      P(m, 'box', x, y, 0.07, 0.28, h, 0.06, now.door, 0, s * 0.18);
      for (const k of [-0.2, 0.2]) P(m, 'box', x, y + k, 0.11, 0.24, 0.05, 0.03, style.wood, 0, s * 0.18);
    }
  if (o.flowers) {
    const r = spot(Math.round(u * 10) + 200, Math.round(y * 10)),
      color = any(PETALS, r);
    P(m, 'box', u, y - h / 2 - 0.1, 0.24, w + 0.12, 0.16, 0.2, style.wood);
    for (let k = -1.5; k < 2; k++) {
      P(m, 'bud', u + k * w * 0.28, y - h / 2 + 0.04, 0.26, 0.24, 0.22, 0.22, any(LEAVES, r));
      P(m, 'bud', u + k * w * 0.28, y - h / 2 + 0.14, 0.3, 0.13, 0.12, 0.13, color);
    }
  }
}

/** A door with its frame, and steps when the ground is lower than the floor */
export function doorAt(m: Matrix4, u: number, y = 0, steps = true, wide = 0.82) {
  if (!clear(m, u, y + 0.7, 0.3)) return;
  const { style, lod, door } = now;
  if (lod) P(m, 'box', u, y + 0.74, 0.06, wide + 0.1, 1.5, 0.14, door);
  else {
    // it is dark inside by day, and warm at night
    P(m, 'glass', u, y + 0.72, 0, wide, 1.44, 0.04, 0, 0, 0, 0, 0.55);
    // wide ones have two leaves
    const two = wide > 1.2,
      w = two ? wide / 2 : wide;
    for (const e of two ? [-1, 1] : [1]) {
      const c = two ? u + (e * w) / 2 : u;
      P(m, 'door', c, y + 0.72, 0.03, w - (two ? 0.01 : 0), 1.44, 0.1, door);
      for (let x = -w / 2 + 0.2; x < w / 2 - 0.1; x += 0.2)
        P(m, 'door', c + x, y + 0.72, 0.085, 0.03, 1.38, 0.02, style.wood);
      const side = two ? e : -1;
      for (const h of [0.35, 1.1]) P(m, 'door', c + side * 0.12, y + h, 0.1, w * 0.6, 0.06, 0.03, '#3a3029');
      P(m, 'door', c - side * (w / 2 - 0.13), y + 0.68, 0.12, 0.07, 0.07, 0.07, '#e2b34c');
    }
    if (style.name === 'norse') {
      for (const s of [-1, 1]) P(m, 'box', u + s * (wide / 2 + 0.11), y + 0.75, 0.08, 0.2, 1.55, 0.18, style.trim);
      P(m, 'box', u, y + 1.58, 0.09, wide + 0.54, 0.22, 0.2, style.trim);
    } else {
      const r = spot(210, Math.round(u * 5));
      for (let i = 0; i < 9; i++) {
        const a = (Math.PI * (i + 0.5)) / 9;
        P(
          m,
          'block',
          u + Math.cos(a) * (wide / 2 + 0.11),
          y + 1.4 + Math.sin(a) * 0.34,
          0.05,
          0.22,
          0.2,
          0.26,
          any(style.stone, r),
          0,
          0,
          a,
          1.06,
        );
      }
      for (const s of [-1, 1])
        for (let i = 0; i < 5; i++)
          P(
            m,
            'block',
            u + s * (wide / 2 + 0.12),
            y + 0.14 + i * 0.27,
            0.05,
            i % 2 ? 0.2 : 0.3,
            0.25,
            0.24,
            any(style.stone, r),
            0,
            0,
            0,
            1.03,
          );
    }
  }
  if (!steps) return;
  for (let i = 0; i < 24; i++) {
    const z = 0.36 + i * 0.27,
      top = y - i * 0.2,
      g = ground(m, u, z + 0.1);
    if (i && top < g + 0.04) break;
    const h = Math.max(0.16, top - g + 0.1);
    P(m, lod ? 'box' : 'block', u, top - h / 2 + 0.04, z, wide + 0.4, h, 0.3, style.stone[i % 2 ? 1 : 2]!);
  }
}

export function dormer(m: Matrix4, x: number, y: number, z: number) {
  if (!clear(m, x, y + 0.5, z)) return;
  const { style, lod } = now,
    stone = style.name === 'stone',
    w = 1.12,
    deep = 1.5,
    g = mul(m, T(x, y, z));
  P(g, 'box', 0, 0.42, -deep / 2, w, 0.95, deep, stone ? style.far : now.wall);
  if (!lod)
    for (const s of [-1, 1])
      if (stone)
        for (let i = 0; i < 4; i++)
          P(g, 'block', s * (w / 2 - 0.08), 0.08 + i * 0.23, 0.02, 0.24, 0.21, 0.16, style.stone[(i * 2 + 1) % 5]!);
      else P(g, 'stone', (s * w) / 2, 0.42, 0, 0.13, 0.96, 0.14, style.wood);
  windowAt(g, 0, 0.42, 0.56, 0.64, { flowers: style.name === 'tale' && now.h.s % 3 === 0 });
  roof(mul(g, T(0, 0, -deep / 2), RY(-Math.PI / 2)), deep, w, 0.9, {
    rise: Math.max(0.6, style.rise[1] * w * 0.95),
    eave: 0.16,
    end: stone ? 0.04 : 0.16,
    sag: 0,
    small: true,
    one: true,
  });
}

export function chimneyAt(m: Matrix4, x: number, z: number, y0: number, y1: number) {
  if (!clear(m, x, y1 - 1, z) || !clear(m, x, y1 + 0.4, z)) return;
  const { style, lod } = now,
    k = style.name === 'stone' ? 0.76 : 0.64,
    h = y1 - y0,
    g = mul(m, T(x, y0, z), RZ(style.name === 'tale' ? (now.h.s % 2 ? 0.05 : -0.05) : 0));
  if (lod) P(g, 'wall', 0, h / 2, 0, k, h, k, style.far);
  else {
    const r = spot(220);
    P(g, 'box', 0, h / 2, 0, k - 0.1, h, k - 0.1, style.mortar);
    for (let y = 0, i = 0; y < h - 0.1; y += 0.2, i++)
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          P(
            g,
            'block',
            a * k * 0.24,
            y + 0.1,
            b * k * 0.24,
            k * 0.5,
            0.19,
            k * 0.5,
            any(style.stone, r),
            0,
            (r() - 0.5) * 0.12,
            0,
            0.9 + r() * 0.2,
          );
    P(g, 'block', 0, h - 0.25, 0, k + 0.1, 0.1, k + 0.1, style.stone[1]!);
  }
  P(g, 'block', 0, h + 0.05, 0, k + 0.2, 0.13, k + 0.2, style.stone[2]!);
  if (lod < 2) for (const s of k > 0.7 ? [-0.18, 0.18] : [0]) P(g, 'cyl', s, h + 0.28, 0, 0.24, 0.36, 0.24, '#b5573d');
}

/** Climbing plants, thinner towards the top */
export function ivy(m: Matrix4, x: number, y: number, wide: number, high: number, roses: boolean) {
  const { lod } = now,
    r = spot(230, Math.round(x * 3));
  if (lod > 1) return;
  for (let i = 0; i < wide * high * (lod ? 3 : 20); i++) {
    const u = (r() - 0.5) * wide,
      v = r() * high,
      s = (0.2 + r() * 0.18) * (lod ? 1.8 : 1);
    if (Math.abs(u) > (wide / 2) * (1 - (v / high) ** 2 * 0.7)) continue;
    P(m, 'bud', x + u, y + v, 0.1 + r() * 0.08, s, s, s * 0.8, any(['#5f8a3a', '#739c45', '#4f7a35', '#86a94f'], r));
    if (roses && !lod && r() < 0.34)
      P(m, 'bud', x + u, y + v, 0.25, 0.14, 0.14, 0.14, any(['#e58a94', '#f2c4bd', '#d9697a'], r));
  }
}

export function porch(m: Matrix4, u: number) {
  const { style } = now,
    w = 1.7;
  for (const s of [-1, 1]) {
    const x = u + s * w * 0.42,
      g = Math.min(0, ground(m, x, 0.95));
    P(m, 'stone', x, (1.9 + g) / 2, 0.95, 0.14, 1.9 - g, 0.14, style.wood);
    if (now.lod < 1) P(m, 'stone', x, 1.6, 0.6, 0.1, 0.1, 0.8, style.wood, -0.6);
  }
  roof(mul(m, T(u, 0, 0.45), RY(-Math.PI / 2)), 1.1, w, 1.85, {
    rise: style.rise[1] * w * 0.8,
    eave: 0.2,
    end: 0.14,
    sag: 0,
    small: true,
    one: true,
  });
}

/** Floor boards on posts, with a rail. Used for jetties and for balconies. */
export function deck(
  m: Matrix4,
  u: number,
  y: number,
  w: number,
  out: number,
  o: { posts?: boolean; rail?: boolean; braces?: boolean },
) {
  const { style, lod } = now,
    n = lod ? 1 : Math.round(w / 0.3);
  for (let i = 0; i < n; i++)
    P(
      m,
      lod ? 'box' : 'stone',
      u + ((i + 0.5) / n - 0.5) * w,
      y - 0.05,
      out / 2,
      w / n - (lod ? 0 : 0.02),
      0.09,
      out + 0.1,
      '#a07a50',
      0,
      0,
      0,
      0.88 + spot(240, i)() * 0.22,
    );
  P(m, 'box', u, y - 0.16, out - 0.05, w, 0.14, 0.14, style.wood);
  const k = Math.max(1, Math.round(w / (lod ? 2.4 : 1.2)));
  for (let i = 0; i <= k; i++) {
    const x = u + (i / k - 0.5) * (w - 0.14);
    if (o.posts) {
      const g = ground(m, x, out);
      if (g < y - 0.2) P(m, 'trunk', x, (y + g) / 2 - 0.15, out - 0.05, 0.2, y - g + 0.3, 0.2, style.wood);
    }
    if (o.rail) P(m, 'stone', x, y + 0.36, out - 0.03, 0.09, 0.76, 0.09, style.wood);
    if (o.braces && !lod)
      P(m, 'stone', x, y - 0.42, out * 0.45, 0.1, 0.1, Math.hypot(out, 0.7), style.wood, -Math.atan2(0.7, out));
  }
  if (!o.rail) return;
  P(m, 'stone', u, y + 0.74, out - 0.03, w, 0.09, 0.11, style.wood);
  if (lod) return;
  for (const s of [-1, 1]) P(m, 'stone', u + s * (w / 2 - 0.07), y + 0.74, out / 2, 0.09, 0.09, out, style.wood);
  for (let i = 0, c = Math.round(w / 0.24); i < c; i++)
    P(
      m,
      'box',
      u + ((i + 0.5) / c - 0.5) * w,
      y + 0.36,
      out - 0.03,
      0.05,
      0.68,
      0.04,
      style.name === 'norse' ? now.wall : style.wood,
    );
}

/** A low shed against the wall */
export function leanTo(m: Matrix4, len: number) {
  const { style, lod } = now,
    w = len * 0.8,
    out = 1.35;
  P(m, 'box', 0, 0.35, out / 2, w, 2, out, style.wood);
  for (const [g, l] of [
    [mul(m, T(0, 0, out)), w],
    [mul(m, T(w / 2, 0, out / 2), RY(Math.PI / 2)), out],
    [mul(m, T(-w / 2, 0, out / 2), RY(-Math.PI / 2)), out],
  ] as const) {
    const n = Math.max(2, Math.round(l / (lod ? 1 : 0.28)));
    for (let i = 0; i < n; i++)
      P(
        g,
        'stone',
        ((i + 0.5) / n - 0.5) * l,
        0.4,
        0,
        l / n - 0.015,
        1.95,
        0.1 + (i % 2) * 0.04,
        style.name === 'norse' ? now.wall : '#8d6a48',
        0,
        0,
        0,
        0.84 + spot(250, i)() * 0.26,
      );
  }
  windowAt(mul(m, T(0, 0, out + 0.05)), 0, 0.9, 0.5, 0.5);
  leanRoof(m, w + 0.36, out, 1.88, 1.42);
}

/** A bay on the upper floors, carried on brackets */
export function orielAt(m: Matrix4, u: number, y: number) {
  if (!clear(m, u, y + 1, 0.5)) return;
  const { style, lod } = now,
    w = 1.35,
    out = 0.5,
    stone = style.name === 'stone';
  P(m, stone ? 'wall' : 'box', u, y + 0.95, out / 2, w, 1.5, out, stone ? style.far : now.wall);
  for (const s of [-1, 1]) {
    P(m, 'stone', u + (s * w) / 2, y + 0.95, out, 0.12, 1.5, 0.12, stone ? style.stone[2]! : style.wood);
    if (!lod) P(m, 'stone', u + s * w * 0.36, y, out * 0.45, 0.12, 0.12, 0.62, style.wood, -0.85);
  }
  for (const k of [0.2, 1.7])
    P(m, 'stone', u, y + k, out / 2 + 0.03, w + 0.14, 0.14, out + 0.1, stone ? style.stone[2]! : style.wood);
  windowAt(mul(m, T(0, 0, out)), u, y + 1, 0.86, 0.8);
  leanRoof(mul(m, T(u, 0, 0)), w + 0.2, out, y + 2.12, y + 1.78);
}

export function barrel(m: Matrix4, x: number, z: number) {
  const y = ground(m, x, z);
  P(m, 'cyl', x, y + 0.34, z, 0.5, 0.72, 0.5, '#8d5f38');
  for (const k of [0.13, 0.55]) P(m, 'cyl', x, y + k, z, 0.53, 0.06, 0.53, '#4a4038');
}
/** Firewood stacked against the wall */
export function woodpile(m: Matrix4, u: number) {
  const n = 5;
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < n - (j % 2); i++)
      P(
        m,
        'trunk',
        u + (i - n / 2 + (j % 2) / 2) * 0.24,
        ground(m, u, 0.4) + 0.13 + j * 0.2,
        0.42,
        0.26,
        0.62,
        0.26,
        '#a57a4c',
        Math.PI / 2,
        0,
        0,
        0.85 + spot(260 + j, i)() * 0.3,
      );
}
export function bush(m: Matrix4, x: number, z: number, flowers = false) {
  const r = spot(270, Math.round(x * 5)),
    y = ground(m, x, z);
  for (let i = 0; i < 6; i++) {
    const px = x + (r() - 0.5) * 0.9,
      py = y + 0.2 + r() * 0.3,
      pz = z + (r() - 0.5) * 0.4;
    P(m, 'bud', px, py, pz, 0.5, 0.5, 0.5, any(LEAVES, r));
    if (flowers) P(m, 'bud', px, py + 0.2, pz + 0.12, 0.15, 0.14, 0.15, any(PETALS, r));
  }
}
export function sign(m: Matrix4, u: number) {
  const { style } = now;
  P(m, 'box', u, 2.02, 0.45, 0.07, 0.07, 0.9, style.wood);
  for (const k of [0.3, 0.7]) P(m, 'box', u, 1.92, k, 0.02, 0.16, 0.02, '#3a3029');
  P(m, 'stone', u, 1.6, 0.5, 0.06, 0.5, 0.6, any(['#dda63f', '#b5432f', '#5d7f86', '#7d9a45']));
}
export function awning(m: Matrix4, u: number, w: number) {
  const n = 6,
    g = mul(m, T(u, 1.86, 0.05), RX(0.55));
  for (let i = 0; i < n; i++)
    P(g, 'box', ((i + 0.5) / n - 0.5) * w, 0, 0.42, w / n, 0.04, 0.84, i % 2 ? '#f3e8cf' : now.door);
}
/** A lantern on the wall by the door */
export function wallLamp(m: Matrix4, u: number, y: number) {
  P(m, 'box', u, y + 0.24, 0.16, 0.05, 0.05, 0.3, '#39424a');
  P(m, 'glass', u, y, 0.27, 0.14, 0.24, 0.14, 0, 0, 0, 0, BURNS);
  for (const k of [-0.15, 0.15]) P(m, 'box', u, y + k, 0.27, 0.22, 0.05, 0.22, '#39424a');
}

/** A fenced patch with rows of vegetables, or bee hives and washing on a line */
export function garden(m: Matrix4, len: number) {
  const { style, lod } = now,
    w = Math.min(5, len * 0.95),
    out = 2.9,
    r = spot(280),
    post = (x: number, z: number) => P(m, 'box', x, ground(m, x, z) + 0.28, z, 0.08, 0.66, 0.08, style.wood);
  const fence = (x0: number, z0: number, x1: number, z1: number, from = 0) => {
    const L = Math.hypot(x1 - x0, z1 - z0),
      n = Math.max(1, Math.round(L / (lod ? 1.4 : 0.7)));
    for (let i = 0; i < n; i++) {
      const [a, b] = [i / n, (i + 1) / n].map((t) => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t] as const),
        [ya, yb] = [ground(m, ...a!), ground(m, ...b!)],
        run = L / n;
      // the post in the corner is there already
      if (i >= from) post(...a!);
      if (i === n - 1) post(...b!);
      for (const k of [0.24, 0.46])
        P(
          mul(m, T((a![0] + b![0]) / 2, (ya + yb) / 2 + k, (a![1] + b![1]) / 2), RY(-Math.atan2(z1 - z0, x1 - x0))),
          'box',
          0,
          0,
          0,
          Math.hypot(run, yb - ya),
          0.06,
          0.05,
          '#9a7650',
          0,
          0,
          Math.atan2(yb - ya, run),
        );
    }
  };
  fence(-w / 2, 0.5, -w / 2, out);
  fence(-w / 2, out, w / 2 - 0.9, out, 1);
  fence(w / 2, out, w / 2, 0.5);
  if (lod > 1) return;
  const what = now.h.s % 3;
  if (what < 2)
    for (let z = 0.95; z < out - 0.3; z += 0.62) {
      P(m, 'box', 0, (ground(m, -w / 4, z) + ground(m, w / 4, z)) / 2, z, w - 0.5, 0.12, 0.34, '#7a5a3c');
      const crop = any([LEAVES, ['#8fae4a', '#a5bf58'], ['#5f8a58', '#6d9a62']], r),
        ripe = any(['#d65a4a', '#e39a3c', '#e8dcc0'], r);
      for (let x = -w / 2 + 0.45; x < w / 2 - 0.3; x += lod ? 0.9 : 0.42) {
        const s = 0.24 + r() * 0.12,
          y = ground(m, x, z) + 0.14;
        P(m, 'bud', x, y, z, s * 1.2, s, s * 1.2, any(crop, r));
        if (!lod && r() < 0.35) P(m, 'bud', x + 0.08, y + 0.1, z + 0.1, 0.13, 0.13, 0.13, ripe);
      }
    }
  else {
    const y = ground(m, 0, 1.8);
    for (const x of [-w * 0.3, w * 0.3]) P(m, 'box', x, y + 0.7, 1.8, 0.09, 1.5, 0.09, style.wood);
    P(m, 'box', 0, y + 1.38, 1.8, w * 0.6, 0.025, 0.025, '#efe6cf');
    for (let x = -w * 0.24, i = 0; x < w * 0.25; x += 0.52, i++)
      P(
        m,
        'box',
        x,
        y + 1.08 - (i % 2) * 0.06,
        1.8,
        0.42,
        0.56 + (i % 2) * 0.12,
        0.03,
        any(['#f3ecdc', '#c9d6dc', '#e3b7a4', '#ecd9a0'], r),
        0.06,
      );
    bush(m, -w * 0.3, 2.5, true);
  }
}
