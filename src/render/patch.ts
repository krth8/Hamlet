import * as T from 'three';
import { CELLS, H, N, SIDE, TILES, mask, opened } from '../core/grid';
import { touch } from '../state';
import { LAMPS, LIT } from './lamps';
import { U } from './stage';

/** Ground heights and wear for the shaders, one layer per tile. Edges are repeated so every tile blends into the next. */
const L = CELLS + 1,
  heights = new Float32Array(L * L * TILES),
  wear = new Uint8Array(L * L * TILES * 4),
  known = new Uint8Array(TILES);
const texH = new T.DataArrayTexture(heights, L, L, TILES),
  texM = new T.DataArrayTexture(wear, L, L, TILES),
  texO = new T.DataTexture(known, SIDE, SIDE, T.RedFormat);
texH.format = T.RedFormat;
texH.type = T.FloatType;
texM.magFilter = texM.minFilter = T.LinearFilter;
U.H.value = texH;
U.M.value = texM;
U.O.value = texO;
// the first upload must be the whole texture, later ones only the layers that changed
const sent = new Set<T.Texture>();
for (const t of [texH, texM]) {
  t.onUpdate = () => void sent.add(t);
  t.needsUpdate = true;
}
export function sendTile(t: number) {
  known[t] = opened[t]! * 255;
  texO.needsUpdate = true;
  if (!opened[t]) return;
  const from = Math.floor(t / SIDE) * CELLS * N + (t % SIDE) * CELLS;
  for (let j = 0; j < L; j++) {
    const a = from + j * N,
      b = (t * L + j) * L;
    heights.set(H.subarray(a, a + L), b);
    wear.set(mask.subarray(a * 4, (a + L) * 4), b * 4);
  }
  for (const x of [texH, texM]) {
    if (sent.has(x)) x.addLayerUpdate(t);
    x.needsUpdate = true;
  }
}

/** Alpha of the drawn scene tells how much corner shadow a surface takes. Grass hardly any, or it looks dirty. */
export const GRASS_AO = '.15';

/** Phones use a single shadow tap on small parts */
export const ONE = touch ? '#undef SHADOWMAP_TYPE_PCF_SOFT\n' : '';

/** Uniforms of the terrain lookups in NOISE */
export const LAND = { uH: U.H, uM: U.M, uO: U.O, uW: U.W, uG: U.G, uGc: U.gc };
/** How much a material glints in sun and moonlight, how narrow the glint is, and how much of its own colour it has */
export type Gloss = [strength: number, shine: number, own?: number];
export function patch<Mat extends T.Material>(
  m: Mat,
  f: (s: T.WebGLProgramParametersWithUniforms) => void,
  [strength, shine, own = 0]: Gloss = [0, 20],
): Mat {
  m.defines = { ...m.defines, GLOSS: strength.toFixed(3), SHINE: shine.toFixed(1), OWN: own.toFixed(2) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, LAND, { uT: U.t, uInk: U.ink });
    Object.assign(s.uniforms, { uLamp: U.lamp, uCell: U.cell, uCam: U.cam, uNight: U.night });
    s.fragmentShader = s.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + LAMPS)
      .replace('#include <lights_fragment_end>', LIT);
    f(s);
  };
  m.customProgramCacheKey = () => f.toString();
  return m;
}
