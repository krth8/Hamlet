import * as T from 'three';
import { H, N, mask } from '../core/grid';
import { touch } from '../state';
import { LAMPS, LIT } from './lamps';
import { U } from './stage';
export const texH = new T.DataTexture(H, N, N, T.RedFormat, T.FloatType),
  texM = new T.DataTexture(mask, N, N);
texM.magFilter = texM.minFilter = T.LinearFilter;
U.H.value = texH;
U.M.value = texM;
/** Phones use a single shadow tap on small parts */
export const ONE = touch ? '#undef SHADOWMAP_TYPE_PCF_SOFT\n' : '';

export function patch<Mat extends T.Material>(m: Mat, f: (s: T.WebGLProgramParametersWithUniforms) => void): Mat {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uH: U.H, uM: U.M, uT: U.t, uG: U.G, uW: U.W, uInk: U.ink });
    Object.assign(s.uniforms, { uLamp: U.lamp, uCell: U.cell, uCam: U.cam, uNight: U.night });
    s.fragmentShader = s.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + LAMPS)
      .replace('#include <lights_fragment_end>', LIT);
    f(s);
  };
  m.customProgramCacheKey = () => f.toString();
  return m;
}
