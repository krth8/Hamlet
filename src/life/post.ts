import { groundAt } from '../core/grid';
import { pick } from '../core/math';
import type { Pt } from '../core/types';
import { clear, joined, route, spot, wet, type Spot } from '../world/roads';
import type { Thing } from '../world/rules';
import { run } from '../state';
import { being, give, type Being, type Task } from './being';
import { edge } from './carts';
import type { Chore } from './chores';
import { SKIN } from './dress';

/** A rider with the post comes to the board in the village and puts up what is new, and then people come to read it */
interface Round {
  who: Being;
  board: Thing;
  back: Pt[];
  phase: 'comes' | 'calls' | 'leaves';
}
const r = Math.random;
let boards: Thing[] = [],
  round: Round | null = null,
  sheet: Being | null = null,
  fresh: Being[] = [],
  due = 45,
  count = 0;
/** What was put up last, and until when anyone cares */
export const news = { x: 0, z: 0, until: 0 };
/** The last time the horn was blown, for whoever listens */
export const horn = { x: 0, z: 0, n: 0 };
const front = (b: Thing, far: number, side = 0): Pt => [
  b.x + Math.sin(b.a) * far + Math.cos(b.a) * side,
  b.z + Math.cos(b.a) * far - Math.sin(b.a) * side,
];
export const mail = () => round;
/** Somebody rides out with the post. False when no board can be reached on horseback. */
export function ride(): boolean {
  if (round || !boards.length) return false;
  const board = pick(boards, r),
    to = spot(...front(board, 1.7)),
    from = edge(to),
    way = from && route(from, to, true),
    back = from && route(to, from, true);
  if (!way || !back) return false;
  const who = being({
    ...{ id: 'vp' + ++count, look: 'rider', s: count * 13, x: from.x, z: from.z, a: 0, size: 1 },
    tints: ['#3f6f9e', '#c4513f', pick(SKIN, r)],
    next: () => next(who),
  });
  round = { who, board, back, phase: 'comes' };
  give(who, { route: way, pace: 2.1, time: 0.3, face: [board.x, board.z] });
  fresh.push(who);
  return true;
}
function next(who: Being): Task {
  const o = round;
  if (o?.who !== who || o.phase === 'leaves') {
    who.leaving = true;
    if (o?.who === who) round = null;
    return { time: 9 };
  }
  const { board } = o,
    face: Pt = [board.x, board.z];
  if (o.phase === 'comes') {
    o.phase = 'calls';
    Object.assign(horn, { x: who.x, z: who.z, n: horn.n + 1 });
    who.say = { what: 'tune', time: 2.5 };
    Object.assign(news, { x: board.x, z: board.z, until: run.time + 100 });
    pin(board);
    return { act: 'wave', time: 3.5, face };
  }
  o.phase = 'leaves';
  return { route: o.back, pace: 2.1, time: 0.1 };
}
/** The new one over all the old ones */
function pin(board: Thing) {
  if (sheet) sheet.leaving = true;
  const [x, z] = front(board, 0.075),
    y = groundAt(board.x, board.z);
  sheet = being({
    ...{ id: 'ns' + ++count, look: 'sheet', s: count, x, z, a: board.a, size: 1 },
    tints: ['#fbf3df', '#b5432f', '#fff'],
    next: () => ({ time: Infinity }),
  });
  sheet.time = Infinity;
  sheet.pose = () => ({ x, y, z, a: board.a });
  fresh.push(sheet);
}
/** Off to read it, as long as it is new */
export function reading(home: Spot): Chore | null {
  if (news.until < run.time + 8 || Math.hypot(news.x - home.x, news.z - home.z) > 34) return null;
  const b = boards.find((o) => Math.hypot(o.x - news.x, o.z - news.z) < 0.2);
  if (!b) return null;
  for (let i = 0; i < 5; i++) {
    const at = front(b, 0.8 + r() * 0.6, (r() - 0.5) * 1.5),
      to = spot(...at);
    if (wet(...at) || !clear([to.x, to.z], at) || !joined(home, to)) continue;
    const face: Pt = [b.x, b.z];
    return {
      to,
      tasks: [
        { route: [at], act: 'stand', time: 4 + r() * 5, face },
        { act: r() < 0.3 ? 'cheer' : 'talk', time: 2 + r() * 4, face: r() < 0.5 ? face : undefined },
      ],
    };
  }
  return null;
}
export function keepPost(things: Thing[]): Being[] {
  boards = things.filter((t) => t.what === 'board');
  fresh = [];
  const there = (x: number, z: number) => boards.some((b) => Math.hypot(b.x - x, b.z - z) < 0.2);
  if (round && round.phase !== 'leaves' && !there(round.board.x, round.board.z)) {
    round.who.leaving = true;
    round = null;
  }
  if (sheet && !there(news.x, news.z)) {
    sheet = null;
    news.until = 0;
  }
  return [...(round ? [round.who] : []), ...(sheet ? [sheet] : [])];
}
export function forgetPost() {
  boards = [];
  round = null;
  sheet = null;
  fresh = [];
  news.until = 0;
  due = 45;
}
export function stepPost(all: Being[], dt: number) {
  if ((due -= dt) <= 0) {
    due = 12;
    if (!run.rain && run.light !== 2 && ride()) due = 130 + r() * 120;
  }
  all.push(...fresh);
  fresh = [];
}
