import { crewOf, isWork } from '../core/fun';
import { clamp } from '../core/math';
import type { House } from '../core/types';
import { CHAPEL, INN } from '../core/uses';
import { st } from '../core/village';
import { plans } from '../generators/build';
import type { Being } from './being';
import { ownCrews } from './crews';

/**
 * Who there is room for. Everyone who belongs in the village, old or young, has a bed in a house, in the hut where they
 * work or in the chapel. Only those who are passing through have none, or one at an inn. Whatever needs people asks for
 * one who lives here rather than making somebody up.
 */
/** How many pieces of land each house works on, set by those who live there in people.ts */
export const fields = new Map<number, number>();
export function bedsIn(h: House): number {
  const p = plans.get(h.s);
  if (!p || p.kind === 'shed') return 0;
  // hands on a farm sleep in the loft
  if (p.kind === 'barn') return Math.min(3, fields.get(h.s) ?? 0);
  if (p.use === CHAPEL) return 1;
  return clamp(Math.round((h.n * (h.r ? 8 : h.w * h.d)) / 16), 1, 4 + p.grade) + rentersIn(h);
}
const rooms = (h: House) => {
  const p = plans.get(h.s);
  return p?.use === INN ? Math.min(16, 2 + Math.round((p.w * p.d * p.n) / 9)) : 0;
};
/** Those who live at an inn for good, one in each of some of its rooms, and go to work from there */
export const rentersIn = (h: House) => Math.floor(rooms(h) * 0.35);
/** Rooms for travellers: all the others */
export const roomsIn = (h: House) => rooms(h) - rentersIn(h);
export interface Census {
  /** for those who live here, and for those who do not */
  beds: number;
  rooms: number;
  adults: number;
  children: number;
  /** those in the huts at the places of work */
  crews: number;
  travellers: number;
}
/** How things stand. The needs of the village can be worked out from this one day. */
export function census(all: readonly Being[]): Census {
  const n: Census = { beds: 0, rooms: 0, adults: 0, children: 0, crews: 0, travellers: 0 };
  for (const h of st.houses) {
    n.beds += bedsIn(h);
    n.rooms += roomsIn(h);
  }
  // in life nobody lives where they work
  if (ownCrews()) for (const f of st.fun) if (isWork(f)) n.beds += crewOf(f);
  for (const b of all) {
    if (b.leaving) continue;
    if (b.id[0] === 'p' || b.look === 'priest') n[b.size < 0.8 ? 'children' : 'adults']++;
    else if (b.id[0] === 'v') n.travellers++;
    else if (
      ownCrews() &&
      b.id[0] === 'j' &&
      b.size > 0.9 &&
      ['cap', 'hat', 'dress', 'merchant', 'smith', 'archer', 'guard', 'knight'].includes(b.look)
    )
      n.crews++;
  }
  return n;
}
