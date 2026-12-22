import * as T from 'three/webgpu';
import { CELLS, H, N, SIDE, TILES, mask, opened } from '../core/grid';
import { U } from './stage';
import { texture } from './tsl';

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
for (const t of [texH, texM, texO]) t.needsUpdate = true;
U.H = texture(texH);
U.M = texture(texM);
U.O = texture(texO);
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
