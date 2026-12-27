import type { Matrix4 } from 'three/webgpu';
import { clamp } from '../core/math';
import type { Rand } from '../core/types';
import { blocks } from './masonry';
import { P, RX, RY, T, any, mul, now, spot } from './kit';

export interface RoofShape {
  rise: number;
  eave?: number;
  end?: number;
  sag?: number;
  /** how much of the height slopes at the ends too, 0 to 1 */
  hip?: number;
  /** a small roof on a dormer or porch: no carvings, never grass */
  small?: boolean;
  /** height of an attic window above the eaves */
  window?: number;
  /** only the gable end at +x needs filling */
  one?: boolean;
}

/** Tiles lie a little flatter than the roof, so that the low end of each rests on the course below */
export const LAP = 0.16;

/** What grows on a roof of turf. Now and then there are flowers in it. */
const BLOOMS = ['#f3d35e', '#f3efe2', '#d98aa0'],
  PATCH = 0.8;
/** Grass on a piece of turf whose top is `y` above the middle of it, `wide` along the roof and `long` down it */
function sward(g: Matrix4, x: number, y: number, z: number, wide: number, long: number, a: number, r: Rand) {
  const [n, k] = [wide, long].map((s) => Math.max(1, Math.round(s / PATCH))) as [number, number];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < k; j++) {
      const down = ((j + 0.5) / k - 0.5) * long;
      // short courses would have it grow too thick
      if (long / k < 0.6 && r() > long / k / PATCH) continue;
      P(
        g,
        'sward',
        x + ((i + 0.5) / n - 0.5) * wide,
        y - Math.sin(a) * down,
        z + Math.cos(a) * down,
        wide / n,
        0.75 + r() * 0.5,
        long / k,
        r() < 0.22 ? any(BLOOMS, r) : '#ffffff',
        a,
        // a quarter turn at a time, and it still covers its own part of the roof
        wide / n > 0.6 && long / k > 0.6 ? Math.floor(r() * 4) * (Math.PI / 2) : 0,
      );
    }
}

