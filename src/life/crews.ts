import { idOf } from '../core/catalog';
import { st } from '../core/village';
import { run } from '../state';
import type { Being } from './being';
import { realm } from './goods';
import { shiftLeft } from './routine';

/**
 * Who does the work at the places. In a cosy village those come with the place, and live in the hut there. In life
 * nobody does: whoever is without work walks there from home, goes in, and comes out again in working clothes. So one
 * and the same is two beings, and only one of them is ever seen. Where nobody has come, nothing is done.
 */
interface Shift {
  b: Being;
  /** how many seconds more they mean to stay */
  left: () => number;
}
const key = (place: number, n: number) => place + ':' + n,
  /** those who have come, and the ones they are while they work */
  on = new Map<string, Shift>(),
  hands = new Map<string, Being>();
/** Posts of those who live here but are not drawn, since there are too many of them */
let unseen = new Set<string>();

/** What a place is in the catalog, since not all of them have the same hours */
export const useAt = (place: number) => idOf(st.fun.find((f) => f.s === place)?.k ?? 0);
export const ownCrews = () => realm.mode !== 'life';
/** Seconds that somebody is still at work as the nth at a place: zero when nobody is, and no end where they live there */
export function leftAt(place: number, n: number): number {
  if (ownCrews()) return Infinity;
  const s = on.get(key(place, n));
  if (s) return s.b.leaving ? 0 : s.left();
  return unseen.has(key(place, n)) && run.light !== 2 ? shiftLeft(place + n, 'helper', useAt(place)) : 0;
}
/** Whoever is seen at work there */
export const staffed = (place: number, n: number, b: Being) => void hands.set(key(place, n), b);
/** They have come in through the door. They are the same out there, but for what they wear. */
export function clockIn(place: number, n: number, b: Being, left: () => number) {
  const k = key(place, n);
  if (on.get(k)?.b === b) return;
  on.set(k, { b, left });
  const h = hands.get(k);
  if (h) Object.assign(h, { size: b.size, tints: [h.tints[0], h.tints[1], b.tints[2]] });
}
export function clockOut(b: Being) {
  for (const [k, s] of on) if (s.b === b) on.delete(k);
}
export const clocked = (b: Being) => [...on.values()].some((s) => s.b === b);
/** Whether the one they are at work has come in again */
export function stowed(place: number, n: number): boolean {
  const h = hands.get(key(place, n));
  return !h || h.leaving || (h.inside && !h.route.length && !h.pose);
}
/** Beings that are not really there: those who are at work as somebody else, and working clothes that nobody wears */
export function hidden(b: Being): boolean {
  if (ownCrews()) return false;
  if (clocked(b)) return true;
  for (const [k, h] of hands) if (h === b) return !on.has(k);
  return false;
}
/** Who is assigned but never drawn, and which places there still are */
export function keepCrews(places: Set<number>, far: Set<string>) {
  unseen = far;
  if (ownCrews()) on.clear();
  for (const m of [on, hands]) for (const k of m.keys()) if (!places.has(+k.slice(0, k.indexOf(':')))) m.delete(k);
}
export const crewKey = key;
