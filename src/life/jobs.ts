import type { Pt } from '../core/types';
import type { Act, Kit } from './being';

/** What those who work in a place do, as tables of steps. See life/trades for who does it, and when. */
export type P3 = [u: number, y: number, v: number];
export interface Step {
  /** where to stand, and what to turn to */
  at?: Pt;
  face?: Pt;
  act?: Act;
  time: number;
  /** in the hand, on the way there too */
  kit?: Kit;
  /** so high above the ground of the place, without walking there */
  high?: number;
  /** up or down a ladder */
  climb?: [P3, P3];
  /** out of sight behind the door */
  inside?: boolean;
  /** something is made on one of the slips, counted from one, see `made` */
  made?: number;
}
export interface Job {
  steps: Step[];
  /** how often, next to the others */
  much?: number;
  /** only for these, by their number in the crew */
  who?: number[];
  /** in the dark and in the rain as well */
  always?: boolean;
  /** only once the place has grown so many steps */
  g?: number;
}
export const act = (a: Act, at: Pt, face: Pt, time: number, kit?: Kit, more: Partial<Step> = {}): Step => ({
    act: a,
    at,
    face,
    time,
    kit,
    ...more,
  }),
  into = (time: number): Step => ({ inside: true, time }),
  /** out of the door with something, and put it down there */
  bring = (kit: Kit, at: Pt, face: Pt, inside = 5): Step[] => [into(inside), act('pick', at, face, 1.6, kit)],
  /** and the other way */
  fetch = (kit: Kit, at: Pt, face: Pt, inside = 6): Step[] => [
    act('scoop', at, face, 1.8),
    { inside: true, time: inside, kit },
  ],
  job = (steps: Step[], much = 1, who?: number[], always?: boolean): Job => ({ steps, much, who, always }),
  /** the same further to the side and ahead */
  moved = (jobs: Job[], off: number, on = 0): Job[] =>
    jobs.map((j) => ({
      ...j,
      steps: j.steps.map((s) => ({
        ...s,
        at: s.at && [s.at[0] + off, s.at[1] + on],
        face: s.face && [s.face[0] + off, s.face[1] + on],
        climb: s.climb && (s.climb.map(([u, y, v]) => [u + off, y, v + on]) as [P3, P3]),
      })),
    })),
  /** and only when there is more there */
  later = (g: number, jobs: Job[], off = 0): Job[] => moved(jobs, off).map((j) => ({ ...j, g }));
