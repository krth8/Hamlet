import { B, NN } from './grid';
import type { Saved, Village } from './types';

/** The whole village as plain data. Rules, saving, sharing and undo all work on this and nothing else. */
export const st: Village = { houses: [], streams: [], paths: [], bridges: [], trees: [] };
export const clearVillage = () => Object.assign(st, { houses: [], streams: [], paths: [], bridges: [], trees: [] });

const adopt = (v: Village) => {
  Object.assign(st, v);
  for (const t of st.trees) t.length = 4;
};
const freeze = (drop: string[]) => JSON.stringify(st, (k, v) => (drop.includes(k) ? undefined : v));

export const pack = (light: number): Saved => ({
  b: Array.from(B, (v) => Math.round(v * 100)),
  s: JSON.parse(freeze(['born', 'y'])),
  l: light,
});
export function unpack(o: Saved) {
  for (let i = 0; i < NN; i++) B[i] = o.b[i]! / 100;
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
