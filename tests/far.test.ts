import { expect, it } from 'vitest';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import type { Pt } from '../src/core/types';
import { clearVillage, st } from '../src/core/village';
import { buildParts, forgetChunks, lods } from '../src/generators/build';
import { batches, partNames } from '../src/generators/parts';

const total = () => partNames.reduce((n, p) => n + batches[p].count, 0);
/** How many parts something takes, near and far */
function parts(add: () => void) {
  return [0, 1].map((lod) => {
    lods.clear();
    forgetChunks();
    clearVillage();
    startLand(false);
    rebuildGround();
    buildParts();
    const land = total();
    add();
    lods.set(5, lod);
    rebuildGround();
    buildParts();
    lods.clear();
    return total() - land;
  });
}
const line: Pt[] = [
  [-6, -4],
  [0, -3],
  [6, -4],
];

it('draws whatever is long with far fewer parts from afar', () => {
  const things: Record<string, () => void> = {
    boardwalk: () => st.paths.push({ p: [[-10, 0], [0, 1], [10, 0]], s: 5, k: 3 }), // prettier-ignore
    'stone bridge': () => st.bridges.push({ p: [[-4, 0], [0, 0], [4, 0]], s: 5, k: 1 }), // prettier-ignore
    'wooden bridge': () => st.bridges.push({ p: [[-4, 0], [0, 0], [4, 0]], s: 5, k: 2 }), // prettier-ignore
    'hanging bridge': () => st.bridges.push({ p: [[-4, 0], [0, 0], [4, 0]], s: 5, k: 3 }), // prettier-ignore
    pickets: () => st.yards.push({ p: line, s: 5, k: 1 }),
    stones: () => st.yards.push({ p: line, s: 5, k: 3 }),
  };
  for (const [name, add] of Object.entries(things)) {
    const [near, far] = parts(add) as [number, number];
    expect(near, name).toBeGreaterThan(60);
    expect(far, name).toBeGreaterThan(8);
    expect(far, name + ' ' + near).toBeLessThan(near * 0.4);
  }
});
