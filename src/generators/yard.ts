import { Color } from 'three/webgpu';
import { cropOf, growthAt, stageOf, type Crop, type Growth } from '../core/crops';
import { boundsOf, curve, nearBox } from '../core/curves';
import { H, W, samp, trodden } from '../core/grid';
import { clamp, pick, rng } from '../core/math';
import { outside } from '../core/terrain';
import type { House, Pt, Rand, Yard } from '../core/types';
import { st } from '../core/village';
import { FENCE, FIELD, GARDEN, ORCHARD, PICKET, POLES, STONES, edge, grown, outline, within } from '../core/yards';
import { run } from '../state';
import { frame, put, setBorn, setLeast } from './parts';
import { ROCK, STONE } from './style';

const PALE = ['#efe6d3', '#e6dcc6', '#f4eddd'],
  GREY = ['#a3978a', '#94887b', '#b0a598'],
  EARTH = ['#97755a', '#8c6c52', '#a07e62'],
  BLOSSOM = ['#f3cdd6', '#efb9c7', '#f7dfe3'],
  LEAVES = ['#86a85a', '#94b468', '#78984f'];

/** Spots in rows that were found before, by how far apart they are. For as long as nothing around them changes. */
export type Rows = Map<string, [x: number, z: number, row: number, a: number][]>;
/** `style` is the building style around it, for a fence left to suit itself */
export function yard(
  y: Yard,
  style: number,
  far = false,
  gate = gateOf(y),
  kept: Rows = new Map(),
  stage = stageOf(y.s, run.year),
) {
  setBorn(y.born);
  const k = y.k ?? FENCE,
    area = grown(y) ? outline(y) : null;
  setLeast(far ? 0.3 : 0);
  if (k === FIELD || k === GARDEN) rows(y, area!, k === GARDEN, kept, stage);
  if (k === ORCHARD) orchard(y, area!, stage);
  if (k === GARDEN) fence([...area!, area![0]!], PICKET, y.s, far, gate);
  if (!grown(y)) fence(closed(y), k === FENCE ? [PICKET, STONES, POLES][style]! : k, y.s, far, gate);
  setLeast(0);
}
/** The line of a fence. Ends that nearly meet are joined. */
function closed(y: Yard): Pt[] {
  const p = curve(y.p, 0.3),
    a = p[0]!,
    b = p[p.length - 1]!;
  return p.length > 23 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 3 ? [...p, a] : p;
}
const BAY = 1.15;
function postsOn(line: Pt[], bay: number): Pt[] {
  // even posts along the line
  const posts: Pt[] = [line[0]!];
  for (let i = 1, left = bay; i < line.length; i++) {
    let [x, z] = line[i - 1]!;
    const [u, v] = line[i]!;
    let d = Math.hypot(u - x, v - z);
    while (d >= left && d > 0) {
      x += ((u - x) * left) / d;
      z += ((v - z) * left) / d;
      posts.push([x, z]);
      d -= left;
      left = bay;
    }
    left -= d;
  }
  if (
    Math.hypot(
      posts[posts.length - 1]![0] - line[line.length - 1]![0],
      posts[posts.length - 1]![1] - line[line.length - 1]![1],
    ) > 0.25
  )
    posts.push(line[line.length - 1]!);
  return posts;
}
const blocked = ([x, z]: Pt, houses: House[]) =>
  houses.some((h) => outside(h, x, z) < 0.12) || samp(H, x, z) < Math.max(-0.25, samp(W, x, z) - 0.5);
/** open where a path goes through */
const trod = (a: Pt, b: Pt) =>
  [0, 0.25, 0.5, 0.75, 1].some((t) => trodden(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) > 70);
/**
 * The gate of whatever is closed in, as the posts on both sides of it: towards the nearest path or house. None is needed
 * where a path goes in already.
 */
