import type { Color, Matrix4, Sphere } from 'three/webgpu';

/** Writes down one copy of a shape as 16 numbers: where it stands, and in the row a matrix has no use for, its colour and when it was made */
export function mark(to: Float32Array, i: number, at: Matrix4, color: Color, born = 0) {
  i *= 16;
  at.toArray(to, i);
  to[i + 3] = color.r;
  to[i + 7] = color.g;
  to[i + 11] = color.b;
  to[i + 15] = born;
}
/** A ball around the first `n` copies of a shape that reaches `r` from its own middle. Three's own would trip over the colours. */
export function around(marks: Float32Array, n: number, r: number, ball: Sphere) {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  let big = 0;
  for (let i = 0; i < n * 16; i += 16) {
    for (let k = 0; k < 3; k++) {
      low[k] = Math.min(low[k]!, marks[i + 12 + k]!);
      high[k] = Math.max(high[k]!, marks[i + 12 + k]!);
      big = Math.max(big, Math.hypot(marks[i + k * 4]!, marks[i + k * 4 + 1]!, marks[i + k * 4 + 2]!));
    }
  }
  if (!n) return ball.makeEmpty();
  ball.center.set((low[0]! + high[0]!) / 2, (low[1]! + high[1]!) / 2, (low[2]! + high[2]!) / 2);
  ball.radius = Math.hypot(high[0]! - low[0]!, high[1]! - low[1]!, high[2]! - low[2]!) / 2 + big * r;
  return ball;
}
