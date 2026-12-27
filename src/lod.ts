import { TRADES } from './core/trades';
import { groundAt } from './core/grid';
import { built } from './core/castle';
import { st } from './core/village';
import { lods } from './generators/build';
import { cam, U } from './render/stage';
import { batches } from './generators/parts';
import { fine } from './quality';
import { run } from './state';

/** Distances from the camera where buildings lose their loose stones, and then their beams */
const steps = () => [fine.stones, fine.beams];
/** A building must pass the step by this much, so it does not flicker between two levels */
const SLACK = 0.08;
/** Shrinks the distances when a crowded town would use up the parts, so that none go missing */
let squeeze = 1;

/** Move buildings to the detail they need, a few per frame so zooming stays smooth. */
export function pickDetail(most = 3) {
  const used = Math.max(...(['stone', 'box', 'tile'] as const).map((k) => batches[k].count / batches[k].cap));
  if (used > 0.8) squeeze = Math.max(0.3, squeeze * 0.97);
  else if (used < 0.45) squeeze = Math.min(1, squeeze * 1.01);
  const near = steps(),
    { x: cx, y: cy, z: cz } = cam.position,
    away = (x: number, z: number) => Math.hypot(x - cx, groundAt(x, z) - cy, z - cz),
    // all that is drawn as a line is as near as its nearest part
    lines = [...st.paths, ...st.bridges, ...st.yards].map((f) => {
      const by = Math.ceil(f.p.length / 10);
      let d = Infinity;
      f.p.forEach(([x, z], i) => {
        if (i % by === 0 || i === f.p.length - 1) d = Math.min(d, away(x, z));
      });
      return { s: f.s, d, born: f.born, most: 1 };
    }),
    houses = built().map((h) => ({ s: h.s, d: Math.hypot(h.x - cx, h.y - cy, h.z - cz), born: h.born, most: 2 }));
  const places = st.fun
    .filter((f) => TRADES[f.k ?? 0])
    .map((f) => ({ s: f.s, d: away(f.x, f.z), born: f.born, most: 2 }));
  const walls = st.walls.map((w) => {
    const [x, z] = w.p[w.p.length >> 1]!;
    return { s: w.s, d: away(x, z), born: w.born, most: 2 };
  });
  for (const h of [...houses, ...walls, ...places, ...lines]) {
    const old = lods.get(h.s) ?? 0;
    let lod = 0;
    // fresh buildings keep every stone while they pop up
    if (h.born === undefined || U.t.value - h.born > 5)
      for (const [i, step] of near.entries()) if (h.d > step * squeeze * (old > i ? 1 - SLACK : 1 + SLACK)) lod = i + 1;
    lod = Math.min(lod, h.most);
    if (lod === old) continue;
    lods.set(h.s, lod);
    run.detail = true;
    if (--most <= 0) return;
  }
}
