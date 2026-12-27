import { groundAt } from '../core/grid';
import { BURNS, EMBERS, type Batch } from './parts';

/** Something in a building that throws light around it */
export interface Shine {
  /** the same each time for what stands in the same place */
  s: number;
  x: number;
  y: number;
  z: number;
  /** straight out from the wall for a window, and 0 for what shines all around */
  nx: number;
  nz: number;
  kind: 0 | 1 | 2;
  /** against a street lamp */
  power: number;
  /** metres */
  reach: number;
}
export const FLAME = 0,
  WINDOW = 1,
  FIRE = 2;
/** How far apart two of them must be not to be one */
const APART = [0.9, 1.2, 1.1],
  /** windows higher up than this throw nothing on the ground */
  HIGH = 4.6;
const code = (...n: number[]) => n.reduce((h, v) => (Math.imul(h ^ v, 0x5bd1e995) + (h >>> 13)) >>> 0, 7);
/** All the glass in the village that is lit, without what lies by the lights in `known`, which are seen to already */
export function shining({ matrix: m, count }: Pick<Batch, 'matrix' | 'count'>, known: readonly number[][] = []) {
  const found: Shine[] = [],
    near = new Map<string, Shine[]>(),
    key = (x: number, z: number) => Math.floor(x / 1.5) + ',' + Math.floor(z / 1.5),
    /** what is already there, so close that they are as one */
    same = (x: number, y: number, z: number, fits: (o: Shine, d: number) => boolean) => {
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++)
          for (const o of near.get(key(x + i * 1.5, z + j * 1.5)) ?? [])
            if (fits(o, Math.hypot(o.x - x, o.y - y, o.z - z))) return o;
      return null;
    },
    note = (o: Shine) => {
      const k = key(o.x, o.z);
      if (!near.has(k)) near.set(k, []);
      near.get(k)!.push(o);
    };
  for (const [x, y, z] of known) note({ s: -1, x: x!, y: y!, z: z!, nx: 0, nz: 0, kind: FLAME, power: 0, reach: 0 });
  for (let k = 0; k < count; k++) {
    const i = k * 16,
      shade = m[i + 3]!;
    // nobody is in, or it is behind a door
    if (shade < 0.7) continue;
    const [x, y, z] = [m[i + 12]!, m[i + 13]!, m[i + 14]!],
      [w, h, d] = [0, 4, 8].map((r) => Math.hypot(m[i + r]!, m[i + r + 1]!, m[i + r + 2]!)) as [number, number, number],
      kind = shade > (BURNS + EMBERS) / 2 ? FIRE : shade > 1.5 || d > w * 0.5 ? FLAME : WINDOW,
      size = Math.max(w, h, d);
    if (kind === WINDOW && (w * h < 0.08 || y - groundAt(x, z) > HIGH)) continue;
    const nx = kind === WINDOW ? m[i + 8]! / d : 0,
      nz = kind === WINDOW ? m[i + 10]! / d : 0,
      twin = same(x, y, z, (o, t) =>
        o.s < 0 ? t < 0.6 : o.kind === kind && t < APART[kind]! && o.nx * nx + o.nz * nz > -0.1,
      ),
      power =
        kind === WINDOW
          ? Math.min(0.9, 0.3 + w * h * 0.6) * Math.min(1, shade)
          : kind === FIRE
            ? Math.min(1.3, 0.6 + size * 0.6)
            : Math.min(1.1, 0.3 + size * 1.1);
    if (twin) {
      // two next to each other are one that is a little stronger
      if (twin.s >= 0) twin.power = Math.min(1.3, twin.power + power * 0.4);
      continue;
    }
    const o: Shine = {
      s: code(Math.round(x * 8), Math.round(y * 8), Math.round(z * 8)),
      // a window shines from a little in front of itself, or it would light its own frame the most
      x: x + nx * 0.12,
      y,
      z: z + nz * 0.12,
      nx,
      nz,
      kind,
      power,
      reach: kind === WINDOW ? 5 : kind === FIRE ? 6 : 5.5,
    };
    note(o);
    found.push(o);
  }
  return found;
}
