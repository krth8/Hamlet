import { expect, it } from 'vitest';
import { pacer } from '../src/core/pace';

it('holds a quick screen at 60 frames a second, and leaves a slow one alone', () => {
  for (const [screen, least, most] of [
    [50, 50, 50],
    [60, 60, 60],
    [60.2, 60, 60.3],
    [90, 58, 62],
    [120, 60, 60.2],
    [144, 58, 62],
  ] as const) {
    const draw = pacer(60);
    let n = 0;
    // the screen is never quite on time
    for (let i = 0; i < screen * 20; i++) if (draw(5000 + (i * 1000) / screen + (i % 3) * 0.2)) n++;
    expect(n / 20, `${screen} Hz`).toBeGreaterThanOrEqual(least - 0.1);
    expect(n / 20, `${screen} Hz`).toBeLessThanOrEqual(most + 0.1);
  }
});
