import { Grader, HIGH, MIDDLE, ULTRA, type Kept } from './core/grade';
import { touch } from './state';

const KEY = 'lysningen-fine';
/** What each grade means, from low to ultra */
const GRADES = {
  /** at most so many points of the picture for each point of the page */
  pixels: touch ? [0.7, 1, 1.3, 1.6] : [0.85, 1, 1.5, 2],
  /** points along each side of the map of shadows */
  shadows: [2048, 3072, 4096, 6144],
  /** metres to where buildings lose their loose stones, and then their beams */
  stones: [36, 48, 72, 110],
  beams: [90, 120, 170, 260],
  /** metres to where trees, the crowns of those that were planted, and rocks get simple shapes */
  trees: [32, 45, 90, 130],
  crowns: [28, 40, 70, 100],
  rocks: [25, 35, 60, 90],
  /** how much grass there is, and how little of it is left from far above */
  grass: [0.6, 0.9, 1, 1],
  meadow: [0.35, 0.45, 0.7, 1],
  /** how many of those who live here are seen */
  people: [60, 90, 220, 400],
  /** lamps that can shine on one place, and whether windows, smithies and lanterns on walls do so too */
  lamps: [8, 8, 12, 16],
  glow: [0, 0, 1, 1],
  /** looks along each ray through the clouds that lie low when it rains */
  clouds: [8, 12, 20, 30],
  /** shade in corners and under eaves, which is worked out for every frame */
  shade: [1, 1, 1, 1],
};
type Fine = Record<keyof typeof GRADES, number>;

const first: Kept = { pick: -1, at: touch ? MIDDLE : HIGH, room: false, over: ULTRA + 1, wait: 0 };
function kept(): Kept {
  try {
    return { ...first, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Kept>) };
  } catch {
    return first;
  }
}
export const grader = new Grader(kept(), touch ? 180 : 40, touch);
grader.open();
export function keepGrade() {
  try {
    localStorage.setItem(KEY, JSON.stringify(grader.kept));
  } catch {
    /* not saved */
  }
}
keepGrade();

const meant = (g: number) =>
  Object.fromEntries(Object.entries(GRADES).map(([k, v]) => [k, v[Math.min(ULTRA, Math.max(0, g))]])) as Fine;
/** What the grade means just now, and what is left out where only 30 frames a second are drawn */
const now = (): Fine => ({ ...meant(grader.grade), ...(grader.calm && { glow: 0, shade: 0 }) });
export const fine: Fine = now();
const heard: (() => void)[] = [];
/** Do this now, and each time the grade is another */
export function whenFine(f: () => void) {
  heard.push(f);
  f();
}
/** The grade may be another. `seen`: somebody is watching, so nobody they see is to vanish. */
export function regrade(seen = false) {
  const { people } = fine;
  Object.assign(fine, now());
  if (seen) fine.people = Math.max(people, fine.people);
  keepGrade();
  for (const f of heard) f();
}
