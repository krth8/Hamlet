import { curve } from './curves';
import type { Pt, Yard } from './types';

/** The kinds of a yard, in the order of KINDS.farm */
export const FENCE = 0,
  PICKET = 1,
  POLES = 2,
  STONES = 3,
  FIELD = 4,
  ORCHARD = 5,
  GARDEN = 6;
/** What a pasture can be, in the order of HERDS in ui/builders: grass and flowers, or a farm of some kind */
export const MEADOW = 0,
  SHEEP = 1,
  COWS = 2,
  /** with goats and hens */
  PIGS = 3,
  HORSES = 4,
  /** where the dead of the village lie */
  GRAVES = 5;
const kind = (y: Yard) => y.k ?? FENCE;
/** Grown on, and so an area however it is drawn. The others only close something in when their ends meet. */
export const grown = (y: Yard) => kind(y) >= FIELD;
/** Dug up instead of grass */
export const dug = (y: Yard) => kind(y) === FIELD || kind(y) === GARDEN;

export const areaOf = (p: Pt[]) =>
  Math.abs(p.reduce((sum, [x, z], i) => sum + x * p[(i + 1) % p.length]![1] - p[(i + 1) % p.length]![0] * z, 0)) / 2;
/** Is a point within an outline? */
export function within(p: Pt[], x: number, z: number) {
  let odd = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i]!,
      [c, d] = p[j]!;
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) odd = !odd;
  }
  return odd;
}
/** Distance to an outline */
export function edge(p: Pt[], x: number, z: number) {
  let best = 1e9;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[j]!,
      u = p[i]![0] - a,
      v = p[i]![1] - b,
      t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)));
    best = Math.min(best, Math.hypot(x - a - u * t, z - b - v * t));
  }
  return best;
}

/** The outline a yard closes in, or null when it is only a line. `joins` tells if the ends meet at the same house. */
export function outline(y: Yard, joins?: (a: Pt, b: Pt) => boolean): Pt[] | null {
  const p = curve(y.p, 0.5);
  if (p.length < 3) return null;
  const a = p[0]!,
    b = p[p.length - 1]!,
    gap = Math.hypot(a[0] - b[0], a[1] - b[1]),
    long = p.length * 0.5;
  if (areaOf(p) > 6 && ((gap < 3 && long > 7) || (grown(y) && gap < long * 0.6) || joins?.(a, b))) return p;
  if (!grown(y)) return null;
  // a field drawn as a line becomes a strip of land along it
  const side = (e: number) =>
    p.map(([x, z], i): Pt => {
      const [c, d] = p[Math.max(0, i - 2)]!,
        [f, g] = p[Math.min(p.length - 1, i + 2)]!,
        l = Math.hypot(f - c, g - d) || 1;
      return [x - ((g - d) / l) * 2.3 * e, z + ((f - c) / l) * 2.3 * e];
    });
  return [...side(1), ...side(-1).reverse()];
}
