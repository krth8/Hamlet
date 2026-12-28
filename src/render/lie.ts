import * as T from 'three/webgpu';
import { S, SIDE, TILE, TILES, groundAt, opened } from '../core/grid';
import { wild } from '../core/wild';
import { shared, texture } from './tsl';

/**
 * How the land lies, smoothed out: what floats over it follows this, and passes around a crag rather than up its walls.
 * It covers all land and as much again on each side, a few cells to a tile.
 */
const PER = 4,
  WIDE = SIDE * 3 * PER,
  CELL = TILE / PER,
  raw = new Float32Array(WIDE * WIDE),
  soft = new Float32Array(WIDE * WIDE),
  half = new Uint16Array(WIDE * WIDE),
  map = new T.DataTexture(half, WIDE, WIDE, T.RedFormat, T.HalfFloatType);
map.magFilter = map.minFilter = T.LinearFilter;
export const LIE = {
  map: texture(map),
  /** metres from one side of it to the other */
  size: S * 3,
  lowest: shared(0),
  highest: shared(0),
};

function measure(i0: number, j0: number, n: number, ground: (x: number, z: number) => number) {
  for (let j = j0; j < j0 + n; j++)
    for (let i = i0; i < i0 + n; i++) {
      const x = (i + 0.5) * CELL - LIE.size / 2,
        z = (j + 0.5) * CELL - LIE.size / 2,
        q = CELL / 4;
      // water is as high as its surface
      raw[j * WIDE + i] = Math.max(
        0,
        (ground(x - q, z - q) + ground(x + q, z - q) + ground(x - q, z + q) + ground(x + q, z + q)) / 4,
      );
    }
}
/** Each cell becomes the mean of those around it */
function smooth(from: Float32Array, to: Float32Array) {
  const inside = (v: number) => Math.min(WIDE - 1, Math.max(0, v));
  for (let j = 0; j < WIDE; j++)
    for (let i = 0; i < WIDE; i++) {
      let sum = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) sum += from[inside(j + b) * WIDE + inside(i + a)]!;
      to[j * WIDE + i] = sum / 9;
    }
}
const once = new Float32Array(WIDE * WIDE);
function send() {
  smooth(raw, once);
  smooth(once, soft);
  smooth(soft, once);
  smooth(once, soft);
  let low = Infinity,
    high = -Infinity;
  soft.forEach((h, k) => {
    half[k] = T.DataUtils.toHalfFloat(h);
    low = Math.min(low, h);
    high = Math.max(high, h);
  });
  LIE.lowest.value = low;
  LIE.highest.value = high;
  map.needsUpdate = true;
}
/** These tiles have changed */
export function followGround(tiles: Iterable<number>) {
  let any = false;
  for (const t of tiles) {
    if (!opened[t]) continue;
    measure(((t % SIDE) + SIDE) * PER, (Math.floor(t / SIDE) + SIDE) * PER, PER, groundAt);
    any = true;
  }
  if (any) send();
}
/** Another landscape */
export function followLand() {
  measure(0, 0, WIDE, wild);
  followGround(Array(TILES).keys());
  send();
}