/** A pitched roof with its ridge along x, over a box of w by d whose walls end at `top` */
export function roof(m: Matrix4, w: number, d: number, top: number, o: RoofShape) {
  const { style, lod, plan } = now,
    { flare: f, wood } = style,
    norse = style.name === 'norse',
    stone = style.name === 'stone',
    turf = style.turf === plan.color && !o.small,
    straw = style.thatch === plan.color,
    colors = turf || style.turf !== plan.color ? now.roof : style.roofs[1]!,
    hip = o.hip ?? 0,
    eave = o.eave ?? style.eave,
    end = hip === 1 ? eave : (o.end ?? style.end),
    reach = d / 2 + eave,
    edge = d / 2 / reach,
    R = o.rise / (edge * (1 + f) - f * edge * edge),
    L = w + 2 * end,
    sag = lod ? 0 : (o.sag ?? style.sag) * Math.min(1.4, w / 3.5) * (1 - hip * 0.7);
  /** height, slope and dip of the roof surface; t runs from the ridge to the eaves */
  const y = (t: number) => top + 0.04 + o.rise - R * (t * (1 + f) - f * t * t),
    slope = (t: number) => Math.atan((R / reach) * (1 + f - 2 * f * t)),
    /** the middle sinks, but the walls hold the eaves up */
    dip = (x: number, t = 0) => -sag * (1 - ((2 * x) / L) ** 2) * (1 - t * 0.9);
  const th = hip === 1 ? 1 : hip * edge,
    cut = th * reach,
    /** half the length of a course */
    half = (t: number) => L / 2 - (t < th ? cut * (1 - t / th) : 0);

  // fill the gable ends
  const step = lod ? (lod > 1 ? 0.7 : 0.4) : 0.15,
    fillTop = hip === 1 ? 0 : o.rise * (1 - hip);
  /** width of the gable at a height above the walls */
  const wideAt = (h: number) => {
    let a = 0,
      b = 1;
    for (let i = 0; i < 12; i++) {
      const k = (a + b) / 2;
      if (y(k) > top + h) a = k;
      else b = k;
    }
    return Math.min(d, 2 * a * reach);
  };
  for (let h = 0; h < fillTop; h += step) {
    const wide = wideAt(h + step * 0.75);
    if (wide < 0.08) continue;
    for (const e of o.one ? [1] : [-1, 1]) {
      const color = stone ? (lod ? style.far : style.mortar) : now.wall;
      P(m, 'box', e * (w / 2 - 0.11), top + h + step / 2, 0, 0.2, step + 0.01, wide, color);
      if (norse && !lod)
        P(
          m,
          'stone',
          (e * w) / 2,
          top + h + step / 2,
          0,
          0.12,
          step - 0.005,
          wide,
          now.wall,
          0,
          0,
          0,
          0.85 + spot(63, Math.round(h * 20))() * 0.25,
        );
    }
  }
  if (stone && !lod)
    for (const e of o.one ? [1] : [-1, 1]) {
      const g = mul(m, T(0, top, 0), RY((e * Math.PI) / 2), T(0, 0, w / 2)),
        hole = o.window ? [{ u: 0, y: o.window, w: 0.5, h: 0.62 }] : [];
      for (const { x, y: h, w: k, h: tall, r } of blocks(-d / 2, d / 2, 0, fillTop, now.h.s + 61 + e, hole)) {
        const wide = wideAt(h + tall * 0.2) / 2,
          a = Math.max(-wide, x - k / 2),
          b = Math.min(wide, x + k / 2);
        if (b - a > 0.09)
          P(
            g,
            'block',
            (a + b) / 2,
            h,
            0,
            b - a - 0.035,
            tall - 0.035,
            0.1 + r() * 0.14,
            any(style.stone, r),
            (r() - 0.5) * 0.06,
            (r() - 0.5) * 0.06,
            (r() - 0.5) * 0.07,
            0.9 + r() * 0.2,
          );
      }
    }

  const [course, tileW] = turf ? [hip ? 0.42 : 1, 1] : straw ? [0.8, 1.15] : style.tile,
    run = Math.hypot(reach, y(0) - y(1)),
    rows = lod ? (o.small || lod > 1 ? 1 + +(f > 0.3) : 3) : Math.max(turf ? 2 : 3, Math.round(run / course)),
    part = turf ? 'turf' : straw ? 'thatch' : 'slab';
  /** one course of tiles, centred in a frame that looks out from the ridge */
  const lay = (g: Matrix4, i: number, a: number, len: number, long: number, sx: number, key: number) => {
    const t = (i + 0.5) / rows,
      h = y(t),
      z = t * reach;
    if (lod)
      return P(g, part, 0, h + 0.05, z, long, turf || straw ? 0.24 : 0.13, len + (straw ? 0.2 : 0.05), colors[0]!, a);
    const r = spot(key, i),
      n = Math.max(1, Math.round(long / tileW)),
      k = long / n,
      boards = Math.max(1, Math.min(4, Math.round(long)));
    for (let q = 0; q < boards; q++) {
      const x = ((q + 0.5) / boards - 0.5) * long,
        low = sx ? dip(sx * x, t) : 0,
        lean = sx ? ((sag * 8 * x) / L / L) * (1 - t * 0.9) : 0;
      if (turf) {
        P(g, 'turf', x, h + low + 0.06, z, long / boards + 0.02, 0.3, len + 0.06, '#ffffff', a, 0, lean);
        sward(g, x, h + low + 0.06 + 0.14 / Math.cos(a), z, long / boards, len, a, r);
        continue;
      }
      P(g, 'box', x, h - 0.03 + low, z, long / boards + 0.02, 0.1, len + 0.05, '#5b4231', a, 0, lean);
    }
    if (turf) return;
    /** where one tile ends and the next begins, never quite where it should */
    const seam = (q: number) => clamp((q - (i % 2) * 0.5) * k + (r() - 0.5) * k * 0.44, 0, long);
    for (let q = 0, from = 0; q <= n; q++) {
      const start = from,
        to = q === n ? long : seam(q + 1),
        size = to - start,
        x = (start + to) / 2 - long / 2;
      from = to;
      if (size < 0.05) continue;
      const low = sx ? dip(sx * x, t) : 0,
        lean = sx ? ((sag * 8 * x) / L / L) * (1 - t * 0.9) : 0,
        shade = 0.89 + r() * 0.2;
      if (straw) {
        // bundles lie thickly over each other, and hang a little over the eaves
        const last = i === rows - 1;
        P(
          g,
          'thatch',
          x,
          h + low + (o.small ? 0.1 : 0.14) + (q % 2) * 0.012,
          z + (last ? 0.05 : 0.1),
          size + 0.16,
          o.small ? 0.16 : last ? 0.34 : 0.2,
          len + 0.34,
          any(colors, r),
          a - (o.small ? 0.03 : last ? 0.08 : 0.045),
          0,
          lean,
          0.97 + r() * 0.05,
        );
        continue;
      }
      const moss = r() < (plan.mossy ? 0.02 + t * t * 0.3 : stone ? 0.03 + t * 0.1 : 0);
      P(
        g,
        'tile',
        x,
        h + low + 0.095 + r() * 0.045,
        // now and then one has slipped
        z + (r() < 0.05 ? 0.1 : (r() - 0.5) * 0.09),
        size - 0.014,
        0.07 + r() * 0.035,
        len * (1.36 + r() * 0.26),
        moss ? any(['#a3ab7c', '#b0b083'], r) : any(colors, r),
        a - LAP + (r() - 0.5) * 0.07,
        (r() - 0.5) * 0.07,
        lean + (r() - 0.5) * 0.06,
        shade,
      );
    }
  };
  for (const s of [0, 1]) {
    const g = mul(m, RY(s * Math.PI));
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.5) / rows,
        a = slope(t),
        len = reach / rows / Math.cos(a),
        e = half(t);
      lay(g, i, a, len, 2 * e, s ? -1 : 1, 70 + s);
      if (t < th || straw || (lod && o.small)) continue;
      // edges: coping stones, or boards
      for (const q of [-1, 1])
        if (stone && !o.small && !lod)
          P(g, 'block', q * (w / 2 + 0.02), y(t) + 0.12, t * reach, 0.3, 0.2, len + 0.02, style.stone[2]!, a);
        else
          P(
            g,
            'box',
            q * e,
            y(t) + (lod ? 0.04 : dip(q * e, t)) + 0.02,
            t * reach,
            0.11,
            turf ? 0.36 : 0.26,
            len + 0.05,
            norse && plan.color !== 1 ? style.trim : wood,
            a,
          );
    }
  }
  if (hip)
    for (const e of [-1, 1]) {
      // the ends slope as steeply as the sides
      const g = mul(m, T(e * (L / 2 - cut), 0, 0), RY((e * Math.PI) / 2));
      for (let i = 0; i < rows; i++) {
        const t = (i + 0.5) / rows;
        if (t > th) break;
        const a = slope(t);
        lay(g, i, a, reach / rows / Math.cos(a), 2 * t * reach, 0, 74 + e);
      }
    }
  const ridge = 2 * (L / 2 - cut),
    n = lod ? 1 : Math.max(1, Math.round(ridge / 0.34));
  if (ridge > 0.2 && straw) {
    // a second coat over the top, cut in a wavy line
    const bundles = lod ? 1 : Math.max(1, Math.round(ridge / 0.55)),
      a = slope(0.05),
      down = o.small ? 0.3 : 0.62;
    for (const s of [0, 1])
      for (let k = 0; k < bundles; k++) {
        const g = mul(m, RY(s * Math.PI)),
          x = ((k + 0.5) / bundles - 0.5) * ridge,
          low = dip(x);
        P(
          g,
          'thatch',
          x,
          y(0) + low + (o.small ? 0.17 : 0.27) - Math.sin(a) * down * 0.42,
          Math.cos(a) * down * 0.42,
          ridge / bundles + 0.08,
          o.small ? 0.12 : 0.18,
          down + (k % 2) * 0.12,
          colors[k % 2 ? 3 : 1]!,
          a,
          0,
          0,
          0.9,
        );
      }
  } else if (ridge > 0.2)
    for (let k = 0; k < n; k++) {
      const x = ((k + 0.5) / n - 0.5) * ridge;
      P(
        m,
        'stone',
        x,
        y(0) + dip(x) + 0.12,
        0,
        ridge / n + 0.02,
        0.15,
        0.3,
        turf ? '#5e452f' : colors[1]!,
        0,
        0,
        0,
        0.95,
      );
    }
  if (!o.small && !hip && lod < 2) {
    // crossed boards in the north, beams in the gable elsewhere
    if (norse)
      for (const e of [-1, 1])
        for (const q of [-1, 1]) P(m, 'stone', (e * L) / 2, y(0) + 0.3, q * 0.16, 0.1, 0.85, 0.13, wood, q * 0.65);
    else if (!stone)
      for (const e of o.one ? [1] : [-1, 1]) {
        const x = e * (w / 2 + 0.02);
        P(m, 'stone', x, top + o.rise * 0.4, 0, 0.12, o.rise * 0.84, 0.13, wood);
        P(m, 'stone', x, top + o.rise * 0.34, 0, 0.12, 0.13, d * 0.6, wood);
        for (const q of [-1, 1])
          P(m, 'stone', x, top + o.rise * 0.17, q * d * 0.17, 0.11, d * 0.3, 0.1, wood, q * 0.75);
        P(m, 'trunk', (e * L) / 2, y(0) + 0.3, 0, 0.12, 0.6, 0.12, wood);
      }
  }
  return y;
}