export function gateOf(y: Yard): [Pt, Pt] | null {
  const area = (y.k === GARDEN || !grown(y)) && outline(y);
  if (!area) return null;
  const posts = postsOn(y.k === GARDEN ? [...area, area[0]!] : closed(y), BAY),
    goals: [x: number, z: number, more: number][] = [
      ...st.paths.flatMap((f) => {
        const p = curve(f.p, 0.8);
        return nearBox(boundsOf(p), ...area[0]!, 30) ? p.map((q): [number, number, number] => [...q, 0]) : [];
      }),
      ...st.houses.map((h): [number, number, number] => [h.x, h.z, 1]),
    ].filter(([x, z]) => Math.abs(x - area[0]![0]) < 30 && Math.abs(z - area[0]![1]) < 30);
  const all = boundsOf(posts),
    by = st.houses.filter((h) => nearBox(all, h.x, h.z, (h.r || Math.hypot(h.w, h.d) / 2) + 3.5));
  let best = 1e9,
    gate: [Pt, Pt] | null = null;
  for (let i = 0; i < posts.length - 2; i++) {
    const [a, b] = [posts[i]!, posts[i + 1]!];
    if (trod(a, b)) {
      if (blocked(a, by) || blocked(b, by)) continue;
      return null;
    }
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      d = goals.length ? Math.min(...goals.map((g) => Math.hypot(g[0] - x, g[1] - z) + g[2])) : i,
      home = Math.min(30, ...st.houses.map((h) => Math.hypot(h.x - x, h.z - z)));
    // it can never be the best one
    if (d + home * 0.1 >= best - 0.01) continue;
    if (blocked(a, by) || blocked(b, by)) continue;
    // there must be room to walk in, and rather not along a wall
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      beside = [-1, -0.5, 0.5, 1].map((e): Pt => [x + ((b[1] - a[1]) / l) * e, z - ((b[0] - a[0]) / l) * e]),
      room = Math.min(2, ...by.flatMap((h) => beside.map((p) => outside(h, ...p)))),
      cost = d + (2 - room) * 3 + home * 0.1;
    if (room > 0.35 && !beside.some((p) => blocked(p, by)) && cost < best - 0.01) [best, gate] = [cost, [a, b]];
  }
  return gate;
}

