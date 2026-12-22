import { hash, mix, noise, ss } from './math';
import type { Pt, Stroke } from './types';

/** Half the size of the finest ring of wild land around the start area */
export const NEAR = 84;
/** Distance between corners of the land beyond that ring */
export const COARSE = 56 / 18;

const fbm = (x: number, z: number) =>
  noise(x, z) * 0.55 + noise(x * 2.1 + 5, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3 + 9) * 0.15;

/** The landscapes to choose between. The clearing is the first there was, and has only one shape. */
export const CLEARING = 0,
  MOUNTAINS = 1,
  VALLEY = 2,
  FIELDS = 3;
/** Which landscape, and a number that gives each its own turns of the river and shapes of the hills */
export type Land = [kind: number, seed: number];
export let land: Land = [CLEARING, 0];
/** Valleys with a higher number than this end in a waterfall. The older ones stay as they were when people settled there. */
export const NEWER = 1e5;
/** Grows each time the landscape is another, so that whatever was worked out from it can be forgotten */
export let era = 0;
/** Turns of the river and the like, 0 to a whole turn */
let turns: number[] = [];
/** Where in the noise this landscape lies */
let [ox, oz] = [0, 0];
export function setLand([kind, seed]: Land) {
  if (kind === land[0] && seed === land[1]) return;
  land = [kind, seed];
  era++;
  turns = Array.from({ length: 8 }, (_, i) => hash(seed, 40 + i) * 6.283);
  [ox, oz] = kind ? [hash(seed, 1) * 700, hash(seed, 2) * 700] : [0, 0];
}
/** Noise that belongs to this landscape */
const own = (x: number, z: number, f: number, k: number) => noise((x + ox) * f + k * 17, (z + oz) * f + k * 31);
const broad = (x: number, z: number, f: number, k: number) =>
  own(x, z, f, k) * 0.6 + own(x, z, f * 2.2, k + 1) * 0.28 + own(x, z, f * 4.7, k + 2) * 0.12;
/** Noise lies in squares. Seen turned and pulled about, the squares cannot be made out. */
function loose(x: number, z: number, f: number, k: number) {
  const u = x + 34 * (own(z, x, 0.014, k + 3) - 0.5) + 12 * (own(z, x, 0.041, k + 5) - 0.5),
    v = z + 34 * (own(x, z, 0.014, k + 4) - 0.5) + 12 * (own(x, z, 0.041, k + 6) - 0.5);
  return own(u * 0.8 - v * 0.6, u * 0.6 + v * 0.8, f, k);
}
const crest = (v: number) => 1 - Math.abs(v * 2 - 1);

/* ---- mountains: a high meadow by a tarn, with shelves to build on going up to the peaks ---- */
/** The tarn lies this way from the middle, and the brook that feeds it comes from further off the same way */
const tarn = () => 3.6 + (turns[0]! / 6.283) * 2.2,
  AWAY = 45;
function mountains(x: number, z: number): number {
  const r = Math.hypot(x, z),
    up = ss(24, 175, r + (own(x, z, 0.016, 1) - 0.5) * 70),
    /** passes between the peaks, that wind outwards */
    pass = 1 - ss(0.02, 0.15, Math.abs(loose(x, z, 0.0075, 3) - 0.5)),
    ridge = crest(loose(x, z, 0.0115, 5)),
    rough = crest(loose(x, z, 0.029, 6));
  let h = 1.2 + (own(x, z, 0.19, 7) - 0.5) * 0.6;
  h += up * (13 + 74 * ridge ** 2 * (0.6 + 0.4 * rough) + 9 * rough) * (1 - 0.72 * pass);
  // shelves
  const t = h / 7,
    k = t - Math.floor(t),
    level = 7 * (Math.floor(t) + ss(0.5, 0.95, k)) + 1.2;
  h = mix(h, level, 0.78 * ss(3, 7, h) * (1 - ss(28, 46, h)));
  const a = tarn(),
    d = Math.hypot(x - Math.cos(a) * AWAY, (z - Math.sin(a) * AWAY) * 1.15) + (own(x, z, 0.07, 8) - 0.5) * 9;
  return mix(-2.6, h, ss(11, 23, d));
}

