import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { B, edited, openTile, tilesNear, touched } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import type { House } from '../src/core/types';
import { CHAPEL, HOME, SMITHY } from '../src/core/uses';
import { clearVillage, st } from '../src/core/village';
import { buildParts, forgetChunks, lods } from '../src/generators/build';
import { dark, panes } from '../src/generators/fittings';
import { flame } from '../src/generators/lamp';
import { batches } from '../src/generators/parts';
import { FIRE, FLAME, WINDOW, shining } from '../src/generators/shining';

const house = (o: Partial<House> = {}): House => ({
  ...{ x: 0, z: 0, a: 0.4, y: 0, w: 6, d: 4.4, n: 2, s: 5, k: 0, u: HOME, c: 1 },
  ...o,
});
function build(lod = 0) {
  forgetChunks();
  for (const h of st.houses) lods.set(h.s, lod);
  rebuildGround();
  buildParts();
}
beforeAll(() => {
  startLand(false);
  tilesNear(0, 0, 40, (t) => {
    openTile(t);
    edited[t] = 1;
  });
  B.fill(1.5);
  tilesNear(0, 0, 40, touched);
});
beforeEach(() => {
  clearVillage();
  st.trees.length = 0;
  lods.clear();
  dark.clear();
});

describe('what glows in the buildings throws light', () => {
  it.each([0, 1, 2])('shines out through the windows and not into the wall, in detail %i', (lod) => {
    st.houses.push(house());
    build(lod);
    const lit = shining(batches.glass).filter((l) => l.kind === WINDOW);
    expect(lit.length).toBeGreaterThan(2);
    for (const l of lit) {
      expect(Math.hypot(l.nx, l.nz)).toBeCloseTo(1, 2);
      const near = panes.get(5)!.filter((p) => Math.hypot(p.x - l.x, p.y - l.y, p.z - l.z) < 0.6);
      if (near.length) expect(Math.max(...near.map((p) => p.nx * l.nx + p.nz * l.nz))).toBeGreaterThan(0.95);
      // away from the middle of the house
      expect(l.x * l.nx + l.z * l.nz).toBeGreaterThan(0);
    }
    expect(new Set(lit.map((l) => l.s)).size).toBe(lit.length);
  });
  it('is the same light when the house loses its detail, so that it does not go out and come up again', () => {
    st.houses.push(house());
    build(0);
    const close = shining(batches.glass);
    build(1);
    const afar = shining(batches.glass);
    for (const l of close.filter((l) => l.kind === WINDOW))
      expect(afar.some((o) => Math.hypot(o.x - l.x, o.y - l.y, o.z - l.z) < 0.3)).toBe(true);
  });
  it('is dark where nobody lives', () => {
    st.houses.push(house());
    dark.add(5);
    build();
    expect(shining(batches.glass)).toEqual([]);
  });
  it('shines from the forge of a smithy and out of a chapel', () => {
    const forges = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((s) => {
      clearVillage();
      st.houses.push(house({ u: SMITHY, s }));
      build();
      return shining(batches.glass).some((l) => l.kind === FIRE);
    });
    // not every one has its forge out where it is seen
    expect(forges.length).toBeGreaterThan(2);
    clearVillage();
    st.houses.push(house({ u: CHAPEL }));
    build();
    expect(shining(batches.glass).some((l) => l.kind === WINDOW)).toBe(true);
  });
  it('does not count a street lamp twice', () => {
    st.lamps.push({ x: 3, z: 3, s: 9, a: 0 }, { x: -3, z: 3, s: 10, a: 0, k: 2 });
    build();
    expect(shining(batches.glass).map((l) => l.kind)).toEqual([FLAME, FLAME]);
    expect(shining(batches.glass, st.lamps.map(flame))).toEqual([]);
  });
});
