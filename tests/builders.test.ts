import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearVillage, st } from '../src/core/village';
import { KEEP } from '../src/core/uses';
import { buildParts, forgetChunks } from '../src/generators/build';
import { batches } from '../src/generators/parts';
import { GROUPS, castle, groupOf, kinds, tool, trade, type Group } from '../src/input/tools';
import { shelf } from '../src/ui/builders';

// there is no screen to draw on here
vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));
vi.mock('../src/input/pick', () => ({}));
vi.mock('../src/input/ring', () => ({}));

describe('the shelves of the builders', () => {
  beforeEach(() => {
    for (const k of Object.keys(kinds)) delete kinds[k as keyof typeof kinds];
    delete trade.use;
    castle.wood = false;
  });
  const builders = (Object.keys(GROUPS) as Group[]).filter((g) => g !== 'look' && g !== 'erase');
  it('chooses exactly what is pressed, and stays with the builder', () => {
    for (const g of builders) {
      tool.name = GROUPS[g][0]!;
      const n = shelf(g).things.length;
      expect(n).toBeGreaterThan(1);
      for (let i = 0; i < n; i++) {
        shelf(g).things[i]!.pick();
        expect(groupOf(tool.name)).toBe(g);
        expect(shelf(g).things.map((c) => c.on)).toEqual(shelf(g).things.map((_, k) => k === i));
        for (let m = 0; m < shelf(g).made.length; m++) {
          shelf(g).made[m]!.pick();
          expect(shelf(g).made.filter((c) => c.on)).toHaveLength(1);
          expect(shelf(g).made[m]!.on).toBe(true);
          expect(shelf(g).things[i]!.on).toBe(true);
        }
      }
    }
  });
  it('has a picture of its own for every house', () => {
    for (const k of [0, 1, 2, 3]) {
      kinds.house = k;
      const icons = shelf('houses').things.map((c) => c.item[1]);
      expect(new Set(icons).size).toBe(icons.length);
    }
  });
});

describe('a wooden great tower', () => {
  const parts = (k: number) => {
    clearVillage();
    forgetChunks();
    st.houses.push({ x: 0, z: 0, w: 6, d: 5, a: 0, n: 3, s: 5, c: 1, k, y: 0, u: KEEP });
    buildParts();
    return { blocks: batches.block.count, beams: batches.stone.count };
  };
  it('is built of logs above its foot', () => {
    const stone = parts(1),
      wood = parts(2);
    expect(wood.blocks).toBeLessThan(stone.blocks / 2);
    expect(wood.beams).toBeGreaterThan(stone.beams);
  });
});
