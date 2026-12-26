import * as T from 'three/webgpu';
import { rinks } from '../life/leisure';
import { run } from '../state';
import { CELL, NONE, ROOFS, charting, tops } from '../world/roofs';
import { U } from './stage';
import { type Bit, shared, ss, texture, vec3 } from './tsl';

export const SNOW: Bit = vec3(0.56, 0.67, 0.86);

const data = new Uint16Array(ROOFS * ROOFS).fill(T.DataUtils.toHalfFloat(NONE)),
  map = new T.DataTexture(data, ROOFS, ROOFS, T.RedFormat, T.HalfFloatType),
  middle = shared(new T.Vector2());
map.minFilter = map.magFilter = T.LinearFilter;
map.needsUpdate = true;
/** 1 under the open sky, 0 below eaves, porches and bridges */
export const bare = (p: Bit): Bit =>
  ss(
    0.75,
    0.4,
    texture(
      map,
      p.xz
        .sub(middle)
        .div(ROOFS * CELL)
        .add(0.5),
    )
      .level(0)
      .r.sub(p.y),
  );

/** Counts the times the map was made anew */
export let charted = 0;
let stale = true,
  work: { x: number; z: number; steps: ReturnType<typeof charting> } | null = null;
/** Something was built */
export const roofsChanged = () => void (stale = true);
/** The map is made anew only when something was built or the camera went far, and never in dry summer weather */
export function chartSnow(x: number, z: number) {
  if (!run.winter && !run.rain && !U.wet.value && !U.snow.value) return;
  U.rinks.forEach((u, i) => {
    const q = rinks[i];
    (u.value as T.Vector4).set(q?.x ?? 0, q?.z ?? 0, q?.r ?? 0, 0);
  });
  const at = middle.value as T.Vector2;
  // what is built meanwhile waits for the next round
  if (!work && (stale || Math.max(Math.abs(at.x - x), Math.abs(at.y - z)) > 18)) {
    stale = false;
    const [mx, mz] = [Math.round(x), Math.round(z)];
    work = { x: mx, z: mz, steps: charting(mx, mz) };
  }
  if (!work || !work.steps.next().done) return;
  at.set(work.x, work.z);
  work = null;
  for (let i = 0; i < tops.length; i++) data[i] = T.DataUtils.toHalfFloat(tops[i]!);
  map.needsUpdate = true;
  charted++;
}
