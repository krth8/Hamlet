import { Matrix4, Vector3 } from 'three/webgpu';
import { expect, it } from 'vitest';
import { pole, type P3 } from '../src/generators/craft';
import { batches, frame } from '../src/generators/parts';

it('goes from one point to the other, whichever way that is', () => {
  frame(0, 0, 0, 0);
  for (const to of [
    [0, 0, 2],
    [1, 0, 3],
    [-2, 0, 1],
    [1, 2, -3],
    [-1, -2, -1],
    [3, 0, 0],
    [0, 3, 0],
  ] as P3[]) {
    const b = batches.trunk;
    pole([1, 1, 1], [1 + to[0], 1 + to[1], 1 + to[2]], 0.1, '#fff');
    const m = new Matrix4().fromArray(b.matrix, (b.count - 1) * 16);
    // its colour is kept in the last row
    [m.elements[3], m.elements[7], m.elements[11], m.elements[15]] = [0, 0, 0, 1];
    for (const [end, e] of [
      [to, 0.5],
      [[0, 0, 0], -0.5],
    ] as [P3, number][]) {
      const p = new Vector3(0, e, 0).applyMatrix4(m);
      expect(p.distanceTo(new Vector3(1 + end[0], 1 + end[1], 1 + end[2]))).toBeLessThan(1e-4);
    }
  }
});
