import {
  B,
  CELLS,
  HOME,
  N,
  SIDE,
  TILES,
  WILD,
  at,
  closeTile,
  edited,
  openTile,
  opened,
  rim,
  touched,
  version,
} from './grid';
import { STAGE, spanOf } from './fun';
import { PLAYHOUSE, THEATRE } from './makers';
import { parted, settle } from './castle';
import { mix, noise } from './math';
import { pack as shrink, unpack as grow } from './pack';
import { measured, type Span } from './size';
import type { Saved, Village } from './types';
import { land, setLand } from './wild';

const empty = (): Village => ({
  houses: [],
  aloft: [],
  streams: [],
  paths: [],
  bridges: [],
  yards: [],
  walls: [],
  trees: [],
  lamps: [],
  fun: [],
  cut: [],
});
/** The whole village as plain data. Rules, saving, sharing and undo all work on this and nothing else. */
export const st: Village = empty();
export const clearVillage = () => Object.assign(st, empty());

/** The style that belongs to a place, so that houses far from any other still come in clumps */
export function localStyle(x: number, z: number) {
  const v = noise(x * 0.04 + 50, z * 0.04 + 9);
  return v < 0.42 ? 0 : v < 0.6 ? 1 : 2;
}
/** How large a stage was in its three steps, and where the middle of it */
const STAGES: Span['was'] = [
  [4.4, 5],
  [4.8, 6.9, 0, 0.95],
  [8, 6.9, 0, 0.95],
];
const adopt = (v: Village) => {
  // older saves lack the newer lists
  parted(v);
  Object.assign(st, empty(), v);
  for (const t of st.trees) t.length = 4;
  // what grew in steps once is as large as it was, and pulled by its sides from now on
  st.fun = st.fun.map((f) => {
    // a stage of its own is a small theatre now
    if (f.k === STAGE) return measured({ ...f, k: THEATRE, g: (f.g ?? 0) + 1 }, { ...PLAYHOUSE, was: STAGES });
    const span = f.g && spanOf(f);
    return span ? measured(f, span) : f;
  });
  for (const h of st.houses) h.k ??= localStyle(h.x, h.z);
  settle();
};
const freeze = (drop: string[]) => JSON.stringify(st, (k, v) => (drop.includes(k) ? undefined : v));

/** The cells a tile owns, row by row */
function own(t: number, fn: (cell: number, k: number) => void) {
  const i0 = (t % SIDE) * CELLS,
    j0 = Math.floor(t / SIDE) * CELLS;
  for (let j = 0, k = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) fn((j0 + j) * N + i0 + i, k++);
}
/** The sculpted ground of one tile */
export function ground(t: number) {
  const out = new Float32Array(CELLS * CELLS);
  own(t, (c, k) => (out[k] = B[c]!));
  return out;
}
export const reset = () => {
  for (let t = 0; t < TILES; t++) if (opened[t]) closeTile(t);
  openTile(HOME);
};

const packed: { v: number; text: string }[] = [];
/** Only sculpted tiles are saved, as centimetres above or below the wild landscape. */
export function pack(light: number, winter = false, clock?: Saved['c']): Saved {
  const tiles: [number, string][] = [];
  for (let t = 0; t < TILES; t++) {
    if (!opened[t] || !edited[t]) continue;
    if (packed[t]?.v !== version[t]) {
      const d = new Int32Array(CELLS * CELLS);
      own(t, (c, k) => (d[k] = Math.round((B[c]! - WILD[c]!) * 100)));
      packed[t] = { v: version[t]!, text: shrink(d) };
    }
    tiles.push([t, packed[t].text]);
  }
  return {
    t: tiles,
    s: JSON.parse(freeze(['born', 'y'])),
    w: land[0] ? land : undefined,
    l: light,
    n: winter || undefined,
    c: clock,
    v: 3,
  };
}
/** Can this be opened as a village? */
export const readable = (o: Partial<Saved> | null): o is Saved =>
  !!o?.s && (Array.isArray(o.t) || o.b?.length === (CELLS + 1) ** 2);

export function unpack(o: Saved) {
  setLand(o.w ?? [0, 0]);
  past.length = 0;
  reset();
  for (const [t, text] of o.t ?? []) {
    openTile(t);
    const d = grow(text, CELLS * CELLS);
    own(t, (c, k) => (B[c] = WILD[c]! + d[k]! / 100));
    edited[t] = 1;
    touched(t);
  }
  if (o.b) {
    // from when there was only the tile in the middle
    own(HOME, (c, k) => {
      const v = o.b![Math.floor(k / CELLS) * (CELLS + 1) + (k % CELLS)]! / 100,
        x = at(c % N),
        z = at(Math.floor(c / N));
      // an even older island: fill in the sea around it so it joins the landscape
      B[c] = o.v === 2 ? v : mix(v, WILD[c]!, Math.max(rim(x, z), v < 0.3 && Math.hypot(x, z) > 18 ? 1 : 0));
    });
    edited[HOME] = 1;
    touched(HOME);
  }
  adopt(o.s);
}

/** What the village was, and the ground of the tiles that have been sculpted since */
const past: { s: string; tiles: Map<number, { b: Float32Array; edited: number }> }[] = [];
export const canUndo = () => past.length > 0;
/** Call before a change. */
export function mark() {
  past.push({ s: freeze(['born']), tiles: new Map() });
  if (past.length > 40) past.shift();
}
/** Call before the ground of a tile changes, so it can be put back. */
export function keep(t: number) {
  const m = past[past.length - 1];
  if (m && !m.tiles.has(t)) m.tiles.set(t, { b: ground(t), edited: edited[t]! });
}
/** The change never happened, so forget the mark. */
export const unmark = () => void past.pop();
export function undo(): boolean {
  const o = past.pop();
  if (!o) return false;
  for (const [t, was] of o.tiles) {
    openTile(t);
    own(t, (c, k) => (B[c] = was.b[k]!));
    edited[t] = was.edited;
    touched(t);
  }
  adopt(JSON.parse(o.s));
  return true;
}
