import { clearest, hidden } from '../src/core/outlook';
import { afterAll, describe, expect, it } from 'vitest';
import { woodsOf } from '../src/core/forest';
import { B, HOME, W, opened, samp } from '../src/core/grid';
import { newLand, startLand } from '../src/core/scenes';
import { falls, rebuildGround } from '../src/core/terrain';
import { canUndo, mark, pack, st, unpack } from '../src/core/village';
import { sculpt } from '../src/core/sculpt';
import { FIELDS, MOUNTAINS, NEWER, VALLEY, brooks, setLand, wild } from '../src/core/wild';
import { freshName, nameOf, since } from '../src/ui/names';
import {
  current,
  discard,
  facts,
  modeOf,
  newSlot,
  picture,
  readBooks,
  readSave,
  rename,
  saveNow,
  setMode,
  slots,
  turnTo,
} from '../src/save';
import { realm, stores, unpackGoods, openHomes } from '../src/life/goods';

const KINDS = [MOUNTAINS, VALLEY, FIELDS],
  SEEDS = [1, 5, 77, 1234, 99999, NEWER + 5, NEWER + 77];
const each = (list: number[], fn: (seed: number, kind: number) => void) =>
  list.forEach((kind) =>
    SEEDS.forEach((seed) => {
      setLand([kind, seed]);
      fn(seed, kind);
    }),
  );
const around = (r: number, n = 48) =>
  Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 6.283) * r, Math.sin((i / n) * 6.283) * r] as const);

afterAll(() => startLand(false));

describe('new land', () => {
  it('has dry and gentle ground in the middle, whatever its number', () => {
    each(KINDS, () => {
      for (const r of [0, 4, 8, 11])
        for (const p of around(r)) {
          expect(wild(...p)).toBeGreaterThan(0.5);
          expect(wild(...p)).toBeLessThan(3);
        }
    });
  });
  it('has water within reach', () => {
    each(KINDS, () => {
      const wet = [15, 20, 25, 30, 35, 40, 45, 50, 60].some((r) => around(r).some((p) => wild(...p) < -0.3));
      expect(wet).toBe(true);
    });
  });
  it('rises to peaks around the mountains and the valley, and stays low in the fields', () => {
    const top = () => Math.max(...[120, 170, 220].flatMap((r) => around(r, 96).map((p) => wild(...p))));
    each([MOUNTAINS, VALLEY], () => expect(top()).toBeGreaterThan(45));
    each([FIELDS], () => expect(top()).toBeLessThan(20));
  });
  it('sends brooks down to the river from both sides of the valley', () => {
    each([VALLEY], () => {
      const all = brooks()
        .slice(0, 4)
        .map((b) => b.p);
      expect(all).toHaveLength(4);
      // which way they flow, seen across the valley
      const ways = all.map((p) => Math.sign(p[p.length - 1]![0] - p[0]![0]));
      expect(ways.filter((w) => w > 0)).toHaveLength(2);
      for (const p of all) {
        expect(wild(...p[0]!)).toBeGreaterThan(5);
        expect(wild(...p[p.length - 1]!)).toBeLessThan(-0.35);
      }
    });
  });
  it('ends the valley in a great waterfall', () => {
    for (const seed of SEEDS.slice(0, 3)) {
      newLand([VALLEY, NEWER + seed]);
      rebuildGround();
      expect(st.streams).toHaveLength(5);
      const high = falls.reduce((a, b) => (b.drop > a.drop ? b : a));
      expect(high.drop).toBeGreaterThan(20);
      expect(high.z).toBeLessThan(-150);
      // it lands in water that runs on down the valley
      expect(high.y).toBeLessThan(1.5);
      const { p } = st.streams[4]!;
      expect(wild(...p[0]!)).toBeGreaterThan(30);
      expect(wild(...p[p.length - 1]!)).toBeLessThan(-0.35);
    }
  });
  it('is empty but for its brooks, which run with water', () => {
    newLand([VALLEY, 5]);
    expect(st.streams).toHaveLength(4);
    expect(st.houses.length + st.paths.length + st.trees.length).toBe(0);
    rebuildGround();
    for (const { p } of st.streams) expect(samp(W, ...p[3]!)).toBeGreaterThan(1);
    newLand([FIELDS, 5]);
    expect(st.streams).toHaveLength(0);
  });
  it('has woods of its own', () => {
    newLand([VALLEY, 5]);
    const was = woodsOf(HOME + 1).map((w) => w.x);
    newLand([FIELDS, 5]);
    expect(woodsOf(HOME + 1).map((w) => w.x)).not.toEqual(was);
    for (const w of woodsOf(HOME + 1)) expect(w.y).toBeCloseTo(wild(w.x, w.z), 5);
  });
  it('comes back as it was from a save, and cannot be undone into another', () => {
    newLand([MOUNTAINS, 77]);
    sculpt(3, 3, 4, 'up', 0, 1);
    const [near, far] = [samp(B, 3, 3), wild(150, 90)],
      text = JSON.stringify(pack(0));
    mark();
    startLand(false);
    expect(wild(150, 90)).not.toBeCloseTo(far, 1);
    unpack(JSON.parse(text));
    expect(wild(150, 90)).toBe(far);
    expect(samp(B, 3, 3)).toBeCloseTo(near, 1);
    expect(canUndo()).toBe(false);
    expect(opened[HOME]).toBe(1);
  });
  it('leaves saves from before there was a choice in the clearing', () => {
    startLand(false);
    const was = wild(60, -40),
      old = pack(0);
    expect(old.w).toBeUndefined();
    newLand([VALLEY, 1]);
    unpack(old);
    expect(wild(60, -40)).toBe(was);
  });
});