/* ---- valley: a river along the bottom, and brooks that come down to it from both sides ---- */
const bend = (z: number) =>
    -22 +
    15 * (Math.sin(z * 0.022 + turns[1]!) - Math.sin(turns[1]!)) +
    6 * (Math.sin(z * 0.05 + turns[2]!) - Math.sin(turns[2]!)),
  lean = (z: number) => 0.33 * Math.cos(z * 0.022 + turns[1]!) + 0.3 * Math.cos(z * 0.05 + turns[2]!);
/** Side of the river, and where the brook meets it. The one on the near side runs just outside the first tile. */
const BROOKS = [
  [1, -35],
  [1, 62],
  [-1, -66],
  [-1, 24],
] as const;
const LONG = 82;
/** Where a brook is when it is `u` away from the river */
const brookAt = (k: number, u: number) =>
  BROOKS[k]![1] -
  u * 0.28 +
  Math.min(1, u / 20) * (5 * Math.sin(u * 0.085 + turns[3 + k]!) + 2 * Math.sin(u * 0.19 + turns[4]!));
/** At the head of the valley a stream comes over a great wall: where that stands, how high it is, and the pool below */
const WALL = -168,
  DROP = 34,
  POOL = 9;
/** How far beside the waterfall a place is, and how far in from the edge of the wall, that curves around the pool */
const fromFall = (x: number, z: number) => {
  const side = x - bend(WALL);
  return [side, WALL + side * side * 0.012 + (own(x, 0, 0.05, 13) - 0.5) * 9 * ss(6, 16, Math.abs(side)) - z] as const;
};
/** The course of the stream that falls, from the heights down to the pool */
const fallAt = (t: number): Pt => [
  bend(WALL) + Math.min(1, Math.max(0, t - 6) / 20) * 5 * Math.sin(t * 0.09),
  WALL - t,
];
function valley(x: number, z: number): number {
  const off = x - bend(z),
    // it opens into a lake one way, and ends among peaks the other
    lake = ss(130, 240, z),
    head = ss(172, 285, -z),
    d = mix(Math.abs(off) / Math.hypot(1, lean(z)), 230, head),
    side = d + (own(x, z, 0.017, 1) - 0.5) * 34 * ss(20, 60, d),
    ridge = crest(loose(x, z, 0.0098, 3)),
    rough = crest(loose(x, z, 0.03, 4));
  let h = 1.1 + (own(x, z, 0.17, 5) - 0.5) * 0.6 + 0.018 * d;
  h += ss(38, 112, side) * (15 + 12 * broad(x, z, 0.02, 6)) * (1 - 0.45 * lake);
  h += ss(95, 235, side) * (8 + 56 * ridge ** 2 * (0.65 + 0.35 * rough) + 8 * rough) * (1 - 0.6 * lake);
  // each brook has made its own little ravine
  if (d < LONG + 20)
    for (let k = 0; k < BROOKS.length; k++) {
      if (off * BROOKS[k]![0] < 0) continue;
      const u = Math.abs(off),
        e = Math.abs(z - brookAt(k, u));
      if (e < 11 && u > 25)
        h -=
          (1 - ss(0.5, 11, e)) *
          (1 - ss(LONG - 8, LONG + 14, u)) *
          Math.max(0, Math.min(3.4, h - 1.6 - 0.07 * (u - 25)));
    }
  const w = 4.6 + 1.6 * own(x, z, 0.03, 9) + 70 * lake;
  h = mix(-1.7 - 2 * lake, h, ss(w * 0.55, w + 4.5, d));
  if (z > WALL + 45 || land[1] <= NEWER) return h;
  const [aside, t] = fromFall(x, z),
    far = Math.abs(aside),
    // open ground before the wall, and a high valley behind it
    before = Math.min(h, 1.3 + 0.05 * far),
    // the wall is made of blocks, each as wide as the water. They stand further out or in, and have a ledge of their own.
    block = Math.round(aside / 7),
    mine = (k: number) => (block ? hash(block + 50, land[1] + k) : [0, 0.8, 0.75][k]!),
    in1 = t - 6 * mine(0),
    share = 0.3 + 0.55 * mine(1),
    ledge = 2 + 9 * mine(2),
    behind =
      1.3 +
      DROP * (share * ss(-0.4, 1.4, in1) + (1 - share) * ss(ledge, ledge + 1.6, in1)) +
      0.14 * Math.max(0, t - 13) +
      0.5 * Math.max(0, far - 7) * ss(8, 22, t),
    pool = Math.hypot(aside, t + POOL * 0.8);
  h = mix(
    h,
    t < -0.5 ? before : behind,
    ss(66, 24, far + (own(x, z, 0.05, 14) - 0.5) * 22) * ss(-45, -30, t) * ss(95, 60, t),
  );
  return mix(-1.9, h, ss(POOL * 0.6, POOL + 1.5, pool) * (t > 0 ? 0 : 1) + (t > 0 ? 1 : 0));
}

