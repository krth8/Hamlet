import { beforeEach, expect, it, vi } from 'vitest';
import { unpackDay } from '../src/clock';
import { boards, crewOf, deckOf, from, placesIn } from '../src/core/fun';
import { openAir } from '../src/core/makers';
import { startLand } from '../src/core/scenes';
import { THEATRE } from '../src/core/trades';
import type { Fun } from '../src/core/types';
import { clearVillage, pack, st, unpack } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { hasRooms } from '../src/generators/rooms';
import { busyWith, out } from '../src/life/being';
import { unpackGoods, wants, stores } from '../src/life/goods';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { PLAYS, playAt } from '../src/life/plays';
import { run } from '../src/state';
import { floorAt, route, spot } from '../src/world/roads';
import { samp, H } from '../src/core/grid';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

const theatre = (w: number, d: number): Fun => ({ x: 0, z: 0, a: 0, s: 21, k: THEATRE, w, d });
const build = () => {
  buildParts();
  settle();
};
beforeEach(() => {
  forgetChunks();
  clearVillage();
  startLand(false);
  unpackGoods('cosy');
  forgetBeings();
  run.rain = false;
  unpackDay([0, 18]);
});

it('is a stage when it is small, gets a house, and then rows around it', () => {
  const [small, mid, large] = [theatre(4.4, 5), theatre(10, 10), theatre(18, 15)];
  expect([small, mid, large].map(openAir)).toEqual([true, false, false]);
  expect([small, mid, large].map(hasRooms)).toEqual([false, true, true]);
  expect([small, mid, large].map(crewOf)).toEqual([0, 2, 6]);
  const seats = [small, mid, large].map((f) => placesIn(f).filter((p) => p.what === 'sit').length);
  expect(seats[0]).toBeGreaterThan(3);
  expect(seats[2]).toBeGreaterThan(seats[1]!);
  for (let w = 4.4; w <= 18; w += 0.4)
    for (let d = 5; d <= 15; d += 0.4) {
      const f = theatre(w, d),
        deck = deckOf(f);
      expect(deck.w).toBeGreaterThan(3.5);
      expect(placesIn(f).filter((p) => p.what === 'sit').length, `${w} ${d}`).toBeGreaterThan(3);
      for (const p of placesIn(f)) expect(Math.abs(p.at[0]) < w / 2 && Math.abs(p.at[1]) < d / 2).toBe(true);
    }
});
it('has people sit higher up the further out they are, and all of them can get there', () => {
  const f = theatre(18, 15);
  st.fun = [f];
  build();
  const seats = placesIn(f).filter((p) => p.what === 'sit'),
    high = [...new Set(seats.map((p) => p.high!))];
  expect(high.length).toBeGreaterThan(4);
  expect(high).toEqual([...high].sort((a, b) => a - b));
  const door = spot(0, 12);
  for (const p of seats) {
    expect(Math.abs(floorAt(...p.at) - samp(H, 0, 0) - p.high!), `${p.at}`).toBeLessThan(0.16);
    expect(route(door, spot(...p.by, 30)), `${p.by}`).toBeTruthy();
  }
  // up the middle and before the stage it is level
  expect(floorAt(0, 6)).toBeCloseTo(samp(H, 0, 6), 2);
});
it('asks for candles only when there is a house', () => {
  st.fun = [theatre(4.4, 5), { ...theatre(12, 11), x: 20, s: 22 }];
  build();
  expect(stores.map((s) => s.h.s)).toEqual([22]);
  expect(wants(stores[0]!)).toEqual([]);
});
it('is what a stage from before has become, where it stood', () => {
  st.fun = [{ x: 3, z: 4, a: 0, s: 5, k: 6, g: 2 }];
  unpack(JSON.parse(JSON.stringify(pack(0))));
  const f = st.fun[0]!;
  expect(f).toMatchObject({ k: THEATRE, w: 8, d: 6.9, x: 3 });
  expect(openAir(f)).toBe(true);
  expect(f.z).toBeCloseTo(4.95, 3);
});
it.each([
  [10, 10],
  [18, 15],
])('puts on every play together, %i by %i, on the boards and with a bow', (w, d) => {
  const f = theatre(w, d);
  st.fun = [f];
  build();
  const seen = new Map<number, Set<string>>(),
    phases = new Set<string>();
  let together = 0;
  for (let i = 0; i < 6500; i++) {
    unpackDay([0, 18]);
    run.time += 0.1;
    stepLife(0.1);
    const s = playAt(f.s);
    if (!s) continue;
    phases.add(s.what + s.phase);
    if (s.phase !== 'play') continue;
    const up = beings.filter((b) => {
      const [x, z] = from(f, 0, deckOf(f).v);
      return b.id.startsWith('jt') && b.look !== 'ball' && out(b) && Math.abs(b.x - x) < 6 && Math.abs(b.z - z) < 1.2;
    });
    if (up.length === Math.min(crewOf(f), PLAYS[s.what]!.parts.length)) together++;
    const l = seen.get(s.what) ?? new Set();
    for (const b of up) if (!b.route.length) l.add(busyWith(b));
    seen.set(s.what, l);
  }
  for (const [n, p] of PLAYS.entries()) {
    for (const phase of ['play', 'bow']) expect(phases, phase).toContain(n + phase);
    for (const part of p.parts.slice(0, 2))
      for (const c of part.cues) expect(seen.get(n), `${n} ${c.act}`).toContain(c.act);
  }
  expect(together).toBeGreaterThan(500);
  const [x, z] = from(f, 0, deckOf(f).v);
  expect(floorAt(x, z)).toBeCloseTo(boards(f), 2);
  expect(boards(f)).toBeGreaterThan(samp(H, x, z) + 0.6);
});
it('is over when it begins to rain, and all go in', () => {
  const f = theatre(18, 15);
  st.fun = [f];
  build();
  for (let i = 0; i < 3000 && playAt(f.s)?.phase !== 'play'; i++) stepLife(0.1);
  expect(playAt(f.s)?.phase).toBe('play');
  for (let i = 0; i < 80; i++) stepLife(0.1);
  run.rain = true;
  for (let i = 0; i < 400; i++) stepLife(0.1);
  expect(playAt(f.s)).toBeUndefined();
  expect(beings.filter((b) => b.id.startsWith('jt') && b.look !== 'ball' && out(b))).toHaveLength(0);
  run.rain = false;
});
