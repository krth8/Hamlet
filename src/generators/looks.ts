import type { Matrix4 } from 'three/webgpu';
import { POTTER, SHOP, WEAVER } from '../core/uses';
import { P, RX, RY, RZ, T, clear, mul, now, spot, type Face } from './kit';
import type { Plan } from './plan';
import { FH } from './style';

/**
 * What a shop, a weaver and a potter are known by from far away: stripes over the street, lengths of dyed cloth across
 * the roof, and glazed pots along the ridge.
 */
export const DYES = ['#c9594a', '#4f86ad', '#e3b03f', '#6f9f5a', '#8d68a8', '#d9869c'],
  GLAZES = ['#3f8f8a', '#d08a34', '#35638c', '#e9dcc0'],
  STRIPES = ['#c4503f', '#3f7f8c', '#c98a2e', '#5d8a4a'],
  CREAM = '#f6ecd4';

/** The roof as `roof` laid it: how high it is so far down from the ridge, 0 to 1, and how far out that reaches */
export interface Slope {
  rf: Matrix4;
  along: number;
  reach: number;
  high: (t: number) => number;
}

/** A striped roof of cloth over the walk along the street, as wide as the house */
function awning(p: Plan, f: Face, size: number) {
  const { lod } = now,
    n = Math.max(4, Math.round(f.len / (lod ? 0.9 : 0.42))),
    wide = f.len / n,
    color = STRIPES[p.seed % STRIPES.length]!,
    a = mul(f.m, T(0, FH - 0.2, size - 0.05), RX(0.42));
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * f.len,
      c = i % 2 ? CREAM : color;
    // the house next door is in the way there
    if (!clear(f.m, x, FH - 0.4, size + 0.8)) continue;
    P(a, 'box', x, 0, 0.45, wide + 0.005, 0.04, 0.95, c);
    if (lod < 2) P(a, 'cyl', x, -0.08, 0.92, wide, 0.2, 0.035, c, -0.42);
  }
}
/** A round tent with a pennant, astride the ridge */
function tent(g: Matrix4, color: string) {
  const { lod } = now,
    n = lod ? 6 : 12;
  P(g, 'cyl', 0, 0.2, 0, 1.12, 0.7, 1.12, now.style.wood);
  P(g, 'cyl', 0, 0.62, 0, 1, 0.62, 1, CREAM);
  for (let i = 0; i < n; i++) {
    const s = mul(g, RY((i / n) * Math.PI * 2)),
      c = i % 2 ? CREAM : color,
      wide = (Math.PI * 2 * 0.74) / n;
    // narrower towards the top
    for (const [y, z, k] of [
      [1.02, 0.58, 1],
      [1.22, 0.34, 0.62],
      [1.42, 0.12, 0.3],
    ] as const)
      P(s, 'box', 0, y, z, wide * k + 0.02, 0.045, 0.34, c, 0.7);
    if (!lod) P(s, 'cyl', 0, 0.86, 0.71, wide, 0.2, 0.04, c);
  }
  P(g, 'trunk', 0, 1.8, 0, 0.06, 0.7, 0.06, now.style.wood);
  P(g, 'cone', 0.24, 2.02, 0, 0.24, 0.46, 0.03, color, 0, 0, -Math.PI / 2);
  P(g, 'bud', 0, 2.17, 0, 0.12, 0.12, 0.12, '#e0b257');
}
/** Lengths of cloth, hung over the ridge to dry in the sun */
function lengths(p: Plan, { rf, along, reach, high }: Slope, chimney: number | null, sag: number) {
  const { lod, style } = now,
    r = spot(764),
    n = Math.max(2, Math.floor((along - 0.5) / 1.05)),
    step = (along - 0.5) / n,
    lift = style.thatch === p.color ? 0.4 : 0.32,
    parts = lod ? 1 : 4;
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * (along - 0.5),
      wide = Math.min(0.8, step - 0.25),
      color = DYES[(i + p.seed) % DYES.length]!,
      dip = -sag * (1 - ((2 * x) / along) ** 2);
    if (chimney !== null && Math.abs(x - chimney) < wide / 2 + 0.45) continue;
    if (!clear(rf, x, high(0) + 0.3, 0)) continue;
    for (const e of [-1, 1]) {
      const g = mul(rf, RY(e > 0 ? 0 : Math.PI)),
        far = 0.55 + r() * 0.3;
      for (let k = 0; k < parts; k++) {
        const [a, b] = [(k / parts) * far, ((k + 1) / parts) * far],
          [ya, yb] = [high(a), high(b)],
          m = (a + b) / 2;
        P(
          g,
          'box',
          e * x,
          (ya + yb) / 2 + lift + dip * (1 - m * 0.9),
          m * reach,
          wide,
          0.045,
          Math.hypot(ya - yb, (b - a) * reach) + 0.05,
          color,
          Math.atan2(ya - yb, (b - a) * reach),
          0,
          0,
          k % 2 ? 0.94 : 1,
        );
      }
      // a band along the end of it
      if (!lod)
        P(
          g,
          'box',
          e * x,
          high(far - 0.05) + lift + 0.02 + dip * (1 - far * 0.9),
          (far - 0.05) * reach,
          wide,
          0.05,
          0.12,
          CREAM,
          Math.atan2(high(far - 0.1) - high(far), 0.1 * reach),
        );
    }
    P(rf, 'cyl', x, high(0) + lift + dip, 0, 0.12, wide + 0.02, 0.12, color, 0, 0, Math.PI / 2);
  }
}
/** A pot with a glaze that runs down over the clay */
export function glazed(g: Matrix4, s: number, color: string) {
  P(g, 'cyl', 0, s * 0.1, 0, s * 0.5, s * 0.2, s * 0.5, '#b5694a');
  P(g, 'bud', 0, s * 0.5, 0, s * 0.98, s * 0.9, s * 0.98, '#bd7352');
  P(g, 'bud', 0, s * 0.62, 0, s * 1.02, s * 0.78, s * 1.02, color);
  P(g, 'cyl', 0, s * 1.05, 0, s * 0.46, s * 0.28, s * 0.46, color);
  P(g, 'cyl', 0, s * 1.2, 0, s * 0.66, s * 0.1, s * 0.66, color, 0, 0, 0, 0.88);
  if (now.lod) return;
  for (const e of [-1, 1]) {
    P(g, 'box', e * s * 0.42, s * 1, 0, s * 0.34, s * 0.08, s * 0.1, color, 0, 0, e * -0.2);
    P(g, 'box', e * s * 0.56, s * 0.83, 0, s * 0.08, s * 0.36, s * 0.1, color, 0, 0, e * -0.15);
  }
}

