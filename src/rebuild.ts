import { rebuildGround } from './core/terrain';
import { buildParts, world } from './generators/build';
import { settle } from './life/life';
import { air } from './render/air';
import { tendWoods } from './render/backdrop';
import { tendRocks } from './render/rocks';
import { growGrass } from './render/grass';
import { syncGround } from './render/ground';
import { placeLamps } from './render/lamps';
import { uploadParts } from './render/parts';
import { shapeCreek } from './render/water';
import { run } from './state';

/** Village data to picture. Only tiles whose ground changed are redone. */
export function rebuild() {
  const t0 = performance.now(),
    changed = syncGround(rebuildGround());
  for (const t of changed) shapeCreek(t);
  tendWoods(changed);
  tendRocks(changed);
  if (changed.size) growGrass();
  buildParts();
  uploadParts();
  settle(world);
  placeLamps();
  air();
  run.shadow = Math.max(run.shadow, 0.1);
  run.cost = performance.now() - t0;
}
