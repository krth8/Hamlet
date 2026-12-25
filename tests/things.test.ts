import { Vector3 } from 'three/webgpu';
import { beforeEach, expect, it } from 'vitest';
import { groundAt, trodden } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import type { Pt } from '../src/core/types';
import { clearVillage, pack, st, unpack } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { batches } from '../src/generators/parts';
import { along, bend, round, supple } from '../src/core/bend';
import { floorAt } from '../src/world/roads';
import type { Hit } from '../src/input/pick';
import { thingAt } from '../src/input/things';
import { settle, forgetBeings } from '../src/life/life';
import { standing } from '../src/world/nature';
import { TILES } from '../src/core/grid';

const build = () => {
  rebuildGround();
  buildParts();
  settle();
};
/** Looks at a point from above and a little to the side */
const tap = (x: number, z: number, up = 0) => {
  const at = new Vector3(x, groundAt(x, z) + up, z),
    o = at.clone().add(new Vector3(4, 14, 6)),
    d = at.clone().sub(o).normalize();
  // on to the ground behind it
  const far = (o.y - groundAt(x, z)) / -d.y,
    g = o.clone().addScaledVector(d, far);
  return thingAt({ x: g.x, z: g.z, h: null, wall: null, ok: true, sight: { o, d }, far } as Hit);
};
const line = (x: number): Pt[] => [
  [x, -8],
  [x, -3],
  [x, 3],
  [x, 8],
];

beforeEach(() => {
  forgetChunks();
  clearVillage();
  startLand(false);
  build();
  // what is built next was always there, with everybody at home
  forgetBeings();
});

it('finds everything that was drawn, and makes it into another kind', () => {
  st.paths.push({ p: line(0), s: 1 });
  st.streams.push({ p: line(8), s: 2 });
  st.yards.push({ p: line(-7), s: 3 });
  st.walls.push({ p: line(-13), s: 4 });
  st.lamps.push({ x: 3, z: 2, s: 5 });
  st.trees.push([-3, 4, 1, 0.2]);
  build();
  expect(tap(20, 20)).toBeNull();
  const spots: [string, number, number, number, { k?: number }[]][] = [
    ['path', 0, 0, 0, st.paths],
    ['stream', 8, 0, 0, st.streams],
    ['farm', -7, 0, 0.4, st.yards],
    ['tower', -13, 0, 1.5, st.walls],
    ['lamp', 3, 2, 1, st.lamps],
  ];
  for (const [name, x, z, up, list] of spots) {
    const t = tap(x, z, up)!;
    expect(t?.tool, name).toBe(name);
    expect(t.now()).toBe(0);
    t.set(1);
    expect(list[0]!.k).toBe(1);
    expect(t.now()).toBe(1);
    t.set(0);
    expect(list[0]).not.toHaveProperty('k');
    build();
  }
  const tree = tap(-3, 4, 2)!;
  expect(tree.tool).toBe('tree');
  for (const k of tree.kinds) {
    tree.set(k);
    expect(tree.now()).toBe(k);
  }
  tree.remove!();
  expect(st.trees).toHaveLength(0);
});

it('changes the bridge a path makes by itself, and remembers it', () => {
  st.streams.push({ p: line(0), s: 2 });
  st.paths.push({
    p: [
      [-8, 0],
      [0, 0],
      [8, 0],
    ],
    s: 1,
  });
  build();
  const t = tap(0, 0, 0.6)!;
  expect(t.tool).toBe('bridge');
  expect(t.remove).toBeUndefined();
  t.set(2);
  build();
  expect(st.paths[0]!.k).toBeUndefined();
  const saved = JSON.parse(JSON.stringify(pack(0)));
  clearVillage();
  unpack(saved);
  expect(st.paths[0]!.b).toBe(2);
});

it('knows the wild trees that can be seen, and only those', () => {
  const all = () => Array.from({ length: TILES }, (_, t) => standing(t)).flat(),
    [id, w] = all().find(([, w]) => Math.hypot(w.x, w.z) < 60)!;
  const t = tap(w.x, w.z, 2)!;
  expect(t.tool).toBe('tree');
  t.set(4);
  expect(st.cut).toContain(id);
  expect(st.trees).toHaveLength(1);
  expect(t.now()).toBe(4);
  st.trees = [];
  st.cut = [];
  st.houses.push({ x: w.x, z: w.z, w: 4, d: 4, a: 0, n: 1, s: 1, c: 0, y: 0 });
  build();
  expect(all().some(([i]) => i === id)).toBe(false);
});

