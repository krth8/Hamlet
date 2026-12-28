import { STAGE } from '../src/core/fun';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearVillage, st } from '../src/core/village';
import { TRADES } from '../src/core/trades';
import { BARN, CHAPEL, INN, KEEP } from '../src/core/uses';
import { buildParts, forgetChunks } from '../src/generators/build';
import { batches } from '../src/generators/parts';
import { CATALOG, MENU, kindOf } from '../src/core/catalog';
import { GROUPS, TABS, bench, castle, groupNow, kinds, tool, trade, type Group } from '../src/input/tools';
import { openGroup, openTab, remember, shelf, takeUp } from '../src/ui/builders';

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
    for (const [g, tab] of builders.flatMap((g) => (g === 'build' ? TABS : [undefined]).map((t) => [g, t] as const))) {
      openGroup(g);
      if (tab) openTab(tab);
      const n = shelf(g).things.length;
      expect(n).toBeGreaterThan(1);
      for (let i = 0; i < n; i++) {
        shelf(g).things[i]!.pick();
        expect(groupNow()).toBe(g);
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
      const all = TABS.flatMap((t) => {
        bench.tab = t;
        return shelf('build').things.map((c) => c.item);
      });
      expect(new Set(all.map((c) => c[0])).size).toBe(all.length);
      // a home of the style that suits the place is drawn like any other
      expect(new Set(all.map((c) => c[1])).size).toBe(all.length);
      expect(all.filter((c) => /mill$/i.test(c[0])).map((c) => c[0])).toEqual(['Windmill', 'Watermill', 'Sawmill']);
    }
  });
  it('comes back to what was chosen on each shelf of buildings', () => {
    tool.name = 'house';
    openTab('craft');
    shelf('build').things[4]!.pick();
    const was = tool.name;
    openTab('raw');
    shelf('build').things[1]!.pick();
    expect(tool.name).toBe('farm');
    openTab('craft');
    expect(tool.name).toBe(was);
    expect(shelf('build').things[4]!.on).toBe(true);
  });
  it('has the church among what is social, and the fence by the roads as well as on the farm', () => {
    const names = (g: Group) => shelf(g).things.map((c) => c.item[0]);
    openTab('serve');
    expect(names('build')).not.toContain('Chapel');
    expect(names('fun')).toEqual(expect.arrayContaining(['Chapel', 'Pub', 'Theatre']));
    expect(names('build')).not.toContain('Fire station');
    expect(names('castle')).toContain('Fire station');
    expect(names('build')).toContain('Stop for the coach');
    expect(names('fun')).toContain('Inn');
    openTab('raw');
    expect(names('build')).toContain('Fence');
    expect(names('roads')).toEqual(expect.arrayContaining(['Fence', 'Stop for the coach']));
    // each group comes back to its own, though they share a tool
    openTab('home');
    shelf('build').things[0]!.pick();
    remember();
    takeUp(CHAPEL);
    expect(groupNow()).toBe('fun');
    remember();
    openGroup('build');
    expect([groupNow(), trade.use]).toEqual(['build', undefined]);
    openGroup('fun');
    expect([groupNow(), trade.use]).toEqual(['fun', CHAPEL]);
  });
});

describe('the catalog', () => {
  it('has every building once, and a maker for all that is wanted', () => {
    expect(new Set(CATALOG.map((o) => o.id)).size).toBe(CATALOG.length);
    expect(
      Object.values(MENU)
        .flat()
        .sort((a, b) => a - b),
    ).toEqual(
      // a stage of its own is a small theatre now
      [...[...Array(10).keys()].filter((k) => k !== STAGE), ...Object.keys(TRADES).map(Number)],
    );
    for (let u = BARN; u <= INN; u++) expect(kindOf(u), `use ${u}`).toBeDefined();
    const made = new Set(CATALOG.filter((o) => !o.hidden || o.id < 0).flatMap((o) => [o.good, o.also]));
    for (const o of CATALOG)
      for (const g of [...(o.of ?? []), ...(o.uses ?? []), ...(o.more ?? [])]) expect(made, g).toContain(g);
  });
  it('sorts by what goes in and what comes out', () => {
    for (const o of CATALOG) {
      if (o.branch === 'raw') expect([o.of, o.uses]).toEqual([undefined, undefined]);
      if (o.branch === 'serve' || o.branch === 'home') expect(o.good).toBeUndefined();
      if (o.of) expect(o.branch).toBe('craft');
    }
  });
});

describe('a wooden great tower', () => {
  const parts = (k: number) => {
    clearVillage();
    forgetChunks();
    st.houses.push({ x: 0, z: 0, w: 6, d: 5, a: 0, n: 3, s: 5, c: 1, k, y: 0, u: KEEP, top: 0 });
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