/* ---- fields: wide, gentle land with hedgerows ---- */
function fields(x: number, z: number): number {
  const r = Math.hypot(x, z),
    far = ss(170, 380, r + (own(x, z, 0.012, 1) - 0.5) * 120);
  let h = 1.9 + (broad(x, z, 0.013, 2) - 0.44) * 9;
  h = Math.max(h, 0.75 + (h - 0.75) * 0.25);
  h += far * (3 + 22 * own(x, z, 0.009, 4) ** 1.5);
  // one slow river that winds past the first tile, and a pond here and there
  const c = Math.cos(turns[0]!),
    s = Math.sin(turns[0]!),
    p = x * c + z * s,
    wind = (f: number, k: number) => Math.sin(p * f + turns[k]!) - Math.sin(turns[k]!),
    river = Math.abs(z * c - x * s - 38 - 30 * wind(0.013, 1) - 9 * wind(0.036, 2)),
    pond = ss(0.8, 0.87, own(x, z, 0.03, 8)) * (1 - far),
    wet = Math.max(1 - ss(2.4, 9, river), pond) * ss(20, 40, r);
  return mix(mix(h, -1.3, wet), 1.15 + (own(x, z, 0.17, 5) - 0.5) * 0.4, 1 - ss(16, 46, r));
}
/** Rows of trees around fields that lie like uneven bricks */
function hedge(x: number, z: number) {
  const a = 0.25 + turns[3]! / 9,
    [c, s] = [Math.cos(a), Math.sin(a)],
    u = (x * c + z * s) / 38 + (own(x, z, 0.011, 9) - 0.5) * 1.1,
    v = (z * c - x * s) / 27 + (own(x, z, 0.011, 10) - 0.5) * 1.1,
    row = Math.floor(v),
    edge = (t: number, size: number) => Math.abs(t - Math.round(t)) * size,
    d = Math.min(edge(v, 27), edge(u + row * 0.37, 38));
  return (1 - ss(1.7, 2.9, d)) * ss(0.3, 0.4, own(x, z, 0.045, 11));
}

/** Which way to stand to see the best of it: up the valley, or over the water */
export const outlook = () => {
  const [kind] = land,
    a = kind === FIELDS ? turns[0]! + Math.PI / 2 : tarn();
  return kind === VALLEY ? 0.12 : kind === CLEARING ? 0.55 : Math.atan2(-Math.cos(a), -Math.sin(a));
};
/** Brooks that belong to the landscape, from their spring down to the water. Wide ones have a `w`. */
export function brooks(): Pick<Stroke, 'p' | 'k' | 'w'>[] {
  const [kind] = land;
  if (kind === VALLEY)
    return [
      ...BROOKS.map(([side], k) => ({
        p: Array.from({ length: 13 }, (_, i): Pt => {
          const u = LONG - (i * (LONG - 2)) / 12,
            z = brookAt(k, u);
          // the river bends too, so look for the place that is this far from it
          return [bend(z) + side * u, z];
        }),
      })),
      ...(land[1] > NEWER ? [{ p: Array.from({ length: 15 }, (_, i) => fallAt(50 - i * 4)), k: 2, w: 1.3 }] : []),
    ];
  if (kind === MOUNTAINS) {
    const a = tarn(),
      [c, s] = [Math.cos(a), Math.sin(a)];
    return [
      {
        p: Array.from({ length: 9 }, (_, i): Pt => {
          const u = AWAY + 68 - i * 7.6,
            w = Math.min(1, (u - AWAY) / 25) * 7 * Math.sin(u * 0.1 + turns[1]!);
          return [c * u - s * w, s * u + c * w];
        }),
      },
    ];
  }
  return [];
}

