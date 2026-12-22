import { curve } from './curves';
import { EDGE } from './grid';
import { clamp } from './math';
import type { Pt } from './types';

/** How far along a line each of its points is */
function lengths(p: Pt[]) {
  const s = [0];
  for (let i = 1; i < p.length; i++) s.push(s[i - 1]! + Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]));
  return s;
}
/** Do the ends of a line meet? */
export const round = (p: Pt[]) => {
  const a = p[0]!,
    b = p[p.length - 1]!;
  return p.length > 4 && lengths(p).at(-1)! > 8 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 3;
};
/** Where a line can be taken hold of, as parts of its length: at the ends and evenly between them */
export function joints(p: Pt[], closed = false): number[] {
  const n = clamp(Math.round(lengths(p).at(-1)! / 4.5), closed ? 4 : 2, 6);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => i / n);
}
/** The point at a part of the length */
export function along(p: Pt[], u: number): Pt {
  const s = lengths(p),
    d = u * s.at(-1)!;
  let i = 1;
  while (i < p.length - 1 && s[i]! < d) i++;
  const [a, b] = [p[i - 1]!, p[i] ?? p[i - 1]!],
    t = clamp((d - s[i - 1]!) / ((s[i] ?? 0) - s[i - 1]! || 1), 0, 1);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
/** A line whose points are close enough together to bend softly */
export function supple(p: Pt[]): Pt[] {
  const s = lengths(p);
  return p.length > 3 && s.every((v, i) => !i || v - s[i - 1]! < 1.4) ? p : curve(p, 0.7).slice();
}
/**
 * The line with one place of it pulled along. What is near comes with it, as far as `span`, a part of the length.
 * Nothing is done to the line itself.
 */
export function bend(p: Pt[], u: number, span: number, dx: number, dz: number, closed = false): Pt[] {
  const s = lengths(p),
    all = s.at(-1)! || 1;
  return p.map(([x, z], i) => {
    let d = Math.abs(s[i]! / all - u);
    if (closed) d = Math.min(d, 1 - d);
    const w = d < span ? 0.5 + 0.5 * Math.cos((Math.PI * d) / span) : 0;
    return [clamp(x + dx * w, -EDGE, EDGE), clamp(z + dz * w, -EDGE, EDGE)];
  });
}
