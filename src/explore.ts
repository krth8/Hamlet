import { CELLS, TILE, TILES, closeTile, edited, middle, openTile, opened, tilesNear } from './core/grid';
import { idle } from './core/terrain';
import type { Wanted } from './core/wild.worker';
import { era, land } from './core/wild';
import Wild from './core/wild.worker?worker&inline';
import { run, touch } from './state';

/** Untouched tiles kept open, before the ones furthest away are closed again */
const KEEP = touch ? 9 : 16;
const asked = new Set<number>(),
  ready: { t: number; ground?: Float32Array }[] = [];
/** The landscape these belong to */
let here = 0;
let worker: Worker | null = null;
try {
  worker = new Wild();
  worker.onmessage = ({ data }: MessageEvent<Wanted & { ground: Float32Array }>) => {
    // an answer about where we were before is of no use
    if (data.land.join() === land.join()) ready.push(data);
  };
  worker.onerror = () => {
    worker = null;
    asked.clear();
  };
} catch {
  /* no worker here: tiles are worked out one per frame instead */
}

/** Open the land the camera is looking at, so it has fine ground and grass. At most one tile a frame. */
export function explore(x: number, z: number, dist: number) {
  if (here !== era) {
    here = era;
    asked.clear();
    ready.length = 0;
  }
  if (dist < 130)
    tilesNear(x, z, 30, (t) => {
      if (opened[t] || asked.has(t)) return;
      asked.add(t);
      if (worker) worker.postMessage({ t, at: [...middle(t), TILE, CELLS], land } satisfies Wanted);
      else ready.push({ t });
    });
  const next = ready.shift();
  if (!next) return;
  asked.delete(next.t);
  if (opened[next.t]) return;
  openTile(next.t, next.ground);
  run.dirty = true;
  const plain: [distance: number, t: number][] = [];
  for (let t = 0; t < TILES; t++) {
    const [u, v] = middle(t);
    if (opened[t] && !edited[t] && t !== next.t && idle(t)) plain.push([Math.hypot(u - x, v - z), t]);
  }
  plain.sort((a, b) => a[0] - b[0]);
  for (const [d, t] of plain.slice(KEEP)) if (d > 110) closeTile(t);
}
