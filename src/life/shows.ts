import { DECK, STAGE, boards, from } from '../core/fun';
import type { Fun, Pt } from '../core/types';
import type { Look, Pose, Task } from './being';

/** What a troupe can do on a stage */
export const CONCERT = 0,
  DUEL = 1,
  JUGGLING = 2;
/** From when they arrive until they have gone */
export interface Show {
  what: number;
  phase: 'gather' | 'play' | 'bow' | 'over';
  /** how long this has lasted, and how long it will */
  time: number;
  long: number;
}
export const newShow = (what: number): Show => ({ what, phase: 'gather', time: 0, long: 70 });
const r = Math.random;
export const lasts = (s: Show | undefined): boolean => !!s && s.phase !== 'over' && s.phase !== 'bow';
/** On to the next part when it is time. `cast` is how many are on the stage, and `seen` how many have sat down. */
export function stepShow(s: Show, dt: number, cast: number, seen: number) {
  s.time += dt;
  const go = (phase: Show['phase'], long: number) => Object.assign(s, { phase, long, time: 0 });
  if (s.phase === 'gather') {
    if (cast > 1 && (seen > 2 ? s.time > 6 : s.time > 24)) go('play', 40 + r() * 18);
    else if (s.time > s.long) go('over', 0);
  } else if (s.phase === 'play' && s.time > s.long) go('bow', 6.5);
  // everyone has left the stage
  else if (s.phase === 'play' && !cast && s.time > 3) go('over', 0);
  else if (s.phase === 'bow' && s.time > s.long) go('over', 0);
}

/** What the two in the troupe look like on their way there and back */
export const CAST: [Look, Look][] = [
  ['bard', 'dress'],
  ['knight', 'knight'],
  ['merchant', 'bard'],
];
/** What the one on the left and the one on the right of the stage do, until it is over */
export function part(s: Show, f: Fun, e: 0 | 1, at: Pt, face: Pt): Task[] {
  const y = boards(f),
    side = e ? 1 : -1,
    here = (u: number, v: number): Pt => from(f, u, DECK.v + v),
    playing = () => s.phase === 'play',
    /** the last seconds of a fight, when one of them has lost */
    ending = 8,
    wait: Task = { act: 'stand', time: 0.2, face, hold: () => s.phase === 'gather' },
    thanks: Task = { from: at, act: 'bow', time: 0.2, face, hold: () => s.phase === 'bow' };
  if (s.what === CONCERT && e) {
    // turning about, from one side to the other
    const pose: Pose = (_, t) => {
      const [x, z] = here(0.6 + Math.sin(t * 0.9) * 0.42, 0.3 + Math.cos(t * 0.9) * 0.22);
      return { x, y, z, a: t * 2.6 };
    };
    return [wait, { act: 'dance', time: 0.2, pose, hold: playing }, thanks];
  }
  if (s.what === DUEL) {
    const kit = 'sword' as const,
      lost = e === Number(f.s % 2 === 0),
      pose: Pose = (_, t) => {
        // back and forth across the stage, at arm's length
        const [x, z] = here(side * (0.6 + 0.08 * Math.sin(t * 5.2)) + Math.sin(t * 0.8) * 0.45, 0.25);
        return { x, y, z, a: f.a - (side * Math.PI) / 2 };
      };
    return [
      { ...wait, kit },
      { act: 'duel', kit, time: 0.2, pose, hold: () => playing() && s.time < s.long - ending },
      lost
        ? { from: here(side * 0.9, 0.2), act: 'sleep', time: 0.2, hold: playing }
        : { from: here(side * 0.7, 0.3), act: 'cheer', kit, time: 0.2, face, hold: playing },
      { ...thanks, kit },
    ];
  }
  return [wait, { act: s.what === JUGGLING && !e ? 'juggle' : 'strum', time: 0.2, face, hold: playing }, thanks];
}
/** Where one of the three balls is over the hands of whoever juggles. `high` is how large they are. */
export function ball(i: number, t: number, size: number): [u: number, y: number, v: number] {
  const k = (t * 0.67 + i / 3) % 1,
    way = Math.floor(t * 0.67 + i / 3) % 2 ? 1 : -1;
  return [way * (0.24 - 0.48 * k) * size, (0.62 + 4 * k * (1 - k) * 0.75) * size, 0.3 * size];
}
export const isStage = (f: Fun) => f.k === STAGE;