/** The same ring, but beginning after a gate and ending with it, so that there is a post on both sides of that */
function from(line: Pt[], [a, b]: [Pt, Pt]): Pt[] {
  const by = ([x, z]: Pt) => {
      let best = 1e9,
        at = 0;
      for (let i = 0; i + 1 < line.length; i++) {
        const [[c, d], [e, f]] = [line[i]!, line[i + 1]!],
          off = Math.hypot(c - x, d - z) + Math.hypot(e - x, f - z) - Math.hypot(e - c, f - d);
        if (off < best - 1e-6) [best, at] = [off, i];
      }
      return at;
    },
    [i, j] = [by(a), by(b)];
  return [b, ...line.slice(j + 1), ...line.slice(1, i + 1), a, b];
}
/** A fence follows the ground, opens in a gate where a path goes through, and stops at houses and deep water. */
function fence(line: Pt[], kind: number, seed: number, far: boolean, way: [Pt, Pt] | null = null) {
  if (way) line = from(line, way);
  const r = rng(seed),
    bay = kind === STONES && !far ? 0.42 : kind === POLES ? 1.25 : BAY;
  // the gate is the last bay, whatever the others come out as
  const posts = postsOn(way ? line.slice(0, -1) : line, bay);
  if (way) posts.splice(-1, 1, ...way);
  const open = (a: Pt, b: Pt) =>
    trod(a, b) ||
    (!!way && Math.hypot(a[0] - way[0][0], a[1] - way[0][1]) + Math.hypot(b[0] - way[1][0], b[1] - way[1][1]) < 0.1);
  const all = boundsOf(posts),
    by = st.houses.filter((h) => nearBox(all, h.x, h.z, (h.r || Math.hypot(h.w, h.d) / 2) + 0.5));
  let gate: Pt | null = null;
  for (let i = 0; i < posts.length - 1; i++) {
    const a = posts[i]!,
      b = posts[i + 1]!,
      wait = i * bay * 0.06;
    if (blocked(a, by) || blocked(b, by)) {
      gate = null;
      continue;
    }
    if (open(a, b)) {
      gate ??= a;
      if (i + 2 < posts.length && open(b, posts[i + 2]!)) continue;
      gateway(gate, b, kind, wait, r);
      gate = null;
      continue;
    }
    gate = null;
    const ya = samp(H, ...a),
      yb = samp(H, ...b),
      run = Math.hypot(b[0] - a[0], b[1] - a[1]),
      turn = Math.atan2(b[0] - a[0], b[1] - a[1]),
      tilt = -Math.atan2(yb - ya, run),
      long = Math.hypot(run, yb - ya);
    // z runs along the fence
    frame((a[0] + b[0]) / 2, (ya + yb) / 2, (a[1] + b[1]) / 2, turn);
    const post = (h: number, w: number, color: string) =>
      put(
        'stone',
        0,
        (ya - yb) / 2 + h / 2 - 0.12,
        -run / 2,
        w,
        h + 0.24,
        w,
        color,
        wait,
        0,
        r() * 0.3,
        0,
        0.94 + r() * 0.12,
      );
    if (far) {
      // what lies between the posts is one piece, or it would only flicker
      if (kind === STONES) put('wall', 0, 0.36, 0, 0.36, 0.76, long + 0.06, ROCK, 0, tilt, 0, 0, 0.96 + r() * 0.05);
      else if (kind === POLES) {
        post(0.95, 0.12, GREY[1]!);
        for (const h of [0.3, 0.62]) put('box', 0, h, 0, 0.08, 0.13, long, pick(GREY, r), 0, tilt);
      } else {
        post(0.74, 0.13, PALE[0]!);
        put('box', 0, 0.42, 0, 0.05, 0.5, long, pick(PALE, r), 0, tilt, 0, 0, 0.9);
      }
      continue;
    }
    if (kind === STONES) {
      for (let row = 0; row < 3; row++)
        put(
          'block',
          (r() - 0.5) * 0.06,
          0.06 + row * 0.2,
          (row % 2 ? 0.1 : -0.1) + (r() - 0.5) * 0.05,
          0.44 - row * 0.07 + r() * 0.05,
          0.22,
          long * (0.92 + r() * 0.2),
          pick(STONE, r),
          wait + row * 0.06,
          tilt,
          (r() - 0.5) * 0.14,
          (r() - 0.5) * 0.08,
          0.92 + r() * 0.16,
        );
      if (r() < 0.75)
        put(
          'block',
          0,
          0.68,
          0,
          0.34 + r() * 0.1,
          0.14,
          long * (0.8 + r() * 0.35),
          pick(STONE, r),
          wait + 0.2,
          tilt,
          (r() - 0.5) * 0.3,
          0,
          1,
        );
    } else if (kind === POLES) {
      // rails leaning between pairs of poles, as in the north
      for (const e of [-0.09, 0.09])
        put('trunk', e, (ya - yb) / 2 + 0.42, -run / 2, 0.08, 1.2, 0.08, pick(GREY, r), wait, 0, r() * 6, e * 0.5);
      for (let k = 0; k < 4; k++)
        put(
          'box',
          0,
          0.2 + k * 0.18,
          0,
          0.075,
          0.085,
          long * 1.45,
          pick(GREY, r),
          wait + 0.05 * k,
          tilt - 0.27 + (r() - 0.5) * 0.05,
          0,
          0,
          0.9 + r() * 0.2,
        );
    } else {
      const color = pick(PALE, r);
      post(0.72, 0.11, color);
      for (const h of [0.24, 0.52]) put('box', -0.03, h, 0, 0.045, 0.075, long, color, wait + 0.05, tilt);
      const n = Math.max(2, Math.round(run / 0.24));
      for (let k = 1; k < n; k++) {
        const t = k / n - 0.5;
        put(
          'box',
          0.02,
          (yb - ya) * t + 0.4 + (r() - 0.5) * 0.04,
          t * run,
          0.035,
          0.66,
          0.11,
          pick(PALE, r),
          wait + 0.1,
          0,
          0,
          (r() - 0.5) * 0.04,
        );
      }
    }
  }
}
/** Two stout posts and a gate that stands ajar */
function gateway(a: Pt, b: Pt, kind: number, wait: number, r: Rand) {
  const run = Math.hypot(b[0] - a[0], b[1] - a[1]),
    turn = Math.atan2(b[0] - a[0], b[1] - a[1]),
    wood = kind === PICKET ? PALE[0]! : '#94785c';
  for (const [p, e] of [
    [a, 1],
    [b, -1],
  ] as const) {
    frame(p[0], samp(H, ...p), p[1], turn);
    if (kind === STONES)
      for (let k = 0; k < 4; k++)
        put(
          'block',
          0,
          0.12 + k * 0.27,
          0,
          0.5 - (k % 2) * 0.05,
          0.27,
          0.46,
          pick(STONE, r),
          wait + k * 0.05,
          0,
          (r() - 0.5) * 0.1,
        );
    else put('stone', 0, 0.45, 0, 0.17, 1.2, 0.17, wood, wait);
    // each leaf hangs on its post and has swung inwards
    const w = Math.min(1.1, run / 2 - 0.1),
      open = e * 1.05;
    frame(p[0], samp(H, ...p), p[1], turn + open);
    for (const h of [0.26, 0.5, 0.74]) put('box', 0, h, (e * w) / 2, 0.05, 0.08, w, wood, wait + 0.15);
    put('box', 0.03, 0.5, (e * w) / 2, 0.04, 0.07, Math.hypot(w, 0.5), wood, wait + 0.2, -e * Math.atan2(0.5, w));
  }
}

