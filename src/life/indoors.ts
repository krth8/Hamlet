import { outside } from '../core/terrain';
import { rng } from '../core/math';
import { INN, KEEP, PUB } from '../core/uses';
import { plans } from '../generators/build';
import { seats, type Seat } from '../generators/inside';
import { section } from '../generators/section';
import { run } from '../state';
import { callHome } from './people';
import { being, give, live, type Being, type Task } from './being';
import { CLOTH, HEADS, SKIN } from './dress';

/** Those who are seen in the house that is cut open: whoever went in there, and a few who never leave the house */
export let indoors: Being[] = [];
const r = Math.random;
const place = new Map<string, Seat>();
let known: Seat[] = [],
  where = -1,
  due = 0;

const beast = (b: Being) => b.look === 'sheep';
/** A place nobody has, on the same floor for those who are there already */
function vacant(b: Being, floor?: number) {
  const taken = new Set(place.values()),
    free = seats.filter((s) => !taken.has(s) && !!s.beast === beast(b) && (floor === undefined || s.floor === floor)),
    beds = free.filter((s) => (s.act === 'sleep') === (run.light === 2));
  const list = beds.length ? beds : free;
  return list[Math.floor(r() * list.length)];
}
function next(b: Being): Task {
  const old = place.get(b.id);
  let s = old;
  if (old && r() < 0.6) {
    s = vacant(b, old.floor) ?? old;
    place.set(b.id, s);
  }
  if (!s) return { time: 5 };
  const time = s.act === 'sleep' ? 20 + r() * 20 : 7 + r() * 14;
  if (s.act !== 'sleep' && !beast(b) && r() < 0.35)
    b.say = { what: r() < 0.6 ? 'chat' : r() < 0.5 ? 'tune' : 'heart', time: 2 };
  if (s === old) return { act: s.act, time, face: s.face };
  return { route: [...(old ? [old.by] : []), s.by, s.at], pace: 0.7, act: s.act, time, face: s.face };
}
/** Someone appears at a place of their own */
function enter(o: Pick<Being, 'id' | 'look' | 's' | 'size' | 'tints'>): Being | null {
  const b = being({ ...o, x: 0, z: 0, a: 0, next }),
    s = vacant(b);
  if (!s) return null;
  place.set(b.id, s);
  Object.assign(b, { x: s.at[0], z: s.at[1], a: Math.atan2(s.face[0] - s.at[0], s.face[1] - s.at[1]) });
  b.level = () => place.get(b.id)?.y ?? s.y;
  give(b, { act: s.act, face: s.face, time: 4 + r() * 12 });
  return b;
}

export function stepIndoors(all: Being[], dt: number) {
  const h = section.h,
    p = h && plans.get(h.s);
  if (!h || !p) {
    if (indoors.length) indoors = [];
    place.clear();
    where = -1;
    return;
  }
  if (where !== h.s || known !== seats) {
    // another house, or it was furnished anew
    known = seats;
    where = h.s;
    indoors = [];
    place.clear();
  }
  const here = all.filter((b) => b.inside && !b.route.length && outside(h, b.x, b.z) < 0.1),
    ids = new Set(here.map((b) => 'in' + b.id));
  for (const b of indoors) if (b.id.startsWith('inp') && !ids.has(b.id)) b.leaving = true;
  for (const b of here)
    if (!indoors.some((o) => o.id === 'in' + b.id)) {
      const o = enter({ ...b, id: 'in' + b.id, look: b.look });
      if (o) indoors.push(o);
    }
  // never quite empty
  const people = seats.filter((s) => !s.beast).length,
    // in a castle or a tavern there is always someone. In a home it is those who live there, and they may well be out.
    want = Math.min(Math.ceil(people * 0.6), p.use === PUB || p.use === INN || p.use === KEEP ? 4 : 0),
    q = rng(h.s + indoors.length * 7),
    pick = (l: string[]) => l[Math.floor(q() * l.length)]!;
  const add = (o: Parameters<typeof enter>[0]) => {
    const b = enter(o);
    if (b) indoors.push(b);
    return !!b;
  };
  if (!here.length && (due -= dt) <= 0) {
    due = 1;
    callHome(h.s);
  }
  let count = indoors.filter((b) => !b.leaving && !beast(b)).length;
  for (let i = 0; i < 6 && count < want; i++) {
    const id = 'inx' + i;
    if (indoors.some((b) => b.id === id)) continue;
    if (
      !add({
        id,
        look: q() < 0.5 ? 'dress' : 'cap',
        s: h.s + i * 13,
        size: 0.92 + q() * 0.14,
        tints: [pick(CLOTH), pick(HEADS), pick(SKIN)],
      })
    )
      break;
    count++;
  }
  if (!indoors.some(beast))
    for (let i = 0; i < seats.filter((s) => s.beast).length; i++)
      add({
        id: 'inb' + i,
        look: 'sheep',
        s: h.s + i,
        size: i % 3 === 2 ? 0.62 : 0.88,
        tints: ['#f6efdf', i % 2 ? '#4a4038' : '#e6d2b8', '#fff'],
      });
  indoors = live(indoors, dt);
  for (const id of place.keys()) if (!indoors.some((b) => b.id === id)) place.delete(id);
}
