import { expect, it } from 'vitest';
import { pacer } from '../src/core/pace';

/** The waits between the frames that are drawn, once the speed of the screen is known, counted in its own frames */
function drawn(screen: number, seconds = 20) {
  const draw = pacer(60),
    at: number[] = [];
  // the screen is never quite on time
  for (let i = 0; i < screen * (seconds + 1); i++)
    if (draw(5000 + (i * 1000) / screen + (i % 3) * 0.2) && i >= screen) at.push(i);
  return { rate: at.length / seconds, steps: new Set(at.slice(1).map((v, i) => v - at[i]!)) };
}
it('holds a quick screen near 60 frames a second, and leaves a slow one alone', () => {
  for (const [screen, rate] of [
    [50, 50],
    [60, 60],
    [120, 60],
    [144, 72],
    [165, 55],
    [240, 60],
  ] as const) {
    const d = drawn(screen);
    expect(Math.abs(d.rate - rate), `${screen} Hz gives ${d.rate}`).toBeLessThan(0.2);
    // always as long between them
    expect(d.steps.size, `${screen} Hz`).toBe(1);
  }
  // no even share is near, so it takes turns
  expect(Math.abs(drawn(90).rate - 60)).toBeLessThan(2);
});
it('follows a screen that changes its speed', () => {
  const draw = pacer(60);
  let now = 1000;
  const run = (hz: number, n: number) => {
    let k = 0;
    for (let i = 0; i < n; i++) if (draw((now += 1000 / hz))) k++;
    return k;
  };
  run(144, 288);
  expect(run(144, 144)).toBe(72);
  run(60, 120);
  expect(run(60, 60)).toBe(60);
});
