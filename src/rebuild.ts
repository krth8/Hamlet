import { rebuildGround } from './core/terrain';
import { buildParts, detailParts, plans, wooden } from './generators/build';
import { st } from './core/village';
import { unsettle } from './life/life';
import { air } from './render/air';
import { tendWoods } from './render/backdrop';
import { tendRocks } from './render/rocks';
import { growFlora } from './render/flora';
import { growGrass } from './render/grass';
import { syncGround } from './render/ground';
import { placeLamps } from './render/lamps';
import { followGround } from './render/lie';
import { uploadParts } from './render/parts';
import { shapeCreek } from './render/water';
import { run } from './state';
import { hammer } from './sound';
import { building } from './input/hand';
import { look } from './world/works';

let wild = '';
/** Village data to picture. Only tiles whose ground changed are redone. */
export function rebuild() {
  const t0 = performance.now(),
    changed = syncGround(rebuildGround());
  for (const t of changed) shapeCreek(t);
  followGround(changed);
  tendWoods(changed);
  tendRocks(changed);
  if (changed.size) growGrass();
  // what grows wild minds the trees and houses too
  const now = JSON.stringify([
    st.trees.length,
    st.cut.length,
    st.houses,
    st.fun,
    st.walls.length,
    st.yards.map((y) => [y.s, y.k, y.p.length]),
  ]);
  if (changed.size || now !== wild) growFlora();
  wild = now;
  buildParts();
  // nothing is heard until it is certain that it stays
  if (!building()) for (const w of look(st, { plan: (h) => plans.get(h.s), wooden, winter: run.winter })) hammer(w);
  uploadParts();
  unsettle();
  placeLamps();
  air();
  run.shadow = Math.max(run.shadow, 0.1);
  run.cost = performance.now() - t0;
}
/** Somebody has moved in or out, which shows in the windows and over the chimney */
export function relight() {
  redetail();
  air();
}
/** Only the detail of some buildings changed. Nobody and nothing else has to know. */
export function redetail(most?: number) {
  if (detailParts(most)) run.detail = true;
  uploadParts();
  placeLamps();
  run.shadow = Math.max(run.shadow, 0.1);
}
