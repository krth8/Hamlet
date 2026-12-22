import { B, C, N, NN, S, WILD, rim } from './grid';
import { mix } from './math';
import type { Saved, Village } from './types';

/** The whole village as plain data. Rules, saving, sharing and undo all work on this and nothing else. */
export const st: Village = { houses: [], streams: [], paths: [], bridges: [], trees: [], lamps: [] };
export const clearVillage = () =>
  Object.assign(st, { houses: [], streams: [], paths: [], bridges: [], trees: [], lamps: [] });

const adopt = (v: Village) => {
  // saves from before there were lamps have none
  Object.assign(st, { lamps: [] }, v);
  for (const t of st.trees) t.length = 4;
};
const freeze = (drop: string[]) => JSON.stringify(st, (k, v) => (drop.includes(k) ? undefined : v));

export const pack = (light: number): Saved => ({
  b: Array.from(B, (v) => Math.round(v * 100)),
  s: JSON.parse(freeze(['born', 'y'])),
  l: light,
  v: 2,
});
export function unpack(o: Saved) {
  for (let k = 0; k < NN; k++) {
    B[k] = o.b[k]! / 100;
    if (o.v === 2) continue;
    // an old island: fill in the sea around it so it joins the landscape
    const x = (k % N) * C - S / 2,
      z = Math.floor(k / N) * C - S / 2;
    B[k] = mix(B[k]!, WILD[k]!, Math.max(rim(x, z), B[k]! < 0.3 && Math.hypot(x, z) > 18 ? 1 : 0));
  }
  adopt(o.s);
}

const past: { b: Float32Array; s: string }[] = [];
export const canUndo = () => past.length > 0;
/** Call before a change. */
export function mark() {
  past.push({ b: B.slice(), s: freeze(['born']) });
  if (past.length > 40) past.shift();
}
/** The change never happened, so forget the mark. */
export const unmark = () => void past.pop();
export function undo(): boolean {
  const o = past.pop();
  if (!o) return false;
  B.set(o.b);
  adopt(JSON.parse(o.s));
  return true;
}
