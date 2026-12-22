import { beforeEach, expect, it } from 'vitest';
import { CAMP } from '../src/core/fun';
import { rebuildGround } from '../src/core/terrain';
import { clearVillage, st } from '../src/core/village';
import { being } from '../src/life/being';
import { listen } from '../src/sound';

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
  expect(listen(ear, [smith]).smith.loud).toBeGreaterThan(0.3);
  expect(listen(ear, []).birds).toBeGreaterThan(0);
  expect(listen({ ...ear, light: 2 }, []).birds).toBe(0);
  expect(listen({ ...ear, light: 2 }, []).crickets).toBeGreaterThan(0.3);
});
