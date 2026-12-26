import { U } from './stage';
import { type Bit, If, float, func, mix, ss, vec3 } from './tsl';
import { vn } from './glsl';

/** Green leaves turn yellow, rust and brown, tree by tree. What is not green stays as it is. */
export const turned: Bit = func('turned', 'vec3', { c: 'vec3', p: 'vec3' }, (c: Bit, p: Bit) => {
  const luck = vn(p.xz.mul(0.31).add(p.y.mul(0.13))).toVar(),
    t = mix(vec3(1.62, 1.02, 0.17), vec3(1.55, 0.6, 0.13), ss(0.38, 0.58, luck)).toVar();
  t.assign(mix(t, vec3(0.98, 0.56, 0.22), ss(0.6, 0.78, luck)));
  return mix(c, t.mul(c.y), ss(0, 0.035, c.y.sub(c.x)));
});
/** New leaves are light and a little yellow, and some of the trees are in bloom */
const fresh: Bit = func('fresh', 'vec3', { c: 'vec3', p: 'vec3', wild: 'float' }, (c: Bit, p: Bit, wild: Bit) => {
  const luck = vn(p.xz.mul(0.31).add(p.y.mul(0.05)).add(31)).toVar(),
    t = mix(vec3(1.02, 1.28, 0.36), vec3(1.95, 1.42, 1.56), ss(0.62, 0.7, luck).mul(wild));
  return mix(c, t.mul(c.y), ss(0, 0.035, c.y.sub(c.x)));
});
/** Changes a colour in place as autumn or spring comes. Bushes have no flowers, or they would look like stones. */
export const turn = (c: Bit, p: Bit, blooms = true) => {
  If(U.fall.greaterThan(0), () => c.assign(mix(c, turned(c, p), U.fall)));
  If(U.spring.greaterThan(0), () => c.assign(mix(c, fresh(c, p, float(+blooms)), U.spring)));
};
/** Grass and herbs only pale and wither a little, and are at their greenest in spring */
export const wither = (c: Bit, much = 0.72): Bit =>
  mix(
    mix(c, vec3(c.y.mul(1.22), c.y.mul(0.88), c.z.mul(1.1)), U.fall.mul(much)),
    vec3(c.x.mul(0.86), c.y.mul(1.12), c.z.mul(0.8)),
    U.spring.mul(0.8),
  );
