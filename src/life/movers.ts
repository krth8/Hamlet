import { hash } from '../core/math';
import type { Pt } from '../core/types';
import { run } from '../state';
import { lengthOf, route, type Spot } from '../world/roads';
import type { Kit, Task } from './being';
import { bring, edge } from './carts';
import { dueIn, empty } from './goods';

/**
 * A family on its way to a new home. The books in life/goods say when they are there. Here they are seen to come: along
 * the road from outside the village with what they can carry, and some with the rest of it on a cart.
 */
interface Move {
  from: Spot;
  way: Pt[];
  pace: number;
  /** when they come into sight */
  at: number;
  cart: boolean;
}
const moves = new Map<number, Move | null>(),
  CARRY: Kit[] = ['sack', 'basket', 'bag', 'basket'],
  /** how fast a family goes, with the smallest of them along */
  SLOW = 0.95,
  FAST = 1.45,
  /** seconds between the one and the next of them, and to get to the door and say hello */
  APART = 1.3,
  HELLO = 7;

function plan(home: Spot, many: number): Move | null {
  const s = home.h!.s,
    from = edge(home),
    way = from && route(from, home);
  if (!way) return null;
  const time = Math.max(1, dueIn(s) - HELLO - APART * many),
    pace = Math.max(SLOW, Math.min(FAST, lengthOf(way) / time)),
    cart = many > 2 && hash(s, 61) < 0.7;
  return { from, way, pace, at: run.time + Math.max(0, time - lengthOf(way) / pace), cart };
}
/** How the one after the other of them gets there, or null when there is no way in for them to be seen on */
export function comes(home: Spot, i: number, many: number, child: boolean): { from: Pt; tasks: Task[] } | null {
  const { h, into } = home,
    s = h!.s;
  if (!moves.has(s)) moves.set(s, plan(home, many));
  const m = moves.get(s);
  if (!m || !into) return null;
  const face: Pt = [h!.x, h!.z],
    // the cart goes first
    behind = (m.cart ? 3.5 : 0) + i * APART,
    // side by side in front of the door, and not in it
    [u, v] = [home.x - into[0], home.z - into[1]],
    l = Math.hypot(u, v) || 1,
    side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.55,
    stop: Pt = [home.x + (u / l) * 0.7 + (v / l) * side, home.z + (v / l) * 0.7 - (u / l) * side];
  return {
    from: [m.from.x, m.from.z],
    tasks: [
      { inside: true, time: Math.max(0, m.at - run.time) + behind },
      {
        route: [...m.way.slice(0, -1), stop],
        pace: m.pace,
        kit: child ? undefined : CARRY[i % CARRY.length],
        act: 'stand',
        time: 1.5 + (many - i) * 0.4,
        face,
      },
      { act: child || i % 2 ? 'cheer' : 'clap', time: 2 + (i % 3) * 0.4, face },
      { route: [[home.x, home.z], into], pace: 0.8, inside: true, time: 4 + i * 2, hold: () => dueIn(s) > 0 },
    ],
  };
}
/** The cart comes into sight with them */
export function stepMovers() {
  for (const [s, m] of moves) {
    if (!empty(s) && (!m || run.time > m.at + 1)) moves.delete(s);
    else if (m?.cart && run.time >= m.at) {
      m.cart = false;
      bring(s, m.from, m.pace);
    }
  }
}
export const forgetMovers = () => moves.clear();
