import { flow } from './core/grid';
import { rebuildGround } from './core/terrain';
import { st } from './core/village';
import { buildParts } from './generators/build';
import { air } from './render/air';
import { growGrass } from './render/grass';
import { shapeGround } from './render/ground';
import { placeLamps } from './render/lamps';
import { uploadParts } from './render/parts';
import { texH, texM } from './render/patch';
import { cG } from './render/water';
import { run } from './state';

let last = '';
/** Village data to picture. The ground is only redone when something that shapes it changed. */
export function rebuild() {
  const t0 = performance.now();
  const shape = JSON.stringify([
    st.streams.map((f) => [f.p, f.s]),
    st.paths.map((f) => f.p),
    st.houses.map((h) => [h.x, h.z, h.w, h.d, h.r, h.a]),
  ]);
  if (run.shaped || shape !== last) {
    run.shaped = false;
    last = shape;
    rebuildGround();
    const { position, aF } = cG.attributes;
    shapeGround(position!.array as Float32Array);
    (aF!.array as Float32Array).set(flow);
    position!.needsUpdate = aF!.needsUpdate = texH.needsUpdate = texM.needsUpdate = true;
    growGrass();
  }
  buildParts();
  uploadParts();
  placeLamps();
  air();
  run.shadow = Math.max(run.shadow, 0.1);
  run.cost = performance.now() - t0;
}
