import type { Pt } from '../core/types';
import { rng } from '../core/math';
import { GATE, STEPS, beside, footing, type Fort } from '../world/fort';
import { clear, floorAt, wet } from '../world/roads';
import type { Thing } from '../world/rules';
import { run } from '../state';
import { being, type Being, type Task } from './being';

const TABARD = ['#d26a58', '#6f9ab5', '#dda94e', '#8f7fb5'],
  SKIN = ['#f3cdb0', '#d29c74', '#a9744f', '#e8b894', '#7d5439'],
  r = Math.random;
/** What each one is set to do. Looked up anew, since the wall may have changed. */
const posts = new Map<string, () => Task>();
/** Which part of the walk each is on, or that they are down in the yard, and what the wall was like then */
const rounds = new Map<string, { at: number; down: boolean; sig: string }>();
const next = (b: Being) => posts.get(b.id)?.() ?? { time: 5 };

/**
 * Two at every gate, some up on the wall, and one in the yard who trains. Those on the wall go on through the towers and
 * the gatehouses to the next stretch, and down the steps to the yard now and then.
 */
export function guards(forts: Fort[], things: Thing[], old: Map<string, Being>): Being[] {
  posts.clear();
  const out: Being[] = [];
  for (const f of forts) {
    const s = f.wall.s,
      q = rng(s + 3);
    const sig = JSON.stringify([f.walk, f.stairs, f.p]);
    const add = (name: string, at: Pt, task: () => Task, level?: Being['level'], stays = false) => {
      const id = 'g' + s + '_' + name,
        was = old.get(id),
        skin = SKIN[Math.floor(q() * SKIN.length)]!;
      posts.set(id, task);
      // whoever stood somewhere else is posted anew
      if (was && !stays && Math.hypot(was.x - at[0], was.z - at[1]) > 14)
        Object.assign(was, { x: at[0], z: at[1], route: [], here: 0 });
      const b =
        was ??
        being({
          id,
          look: 'guard',
          s: s + out.length,
          x: at[0],
          z: at[1],
          a: q() * 6,
          size: 1,
          tints: [TABARD[s % 4]!, '#aab4bb', skin],
          next,
        });
      b.level = level;
      if (was && level && !stays) Object.assign(b, { x: at[0], z: at[1], route: [] });
      out.push(b);
    };
    f.sides.forEach((side, i) => {
      side.gates.forEach((g, k) => {
        for (const e of [-1, 1]) {
          let at = beside(side, g.at + e * (GATE - 0.35), 1.45);
          // where water lies right outside they stand within
          if (wet(...at)) at = beside(side, g.at + e * (GATE - 0.35), -1.45);
          const face = beside(side, g.at + e * GATE, 6);
          add(`gate${i}_${k}_${e}`, at, () => ({
            route: [at],
            pace: 0.8,
            act: r() < 0.12 ? 'talk' : 'stand',
            time: 8 + r() * 16,
            face: r() < 0.8 ? face : beside(side, g.at, 1.5),
          }));
        }
      });
      if (f.wood || side.len < 6.5 || out.length > 26 || i % 2) return;
      const mine = f.walk
        .map((run, k) => ({ ...run, k }))
        .filter((run) => run.side === i)
        .reduce<{ lo: number; hi: number; k: number } | null>((a, b) => (a && a.hi - a.lo > b.hi - b.lo ? a : b), null);
      if (!mine || mine.hi - mine.lo < 2.8) return;
      const id = 'g' + s + '_wall' + i,
        before = rounds.get(id),
        same = before?.sig === sig && old.has(id),
        me = same ? before : { at: mine.k, down: false, sig };
      rounds.set(id, me);
      add(
        'wall' + i,
        beside(side, mine.lo + 0.5 + q() * (mine.hi - mine.lo - 0.9), -0.12),
        () => onTheWall(f, me),
        (x, z) => footing(f, x, z) ?? floorAt(x, z),
        same,
      );
    });
    const dummy = things.find((t) => t.what === 'dummy' && t.s === s);
    if (dummy) {
      const at: Pt = [dummy.x + Math.sin(dummy.a) * 0.75, dummy.z + Math.cos(dummy.a) * 0.75];
      add('yard', at, () => ({
        route: [at],
        pace: 0.9,
        act: run.light === 2 || r() < 0.3 ? 'stand' : 'craft',
        time: 6 + r() * 10,
        face: [dummy.x, dummy.z],
      }));
    }
  }
  return out;
}

/** What one of those on the wall does next */
function onTheWall(f: Fort, me: { at: number; down: boolean }): Task {
  const { walk, stairs } = f,
    here = walk[me.at]!,
    side = f.sides[here.side]!,
    spot = (k: number) => {
      const w = walk[k]!;
      return w.lo + 0.5 + r() * Math.max(0, w.hi - w.lo - 0.9);
    },
    on = (k: number, along: number) => beside(f.sides[walk[k]!.side]!, along, -0.12),
    stand = (k: number, along: number, way: Pt[] = []): Task => ({
      route: [...way, on(k, along)],
      pace: 0.75,
      act: 'stand',
      time: (run.light === 2 ? 3 : 5) + r() * 9,
      face: beside(f.sides[walk[k]!.side]!, along + r() * 2 - 1, 5),
    });
  if (stairs && stairs.side === here.side && stairs.at > here.lo && stairs.at < here.hi) {
    const top = beside(side, stairs.at, STEPS.out),
      foot = beside(side, stairs.at + stairs.way * (stairs.long + 0.45), STEPS.out);
    if (me.down) {
      me.down = false;
      return stand(me.at, spot(me.at), [foot, top, on(me.at, stairs.at)]);
    }
    if (r() < 0.25) {
      me.down = true;
      const yard = beside(side, stairs.at + stairs.way * (stairs.long + 0.4 + r()), -2.3 - r()),
        free = clear(foot, yard);
      return {
        route: [on(me.at, stairs.at), top, foot, ...(free ? [yard] : [])],
        pace: 0.75,
        act: r() < 0.5 ? 'talk' : 'stand',
        time: 6 + r() * 10,
        face: beside(side, stairs.at, -7),
      };
    }
  }
  me.down = false;
  if (r() < 0.45) {
    const n = walk.length,
      ways = [
        here.on ? { k: (me.at + 1) % n, from: here.hi, into: (o: typeof here) => o.lo } : null,
        walk[(me.at + n - 1) % n]!.on
          ? { k: (me.at + n - 1) % n, from: here.lo, into: (o: typeof here) => o.hi }
          : null,
      ].filter((w) => !!w),
      to = ways[Math.floor(r() * ways.length)];
    if (to && to.k !== me.at) {
      const last = me.at,
        o = walk[to.k]!;
      me.at = to.k;
      return stand(to.k, spot(to.k), [on(last, to.from), on(to.k, to.into(o))]);
    }
  }
  return stand(me.at, spot(me.at));
}