describe('the shelf', () => {
  it('keeps each hamlet by itself', () => {
    startLand(false);
    st.lamps.push({ x: 1, z: 1, s: 1 });
    saveNow();
    const first = current(),
      second = newSlot();
    newLand([FIELDS, 5]);
    saveNow();
    picture('data:,');
    expect(slots().map((s) => s.id)).toEqual([second, first]);
    expect(readSave()!.w).toEqual([FIELDS, 5]);
    expect(readSave(first)!.s.lamps).toHaveLength(1);
    // the one being played cannot be thrown away
    discard(second);
    expect(slots()).toHaveLength(2);
    turnTo(first);
    discard(second);
    expect(slots().map((s) => s.id)).toEqual([first]);
    expect(readSave(second)).toBeNull();
    expect(readSave()!.s.lamps).toHaveLength(1);
  });
  it('knows what each is called and what was there', () => {
    startLand(false);
    const id = newSlot('Oakbury');
    newLand([FIELDS, 5]);
    saveNow();
    // one from before such things were written down
    expect(facts(slots()[0]!)).toEqual({ land: FIELDS, houses: 0 });
    picture('data:,');
    rename(id, '  Fernmere ');
    rename(id, '  ');
    expect(slots()[0]).toMatchObject({ name: 'Fernmere', land: FIELDS, houses: 0 });
    const all = Array.from({ length: 510 }, (_, i) => nameOf(i));
    expect(new Set(all).size).toBe(510);

    expect(
      freshName(
        [nameOf(51)],
        (() =>
          (
            (k) => () =>
              k++ / 10
          )(1))(),
      ),
    ).not.toBe(nameOf(51));
    expect(Math.max(...all.map((n) => n.length))).toBeLessThan(16);
    const now = Date.UTC(2026, 5, 20, 12);
    expect([0, 1, 5].map((d) => since(now - d * 864e5, now))).toEqual(['Today', 'Yesterday', '5 days ago']);
  });
  it('are first seen from where nothing stands in the way', () => {
    for (const kind of [MOUNTAINS, VALLEY, FIELDS])
      for (const seed of [NEWER + 3, NEWER + 980]) {
        setLand([kind, seed]);
        expect(hidden(clearest(0.18, 74))).toBeLessThan(0.3);
      }
  });
});

it('remembers how each hamlet is played, and its purse', () => {
  const quiet = newSlot('Quiet'),
    busy = newSlot('Busy', 'life');
  expect(modeOf(quiet)).toBe('cosy');
  expect(modeOf()).toBe('life');
  unpackGoods('life');
  openHomes([], []);
  realm.purse = 77;
  saveNow();
  expect(readBooks(busy)!.purse).toBe(77);
  expect(readBooks(quiet)).toBeNull();
  turnTo(quiet);
  unpackGoods(modeOf(), readBooks());
  expect(realm).toMatchObject({ mode: 'cosy', purse: 120 });
  expect(stores).toEqual([]);
  // nothing is written down before the village is there
  saveNow();
  expect(readBooks()).toBeNull();
  setMode('life');
  expect(modeOf(quiet)).toBe('life');
  discard(busy);
  expect(readBooks(busy)).toBeNull();
  unpackGoods('cosy');
});
