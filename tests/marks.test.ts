import { Color, Matrix4, Quaternion, Sphere, Vector3 } from 'three/webgpu';
import { expect, it } from 'vitest';
import { around, mark } from '../src/core/marks';

it('keeps place, colour and time of a copy apart', () => {
  const all = new Float32Array(48),
    put = (i: number, x: number, size: number) =>
      mark(
        all,
        i,
        new Matrix4().compose(new Vector3(x, 2, 0), new Quaternion(), new Vector3().setScalar(size)),
        new Color(0.25, 0.5, 0.75),
        9,
      );
  put(1, 10, 1);
  put(2, 20, 3);
  expect([...all.subarray(16, 32)]).toEqual([1, 0, 0, 0.25, 0, 1, 0, 0.5, 0, 0, 1, 0.75, 10, 2, 0, 9]);
  // the ball holds both, however bright they are
  const ball = around(all.subarray(16), 2, 0.5, new Sphere());
  expect(ball.center.toArray()).toEqual([15, 2, 0]);
  expect(ball.radius).toBe(6.5);
  expect(around(all, 0, 1, new Sphere()).isEmpty()).toBe(true);
});
