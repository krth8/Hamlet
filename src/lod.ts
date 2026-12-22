import { groundAt } from './core/grid';
import { st } from './core/village';
import { lods } from './generators/build';
import { cam, U } from './render/stage';
import { batches } from './generators/parts';
import { run, touch } from './state';

/** Distances from the camera where buildings lose their loose stones, and then their beams */
const STEPS = touch ? [48, 120] : [72, 170];
/** A building must pass the step by this much, so it does not flicker between two levels */
const SLACK = 0.08;
/** Shrinks the distances when a crowded town would use up the parts, so that none go missing */
let squeeze = 1;

/** Move buildings to the detail they need, a few per frame so zooming stays smooth. */
export function pickDetail(most = 3) {
  const used = Math.max(...(['stone', 'box', 'tile'] as const).map((k) => batches[k].count / batches[k].cap));
  if (used > 0.8) squeeze = Math.max(0.3, squeeze * 0.97);
  else if (used < 0.45) squeeze = Math.min(1, squeeze * 1.01);
  const walls = st.walls.map((w) => {
    const [x, z] = w.p[w.p.length >> 1]!;
    return { s: w.s, x, y: groundAt(x, z), z, born: w.born };
  });
  for (const h of [...st.houses, ...walls]) {
    const old = lods.get(h.s) ?? 0,
      d = Math.hypot(h.x - cam.position.x, h.y - cam.position.y, h.z - cam.position.z);
    let lod = 0;
    // fresh buildings keep every stone while they pop up
    if (h.born === undefined || U.t.value - h.born > 5)
      for (const [i, step] of STEPS.entries()) if (d > step * squeeze * (old > i ? 1 - SLACK : 1 + SLACK)) lod = i + 1;
    if (lod === old) continue;
    lods.set(h.s, lod);
    run.dirty = true;
    if (--most <= 0) return;
  }
}
