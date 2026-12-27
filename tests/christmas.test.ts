import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { B, N, at, groundAt, tilesNear, touched, trodden } from '../src/core/grid';
import { curve } from '../src/core/curves';
import { st } from '../src/core/village';
import { rebuildGround } from '../src/core/terrain';
import { buildParts } from '../src/generators/build';
import { bazaar, yuletree } from '../src/life/bazaar';
import { garlands } from '../src/life/garlands';
import { glow } from '../src/life/lights';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { homeOf, isChild } from '../src/life/people';
import { clearedAt, heapsOfSnow } from '../src/life/shovel';
import { hills, sledging } from '../src/life/sledge';
import { out } from '../src/life/being';
import { run } from '../src/state';
import { clock } from '../src/clock';
import { raiseTown } from './town';

const pass = (seconds: number, look?: () => void, until?: () => boolean) => {
  for (let i = 0; i < seconds * 10 && !until?.(); i++) {
    run.time += 0.1;
    stepLife(0.1);
    if (i % 5 === 0) look?.();
  }
};
const turn = (year: number, light = 0) =>
  Object.assign(run, {
    ...{ year, light, rain: false, falls: false, spring: year < 1, autumn: year >= 2 && year < 3, winter: year >= 3 },
  });
/** how much of the streets is clear of snow */
const bare = () => {
  const all = st.paths.flatMap((f) => curve(f.p, 1).filter(([x, z]) => trodden(x, z) > 90));
  return all.filter(([x, z]) => clearedAt(x, z) > 0.5).length / all.length;
};

beforeAll(() => {
  raiseTown(40);
  // a hill at the edge of town, since all of it is level
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const d = Math.hypot(at(i) - 46, at(j) - 37.5) / 15;
      if (d < 1) B[j * N + i]! += 3.4 * (0.5 + 0.5 * Math.cos(d * Math.PI));
    }
  tilesNear(46, 37, 20, touched);
  rebuildGround();
  buildParts();
});
beforeEach(() => {
  forgetBeings();
  turn(2.9);
  clock.hour = 13;
  settle();
});

describe('snow on the streets', () => {
  it('is shovelled aside by those who live there, and comes again', () => {
    turn(3.03);
    pass(1);
    expect(bare()).toBe(0);
    pass(500);
    const much = bare();
    console.log('cleared', much.toFixed(2), 'heaps', heapsOfSnow());
    expect(much).toBeGreaterThan(0.08);
    expect(heapsOfSnow()).toBeGreaterThan(3);
    for (const b of beings) if (b.look === 'drift' && !b.leaving) expect(trodden(b.x, b.z)).toBeLessThan(60);
    Object.assign(run, { falls: true, pour: 1 });
    pass(120);
    expect(bare()).toBeLessThan(much * 0.8);
    turn(0.5);
    pass(60);
    expect(heapsOfSnow()).toBe(0);
    expect(bare()).toBe(0);
  });
  it('has mostly been seen to when we come to a village', () => {
    forgetBeings();
    turn(3.5);
    settle();
    expect(bare()).toBeGreaterThan(0.4);
    expect(bare()).toBeLessThan(0.9);
  });
});

describe('sledging', () => {
  it('goes down where it is steep, and up again beside it', () => {
    turn(3.05);
    pass(1200, undefined, () => hills().length > 0);
    const [h] = hills();
    console.log('hills', hills().length, h?.drop.toFixed(1), h?.line.length);
    expect(h).toBeTruthy();
    expect(h!.drop).toBeGreaterThan(1.2);
    const seen = new Set<string>();
    let fast = 0,
      ropes = 0;
    pass(700, () => {
      for (const b of beings) {
        if (b.act === 'sled' && b.pose) {
          seen.add(b.id);
          const { line } = h!;
          fast = Math.max(fast, groundAt(...line[0]!) - groundAt(b.x, b.z));
          expect(isChild(b)).toBe(true);
        }
        if (b.look === 'sledge' && !b.leaving) ropes++;
      }
    });
    expect(seen.size).toBeGreaterThan(1);
    expect(fast).toBeGreaterThan(1);
    expect(ropes).toBeGreaterThan(0);
    turn(0.4);
    pass(5);
    expect(sledging()).toBe(0);
    expect(beings.some((b) => b.look === 'sledge' && !b.leaving)).toBe(false);
  });
});

describe('Christmas', () => {
  it('has a tree with a market around it that is open in the evening, and people who walk around the tree', () => {
    turn(3.4);
    pass(60, undefined, () => !!yuletree());
    const tree = yuletree()!;
    expect(tree).toBeTruthy();
    pass(300, undefined, () => !!bazaar()?.stalls.every((s) => s.b));
    const f = bazaar()!;
    expect(f.kind).toBe('yule');
    expect(f.at).toBe(tree.at);
    turn(3.4, 1);
    clock.hour = 18.5;
    let round = 0,
      near = 9;
    const bought = new Set<string>();
    pass(240, () => {
      for (const b of beings) {
        if (!homeOf(b) || !out(b)) continue;
        const d = Math.hypot(b.x - tree.at[0], b.z - tree.at[1]);
        near = Math.min(near, d);
        if (b.act === 'dance' && d < 2.6) round++;
        if (b.kit === 'gift') bought.add(b.id);
      }
    });
    expect(bazaar()).toBe(f);
    expect(round).toBeGreaterThan(10);
    expect(bought.size).toBeGreaterThan(1);
    // nobody walks through the tree
    expect(near).toBeGreaterThan(1.1);
    turn(3.4, 2);
    pass(20);
    expect(bazaar()).toBeNull();
    // but it stands there lit all night, until it is over
    expect(yuletree()).toBe(tree);
    expect(glow().length).toBeGreaterThan(2);
    turn(3.95);
    pass(20);
    expect(yuletree()).toBeNull();
  });
  it('has fir and lanterns over the streets that somebody hangs up', () => {
    turn(3.3);
    pass(2);
    const all = garlands();
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((g) => g.up < 0.5)).toBe(true);
    pass(700, undefined, () => garlands().some((g) => g.up >= 1));
    expect(garlands().some((g) => g.up >= 1)).toBe(true);
    turn(3.95);
    pass(12);
    expect(garlands()).toHaveLength(0);
    // and they are there already when we come later
    forgetBeings();
    turn(3.4);
    settle();
    expect(garlands().every((g) => g.up === 1)).toBe(true);
  });
});
