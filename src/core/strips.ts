/**
 * What to paint of a picture that wraps around and follows the camera. Places are counted in its pixels, from where the
 * world starts, so a pixel stays where it is in the world as the picture moves: only the strips that come into view
 * have to be painted, and only a share of the work is done each frame.
 */
export type Rect = [x0: number, z0: number, x1: number, z1: number];
interface Job {
  r: Rect;
  /** Not to be looked up until painted, because what is there is wrong */
  hard: boolean;
  /** The frame before which it waits */
  after: number;
  /** The tile of the village it was for */
  tile?: number;
}

const area = (r: Rect) => (r[2] - r[0]) * (r[3] - r[1]);
export function clip(a: Rect, b: Rect): Rect | null {
  const r: Rect = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  return r[0] < r[2] && r[1] < r[3] ? r : null;
}
/** What of `a` is not in `b`, in at most four pieces */
export function cut(a: Rect, b: Rect): Rect[] {
  const i = clip(a, b);
  if (!i) return [a];
  const out: Rect[] = [];
  if (a[1] < i[1]) out.push([a[0], a[1], a[2], i[1]]);
  if (i[3] < a[3]) out.push([a[0], i[3], a[2], a[3]]);
  if (a[0] < i[0]) out.push([a[0], i[1], i[0], i[3]]);
  if (i[2] < a[2]) out.push([i[2], i[1], a[2], i[3]]);
  return out;
}
/** Where a piece of the world lies in a picture `n` pixels wide that wraps: x, y, width and height */
export function wrap(r: Rect, n: number): [number, number, number, number][] {
  const side = (a: number, b: number): [number, number][] => {
    const s = ((a % n) + n) % n,
      w = b - a;
    return s + w <= n
      ? [[s, w]]
      : [
          [s, n - s],
          [0, w - (n - s)],
        ];
  };
  return side(r[1], r[3]).flatMap(([y, h]) =>
    side(r[0], r[2]).map(([x, w]) => [x, y, w, h] as [number, number, number, number]),
  );
}

/** `n` is the size of the picture, and `budget` how many of its pixels may be painted each frame */
export function strips(n: number, budget: number) {
  let win: Rect | null = null,
    again = false;
  const jobs: Job[] = [];
  const add = (r: Rect, hard: boolean, after = 0, tile?: number) => {
    const c = win && clip(r, win);
    if (c) jobs.push({ r: c, hard, after, tile });
  };
  return {
    get window() {
      return win;
    },
    /** The picture is to be about this corner now. What comes into view is painted first. */
    move(x0: number, z0: number) {
      const old = win,
        w: Rect = [x0, z0, x0 + n, z0 + n];
      if (old && old[0] === x0 && old[1] === z0) return;
      win = w;
      for (let i = jobs.length; i--;) {
        const c = clip(jobs[i]!.r, w);
        if (c) jobs[i]!.r = c;
        else jobs.splice(i, 1);
      }
      for (const r of old ? cut(w, old) : [w]) add(r, true);
    },
    /** Something in the village changed here. It is not looked up until it has stayed as it is for `wait` frames. */
    changed(r: Rect, now: number, wait: number, tile?: number) {
      if (tile !== undefined) for (let i = jobs.length; i--;) if (jobs[i]!.tile === tile) jobs.splice(i, 1);
      add(r, true, now + wait, tile);
    },
    /** A little of it is not quite as it was: paint it again soon, and look it up meanwhile */
    again(r: Rect) {
      add(r, false);
    },
    /** The light or the season has moved on a little: paint it all again, but look it up meanwhile */
    refresh() {
      if (!win) return;
      if (jobs.some((j) => !j.hard && j.r[2] - j.r[0] === n)) again = true;
      else add(win, false);
    },
    /** What to paint this frame */
    take(now: number): Rect[] {
      let left = budget;
      const out: Rect[] = [];
      for (const hard of [true, false])
        for (let i = 0; i < jobs.length && left > 0; i++) {
          const j = jobs[i]!;
          if (j.hard !== hard || j.after > now) continue;
          const w = j.r[2] - j.r[0];
          if (area(j.r) <= left) {
            out.push(j.r);
            left -= area(j.r);
            jobs.splice(i--, 1);
            continue;
          }
          const rows = Math.floor(left / w);
          if (!rows) break;
          out.push([j.r[0], j.r[1], j.r[2], j.r[1] + rows]);
          j.r = [j.r[0], j.r[1] + rows, j.r[2], j.r[3]];
          left -= rows * w;
        }
      if (again && !jobs.some((j) => !j.hard && j.r[2] - j.r[0] === n)) {
        again = false;
        if (win) add(win, false);
      }
      return out;
    },
    /** Where the picture is wrong, as at most `most` rectangles that may be larger than it */
    stale(most: number): Rect[] {
      const out = jobs.filter((j) => j.hard).map((j) => [...j.r] as Rect);
      while (out.length > most) {
        const a = out.pop()!,
          b = out[out.length - 1]!;
        out[out.length - 1] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
      }
      return out;
    },
    get busy() {
      return jobs.length > 0;
    },
  };
}