/** The long way across an area */
function lengthwise(p: Pt[]) {
  const n = p.length,
    x = p.reduce((s, q) => s + q[0], 0) / n,
    z = p.reduce((s, q) => s + q[1], 0) / n;
  let a = 0,
    b = 0,
    c = 0;
  for (const q of p) {
    a += (q[0] - x) ** 2;
    b += (q[0] - x) * (q[1] - z);
    c += (q[1] - z) ** 2;
  }
  return { x, z, a: Math.atan2(2 * b, a - c) / 2 };
}
/** Visit points in rows inside an area: u along the rows */
function along(
  p: Pt[],
  gap: number,
  step: number,
  margin: number,
  fn: (x: number, z: number, row: number, a: number) => void,
  kept?: Rows,
) {
  const key = [gap, step, margin].join(),
    known = kept?.get(key);
  if (known) return known.forEach((q) => fn(...q));
  const spots: [number, number, number, number][] = [];
  const { x, z, a } = lengthwise(p),
    c = Math.cos(a),
    s = Math.sin(a),
    R = Math.max(...p.map((q) => Math.hypot(q[0] - x, q[1] - z)));
  for (let row = -Math.ceil(R / gap); row <= R / gap; row++)
    for (let u = -Math.ceil(R / step); u <= R / step; u++) {
      const px = x + c * u * step - s * row * gap,
        pz = z + s * u * step + c * row * gap;
      if (!within(p, px, pz) || edge(p, px, pz) < margin) continue;
      if (trodden(px, pz) > 40 || samp(W, px, pz) > samp(H, px, pz) - 0.05 || samp(H, px, pz) < 0.3) continue;
      if (st.houses.some((h) => outside(h, px, pz) < 0.5)) continue;
      spots.push([px, pz, row, a]);
    }
  kept?.set(key, spots);
  spots.forEach((q) => fn(...q));
}

/** From one row to the next */
const GAP = 0.72;
/** What stands on one spot: `g` is how far the land has come, and `t` how far across it the row is, from 0 to 1 */
type Plant = (r: Rand, g: Growth, t: number, shade: number) => void;
const [A, B] = [new Color(), new Color()],
  /** from one colour to another */
  blend = (a: string, b: string, k: number) =>
    A.set(a)
      .lerp(B.set(b), clamp(k, 0, 1))
      .getHex(),
  /** each a little before or after its neighbour, from 0 to 1 */
  tall = (g: Growth, luck: number) => clamp(g.grown * 1.3 - luck * 0.3, 0, 1),
  leafy = (r: Rand, k: number) => blend('#b4cf72', pick(LEAVES, r), k * 1.4);
