import { rng } from '../core/math';
import type { Rand } from '../core/types';
import type { Gap } from './walls';

/** One stone in a face of masonry: its middle, its size, and chance that belongs to it alone */
export interface Block {
  x: number;
  y: number;
  w: number;
  h: number;
  r: Rand;
}
/** The side of a small stone. Large ones are twice that. */
export const UNIT = 0.25;
/** Stones lie down: this is how high they are for their width */
export const FLAT = 0.72;
/** Anything thinner than this is left to the mortar */
const LEAST = 0.085;

const mod = (a: number, n: number) => ((a % n) + n) % n;
/** How far a line of the pattern has strayed from where it should be */
const astray = (k: number, seed: number) => (rng(k * 131 + seed * 17 + 7)() - 0.5) * 0.5;

type Rect = [x0: number, x1: number, y0: number, y1: number];
/** What is left of a stone around an opening */
function around([x0, x1, y0, y1]: Rect, g: Gap): Rect[] {
  const low = g.y - g.h / 2,
    high = g.y + g.h / 2;
  if (y1 <= low || y0 >= high) return [[x0, x1, y0, y1]];
  const under = high - Math.max(low, Math.min(high, (y0 + y1) / 2)),
    half = g.arch && under < g.w / 2 ? Math.sqrt(Math.max(0, 1 - (1 - (2 * under) / g.w) ** 2)) * (g.w / 2) : g.w / 2,
    a = g.u - half,
    b = g.u + half;
  if (x1 <= a || x0 >= b) return [[x0, x1, y0, y1]];
  const u = Math.max(x0, a),
    v = Math.min(x1, b);
  return [
    [x0, a, y0, y1],
    [b, x1, y0, y1],
    [u, v, y0, low],
    [u, v, high, y1],
  ];
}

/**
 * Large and small squares that wind around each other, the way Pythagoras' tiles do. Every line of the pattern has strayed
 * a little, so no two stones are the same size, and now and then a large one is two halves. The pattern stays put when the
 * wall grows. With `loop`, the face goes around a tower and is that many times five units long.
 */
export function blocks(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  seed: number,
  gaps: Gap[] = [],
  o: { unit?: number; loop?: number } = {},
): Block[] {
  const unit = o.unit ?? UNIT,
    out: Block[] = [],
    wrap = (o.loop ?? 0) * 5,
    X = (k: number) => (k + astray(wrap ? mod(k, wrap) : k, seed)) * unit,
    tall = unit * FLAT,
    Y = (k: number) => (k + astray(k, seed + 50)) * tall,
    /** a stone near the end reaches all the way */
    ends = (a: number, b: number, lo: number, hi: number): [number, number] => [
      a < lo + LEAST ? lo : a,
      b > hi - LEAST ? hi : b,
    ];
  const from = wrap ? 0 : Math.floor(x0 / unit) - 2,
    to = wrap ? wrap - 1 : Math.ceil(x1 / unit) + 1;
  for (let j = Math.floor(y0 / tall) - 2; j <= Math.ceil(y1 / tall) + 1; j++)
    for (let i = from; i <= to; i++) {
      const kind = mod(i + 3 * j, 5);
      if (kind && kind !== 2) continue;
      const n = kind ? 1 : 2,
        r = rng((wrap ? mod(i, wrap) : i) * 977 + j * 3571 + seed * 31),
        cut = n === 2 ? r() : 1,
        parts: Rect[] =
          cut < 0.05
            ? [
                [X(i), X(i + 1), Y(j), Y(j + 2)],
                [X(i + 1), X(i + 2), Y(j), Y(j + 2)],
              ]
            : cut < 0.3
              ? [
                  [X(i), X(i + 2), Y(j), Y(j + 1)],
                  [X(i), X(i + 2), Y(j + 1), Y(j + 2)],
                ]
              : [[X(i), X(i + n), Y(j), Y(j + n)]];
      for (const [a, b, c, d] of parts) {
        const [xa, xb] = wrap ? [a, b] : ends(a, b, x0, x1),
          [ya, yb] = ends(c, d, y0, y1);
        let left: Rect[] = [
          [wrap ? xa : Math.max(xa, x0), wrap ? xb : Math.min(xb, x1), Math.max(ya, y0), Math.min(yb, y1)],
        ];
        for (const g of gaps) left = left.flatMap((q) => around(q, g));
        for (const [p, q, s, t] of left)
          if (q - p > LEAST && t - s > LEAST) out.push({ x: (p + q) / 2, y: (s + t) / 2, w: q - p, h: t - s, r });
      }
    }
  return out;
}
