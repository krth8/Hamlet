import { beforeEach, expect, it } from 'vitest';
import { CAMP } from '../src/core/fun';
import { rebuildGround } from '../src/core/terrain';
import { clearVillage, st } from '../src/core/village';
import { being } from '../src/life/being';
import { listen } from '../src/sound';
import { from } from '../src/sounds/ear';
import { SOUNDS } from '../src/sounds/library';

const ear = { x: 0, z: 0, d: 14, yaw: 0, light: 0 };
beforeEach(() => {
  clearVillage();
  rebuildGround();
});

it('hears what is near, from the side it is on', () => {
  expect(listen(ear, []).fire.loud).toBe(0);
  st.fun.push({ x: 4, z: 0, a: 0, s: 1, k: CAMP });
  const near = listen(ear, []).fire;
  expect(near.loud).toBeGreaterThan(0.1);
  expect(near.pan).toBeGreaterThan(0.1);
  expect(listen({ ...ear, yaw: Math.PI }, []).fire.pan).toBeLessThan(-0.1);
  expect(listen({ ...ear, d: 120 }, []).fire.loud).toBeLessThan(near.loud / 4);
  expect(listen({ ...ear, x: -30 }, []).fire.loud).toBe(0);
});
it('hears brooks', () => {
  st.streams.push({
    p: [
      [-9, 3],
      [0, 3],
      [9, 3],
    ],
    s: 1,
  });
  expect(listen(ear, []).brook.loud).toBeGreaterThan(0.2);
});
it('hears those at work, and birds only by day', () => {
  const smith = being({ id: 'p1', look: 'cap', x: 2, z: 0, a: 0, s: 1, size: 1, tints: [], next: 0 } as never);
  Object.assign(smith, { act: 'craft', here: 1 });
  expect(listen(ear, [smith]).of.smith[0]!.loud).toBeGreaterThan(0.3);
  expect(listen(ear, []).birds).toBeGreaterThan(0);
  expect(listen({ ...ear, light: 2 }, []).birds).toBe(0);
  expect(listen({ ...ear, light: 2 }, []).crickets).toBeGreaterThan(0.3);
});
it('hears what is small only close by, and the bells over the whole village', () => {
  for (const [name, { reach, carry }] of Object.entries(SOUNDS)) {
    const close = from(ear, 2, 0, reach, carry).loud;
    expect(close, name).toBeGreaterThan(0.1);
    expect(from({ ...ear, d: 110 }, 0, 0, reach, carry).loud, name).toBeLessThan(0.15);
    expect(from(ear, reach + 1, 0, reach, carry).loud, name).toBe(0);
  }
  // around a fire: what is said, the fire and the lute are gone from high up
  st.fun.push({ x: 0, z: 0, a: 0, s: 1, k: CAMP });
  const bard = being({ id: 'p2', look: 'bard', x: 1, z: 0, a: 0, s: 2, size: 1, tints: [], next: 0 } as never);
  Object.assign(bard, { act: 'strum', here: 1 });
  const [down, up] = [14, 120].map((d) => listen({ ...ear, d }, [bard]));
  expect(down!.of.lute[0]!.loud).toBeGreaterThan(0.4);
  expect(up!.of.lute).toHaveLength(0);
  expect(up!.fire.loud).toBe(0);
  expect(from({ ...ear, d: 120 }, 0, 0, 110, 85).loud).toBeGreaterThan(0.2);
});
it('takes more from a sound the further off it is', () => {
  const [a, b, c] = [from(ear, 1, 0, 30, 30), from(ear, 20, 0, 30, 30), from({ ...ear, d: 90 }, 20, 0, 30, 30)];
  expect(a.dull).toBeLessThan(b.dull);
  expect(b.dull).toBeLessThan(c.dull);
});