const PLANTS: Record<Crop, Plant> = {
  wheat(r, g, t, s) {
    const cut = t < g.reaped,
      h = tall(g, r());
    for (const e of [-0.13, 0.13]) {
      const [x, z, y, gold, turn, luck] = [
        e + (r() - 0.5) * 0.1,
        (r() - 0.5) * 0.2,
        0.78 + r() * 0.2,
        pick(['#e6c777', '#dcb865', '#efd58c'], r),
        r() * 6,
        r(),
      ];
      // what is left stands there until it is ploughed under
      if (cut || (!h && t >= g.tilled)) put('straw', x, 0.02, z, 0.4, 0.17, 0.4, '#d8bd80', 0, 0, turn, 0, s);
      else if (h)
        put(
          ...(['straw', x, 0.05 * h, z, 0.3 + 0.2 * h, y * (0.12 + 0.88 * h), 0.3 + 0.2 * h] as const),
          blend('#8fb04f', gold, g.ripe * 1.4 - luck * 0.4),
          ...([0, 0, turn, 0, s] as const),
        );
    }
  },
  cabbage(r, g, t, s) {
    const h = tall(g, r()),
      k = (0.3 + r() * 0.1) * (0.3 + 0.7 * h),
      c = blend('#b4cf72', pick(['#9dc08a', '#8db37c', '#aecb98', '#a59ac0'], r), h),
      [a, b] = [r() * 6, r() * 6];
    if (!h || t < g.reaped) return;
    put('bud', 0, k * 0.47, 0, k * 1.35, k * 0.7, k * 1.35, c, 0, 0, a, 0, s * 0.85);
    if (h > 0.35) put('bud', 0, k * 0.7, 0, k * 0.85, k * 0.8, k * 0.85, c, 0, 0, b, 0, s * 1.15);
  },
  pumpkin(r, g, t, s) {
    const h = tall(g, r());
    if (!h || t < g.reaped) return;
    const k = 0.35 + 0.65 * h;
    for (let i = 0; i < 2; i++)
      put(
        ...(['bud', (r() - 0.5) * 0.4 * k, 0.13 * k, (r() - 0.5) * 0.4 * k, 0.34 * k, 0.2 * k, 0.34 * k] as const),
        ...([leafy(r, h), 0, 0, r() * 6, 0, s] as const),
      );
    const [has, x, z, c, a] = [
        r() < 0.5,
        (r() - 0.5) * 0.3,
        (r() - 0.5) * 0.3,
        pick(['#e9a45c', '#e2935a', '#f0b873'], r),
        r() * 6,
      ],
      big = clamp(g.grown * 2 - 1, 0, 1) * (0.55 + 0.45 * g.ripe);
    if (has && big > 0.1)
      put('bud', x, 0.2 * big, z, 0.36 * big, 0.3 * big, 0.36 * big, blend('#8fae5a', c, g.ripe * 1.5), 0, 0, a);
  },
  sunflower(r, g, t, s) {
    const h = tall(g, r()),
      full = 0.95 + r() * 0.35,
      [leaf, a] = [leafy(r, h), r() * 6];
    if (!h) return;
    // the stalks are left standing for a while
    if (t < g.reaped) {
      if (t >= g.carried) put('trunk', 0, 0.13, 0, 0.05, 0.26, 0.05, '#a89a62', 0, (a - 3) * 0.05);
      return;
    }
    const y = full * (0.12 + 0.88 * h),
      open = clamp(g.grown * 4 - 3, 0, 1),
      k = 0.35 + 0.65 * h;
    put('trunk', 0, y / 2, 0, 0.05, y, 0.05, blend('#84a35c', '#a89a62', g.ripe), 0);
    put('bud', 0.08 * k, y * 0.45, 0, 0.26 * k, 0.1, 0.18 * k, leaf, 0, 0, a, 0, s);
    if (h > 0.6 && open < 0.3) put('bud', 0, y, 0, 0.13, 0.13, 0.13, '#9dbb62', 0);
    if (open < 0.3) return;
    // heavy heads hang when they are ripe
    const nod = 1.2 + g.ripe * 0.9;
    put('cone', 0, y, 0.03, 0.42 * open, 0.07, 0.42 * open, blend('#f1cd62', '#c9a04e', g.ripe * 1.4 - 0.4), 0, nod);
    put('bud', 0, y + 0.015 - g.ripe * 0.05, 0.07, 0.17 * open, 0.13, 0.17 * open, '#8a6348', 0);
  },
};
/** Sheaves that lean on each other to dry */
function stook(r: Rand) {
  const a0 = r() * 6;
  put('cone', 0, 0.3, 0, 0.5, 0.66, 0.5, '#d9b868', 0, 0, a0);
  put('cyl', 0, 0.47, 0, 0.2, 0.07, 0.2, '#a9834a', 0);
  for (let i = 0; i < 4; i++) {
    const a = a0 + (i / 4) * 6.283,
      [x, z] = [Math.cos(a) * 0.08, Math.sin(a) * 0.08],
      c = pick(['#e6c777', '#dcb865', '#efd58c'], r);
    // the ears of each hang out to its own side
    put('straw', x, 0.36, z, 0.6, 0.62, 0.6, c, 0, Math.sin(a) * 0.35, a, -Math.cos(a) * 0.35);
  }
}

