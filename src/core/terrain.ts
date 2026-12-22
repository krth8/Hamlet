import { B, C, H, N, NN, S, W, WILD, flow, gx, mask, samp } from './grid';
import { mix, noise, rng, ss } from './math';
import { curve } from './curves';
import { st } from './village';
import type { House, Pt } from './types';
const D = new Float32Array(NN),
  K = new Int16Array(NN);

export function near(pts: Pt[], R: number, fn: (cell: number, dist: number, k: number) => void) {
  // nearest curve point for each cell within R
  const hit: number[] = [];
  for (let k = 0; k < pts.length; k++) {
    const [x, z] = pts[k],
      i0 = Math.max(0, Math.ceil(gx(x - R))),
      i1 = Math.min(N - 1, gx(x + R) | 0),
      j0 = Math.max(0, Math.ceil(gx(z - R))),
      j1 = Math.min(N - 1, gx(z + R) | 0);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const c = j * N + i,
          d = (i * C - S / 2 - x) ** 2 + (j * C - S / 2 - z) ** 2;
        if (d < R * R) {
          if (D[c] === 1e9) hit.push(c);
          if (d < D[c]) {
            D[c] = d;
            K[c] = k;
          }
        }
      }
  }
  for (const c of hit) {
    fn(c, Math.sqrt(D[c]), K[c]);
    D[c] = 1e9;
  }
}
D.fill(1e9);

export function local(h: House, x: number, z: number): Pt {
  const c = Math.cos(h.a),
    s = Math.sin(h.a),
    dx = x - h.x,
    dz = z - h.z;
  return [c * dx - s * dz, s * dx + c * dz];
}

export function outside(h: House, x: number, z: number): number {
  if (h.r) return Math.hypot(x - h.x, z - h.z) - h.r;
  const [u, v] = local(h, x, z),
    a = Math.abs(u) - h.w / 2,
    b = Math.abs(v) - h.d / 2;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0);
}

/** Stones along the stream banks: x, z, size, turn */

export let banks: [number, number, number, number][] = [];

export function rebuildGround() {
  H.set(B);
  W.fill(0);
  flow.fill(0);
  banks = [];
  for (let k = 0; k < NN; k++) {
    mask[k * 4] = mask[k * 4 + 1] = mask[k * 4 + 2] = 0;
    mask[k * 4 + 3] = 255;
  }
  for (const s of st.streams) {
    let p = curve(s.p, 0.25).slice();
    if (p.length < 3) continue;
    if (samp(B, ...p[0]) < samp(B, ...p[p.length - 1])) p.reverse();
    const mouth = p.findIndex((q) => samp(B, ...q) < -0.35);
    if (mouth >= 0) p = p.slice(0, mouth + 1);
    if (p.length < 3) continue;
    let l: number[] = [],
      m = 1e9;
    for (const q of p) {
      m = Math.min(m, Math.max(0, samp(B, ...q) - 0.28));
      l.push(m);
    }
    for (let n = 0; n < 10; n++)
      l = l.map((v, i) => (l[Math.max(0, i - 1)] + v * 2 + l[Math.min(l.length - 1, i + 1)]) / 4);
    const rad = (k: number) => (0.85 + 0.35 * noise(k * 0.09, s.s % 97)) * Math.min(1, 0.55 + k * 0.03);
    near(p, 3.6, (c, d, k) => {
      const r = rad(k),
        L = l[k];
      let h: number;
      if (d < r) h = Math.min(H[c], L - 0.5 * (1 - (d / r) ** 2));
      else {
        h = mix(L, H[c], ss(0, 1, (d - r) / (3.6 - r)));
        if (d < r + 0.75) h = mix(h, Math.max(h, L + 0.22 * ss(0, 0.4, d - r)), ss(0.05, 0.4, B[c]) * ss(0, 0.03, L));
      }
      H[c] = h;
      if (d < r + 0.5 && L > 0.015 && H[c] < L + 0.6) {
        W[c] = L;
        if (L > 0.06) mask[c * 4 + 3] = 0;
        const a = p[Math.max(0, k - 2)],
          b = p[Math.min(p.length - 1, k + 2)],
          q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        flow[c * 2] = (b[0] - a[0]) / q;
        flow[c * 2 + 1] = (b[1] - a[1]) / q;
      }
      mask[c * 4 + 2] = Math.max(mask[c * 4 + 2], 255 * (1 - ss(r, r + 1.3, d)));
    });
    const R = rng(s.s);
    for (let k = 3; k < p.length - 2; k++)
      if (R() < 0.42 && l[k] > 0.12) {
        const a = p[k - 1],
          b = p[k + 1],
          q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          e = (R() < 0.5 ? -1 : 1) * (rad(k) + 0.05 + R() * 0.35);
        banks.push([p[k][0] - ((b[1] - a[1]) / q) * e, p[k][1] + ((b[0] - a[0]) / q) * e, 0.16 + R() * 0.3, R() * 6]);
      }
  }
  for (const h of st.houses) {
    const R = (h.r || Math.hypot(h.w, h.d) / 2) + 2.2;
    let sum = 0,
      n = 0;
    const cells: number[] = [];
    for (let j = Math.max(0, Math.ceil(gx(h.z - R))); j <= Math.min(N - 1, gx(h.z + R)); j++)
      for (let i = Math.max(0, Math.ceil(gx(h.x - R))); i <= Math.min(N - 1, gx(h.x + R)); i++) {
        const d = outside(h, i * C - S / 2, j * C - S / 2);
        if (d < 2.1) {
          cells.push(j * N + i, d);
          if (d < 0.2) {
            sum += B[j * N + i];
            n++;
          }
        }
      }
    h.y = Math.max(0.4, n ? sum / n : samp(B, h.x, h.z));
    for (let q = 0; q < cells.length; q += 2) {
      const c = cells[q],
        d = cells[q + 1];
      if (W[c] > 0 && d > 0.4) continue;
      H[c] = mix(h.y, H[c], ss(0.35, 2.1, d));
      mask[c * 4 + 1] = Math.max(mask[c * 4 + 1], 255 * (1 - ss(0, 0.9, d)));
    }
  }
  for (const f of st.paths)
    near(curve(f.p, 0.2), 1.2, (c, d) => {
      if (H[c] > W[c] + 0.03) mask[c * 4] = Math.max(mask[c * 4], 255 * (1 - ss(0.35, 0.95, d)));
    });
  // whatever is built near the border, the last strip still meets the wild landscape
  for (let k = 0; k < NN; k++) {
    const x = Math.abs((k % N) * C - S / 2),
      z = Math.abs(Math.floor(k / N) * C - S / 2),
      t = ss(26.8, 27.95, Math.max(x, z));
    if (t > 0) H[k] = mix(H[k]!, WILD[k]!, t);
  }
}
