import { beforeEach, expect, it } from 'vitest';
import { B, H, samp } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { sculpt } from '../src/core/sculpt';
import { rebuildGround } from '../src/core/terrain';
import { clearVillage } from '../src/core/village';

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