/** 0 where the land is gentle, 1 in the mountains */
export const alpine = (x: number, z: number) =>
  land[0] === CLEARING
    ? peaks(x, z)
    : land[0] === MOUNTAINS
      ? ss(60, 190, Math.hypot(x, z))
      : land[0] === VALLEY
        ? Math.max(ss(95, 220, Math.abs(x - bend(z))), land[1] > NEWER ? ss(WALL + 14, WALL - 2, z) : 0)
        : 0;
const peaks = (x: number, z: number) => ss(130, 330, Math.hypot(x, z) + (noise(x * 0.012 + 3, z * 0.012) - 0.5) * 150);

/**
 * Height of the untouched landscape at any point. It is a pure function, so land can be generated anywhere, at any
 * detail and in any order, and always fits together. Water stands at 0.
 */
export function wild(x: number, z: number): number {
  const [kind] = land;
  return kind === MOUNTAINS
    ? mountains(x, z)
    : kind === VALLEY
      ? valley(x, z)
      : kind === FIELDS
        ? fields(x, z)
        : clearing(x, z);
}
function clearing(x: number, z: number): number {
  const r = Math.hypot(x, z),
    far = peaks(x, z);
  let h = 1.5 + (fbm(x * 0.021 + 40, z * 0.021) - 0.42) * 11;
  // lakes in the hollows
  h -= 6 * ss(0.6, 0.76, noise(x * 0.017 + 71, z * 0.017 + 13)) * (1 - far);
  // a river wherever slow noise crosses its middle value
  const line = Math.abs(
    noise(x * 0.0105 + 21.3, z * 0.0105 + 8.7) * 0.8 + noise(x * 0.034, z * 0.034 + 50) * 0.2 - 0.5,
  );
  h = mix(h, -1.3, (1 - ss(0.012, 0.075, line)) * (1 - far));
  if (far > 0) {
    const ridge = 1 - Math.abs(noise(x * 0.0085 + 11, z * 0.0085) * 2 - 1),
      rough = 1 - Math.abs(noise(x * 0.027, z * 0.027 + 31) * 2 - 1);
    h += far * (6 + 62 * ridge ** 2 * (0.65 + 0.35 * rough) + 7 * rough + 4 * fbm(x * 0.08, z * 0.08));
  }
  // calm meadow to start building on
  return mix(h, 1.1 + (noise(x * 0.2, z * 0.2 + 40) - 0.5) * 0.5, 1 - ss(15, 40, r));
}

/** How wooded a place is, 0 to 1 */
export function wooded(x: number, z: number): number {
  const [kind] = land,
    v = own(x, z, 0.028, 0),
    thick = kind
      ? v * 0.7 + own(x, z, 0.09, 12) * 0.3
      : noise(x * 0.028 + 90, z * 0.028 + 4) * 0.7 + noise(x * 0.09, z * 0.09 + 60) * 0.3;
  if (kind === FIELDS) return Math.max(hedge(x, z), ss(0.62, 0.72, thick));
  // the bottom of the valley is left open for the village
  if (kind === VALLEY) return ss(0.36, 0.54, thick) * ss(34, 62, Math.abs(x - bend(z)));
  return ss(0.44, 0.6, thick + 0.1 * alpine(x, z));
}

/** Heights over a square, `cells` + 1 nodes a side */
export function wildGrid(cx: number, cz: number, size: number, cells: number) {
  const n = cells + 1,
    out = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) out[j * n + i] = wild(cx + (i / cells - 0.5) * size, cz + (j / cells - 0.5) * size);
  return out;
}