/** A single slope leaning on a wall: x along the wall, z out from it */
export function leanRoof(m: Matrix4, w: number, out: number, high: number, low: number) {
  const { style, lod } = now,
    turf = style.turf === now.plan.color,
    straw = style.thatch === now.plan.color,
    a = Math.atan((high - low) / out),
    len = out / Math.cos(a) + 0.22,
    g = mul(m, T(0, high, 0), RX(a));
  if (turf) {
    P(g, 'turf', 0, 0.05, len / 2, w, 0.22, len, '#ffffff');
    if (lod) return;
    // the frame leans already
    const flat = mul(m, T(0, high, 0)),
      up = 0.15 / Math.cos(a);
    sward(flat, 0, up - (Math.sin(a) * len) / 2, (Math.cos(a) * len) / 2, w, len, a, spot(85));
  } else P(g, 'box', 0, 0, len / 2, w, 0.09, len, '#5b4231');
  // wider than the boards under it, or the edges would flicker
  if (lod) return P(g, straw ? 'thatch' : 'slab', 0, 0.07, len / 2, w + 0.05, 0.12, len + 0.05, now.roof[0]!);
  const rows = Math.max(2, Math.round(len / 0.3)),
    n = Math.max(2, Math.round(w / (straw ? 0.7 : style.tile[1])));
  for (let i = 0; !turf && i < rows; i++) {
    const r = spot(85, i);
    for (let k = 0; k < n; k++) {
      const x = ((k + 0.5 + (i % 2 ? 0.12 : -0.12)) / n - 0.5) * w;
      P(
        g,
        straw ? 'thatch' : 'tile',
        x,
        0.11 + r() * 0.02,
        ((i + 0.5) * len) / rows,
        w / n + (straw ? 0.08 : -0.012),
        straw ? 0.14 : 0.075,
        (len / rows) * (straw ? 1.7 : 1.42),
        any(now.roof, r),
        -LAP,
        (r() - 0.5) * 0.12,
        0,
        0.92 + r() * 0.16,
      );
    }
  }
  for (const e of [-1, 1]) P(g, 'stone', (e * w) / 2, 0.04, len / 2, 0.09, 0.22, len + 0.06, style.wood);
}
