import { expect, it } from 'vitest';
import { rng } from '../src/core/math';
import { compose } from '../src/music';

it.each([0, 1, 2])('makes up music that hangs together: light %i', (light) => {
  for (let s = 1; s < 60; s++) {
    const { notes, long } = compose(light, rng(s));
    expect(long).toBeGreaterThan(60);
    expect(long).toBeLessThan(180);
    for (const n of notes) {
      // white keys only, and nothing shrill or rumbling
      expect([0, 2, 4, 5, 7, 9, 11]).toContain(n.key % 12);
      expect(n.key).toBeGreaterThanOrEqual(36);
      expect(n.key).toBeLessThanOrEqual(86);
      expect(n.at + n.long).toBeLessThan(long + 3);
    }
    // the chord is always there, in different keys
    const first = notes.filter((n) => n.by === 'pad' && n.at === 0).map((n) => n.key % 12);
    expect(new Set(first).size).toBe(3);
    for (const by of ['harp', 'flute']) expect(notes.some((n) => n.by === by)).toBe(true);
  }
});
