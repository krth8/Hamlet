import { st } from './core/village';
import { lods } from './generators/build';
import { cam, U } from './render/stage';
import { run, touch } from './state';

/** Distances from the camera where buildings lose their loose stones, and then their beams */
const STEPS = touch ? [48, 120] : [72, 170];
/** A building must pass the step by this much, so it does not flicker between two levels */
const SLACK = 0.08;

/** Move buildings to the detail they need, a few per frame so zooming stays smooth. */
export function pickDetail(most = 3) {
  for (const h of st.houses) {
    const old = lods.get(h.s) ?? 0,
      d = Math.hypot(h.x - cam.position.x, h.y - cam.position.y, h.z - cam.position.z);
    let lod = 0;
    // fresh buildings keep every stone while they pop up
    if (h.born === undefined || U.t.value - h.born > 5)
      for (const [i, step] of STEPS.entries()) if (d > step * (old > i ? 1 - SLACK : 1 + SLACK)) lod = i + 1;
    if (lod === old) continue;
    lods.set(h.s, lod);
    run.dirty = true;
    if (--most <= 0) return;
  }
}
