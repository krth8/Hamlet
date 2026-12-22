import type { Matrix4 } from 'three/webgpu';
import { clamp } from '../core/math';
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

/** A pitched roof with its ridge along x, over a box of w by d whose walls end at `top` */
export function roof(m: Matrix4, w: number, d: number, top: number, o: RoofShape) {
  const { style, lod, plan } = now,
    { flare: f, wood } = style,
    norse = style.name === 'norse',
    stone = style.name === 'stone',
    turf = style.turf === plan.color && !o.small,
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
  for (let h = 0; h < fillTop; h += step) {
    let a = 0,
      b = 1;
    for (let i = 0; i < 12; i++) {
      const k = (a + b) / 2;
      if (y(k) > top + h + step * 0.75) a = k;
      else b = k;
    }
    const wide = Math.min(d, 2 * a * reach);
    if (wide < 0.08) continue;
    for (const e of o.one ? [1] : [-1, 1]) {
      P(m, 'box', e * (w / 2 - 0.11), top + h + step / 2, 0, 0.2, step + 0.01, wide, stone ? style.far : now.wall);
      if (lod) continue;
      if (stone) {
        const r = spot(61 + e, Math.round(h * 20));
        for (let z = -wide / 2; z < wide / 2 - 0.02;) {
          let k = 0.26 + r() * 0.34;
          if (wide / 2 - z - k < 0.2) k = wide / 2 - z;
          // around the attic window
          if (o.window && Math.abs(h + step / 2 - o.window) < 0.32 && Math.abs(z + k / 2) < 0.26 + k / 2) {
            const to = z < -0.26 ? -0.26 : 0.26;
            if (z >= -0.26 && z < 0.26) {
              z = 0.26;
              continue;
            }
            k = to - z;
          }
          P(
            m,
            'stone',
            (e * w) / 2,
            top + h + step / 2,
            z + k / 2,
            0.16,
            step - 0.01,
            k - 0.02,
            any(style.stone, r),
            0,
            0,
            0,
            0.9 + r() * 0.2,
          );
          z += k;
        }
      } else if (norse)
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

  const [course, tileW] = turf ? [0.42, 0.42] : style.tile,
    run = Math.hypot(reach, y(0) - y(1)),
    rows = lod ? (o.small || lod > 1 ? 1 + +(f > 0.3) : 3) : Math.max(3, Math.round(run / course)),
    part = turf ? 'box' : 'slab';
  /** one course of tiles, centred in a frame that looks out from the ridge */
  const lay = (g: Matrix4, i: number, a: number, len: number, long: number, sx: number, key: number) => {
    const t = (i + 0.5) / rows,
      h = y(t),
      z = t * reach;
    if (lod) return P(g, part, 0, h + 0.05, z, long, turf ? 0.22 : 0.13, len + 0.05, colors[0]!, a);
    const r = spot(key, i),
      n = Math.max(1, Math.round(long / tileW)),
      k = long / n,
      boards = Math.max(1, Math.min(4, Math.round(long)));
    for (let q = 0; q < boards; q++) {
      const x = ((q + 0.5) / boards - 0.5) * long;
      P(
        g,
        'box',
        x,
        h - 0.03 + (sx ? dip(sx * x, t) : 0),
        z,
        long / boards + 0.02,
        0.1,
        len + 0.05,
        turf ? '#6b4d33' : '#5b4231',
        a,
        0,
        sx ? ((sag * 8 * x) / L / L) * (1 - t * 0.9) : 0,
      );
    }
    /** where one tile ends and the next begins, never quite where it should */
    const seam = (q: number) => clamp((q - (i % 2) * 0.5) * k + (turf ? 0 : (r() - 0.5) * k * 0.26), 0, long);
    for (let q = 0, from = 0; q <= n; q++) {
      const start = from,
        to = q === n ? long : seam(q + 1),
        size = to - start,
        x = (start + to) / 2 - long / 2;
      from = to;
      if (size < 0.05) continue;
      const low = sx ? dip(sx * x, t) : 0,
        lean = sx ? ((sag * 8 * x) / L / L) * (1 - t * 0.9) : 0,
        shade = 0.92 + r() * 0.16;
      if (turf) {
        P(
          g,
          'stone',
          x,
          h + low + 0.13,
          z,
          size + 0.03,
          0.16,
          len + 0.08,
          any(colors, r),
          a,
          0,
          lean,
          0.92 + r() * 0.16,
        );
        if (r() < 0.5)
          P(
            g,
            'bud',
            x + (r() - 0.5) * 0.3,
            h + low + 0.24,
            z + (r() - 0.5) * 0.3,
            0.26,
            0.24 + r() * 0.16,
            0.26,
            any(colors, r),
          );
        if (r() < 0.07) P(g, 'bud', x, h + low + 0.36, z, 0.13, 0.13, 0.13, any(['#f3d35e', '#f3efe2', '#d98aa0'], r));
      } else {
        const moss = r() < (plan.mossy ? 0.02 + t * t * 0.3 : stone ? 0.03 + t * 0.1 : 0);
        P(
          g,
          'tile',
          x,
          h + low + 0.1 + r() * 0.025,
          // now and then one has slipped
          z + (r() < 0.05 ? 0.09 : (r() - 0.5) * 0.05),
          size - 0.008,
          stone ? 0.085 : 0.075,
          len * (1.42 + r() * 0.14),
          moss ? any(['#a3ab7c', '#b0b083'], r) : any(colors, r),
          a - LAP + (r() - 0.5) * 0.07,
          (r() - 0.5) * 0.12,
          lean + (r() - 0.5) * 0.06,
          shade,
        );
      }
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
      if (t < th || (lod && o.small)) continue;
      // edges: coping stones, or boards
      for (const q of [-1, 1])
        if (stone && !o.small && !lod)
          P(g, 'stone', q * (w / 2 + 0.02), y(t) + 0.12, t * reach, 0.3, 0.2, len + 0.02, style.stone[2]!, a);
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
  if (ridge > 0.2)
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
    a = Math.atan((high - low) / out),
    len = out / Math.cos(a) + 0.22,
    g = mul(m, T(0, high, 0), RX(a));
  P(g, 'box', 0, 0, len / 2, w, 0.09, len, '#5b4231');
  if (lod) return P(g, turf ? 'box' : 'slab', 0, 0.07, len / 2, w, 0.12, len, now.roof[0]!);
  const rows = Math.max(2, Math.round(len / 0.3)),
    n = Math.max(2, Math.round(w / (turf ? 0.4 : style.tile[1])));
  for (let i = 0; i < rows; i++) {
    const r = spot(85, i);
    for (let k = 0; k < n; k++) {
      const x = ((k + 0.5 + (i % 2 ? 0.12 : -0.12)) / n - 0.5) * w;
      P(
        g,
        turf ? 'stone' : 'tile',
        x,
        turf ? 0.1 : 0.11 + r() * 0.02,
        ((i + 0.5) * len) / rows,
        w / n - (turf ? -0.03 : 0.012),
        turf ? 0.14 : 0.075,
        (len / rows) * (turf ? 1.05 : 1.42),
        any(now.roof, r),
        turf ? 0 : -LAP,
        turf ? 0 : (r() - 0.5) * 0.12,
        0,
        0.92 + r() * 0.16,
      );
    }
  }
  for (const e of [-1, 1]) P(g, 'stone', (e * w) / 2, 0.04, len / 2, 0.09, 0.2, len + 0.03, style.wood);
}