export function look(p: Plan, low: Face[], roof: Slope | null, sag: number) {
  const { lod } = now;
  if (p.use === SHOP && p.shape === 'arcade' && p.beside) awning(p, low[p.beside.s]!, p.beside.size);
  if (!roof || p.r) return;
  const { rf, along, high } = roof,
    // where the chimney goes through the ridge, if it is near it
    c = p.chimney && (p.ridge ? -p.chimney[1] : p.chimney[0]),
    e = c && c > 0 ? -1 : 1,
    dip = (x: number) => -sag * (1 - ((2 * x) / along) ** 2),
    // a house that does well has its vane in the middle
    free = (x: number) =>
      (c === null || Math.abs(x - c) > 0.9) && (!p.grade || Math.abs(x) > 0.85) && clear(rf, x, high(0) + 0.6, 0);
  if (p.use === WEAVER) lengths(p, roof, c, sag);
  else if (p.use === SHOP) {
    const x = e * Math.max(p.grade ? 1.1 : 0, along * 0.24);
    if (free(x) && Math.abs(x) < along / 2 - 0.4)
      tent(mul(rf, T(x, high(0) + dip(x) - 0.2, 0)), STRIPES[p.seed % STRIPES.length]!);
  } else if (p.use === POTTER) {
    const n = Math.max(2, Math.floor((along - 0.4) / 1.1));
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * (along - 0.4),
        s = i % 2 ? 0.52 : 0.78;
      if (!free(x)) continue;
      const g = mul(rf, T(x, high(0) + dip(x) + 0.02, 0));
      if (!lod) P(g, 'stone', 0, 0.02, 0, 0.5, 0.16, 0.5, now.style.wood);
      glazed(mul(g, T(0, 0.08, 0), RY(i)), s, GLAZES[(i + p.seed) % GLAZES.length]!);
    }
  }
}
/** A reel of thread as large as a barrel, and a pot, to hang over the door */
export function reel(g: Matrix4, seed: number) {
  const m = mul(g, RZ(0.12));
  P(m, 'cyl', 0, 0, 0, 0.42, 0.44, 0.42, DYES[seed % DYES.length]!);
  for (let k = 0; !now.lod && k < 4; k++)
    P(m, 'cyl', 0, -0.15 + k * 0.1, 0, 0.45, 0.04, 0.45, DYES[seed % DYES.length]!, 0, 0, 0, 0.85);
  for (const y of [-0.27, 0.27]) P(m, 'cyl', 0, y, 0, 0.6, 0.09, 0.6, '#c39a68');
}