/** Rows with something growing in them, as it is at that time of the year. In a garden every row is something else. */
function rows(y: Yard, p: Pt[], garden: boolean, kept: Rows, stage: number) {
  const r = rng(y.s + 1),
    crop = cropOf(y.s),
    grain = !garden && crop === 'wheat',
    g = growthAt(stage),
    span = [Infinity, -Infinity];
  // plants stand a little apart in a big field, so that it does not use up all the parts
  const step = clamp(Math.sqrt(p.length) * 0.05, 0.42, 0.75);
  const spots: [number, number, number, number][] = [];
  along(
    p,
    GAP,
    garden ? 0.45 : step,
    0.55,
    (x, z, row, a) => {
      spots.push([x, z, row, a]);
      span[0] = Math.min(span[0]!, row);
      span[1] = Math.max(span[1]!, row);
    },
    kept,
  );
  const far = (row: number) => (row - span[0]!) / (span[1]! - span[0]! + 1);
  along(
    p,
    GAP,
    0.9,
    0.45,
    (x, z, row, a) => {
      const c = Math.cos(a) * 0.45,
        s = Math.sin(a) * 0.45,
        slope = Math.atan2(samp(H, x + c, z + s) - samp(H, x - c, z - s), 0.9),
        t = far(row),
        fresh = t < g.tilled && t >= g.sown,
        [earth, wide, tone] = [pick(EARTH, r), r() * 0.3, 0.94 + r() * 0.12];
      // corn hides its furrows, and there are none before the plough has been there
      if (grain && (g.grown > 0.55 || t >= g.tilled)) return;
      frame(x, samp(H, x, z), z, -a);
      // turned earth lies in clods, which rain and roots have evened out by the time something grows there
      const rough = clamp(1 - g.grown * 3, 0, 1);
      for (const e of [-0.23, 0.23])
        put(
          ...(['bud', e, 0, (r() - 0.5) * 0.1, 1.25, 0.24 + r() * 0.1 * rough, 0.46 + r() * 0.1] as const),
          ...([earth, wide, (r() - 0.5) * 0.5, (r() - 0.5) * 0.24, slope, tone * (fresh ? 0.84 : 0.97)] as const),
        );
    },
    kept,
  );
  spots.forEach(([x, z, row, a], i) => {
    // each has luck of its own, so that it stays the same plant all year
    const own = rng(y.s * 31 + i * 977);
    if (own() < 0.05) return;
    const t = far(row);
    frame(x, samp(H, x, z) + 0.06, z, -a);
    const kind = (((row + y.s) % 4) + 4) % 4;
    PLANTS[garden ? cropOf(kind === 2 ? 4 : kind) : crop](own, g, t, 0.92 + own() * 0.16);
    if (grain && t < g.reaped && t >= g.carried && row % 3 === 0 && i % Math.round(2.3 / step) === 0) stook(own);
  });
}

