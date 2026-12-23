import { packDay } from './clock';
import { packSky } from './weather';
import { pack, readable, st } from './core/village';
import { land } from './core/wild';
import type { Saved } from './core/types';
import { run } from './state';

/** Every village has its own place on the shelf. The first is where the only one used to be. */
export interface Slot {
  id: number;
  /** a small picture of it */
  pic?: string;
  /** what its people call it */
  name?: string;
  /** what was there when it was last seen: the kind of land, how many houses, and when */
  land?: number;
  houses?: number;
  seen?: number;
}
interface Shelf {
  /** the one being played */
  at: number;
  list: Slot[];
}
const SHELF = 'lysningen-shelf',
  key = (id: number) => 'lysningen' + id;
/** Private mode or full storage: play on, and remember it for as long as the page is open */
const spare = new Map<string, string>();
function put(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
    spare.delete(k);
  } catch {
    spare.set(k, v);
  }
}
function get<V>(k: string): V | null {
  try {
    return JSON.parse(spare.get(k) ?? localStorage.getItem(k) ?? 'null') as V | null;
  } catch {
    return null;
  }
}
function drop(k: string) {
  spare.delete(k);
  try {
    localStorage.removeItem(k);
  } catch {
    /* nothing there to remove */
  }
}

const shelf: Shelf = get<Shelf>(SHELF) ?? { at: 1, list: [{ id: 1 }] };
const file = () => put(SHELF, JSON.stringify(shelf));
export const slots = (): readonly Slot[] => shelf.list;
export const current = () => shelf.at;

let timer: ReturnType<typeof setTimeout> | undefined;
export function saveNow() {
  clearTimeout(timer);
  put(key(shelf.at), JSON.stringify(pack(run.light, run.winter, { day: packDay(), sky: packSky() })));
}
/** Save shortly after the last change. */
export function save() {
  clearTimeout(timer);
  timer = setTimeout(saveNow, 600);
}
/** The village at a place on the shelf, or the one last played */
export function readSave(id = shelf.at): Saved | null {
  const o = get<Saved>(key(id));
  return readable(o) ? o : null;
}
/** From now on, what is saved goes here */
export function turnTo(id: number) {
  clearTimeout(timer);
  shelf.at = id;
  file();
}
/** Room for one more, first on the shelf */
export function newSlot(name?: string): number {
  const id = Math.max(0, ...shelf.list.map((s) => s.id)) + 1;
  shelf.list.unshift({ id, name });
  turnTo(id);
  return id;
}
export function picture(pic: string) {
  const s = shelf.list.find((s) => s.id === shelf.at);
  if (!s) return;
  s.pic = pic;
  s.land = land[0];
  s.houses = st.houses.length;
  s.seen = Date.now();
  file();
}
export function rename(id: number, name: string) {
  const s = shelf.list.find((s) => s.id === id);
  if (!s || !name.trim()) return;
  s.name = name.trim();
  file();
}
/** What there is to tell about a hamlet, also one from before such things were written down */
export function facts(s: Slot) {
  if (s.houses !== undefined) return { land: s.land ?? 0, houses: s.houses };
  const o = readSave(s.id);
  return { land: o?.w?.[0] ?? 0, houses: o?.s.houses.length ?? 0 };
}
/** Throw away a village that is not being played */
export function discard(id: number) {
  if (id === shelf.at) return;
  shelf.list = shelf.list.filter((s) => s.id !== id);
  drop(key(id));
  file();
}
