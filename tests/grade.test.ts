import { describe, expect, it } from 'vitest';
import { Grader, HIGH, LOW, MIDDLE, ULTRA, type Kept } from '../src/core/grade';

const from = (o: Partial<Kept> = {}) =>
    new Grader({ pick: -1, at: HIGH, room: false, over: ULTRA + 1, wait: 0, ...o }, 40),
  play = (g: Grader, seconds: number, ms: number, work = 0) => {
    const said: number[] = [];
    for (let t = 0; t < seconds * 1000; t += ms) {
      const now = g.frame(ms, work);
      if (now) said.push(now);
    }
    return said;
  };

describe('how finely the game is drawn', () => {
  it('goes down one grade at a time while the device cannot keep up', () => {
    const g = from();
    play(g, 7, 30);
    expect(g.grade).toBe(MIDDLE);
    play(g, 30, 30);
    expect(g.grade).toBe(LOW);
  });
  it('is not disturbed by one slow frame', () => {
    const g = from();
    play(g, 5, 16);
    g.frame(150);
    play(g, 5, 16);
    expect(g.grade).toBe(HIGH);
  });
  it('goes up when there is room to spare, but not before a village is next opened', () => {
    const g = from();
    expect(play(g, 60, 16.6, 5)).toEqual([1]);
    expect(g.grade).toBe(HIGH);
    g.open();
    expect(g.grade).toBe(ULTRA);
  });
  it('knows that a screen at 60 says nothing by itself, and that a quick one does', () => {
    const slow = from(),
      quick = from(),
      busy = from();
    play(slow, 60, 16.6);
    play(quick, 60, 7);
    play(busy, 60, 16.6, 14);
    for (const g of [slow, quick, busy]) g.open();
    expect([slow, quick, busy].map((g) => g.grade)).toEqual([HIGH, ULTRA, HIGH]);
  });
  it('does not try what was too much again until a while later', () => {
    const g = from({ at: MIDDLE });
    play(g, 60, 16.6, 5);
    g.open();
    expect(g.grade).toBe(HIGH);
    play(g, 12, 30);
    expect(g.grade).toBe(MIDDLE);
    let opened = 0;
    while (g.grade === MIDDLE && opened < 20) {
      play(g, 60, 16.6, 5);
      g.open();
      opened++;
    }
    expect(opened).toBe(6);
  });
  describe('on a tablet', () => {
    const tablet = (o: Partial<Kept> = {}) =>
      new Grader({ pick: -1, at: MIDDLE, room: false, over: ULTRA + 1, wait: 0, ...o }, 180, true);
    it('gives 30 even frames a second before a coarser picture', () => {
      const g = tablet();
      expect(play(g, 8, 24)).toEqual([-1]);
      expect(g.calm).toBe(true);
      expect(g.grade).toBe(MIDDLE);
      expect(play(g, 60, 33.3)).toEqual([]);
      expect(g.grade).toBe(MIDDLE);
    });
    it('goes down when 30 are too many as well', () => {
      const g = tablet();
      play(g, 8, 24);
      play(g, 12, 48);
      expect(g.calm).toBe(true);
      expect(g.grade).toBe(LOW);
    });
    it('tries for more when a village is opened or a grade is chosen, and keeps to 30 for a grade chosen by hand too', () => {
      const g = tablet();
      play(g, 8, 24);
      g.open();
      expect(g.calm).toBe(false);
      g.choose(HIGH);
      play(g, 30, 56);
      expect([g.calm, g.grade]).toEqual([true, HIGH]);
    });
    it('is left alone while it keeps up', () => {
      const g = tablet();
      play(g, 60, 17);
      expect(g.calm).toBe(false);
    });
  });
  it('leaves the grade alone when the player has chosen it', () => {
    const g = from();
    g.choose(ULTRA);
    play(g, 60, 40);
    expect(g.grade).toBe(ULTRA);
    g.choose(-1);
    expect(g.grade).toBe(HIGH);
  });
});
