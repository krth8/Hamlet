import { beforeEach, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => {
  const el = {
      hidden: true,
      style: { opacity: '0' },
      matches: () => false,
      addEventListener() {},
    } as Record<string, unknown> & { hidden: boolean },
    keys: ((e: unknown) => void)[] = [],
    g = globalThis as Record<string, unknown>;
  g.document = {
    hidden: false,
    getElementById: () => el,
    documentElement: { classList: { add() {}, remove() {} } },
  };
  g.addEventListener = (k: string, f: (e: unknown) => void) => k === 'keydown' && keys.push(f);
  return { el, keys };
});
vi.mock('../src/view', () => ({ view: { w: 800, h: 600 } }));
vi.mock('../src/input/camera', () => {
  const cs = { x: 3, z: 4, yaw: 0.5, pit: 0.6, d: 30 };
  return { cs, ct: { ...cs } };
});
import { startLand } from '../src/core/scenes';
import { outside, rebuildGround } from '../src/core/terrain';
import type { Pt } from '../src/core/types';
import { CHAPEL } from '../src/core/uses';
import { clearVillage, st } from '../src/core/village';
import { groundAt } from '../src/core/grid';
import { buildParts, plans } from '../src/generators/build';
import { THEATRE } from '../src/core/trades';
import { scout } from '../src/film/shots';
import { venues } from '../src/life/leisure';
import { filmNow, filming, listenFilm, setFilmAuto, stepFilm } from '../src/film/film';
import { eyeOf } from '../src/film/rig';
import { cs, ct } from '../src/input/camera';
import { forgetBeings, settle, stepLife } from '../src/life/life';
import { run } from '../src/state';

let ready = true,
  put = 0;
listenFilm({ before: () => void put++, ready: () => ready });
const wake = () => (page.el.onpointerdown as (e: unknown) => void)({ preventDefault() {} }),
  build = () => {
    rebuildGround();
    buildParts();
    settle();
  };
beforeEach(() => {
  if (filming()) {
    wake();
    for (let i = 0; i < 60; i++) stepFilm(0.05, 0);
  }
  clearVillage();
  forgetBeings();
  startLand(false);
  st.trees = [];
  run.light = 0;
  run.rain = false;
  Object.assign(ct, { x: 3, z: 4, yaw: 0.5, pit: 0.6, d: 30 });
  Object.assign(cs, ct);
  setFilmAuto(true);
  ready = true;
});
const village = () => {
  for (const x of [-14, -7, 0, 7, 14])
    st.houses.push({ x, z: -5, w: 4.6, d: 4, a: 0, n: 2, s: 300 + x, c: 0, k: 0, y: 0, u: x ? 9 : CHAPEL });
  st.paths.push({ p: [-30, -12, 0, 12, 30].map((x): Pt => [x, 0]), s: 5 });
  st.walls.push({ p: [-12, 0, 12].map((x): Pt => [x, 12]), s: 6 });
  build();
};

it('begins when left alone for a minute, unless something is open or it was turned off', () => {
  village();
  stepFilm(0.05, 50);
  expect(filming()).toBe(false);
  ready = false;
  stepFilm(0.05, 70);
  expect(filming()).toBe(false);
  ready = true;
  setFilmAuto(false);
  stepFilm(0.05, 70);
  expect(filming()).toBe(false);
  setFilmAuto(true);
  const n = put;
  stepFilm(0.05, 70);
  expect(filming()).toBe(true);
  expect(put).toBe(n + 1);
  expect(page.el.hidden).toBe(false);
});
it('shows different things, never from inside a house or under the ground, and moves gently', () => {
  village();
  const kinds = new Set<string>(),
    of = new Set<string>();
  let was = { ...cs },
    inside = 0,
    fast = 0,
    still = 0,
    behind = 0,
    frames = 0;
  for (let i = 0; i < 20 * 420; i++) {
    run.time += 0.05;
    stepLife(0.05);
    stepFilm(0.05, 70);
    const { shot, dark } = filmNow();
    if (shot && dark < 0) {
      frames++;
      kinds.add(shot.kind);
      of.add(shot.of);
      const [x, y, z] = eyeOf(cs);
      if (y < groundAt(x, z) + 0.3 || st.houses.some((h) => outside(h, x, z) < 0.2 && y < h.y + h.n * 1.95 + 1))
        inside++;
      if (Math.hypot(cs.x - was.x, cs.z - was.z) > 0.05 * 14) fast++;
    }
    // it never stands still once it has set off, also while one take gives way to the next
    if (i > 40 && shot && Object.keys(cs).every((k) => Math.abs(cs[k as 'x'] - was[k as 'x']) < 1e-5)) still++;
    // houses are not shown from behind
    if (shot?.kind === 'orbit' && dark < 0) {
      const h = shot.but!,
        p = plans.get(h.s)!,
        to = Math.cos(cs.yaw - h.a - (p.front * Math.PI) / 2);
      if (Math.hypot(cs.x - h.x, cs.z - h.z) < 0.01 && !p.pass && !p.stall && to < 0) behind++;
    }
    was = { ...cs };
  }
  expect(still).toBeLessThan(3);
  expect(behind).toBe(0);
  expect(kinds.size).toBeGreaterThan(3);
  expect(of.size).toBeGreaterThan(8);
  expect(inside / frames).toBeLessThan(0.01);
  expect(fast).toBe(0);
  // where the player was is not forgotten
  expect(ct).toEqual({ x: 3, z: 4, yaw: 0.5, pit: 0.6, d: 30 });
});
it('flies home at the first touch, and is ready again', () => {
  village();
  stepFilm(0.05, 70);
  for (let i = 0; i < 400; i++) stepFilm(0.05, 70);
  expect(Math.hypot(cs.x - ct.x, cs.z - ct.z) + Math.abs(cs.d - ct.d)).toBeGreaterThan(0.5);
  wake();
  let n = 0,
    most = 0;
  while (filming() && n++ < 100) {
    const yaw = cs.yaw;
    stepFilm(0.05, 0);
    if (filming()) most = Math.max(most, Math.abs(cs.yaw - yaw));
  }
  expect(n * 0.05).toBeLessThan(2.2);
  expect(most).toBeLessThan(0.4);
  expect(cs).toEqual(ct);
});
it('has something to show where nobody lives', () => {
  build();
  stepFilm(0.05, 70);
  for (let i = 0; i < 20 * 60; i++) stepFilm(0.05, 70);
  expect(filmNow().shot).not.toBeNull();
  let stopped = false;
  page.keys[0]!({ preventDefault() {}, stopImmediatePropagation: () => (stopped = true) });
  expect(stopped).toBe(true);
  expect(filmNow().phase).toBe('home');
});
it('sees a show from where the audience sits', () => {
  village();
  const f = { x: 0, z: 22, a: 2, s: 9, k: THEATRE, w: 4.4, d: 5 };
  st.fun.push(f);
  build();
  venues.find((v) => v.f.s === 9)!.show = { what: 0, phase: 'play', time: 0, long: 60 };
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const s = scout();
    if (s?.of !== 'show9') continue;
    n++;
    for (const dt of [0, s.long / 2, s.long / 2]) expect(Math.cos(s.step(dt).yaw - f.a)).toBeGreaterThan(0.6);
  }
  expect(n).toBeGreaterThan(3);
});