/** Between the rows of a field, from one end to the other */
export function furrows(p: Pt[]): [Pt, Pt][] {
  const rows = new Map<number, Pt[]>();
  along(p, GAP, 0.4, 0.8, (x, z, row, a) => {
    const q: Pt = [x - (Math.sin(a) * GAP) / 2, z + (Math.cos(a) * GAP) / 2];
    if (rows.has(row)) rows.get(row)!.push(q);
    else rows.set(row, [q]);
  });
  return [...rows].sort((a, b) => a[0] - b[0]).map(([, l]) => [l[0]!, l[l.length - 1]!]);
}
/** Where the trees of an orchard stand, more or less */
export function fruitTrees(p: Pt[]): Pt[] {
  const out: Pt[] = [];
  along(p, 2.5, 2.5, 0.9, (x, z) => out.push([x, z]));
  return out;
}
/** Fruit trees in rows, with a ladder and baskets among them when the fruit is picked */
function orchard(y: Yard, p: Pt[], stage: number) {
  const r = rng(y.s + 2),
    fruit = [
      ['#e2776a', '#ea9180'],
      ['#eec164', '#f2d084'],
      ['#b98ac0', '#c9a2cf'],
    ][y.s % 3]!;
  const { bloom, fruit: full, picked } = growthAt(stage),
    many = fruitTrees(p).length,
    picking = full > 0.9 && picked < 1;
  let n = 0;
  along(p, 2.5, 2.5, 0.9, (x0, z0) => {
    const x = x0 + (r() - 0.5) * 0.4,
      z = z0 + (r() - 0.5) * 0.4,
      s = 0.85 + r() * 0.3,
      white = pick(BLOSSOM, r),
      g = blend(pick(LEAVES, r), white, bloom * 0.8),
      left = n / many >= picked,
      w = n * 0.05;
    frame(x, samp(H, x, z), z, r() * 6);
    put('trunk', 0, 0.5 * s, 0, 0.24 * s, 1.3 * s, 0.24 * s, '#8b6b52', w, 0, 0, (r() - 0.5) * 0.12);
    put('leaf', 0, 1.6 * s, 0, 1.75 * s, 1.35 * s, 1.75 * s, g, w + 0.1);
    put('leaf', 0.45 * s, 1.35 * s, 0.2, 1.1 * s, 0.9 * s, 1.1 * s, g, w + 0.15, 0, 2, 0, 1.06);
    for (let k = 0; k < 9; k++) {
      const a = r() * 6.283,
        h = r() * 0.75,
        c = pick(fruit, r),
        k = bloom ? 0.3 * bloom : left && full > 0.1 ? 0.17 * (0.5 + 0.5 * full) : 0,
        at = [Math.cos(a) * 0.84 * s, (1.15 + h) * s, Math.sin(a) * 0.84 * s] as const;
      if (k) put('bud', ...at, k, k, k, bloom ? pick(BLOSSOM, r) : blend('#a3bd62', c, full * 1.6 - 0.6), w + 0.3);
    }
    if (n++ % 4 === 0 && picking) {
      for (const e of [-0.16, 0.16]) put('box', e, 0.8, 0.95, 0.05, 1.75, 0.05, '#b08c66', w + 0.3, -0.28);
      for (let k = 0; k < 5; k++) put('box', 0, 0.2 + k * 0.32, 1.12 - k * 0.092, 0.34, 0.05, 0.05, '#b08c66', w + 0.3);
    }
    if (n % 3 === 0 && picking) {
      put('cyl', 0.8, 0.14, 0.5, 0.4, 0.3, 0.4, '#b89468', w + 0.3);
      for (let k = 0; k < 4; k++)
        put('bud', 0.8 + (r() - 0.5) * 0.2, 0.31, 0.5 + (r() - 0.5) * 0.2, 0.17, 0.17, 0.17, pick(fruit, r), w + 0.35);
    }
  });
}
