import { beforeEach, expect, it } from 'vitest';
import { B, H, HOME, pathAt, samp } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { TOP, clay, heap, hill, sculpt, slope, steady } from '../src/core/sculpt';
import { rocksOf } from '../src/core/rocks';
import { rebuildGround } from '../src/core/terrain';
import { clearVillage, mark, st, undo } from '../src/core/village';

beforeEach(() => {
  clearVillage();
  startLand(false);
  rebuildGround();
});
const press = (r: number, mode: Parameters<typeof sculpt>[3], seconds: number, fps = 60, level = 0) => {
  for (let i = 0; i < seconds * fps; i++) sculpt(0, 0, r, mode, level, 1 / fps);
};
/** how steep it is at its steepest */
const steep = () => {
  let most = 0;
  for (let x = -5; x < 5; x += 0.25) most = Math.max(most, Math.abs(samp(B, x + 0.25, 0) - samp(B, x, 0)) * 4);
  return most;
};

it('softens a knoll within a second, whatever the frame rate', () => {
  const after = [30, 72].map((fps) => {
    clearVillage();
    startLand(false);
    rebuildGround();
    press(2.5, 'up', 0.8);
    const [top, was] = [samp(B, 0, 0), steep()];
    press(5, 'soft', 0.7, fps);
    expect(steep()).toBeLessThan(was * 0.55);
    expect(samp(B, 0, 0)).toBeLessThan(top);
    return samp(B, 0, 0);
  });
  expect(after[0]).toBeCloseTo(after[1]!, 1);
});
it('leaves even ground and all outside the brush alone', () => {
  press(6, 'flat', 3, 60, 1);
  const [mid, out] = [samp(B, 0.5, 0), samp(H, 9, 0)];
  press(3, 'soft', 1);
  expect(samp(B, 0.5, 0)).toBeCloseTo(mid, 1);
  expect(samp(B, 9, 0)).toBeCloseTo(out, 5);
});

