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
      expect(n.at + n.long).toBeLessThan(long + 5);
    }
    // the chord is always there, in different keys
    const first = notes.filter((n) => n.by === 'pad' && n.at === 0).map((n) => n.key % 12);
    expect(new Set(first).size).toBe(3);
    for (const by of ['harp', 'flute']) expect(notes.some((n) => n.by === by)).toBe(true);
  }
});

it.each([0, 1, 2])('goes on without a gap from piece to piece: light %i', (light) => {
  let voices: number[] | undefined;
  for (let s = 1; s < 40; s++) {
    const one = compose(light, rng(s), voices),
      pads = one.notes.filter((n) => n.by === 'pad');
    // a whole number of chords, with a new one on each and the last sounding into the next piece
    expect(one.long / one.bar).toBeCloseTo(Math.round(one.long / one.bar), 6);
    for (let t = 0; t < one.long - 0.01; t += one.bar)
      expect(pads.filter((n) => Math.abs(n.at - t) < 0.01)).toHaveLength(3);
    expect(Math.max(...pads.map((n) => n.at + n.long))).toBeGreaterThan(one.long);
    // no voice leaps where the pieces meet
    const first = pads.slice(0, 3).map((n) => n.key);
    if (voices) first.forEach((k, i) => expect(Math.abs(k - voices![i]!)).toBeLessThan(8));
    voices = one.voices;
  }
});
