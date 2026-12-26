import * as T from 'three/webgpu';
import { CELLS, H, LANE, LANES, N, SIDE, TILES, at, band, mask, opened } from '../core/grid';
import { wild } from '../core/wild';
import { cleared } from '../life/shovel';
import { U } from './stage';
import { texture } from './tsl';

/**
 * Ground heights and wear for the shaders, one layer per tile. Edges are repeated so every tile blends into the next, and
 * the heights have one more corner on every side, so the slope is known at the edges too.
 */
const L = CELLS + 1,
  R = L + 2,
  heights = new Float32Array(R * R * TILES),
  wear = new Uint8Array(L * L * TILES * 4),
  /** two things in one, since a shader can only have so many pictures: how clear of snow the streets are, and which tiles are open */
  lanes = new Uint8Array(LANES * LANES * 2);
const texH = new T.DataArrayTexture(heights, R, R, TILES),
  texM = new T.DataArrayTexture(wear, L, L, TILES),
  texO = new T.DataTexture(lanes, LANES, LANES, T.RGFormat);
texH.format = T.RedFormat;
texH.type = T.FloatType;
texM.magFilter = texM.minFilter = texO.magFilter = texO.minFilter = T.LinearFilter;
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
/** Height of any corner. Closed tiles have none stored, so it is worked out, once. */
const beyond = new Map<number, number>();
function corner(i: number, j: number) {
  if (i >= 0 && j >= 0 && i < N && j < N && opened[band[j]! * SIDE + band[i]!]) return H[j * N + i]!;
  const key = (j + 1) * (N + 2) + i + 1;
  let h = beyond.get(key);
  if (h === undefined) beyond.set(key, (h = wild(at(i), at(j))));
  return h;
}
/** Another landscape */
export const forgetFields = () => beyond.clear();
/** Somebody has cleared a street, or snow has covered it again */
export function sendLanes() {
  for (let k = 0; k < cleared.length; k++) lanes[k * 2] = cleared[k]!;
  texO.needsUpdate = true;
}
export function sendTile(t: number) {
  for (let j = 0; j < LANE; j++)
    for (let i = 0; i < LANE; i++)
      lanes[((Math.floor(t / SIDE) * LANE + j) * LANES + (t % SIDE) * LANE + i) * 2 + 1] = opened[t]! * 255;
  texO.needsUpdate = true;
  if (!opened[t]) return;
  const i0 = (t % SIDE) * CELLS,
    j0 = Math.floor(t / SIDE) * CELLS,
    from = j0 * N + i0;
  for (let j = 0; j < L; j++) {
    const a = from + j * N,
      b = (t * L + j) * L;
    heights.set(H.subarray(a, a + L), (t * R + j + 1) * R + 1);
    wear.set(mask.subarray(a * 4, (a + L) * 4), b * 4);
  }
  for (let k = -1; k <= L; k++)
    for (const [i, j] of [
      [k, -1],
      [k, L],
      [-1, k],
      [L, k],
    ] as const)
      heights[(t * R + j + 1) * R + i + 1] = corner(i0 + i, j0 + j);
  for (const x of [texH, texM]) {
    if (sent.has(x)) x.addLayerUpdate(t);
    x.needsUpdate = true;
  }
}