it('raises a mountain that widens as it grows, whatever the brush', () => {
  const raise = (size: number, seconds: number) => {
    clearVillage();
    startLand(false);
    rebuildGround();
    let wide = size;
    for (let i = 0; i < seconds * 60; i++) {
      wide = heap(0, 0, size, wide, 1 / 60);
      sculpt(0, 0, wide, 'up', 0, 1 / 60);
    }
    return { wide, top: samp(B, 0, 0), side: samp(B, size * 1.5, 0) };
  };
  const knoll = raise(1.2, 0.5);
  expect(knoll.wide).toBeLessThan(2);
  const high = raise(8, 5);
  expect(high.top).toBeGreaterThan(30);
  expect(high.top).toBeLessThanOrEqual(TOP);
  expect(high.side).toBeGreaterThan(8);
  expect(steep()).toBeLessThan(6);
});
it('pulls out a hill that grass grows on, and lets it shrink again before it is let go of', () => {
  const was = samp(B, 0, 0),
    side = samp(B, 18, 0),
    c = clay();
  mark();
  hill(c, 0, 0, 24);
  expect(samp(B, 18, 0)).toBeGreaterThan(side + 0.5);
  hill(c, 0, 0, 12);
  expect(samp(B, 18, 0)).toBeCloseTo(side, 5);
  expect(samp(B, 0, 0)).toBeCloseTo(was + 12 * 0.45, 0);
  // a second one on top of it
  hill(clay(), 0, 0, 12);
  expect(samp(B, 0, 0)).toBeCloseTo(was + 24 * 0.45, 0);
  undo();
  expect(samp(B, 0, 0)).toBeCloseTo(was, 5);
});
it('makes an even way up, whatever was in between, and leaves both ends as high as they were', () => {
  press(9, 'flat', 3, 60, 1);
  sculpt(0, 0, 1, 'flat', 1, 0.01);
  for (let i = 0; i < 180; i++) sculpt(18, 0, 8, 'flat', 9, 1 / 60);
  const [low, high] = [samp(B, 0, 0), samp(B, 18, 0)];
  expect(high - low).toBeGreaterThan(6);
  slope(
    clay(),
    [
      [0, 0],
      [18, 0],
    ],
    4,
  );
  expect(samp(B, 0, 0)).toBeCloseTo(low, 1);
  expect(samp(B, 18, 0)).toBeCloseTo(high, 1);
  for (let x = 0; x < 18; x++) {
    const up = samp(B, x + 1, 0) - samp(B, x, 0);
    expect(up).toBeGreaterThanOrEqual(-0.02);
    expect(up).toBeLessThan(((high - low) / 18) * 1.4);
    // and level from side to side
    expect(samp(B, x, 1.5)).toBeCloseTo(samp(B, x, -1.5), 1);
  }
});
it('puts pillars that stand on the ground in a mountainside that was raised, and none on a hill', () => {
  hill(clay(), 0, 0, 20);
  rebuildGround();
  const cliff = () => rocksOf(HOME).filter((k) => k.tall);
  expect(cliff()).toHaveLength(0);
  let wide = 8;
  for (let i = 0; i < 200; i++) {
    wide = heap(0, 0, 8, wide, 1 / 60);
    sculpt(0, 0, wide, 'up', 0, 1 / 60);
  }
  rebuildGround();
  const all = cliff();
  expect(all.length).toBeGreaterThan(40);
  for (const k of all) {
    const [u, v] = [Math.sin(k.fall), Math.cos(k.fall)],
      half = k.size * 0.5;
    // down into the ground in front, and not far above what is behind
    expect(k.y - k.tall!).toBeLessThan(samp(H, k.x + u * half, k.z + v * half));
    expect(k.y - samp(H, k.x, k.z)).toBeLessThan(k.size + 5);
  }
  // it is all gone once the land is even
  for (let i = 0; i < 200; i++) sculpt(0, 0, 40, 'flat', 1, 1 / 20);
  rebuildGround();
  expect(cliff().filter((k) => Math.hypot(k.x, k.z) < 25)).toHaveLength(0);
});
it('has small rocks along an edge and great ones further down, and none that stand up through a path', () => {
  let wide = 8;
  for (let i = 0; i < 200; i++) {
    wide = heap(0, 0, 8, wide, 1 / 60);
    sculpt(0, 0, wide, 'up', 0, 1 / 60);
  }
  for (let i = 0; i < 90; i++) sculpt(0, 0, 11, 'flat', 20, 1 / 20);
  // along the edge, and close to it at one end
  st.paths.push({
    p: [
      [-7, -2],
      [0, 5],
      [7, 7],
    ],
    s: 5,
  });
  rebuildGround();
  const top = samp(H, 0, 0),
    all = rocksOf(HOME).filter((k) => k.tall && Math.hypot(k.x, k.z) < 24),
    mean = (l: typeof all) => l.reduce((n, k) => n + k.size, 0) / l.length,
    [edge, below] = [all.filter((k) => k.y > top - 1.5), all.filter((k) => k.y < top - 8)];
  expect(edge.length).toBeGreaterThan(20);
  expect(below.length).toBeGreaterThan(20);
  expect(Math.max(...edge.map((k) => k.size))).toBeLessThan(2.6);
  expect(mean(below)).toBeGreaterThan(mean(edge) * 2);
  for (const k of rocksOf(HOME))
    for (let a = 0; a < 6.2; a += 0.5) {
      const [x, z] = [k.x + Math.cos(a) * k.size * 0.5, k.z + Math.sin(a) * k.size * 0.5];
      if (pathAt(x, z) > 60) expect(samp(H, x, z)).toBeGreaterThan(k.y - 0.1);
    }
});
it('covers a wall right above a stream too, with nothing hanging in the air', () => {
  for (let i = 0; i < 260; i++) sculpt(0, 0, 9, 'up', 0, 1 / 60);
  for (let i = 0; i < 90; i++) sculpt(0, 0, 8, 'flat', 22, 1 / 20);
  rebuildGround();
  const wall = () => rocksOf(HOME).filter((k) => k.tall && Math.abs(k.z) < 7 && k.x > 0 && k.x < 16 && k.y > 10),
    dry = wall().length;
  expect(dry).toBeGreaterThan(8);
  st.streams.push({
    p: [
      [15, -20],
      [14, 0],
      [15, 20],
    ],
    s: 6,
  });
  rebuildGround();
  expect(wall().length).toBeGreaterThan(dry * 0.7);
  for (const k of wall()) {
    // where it ends its front is in the wall, or it leans in until it is
    const out = k.size * 0.5 - Math.sin(k.tuck ?? 0) * k.tall!,
      [u, v] = [Math.sin(k.fall), Math.cos(k.fall)];
    expect(samp(H, k.x + u * out, k.z + v * out)).toBeGreaterThan(k.y - k.tall! - 1);
  }
});
it('takes a slope along the line that was drawn, as a ledge up around a mountain', () => {
  let wide = 8;
  for (let i = 0; i < 170; i++) {
    wide = heap(0, 0, 8, wide, 1 / 60);
    sculpt(0, 0, wide, 'up', 0, 1 / 60);
  }
  for (let i = 0; i < 90; i++) sculpt(0, 0, 8, 'flat', 18, 1 / 20);
  // half way around it, closer and closer to the top
  const line = Array.from({ length: 30 }, (_, i): [number, number] => {
      const [a, far] = [(i / 29) * 3.6, 20 - (i / 29) * 14];
      return [Math.cos(a) * far, Math.sin(a) * far];
    }),
    drawn = steady(line),
    [low, high] = [samp(B, ...line[0]!), samp(B, ...line[29]!)],
    middle = samp(B, 0, -3);
  expect(high - low).toBeGreaterThan(8);
  slope(clay(), drawn, 2);
  const way = drawn.map((p) => samp(B, ...p));
  expect(way[0]).toBeCloseTo(low, 0);
  expect(way[29]).toBeCloseTo(high, 0);
  // it only goes up, and nowhere much steeper than elsewhere
  way.slice(1).forEach((y, i) => {
    expect(y - way[i]!).toBeGreaterThan(-0.15);
    expect(y - way[i]!).toBeLessThan(((high - low) / 29) * 2.6);
  });
  // what is not beside it is as it was
  expect(samp(B, 0, -3)).toBeCloseTo(middle, 3);
  // and no ditch is left between it and the mountain: going in from it, the land never falls far before it rises
  for (const i of [6, 10, 14, 18]) {
    const [x, z] = drawn[i]!,
      far = Math.hypot(x, z);
    for (let d = 1; d < 6; d++) {
      const k = Math.max(0, far - d) / far;
      expect(samp(B, x * k, z * k), `${i} ${d}`).toBeGreaterThan(way[i]! - 0.4 - d * 0.35);
    }
  }
});
