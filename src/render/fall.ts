import { U } from './stage';
import { type Bit, If, func, mix, ss, vec3 } from './tsl';
import { vn } from './glsl';

/** Green leaves turn yellow, rust and brown, tree by tree. What is not green stays as it is. */
export const turned: Bit = func('turned', 'vec3', { c: 'vec3', p: 'vec3' }, (c: Bit, p: Bit) => {
  const luck = vn(p.xz.mul(0.31).add(p.y.mul(0.13))).toVar(),
    t = mix(vec3(1.62, 1.02, 0.17), vec3(1.55, 0.6, 0.13), ss(0.38, 0.58, luck)).toVar();
  t.assign(mix(t, vec3(0.98, 0.56, 0.22), ss(0.6, 0.78, luck)));
  return mix(c, t.mul(c.y), ss(0, 0.035, c.y.sub(c.x)));
});
/** Changes a colour in place as autumn comes */
export const turn = (c: Bit, p: Bit) => If(U.fall.greaterThan(0), () => c.assign(mix(c, turned(c, p), U.fall)));
/** Grass and herbs only pale and wither a little */
export const wither = (c: Bit, much = 0.72): Bit =>
  mix(c, vec3(c.y.mul(1.22), c.y.mul(0.88), c.z.mul(1.1)), U.fall.mul(much));
