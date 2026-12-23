import * as T from 'three/webgpu';
import { rng } from '../core/math';
import { type Bit, texture } from './tsl';

/**
 * What the ground is like up close, painted once: thousands of short strokes that lie over one another, and grit between
 * them. It repeats, and fades to an even grey by itself further away. Red and green tell which way a stroke leans, blue
 * how light it is, and alpha is the grit.
 */
const N = 512,
  STROKES = 7200;
function strokes() {
  const r = rng(77),
    high = new Float32Array(N * N),
    light = new Float32Array(N * N).fill(0.35),
    at = (x: number, y: number) => (((y % N) + N) % N) * N + (((x % N) + N) % N);
  for (let i = 0; i < STROKES; i++) {
    const x0 = r() * N,
      y0 = r() * N,
      long = 16 + r() * 26,
      wide = 1.6 + r() * 1.7,
      bend = (r() - 0.5) * 1.3,
      tone = 0.25 + r() * 0.6,
      // later ones lie on top
      lift = 0.25 + (i / STROKES) * 0.5;
    let a = r() * 6.283,
      x = x0,
      y = y0;
    for (let s = 0; s < long; s++) {
      const t = s / long,
        w = wide * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.82)) + 0.35;
      a += bend / long;
      x += Math.cos(a);
      y += Math.sin(a);
      for (let e = -Math.ceil(w); e <= Math.ceil(w); e++) {
        const off = Math.abs(e) / w;
        if (off > 1) continue;
        const k = at(Math.round(x - Math.sin(a) * e), Math.round(y + Math.cos(a) * e)),
          h = lift + (1 - off * off) * 0.22 + t * 0.12;
        if (h < high[k]!) continue;
        high[k] = h;
        light[k] = tone * (0.72 + 0.28 * t) + (1 - off) * 0.12;
      }
    }
  }
  const grit = Float32Array.from({ length: N * N }, () => r());
  const out = new Uint8Array(N * N * 4),
    mean = light.reduce((a, b) => a + b) / light.length;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const k = y * N + x,
        dx = high[at(x - 1, y)]! - high[at(x + 1, y)]!,
        dy = high[at(x, y - 1)]! - high[at(x, y + 1)]!,
        // a little softer than single points
        g = (grit[k]! * 2 + grit[at(x + 1, y)]! + grit[at(x, y + 1)]!) / 4;
      out.set(
        [dx * 0.9 + 0.5, dy * 0.9 + 0.5, light[k]! - mean + 0.5, (g - 0.5) * 1.5 + 0.5].map((v) =>
          Math.round(Math.max(0, Math.min(1, v)) * 255),
        ),
        k * 4,
      );
    }
  return out;
}
const t = new T.DataTexture(strokes(), N, N);
t.wrapS = t.wrapT = T.RepeatWrapping;
t.magFilter = T.LinearFilter;
t.minFilter = T.LinearMipmapLinearFilter;
t.generateMipmaps = true;
t.anisotropy = 4;
t.needsUpdate = true;
/** Around 0 on average, from -0.5 to 0.5 */
export const grain = (p: Bit): Bit => texture(t, p).sub(0.5);