it('takes hold of a bridge by its ends, its middle, its side and its top', () => {
  const p: Pt[] = [
    [-4, 0],
    [0, 0],
    [4, 0],
  ];
  st.bridges.push({ p, s: 1 });
  build();
  const b = st.bridges[0]!,
    t = tap(0, 0, 0.6)!,
    g = t.grips(),
    blocks = batches.block.count;
  expect(g.map((q) => q.kind)).toEqual(['bend', 'bend', 'bend', 'side', 'top']);
  const end = g[2]!.pull();
  end(1, 0, 0);
  // told how far in all, not how much more
  end(3, 1, 0);
  expect(b.p[0]![0]).toBeCloseTo(-4);
  expect(b.p.at(-1)![0]).toBeCloseTo(7);
  expect(b.p.at(-1)![1]).toBeCloseTo(1);
  // what was there before is left alone, for undo
  expect(p.at(-1)).toEqual([4, 0]);
  build();
  expect(batches.block.count).toBeGreaterThan(blocks);
  const top = () => floorAt(...along(b.p, 0.5)),
    low = top();
  g[4]!.pull()(0, 0, 2);
  build();
  expect(top()).toBeGreaterThan(low + 0.5);
  const out = g[3]!.out!;
  g[3]!.pull()(out[0] * 0.5, out[1] * 0.5, 0);
  expect(b.w).toBeGreaterThan(1.3);
});

it('bends a line where it is pulled and nowhere else, and keeps a ring closed', () => {
  const p = line(0),
    q = bend(supple(p), 0.5, 0.25, 3, 0);
  expect(along(q, 0)).toEqual([0, -8]);
  expect(Math.max(...q.map((c) => c[0]))).toBeGreaterThan(2.7);
  expect(along(q, 0.9)[0]).toBeCloseTo(0);
  const ring = Array.from({ length: 40 }, (_, i): Pt => [Math.cos(i * 0.157) * 6, Math.sin(i * 0.157) * 6]);
  expect(round(ring)).toBe(true);
  const r = bend(ring, 0, 0.2, 4, 0, true);
  expect(r[0]![0]).toBeCloseTo(10);
  expect(r.at(-1)![0]).toBeGreaterThan(9.5);
});

it('makes wild trees the player’s own when they are moved or made larger', () => {
  const [id, w] = Array.from({ length: TILES }, (_, t) => standing(t))
    .flat()
    .find(([, w]) => Math.hypot(w.x, w.z) < 60)!;
  const [move, top] = tap(w.x, w.z, 2)!.grips();
  expect(st.trees).toHaveLength(0);
  move!.pull()(2, 0, 0);
  top!.pull()(0, 0, 3);
  expect(st.cut).toEqual([id]);
  expect(st.trees).toHaveLength(1);
  expect(st.trees[0]![0]).toBeCloseTo(w.x + 2);
  expect(st.trees[0]![2]).toBeGreaterThan(w.size / 1.35 + 0.3);
});

it('makes a path wider or narrower by its side, and its bridges with it', () => {
  st.paths.push({ p: line(0), s: 1, k: 2 });
  build();
  const worn = () => [-3, -2.5, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3].filter((x) => trodden(x, 1) > 70).length,
    was = worn(),
    side = () => tap(0, 0)!.grips!().find((g) => g.kind === 'side')!,
    out = side().out!;
  side().pull()(out[0] * 9, out[1] * 9, 0);
  build();
  expect(st.paths[0]!.wide).toBe(2.4);
  expect(st.paths[0]!.w).toBeUndefined();
  expect(worn()).toBeGreaterThan(was + 1);
  const wide = worn();
  side().pull()(-out[0] * 9, -out[1] * 9, 0);
  build();
  expect(st.paths[0]!.wide).toBe(0.6);
  expect(worn()).toBeLessThan(wide);
  expect(worn()).toBeGreaterThan(0);
  const saved = JSON.parse(JSON.stringify(pack(0)));
  clearVillage();
  unpack(saved);
  expect(st.paths[0]!.wide).toBe(0.6);
});
