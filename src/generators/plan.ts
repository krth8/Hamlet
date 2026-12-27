import { TALLER } from './marks';
import { boundsOf, curve, nearBox } from '../core/curves';
import {
  BOX,
  DOME,
  GABLE,
  LID,
  ONION,
  SPIRE,
  built,
  carryOf,
  crownOf,
  highOf,
  isAloft,
  onTop,
  outlineOf,
  roofAt,
  type Carry,
} from '../core/castle';
import { H, W, pathAt, samp } from '../core/grid';
import { clamp, mix, noise, rng } from '../core/math';
import { joined, local, outside } from '../core/terrain';
import type { House, Pt } from '../core/types';
import { st } from '../core/village';
import { grown } from '../core/yards';
import {
  BAKERY,
  BARN,
  CHAPEL,
  HOME,
  INN,
  JOINER,
  KEEP,
  MILL,
  PUB,
  SHOP,
  SMITHY,
  TRADES,
  WEAVER,
  isPub,
} from '../core/uses';
import { highs } from '../world/upper';
import { gradeOfHouse, guestsOf, roofed, shapeOf, strip, turretSize, type Shape } from './shape';
import { FH, STYLES } from './style';

/** Sides are numbered 0 +z, 1 +x, 2 -z, 3 -x. On a side, u runs to the right as seen from outside. */
export type Side = number;
export const onSide = (s: Side, x: number, z: number): [u: number, out: number] =>
  s === 0 ? [x, z] : s === 1 ? [-z, x] : s === 2 ? [-x, -z] : [z, -x];
export const offSide = (s: Side, u: number, out: number): Pt =>
  s === 0 ? [u, out] : s === 1 ? [out, -u] : s === 2 ? [-u, -out] : [-out, u];
export const world = (h: Pick<House, 'x' | 'z' | 'a'>, u: number, v: number): Pt => {
  const c = Math.cos(h.a),
    s = Math.sin(h.a);
  return [h.x + c * u + s * v, h.z - s * u + c * v];
};

/** The space a neighbour takes up, so that nothing is built where the two have grown together */
export type Block = Pick<House, 'x' | 'z' | 'a' | 'w' | 'd' | 'r'> & {
  top: number;
  rise: number;
  /** where it begins, if it does not stand on the ground */
  foot?: number;
};
export const inside = (b: Block, x: number, y: number, z: number) => {
  const o = outside(b, x, z);
  return (
    o < -0.05 &&
    y > (b.foot ?? -Infinity) &&
    y < b.top + b.rise * 0.9 * Math.min(1, (-2 * o) / (b.r ? b.r * 2 : Math.min(b.w, b.d)))
  );
};

/**
 * Everything decided about a building before a single part is placed: what it is, and how it answers to the paths,
 * water, slopes and neighbours around it. It is plain data, and the building is made again only when it changes.
 */
export interface Plan {
  shape: Shape;
  /** how well it does, see shape.ts */
  grade: number;
  /** where the middle of the house itself is, seen from the middle of its ground. `w` and `d` are its own, without `beside`. */
  at: Pt;
  /** what stands beside it on side `s`: `size` out from the wall, `within` of which is on its ground */
  beside: { s: Side; size: number; within: number } | null;
  /** walls that have something in front of them, floors `from` to `to` */
  shut: { s: Side; u: number; half: number; from: number; to: number }[];
  /** a covered walk along the first floor of a pub */
  gallery: { s: Side; u: number; w: number } | null;
  kind: 'shed' | 'cottage' | 'town' | 'barn' | 'hall' | 'tower';
  style: number;
  /** what it is used for, see core/uses. 0: a home like any other */
  use: number;
  /** for a part of a castle: its outline, how it ends on top, what it opens with and what carries it, see core/castle */
  part: {
    form: number;
    top: number;
    open: number;
    carry: Carry | null;
    /** it is up in the air, and nobody comes in from outside */
    aloft: boolean;
    /** a low roof on a shallow one leans on the wall behind it */
    leans: boolean;
    side: boolean;
    /** doors up on its walls, see world/upper */
    high: [t: number, u: number, y: number][];
  } | null;
  /** where the things of the trade stand, beside a wall */
  stall: { s: Side; u: number; wide: boolean; tables?: Pt[] } | null;
  /** the end of the ridge with the sails of a mill or the bell of a chapel */
  sail: 1 | -1;
  color: number;
  seed: number;
  /** how many times it has been painted anew */
  paint: number;
  w: number;
  d: number;
  r: number;
  n: number;
  /** 0: the ridge runs along the width. 1: along the depth */
  ridge: 0 | 1;
  rise: number;
  front: Side;
  doors: [s: Side, u: number][];
  /** a path goes through: 0 from side 0 to side 2, 1 from side 1 to side 3. `u` is across the passage */
  pass: { axis: 0 | 1; u: number; w: number } | null;
  /** how far the walls go down below the floor */
  base: number;
  stilts: boolean;
  /** sides with a jetty over the water */
  decks: Side[];
  wheel: { s: Side; u: number; y: number } | null;
  /** a wing with its own gable */
  wing: { s: Side; u: number; w: number; out: number; /** a floor higher than the house */ tall?: boolean } | null;
  lean: Side;
  oriel: { s: Side; u: number } | null;
  /** a balcony, or in the norse style a gallery along the whole side */
  balcony: Side;
  dormers: { e: 1 | -1; u: number }[];
  hip: number;
  porch: boolean;
  chimney: [x: number, z: number, top: number] | null;
  garden: Side;
  /** the woods are close */
  mossy: boolean;
  /** many neighbours */
  busy: boolean;
  /** the ground around it, as one number */
  ground: number;
  near: Block[];
}

export const styleOf = (h: House) => STYLES[h.k ?? 0] ?? STYLES[0]!;
/** Chances that stay the same however the house is stretched or moved */
const luck = (h: House) => {
  const r = rng(h.s * 7 + 13);
  return Array.from({ length: 16 }, r);
};
/** The house itself, without what stands beside it on its ground */
export function body(h: House, p: Pick<Plan, 'at' | 'w' | 'd'>): House {
  // walls of a castle are built in a frame of their own
  if (h.r || !p.at) return h;
  const [x, z] = world(h, ...p.at);
  return { ...h, x, z, w: p.w, d: p.d };
}
/** From the middle of the house to where its ground ends on a side */
export const edge = (p: Plan, s: Side) => p.r || (s % 2 ? p.w : p.d) / 2 + (p.beside?.s === s ? p.beside.within : 0);
/** All that a roof covers, seen from the middle of the house */
/** Where more tables can stand outside a pub, seen from the bar or the long table: beside it, and further out */
const ROUND: Record<'wide' | 'small', Pt[]> = {
  wide: [
    [2.9, 2.7],
    [-2.9, 2.7],
    [0, 4.6],
    [2.1, 4.7],
    [-2.1, 4.7],
  ],
  small: [
    [2.2, 1.7],
    [-2.2, 1.7],
    [0, 3.4],
    [2.1, 3.7],
    [-2.1, 3.7],
  ],
};
export function covered(p: Pick<Plan, 'shape' | 'beside' | 'w' | 'd'>) {
  const b = roofed(p.shape) ? p.beside : null;
  if (!b) return { x: 0, z: 0, w: p.w, d: p.d };
  const [x, z] = offSide(b.s, 0, b.size / 2);
  return { x, z, w: p.w + (b.s % 2 ? b.size : 0), d: p.d + (b.s % 2 ? 0 : b.size) };
}
const hallRise = (across: number) => clamp(across * 0.55, 1.4, 3.6);
/** How far the roof of a part of a castle goes up from its walls */
export function crest(h: House) {
  const small = h.r ? h.r * 2 : Math.min(h.w, h.d);
  switch (crownOf(h)) {
    case SPIRE:
      return small * (small < 3 ? 1.3 : 1.05) + 0.5;
    case DOME:
      return small * 0.5 + 0.55;
    case ONION:
      return small * 0.95 + 0.4;
    case GABLE:
      return hallRise(h.on?.at === 0 ? h.w : small);
  }
  return 0.6;
}
const riseOf = (h: House, v: number[]) => {
  if (h.u === KEEP) return crest(h);
  const s = styleOf(h);
  return h.r
    ? h.r * (s.name === 'tale' ? 2.9 : s.name === 'stone' ? 1.9 : 2.6)
    : Math.min(3.6, mix(...s.rise, v[0]!) * Math.min(h.w, h.d));
};
const wet = (x: number, z: number) => samp(H, x, z) < Math.max(0, samp(W, x, z)) - 0.02;

/** The smoke of a great hall comes out at one end of its ridge */
const hearthOf = (w: number, d: number, top: number): [number, number, number] =>
  w >= d ? [w * 0.32, 0.25, top + 0.75] : [0.25, d * 0.32, top + 0.75];

const PASS = 1.5,
  FAR = 99;
/** Doors where paths end at the house, and a passage where one goes through it */
function paths(h: House, length: (s: Side) => number) {
  const doors: [Side, number][] = [];
  let pass: Plan['pass'] = null,
    near: [d: number, s: Side, u: number] | null = null;
  const reach = Math.hypot(h.w, h.d) / 2 + 10;
  const side = ([x, z]: Pt): [Side, number] => {
    const a = Math.abs(x) - h.w / 2,
      b = Math.abs(z) - h.d / 2,
      s = b > a ? (z > 0 ? 0 : 2) : x > 0 ? 1 : 3;
    return [s, onSide(s, x, z)[0]];
  };
  for (const f of st.paths) {
    const p = curve(f.p, 0.3);
    if (!nearBox(boundsOf(p), h.x, h.z, reach)) continue;
    const out = p.map((q) => (Math.abs(q[0] - h.x) < reach && Math.abs(q[1] - h.z) < reach ? outside(h, ...q) : FAR));
    if (!out.some((o) => o < FAR)) continue;
    const l = (i: number) => local(h, ...p[i]!);
    let through = false;
    for (let i = 0; i < p.length; i++) {
      if (out[i]! > -0.25) continue;
      let j = i;
      while (j < p.length && out[j]! < 0) j++;
      while (i > 0 && out[i - 1]! < 0) i--;
      if (i > 0 && j < p.length) {
        const a = l(i),
          b = l(j - 1),
          axis = Math.abs(b[0] - a[0]) / h.w > Math.abs(b[1] - a[1]) / h.d ? 1 : 0,
          across = axis ? h.d : h.w,
          room = Math.max(0, across / 2 - PASS / 2 - 0.45);
        // only cutting a corner is not going through
        if (Math.abs(b[axis ? 0 : 1]! - a[axis ? 0 : 1]!) > (axis ? h.w : h.d) * 0.55) {
          pass ??= { axis, u: clamp((a[axis ? 1 : 0]! + b[axis ? 1 : 0]!) / 2, -room, room), w: PASS };
          through = true;
        }
      }
      i = j;
    }
    if (through) continue;
    for (const [end, before] of [
      [0, 6],
      [p.length - 1, p.length - 7],
    ] as const)
      if (out[end]! < 1.3) {
        // the last stretch may have been drawn under the wall, so look at where it came from
        const k = out[end]! < 0 ? out.findIndex((o, i) => o >= 0 && Math.abs(i - end) < 40) : end,
          [s, u] = side(l(k < 0 ? clamp(before, 0, p.length - 1) : k));
        if (!doors.some((d) => d[0] === s && Math.abs(d[1] - u) < 1.6)) doors.push([s, u]);
      }
    for (let i = 0; i < p.length; i++) if (!near || out[i]! < near[0]) near = [out[i]!, ...side(l(i))];
  }
  if (!doors.length) {
    if (pass) {
      const p = pass as NonNullable<Plan['pass']>,
        s = p.axis,
        len = length(s),
        u = p.axis ? -p.u : p.u;
      // beside the passage when there is room, otherwise round the corner
      const e = u > 0 ? -1 : 1,
        room = e > 0 ? len / 2 - u : len / 2 + u;
      if (room > PASS / 2 + 1.5) doors.push([s, u + e * (PASS / 2 + (room - PASS / 2) / 2)]);
      else doors.push([s + 1, 0]);
    } else if (near && near[0] < 9) doors.push([near[1], length(near[1]) > 3 ? near[2] * 0.4 : 0]);
    else doors.push([0, 0]);
  }
  for (const d of doors) {
    const room = Math.max(0, length(d[0]) / 2 - 0.75);
    d[1] = clamp(d[1], -room, room);
  }
  return { doors, pass };
}

/** How far towards the front something round stands from the middle of its wall */
export const roundAt = (w: number, d: number, s: Side, size: number) =>
  Math.max(0, (s % 2 ? d : w) / 2 - size / 1.3 + 0.1);

const blockOf = (o: House): Block => ({
  x: o.x,
  z: o.z,
  a: o.a,
  w: o.w,
  d: o.d,
  r: o.r,
  top: o.y + o.n * FH + (o.u === KEEP ? LID : o.r ? 1 : 0),
  // nothing slopes up into what stands on it
  rise: o.u === KEEP && onTop(o).length ? 0 : riseOf(o, luck(o)),
});
/** What stands on a flat roof has a door out to it, where there is room to walk */
function wayOut(h: House): [Side, number][] {
  const o = h.on?.at === 1 && built().find((q) => q.s === h.on!.on);
  if (!o) return [];
  const half = (s: Side) => h.r ?? (s % 2 ? h.w : h.d) / 2;
  return [0, 2, 1, 3]
    .filter((s) => outside(o, ...world(h, ...offSide(s, 0, half(s) + 1))) < -0.1)
    .slice(0, 1)
    .map((s): [Side, number] => [s, 0]);
}
/** The roof of a shallow part leans on the wall behind it, when that goes on far enough up */
function leans(h: House, top: number) {
  const o = top === SPIRE && outlineOf(h) === BOX && h.d < 3 && h.on?.at === 0 && built().find((q) => q.s === h.on!.on);
  return !!o && roofAt(h) < roofAt(o) - 0.5;
}
export function plan(whole: House, all: House[] = st.houses): Plan {
  let h = whole;
  const use = h.r && h.u !== KEEP ? 0 : h.u === HOME ? 0 : (h.u ?? h.t ?? 0),
    trade = TRADES.includes(use);
  const v = luck(h),
    s = styleOf(h),
    { odds } = s,
    r = h.r ?? 0,
    top = use === KEEP ? crownOf(h) : -1,
    aloft = use === KEEP && isAloft(h);
  let w = r ? r * 2 : h.w,
    d = r ? r * 2 : h.d;
  const box = r ? { ...h, w, d, r: undefined } : h,
    area = w * d,
    long = Math.max(w, d),
    span = Math.min(w, d),
    length = (q: Side) => (q % 2 ? d : w),
    half = (q: Side) => (q % 2 ? w : d) / 2;
  const others = all.filter((o) => o !== whole && Math.abs(o.x - h.x) < 26 && Math.abs(o.z - h.z) < 26),
    around = others.filter((o) => outside(o, h.x, h.z) < long / 2 + 9).length,
    busy = around >= 3,
    alone = !others.some((o) => outside(o, h.x, h.z) < 15),
    near = others.filter((o) => joined(whole, o)).map(blockOf);
  // what is further up in the same castle, but not what is only above it or below it
  if (use === KEEP)
    for (const o of st.aloft)
      if (o.s !== h.s && joined(whole, o) && o.y < roofAt(h) + 6 && roofAt(o) + 6 > h.y)
        near.push({ ...blockOf(o), foot: o.y - (o.on?.on === h.s && o.on.at ? 0.05 : 0) });
  const at = (q: Side, u: number, out: number) => world(h, ...offSide(q, u, half(q) + out)),
    floor = (q: Side, u: number, out: number) => samp(H, ...at(q, u, out)) - h.y;
  const fences = [...st.yards.filter((y) => !grown(y)), ...st.walls].flatMap((y) =>
    curve(y.p, 0.5).filter((p) => Math.abs(p[0] - h.x) < long + 4 && Math.abs(p[1] - h.z) < long + 4),
  );
  /** nothing in the way for an extension on this side */
  const clear = (q: Side, u: number, wide: number, out: number, water = false) =>
    [-0.5, 0, 0.5].every((k) =>
      [0.2, out].every((o) => {
        const p = at(q, u + k * wide, o);
        return (
          !others.some((x) => outside(x, ...p) < 0.5) &&
          pathAt(...p) < 70 &&
          !fences.some((f) => Math.hypot(f[0] - p[0], f[1] - p[1]) < 0.6) &&
          (water || !wet(...p)) &&
          floor(q, u + k * wide, o) > -0.7
        );
      }),
    );

  const { doors, pass } = aloft ? { doors: wayOut(h), pass: null } : paths(box as House, length);
  let front = !doors[0] ? (pass?.axis ?? 0) : doors[0][0];

  // water and slopes
  let soaked = 0,
    drop = 0.3;
  const wetSides: Side[] = [];
  let wheel: Plan['wheel'] = null;
  for (let q = 0; q < 4; q++) {
    let count = 0;
    for (const k of [-0.5, -0.25, 0, 0.25, 0.5]) {
      const u = k * length(q);
      drop = Math.max(drop, -floor(q, u, 0));
      if (wet(...at(q, u, -0.3))) soaked++;
      if (wet(...at(q, u, 1))) count++;
      const p = at(q, u * 0.7, 0.75),
        level = samp(W, ...p);
      if (!wheel && !r && Math.abs(k) < 0.5 && level > 0.05 && wet(...p) && length(q) > 2 && h.y - level < 1.5)
        if (!doors.some((o) => o[0] === q && Math.abs(o[1] - u * 0.7) < 1.9) && (!pass || pass.axis !== q % 2))
          wheel = { s: q, u: u * 0.7, y: level - h.y };
    }
    if (count > 2 && !others.some((x) => outside(x, ...at(q, 0, 1)) < 0.6)) wetSides.push(q);
  }
  const stilts = soaked >= 5 && !pass && use !== KEEP,
    onLake = (q: Side) => samp(W, ...at(q, 0, 1)) < 0.05,
    decks = stilts || h.y < 1.3 ? wetSides.filter((q) => onLake(q) && (!pass || pass.axis !== q % 2)) : [];

  const kind: Plan['kind'] = r
    ? 'tower'
    : use === BARN
      ? 'barn'
      : use
        ? 'cottage'
        : area < 7.5 && h.n === 1
          ? 'shed'
          : !busy && h.n === 1 && long > 6.2 && long / span > 1.5 && v[1]! < 0.7
            ? 'barn'
            : area > 34
              ? 'hall'
              : h.n > 2 || busy
                ? 'town'
                : 'cottage';

  // how it is put together: something may stand beside it, where there is room, and the house itself takes what is left
  let shape = shapeOf(h, use, STYLES.indexOf(s), kind),
    beside: Plan['beside'] = null;
  const shut: Plan['shut'] = [],
    at0: Pt = [0, 0],
    back = (front + 2) % 4,
    turn = v[4]! < 0.5 ? 1 : 3;
  for (const q of shape === 'catslide'
    ? [back]
    : shape === 'arcade' || shape === 'gallery'
      ? [front]
      : [(front + turn) % 4, (front + 4 - turn) % 4, back]) {
    const len = q % 2 ? w : d,
      want = strip(shape, len, q % 2 ? d : w);
    if (!want || beside) continue;
    const within = clamp(len - want.least, 0, want.size),
      more = want.size - within;
    if (
      pass ||
      stilts ||
      wetSides.includes(q) ||
      (doors.some((o) => o[0] === q) && shape !== 'arcade' && shape !== 'gallery')
    )
      continue;
    if (
      within < 0.35 ||
      others.some((o) => [-0.4, 0, 0.4].some((k) => outside(o, ...at(q, k * length(q), 0.2)) < 0.25))
    )
      continue;
    if (more > 0.05 && !clear(q, 0, length(q) * 0.85, more + 0.2)) continue;
    beside = { s: q, size: want.size, within };
  }
  if (strip(shape, 5, 5) && !beside) shape = 'plain';
  if (beside) {
    const { s: q, within } = beside,
      [x, z] = offSide(q, 0, -within / 2);
    at0[0] = x;
    at0[1] = z;
    const [cx, cz] = world(h, x, z);
    if (q % 2) w -= within;
    else d -= within;
    h = { ...h, x: cx, z: cz, w, d };
    if (wheel) wheel.u -= onSide(wheel.s, x, z)[0];
    for (const o of doors) {
      const room = Math.max(0, length(o[0]) / 2 - 0.75);
      let [lo, hi] = [-room, room];
      // the turret stands in the corner between these two
      if (shape === 'turret' && o[0] === front) {
        const e = onSide(front, ...offSide(q, 0, 1))[0];
        if (e > 0) hi = Math.max(lo, hi - turretSize(w, d) * 0.8);
        else lo = Math.min(hi, lo + turretSize(w, d) * 0.8);
      }
      o[1] = clamp(o[1] - onSide(o[0], x, z)[0], lo, hi);
    }
    const all = { s: q, u: 0, half: 99, from: 0, to: 99 };
    if (shape === 'catslide') shut.push(all);
    else if (shape === 'gallery') shut.push({ ...all, from: 1 });
    else if (shape === 'oven' || shape === 'kiln') {
      // it stands towards the front
      const u = onSide(q, ...offSide(front, 0, roundAt(w, d, q, beside.size)))[0];
      shut.push({ ...all, u, half: beside.size / 1.3 + 0.2, to: 0 }, { ...all, u, half: 0.75, from: 1 });
    } else if (shape === 'belfry') shut.push({ ...all, half: beside.size / 1.6 + 0.15 });
    else if (shape === 'glasshouse' || shape === 'boatshed') shut.push({ ...all, to: 0 });
    else if (shape === 'turret') {
      const R = beside.size / 0.7,
        e = onSide(front, ...offSide(q, 0, 1))[0];
      shut.push(
        { ...all, s: front, u: (e * length(front)) / 2, half: R + 0.1 },
        { ...all, u: (onSide(q, ...offSide(front, 0, 1))[0] * length(q)) / 2, half: R + 0.1 },
      );
    }
  }
  const cover = covered({ shape, beside, w, d }),
    plain = shape === 'plain';

  // in a crowd, houses that are nearly square turn their gables to the street
  const side: 0 | 1 = front % 2 ? 1 : 0,
    out: 0 | 1 = beside && beside.s % 2 ? 0 : 1,
    square = long / span < 1.3,
    ridge: 0 | 1 =
      top === GABLE
        ? h.on?.at === 0
          ? 1
          : w >= d
            ? 0
            : 1
        : shape === 'stepped' || shape === 'boatshed' || shape === 'glasshouse'
          ? ((1 - side) as 0 | 1)
          : shape === 'catslide' || shape === 'arcade' || shape === 'gallery' || shape === 'turret' || use === PUB
            ? side
            : beside
              ? out
              : plain && square && (busy ? v[2]! < 0.8 : v[2]! < 0.3)
                ? ((1 - side) as 0 | 1)
                : w >= d
                  ? 0
                  : 1,
    across = ridge ? cover.w : cover.d,
    rise =
      use === KEEP
        ? crest(h)
        : shape === 'gambrel'
          ? clamp(across * 0.66, 1.7, 2.7)
          : shape === 'forge'
            ? clamp(across * 0.46, 1.1, 1.9)
            : shape === 'stepped'
              ? clamp(across * 0.85, 1.6, 2.7)
              : r
                ? riseOf(h, v)
                : Math.min(
                    3.4,
                    mix(...s.rise, v[0]!) *
                      Math.min(
                        across,
                        shape === 'arcade' || shape === 'gallery' ? 4.6 : 9,
                        (ridge ? cover.d : cover.w) * 1.25,
                      ) *
                      (use === MILL || shape === 'glasshouse' ? 1.18 : 1),
                  ),
    along = ridge ? d : w,
    eaves: Side[] = ridge ? [1, 3] : [0, 2],
    ends: Side[] = ridge ? [0, 2] : [1, 3],
    free = (q: Side, u: number, half: number) =>
      !doors.some((o) => o[0] === q && Math.abs(o[1] - u) < half + 0.65) &&
      !(pass && pass.axis === q % 2 && Math.abs((q === 0 || q === 3 ? pass.u : -pass.u) - u) < half + 0.9) &&
      !(wheel && wheel.s === q) &&
      !(beside && beside.s === q);

  let wing: Plan['wing'] = null;
  const wide = clamp(along * 0.42, 2.1, 3);
  if (!r && !use && plain && kind !== 'shed' && along > 4.3 && v[3]! < odds.wing)
    for (const q of [front, ...eaves])
      for (const e of v[4]! < 0.5 ? [1, -1] : [-1, 1]) {
        const u = e * (along / 2 - wide / 2 - 0.25);
        if (!wing && eaves.includes(q) && free(q, u, wide / 2) && clear(q, u, wide, 1.3))
          wing = { s: q, u, w: wide, out: mix(0.6, 1.2, v[5]!) };
      }
  // a pub turns the gable of a taller part to the street, and has a gallery along the rest
  let gallery: Plan['gallery'] = null;
  if (use === PUB && !stilts && along > 3.4) {
    const wide = clamp(along * 0.44, 1.7, 2.7);
    for (const e of v[4]! < 0.5 ? [1, -1] : [-1, 1]) {
      const u = e * (along / 2 - wide / 2),
        rest = along - wide;
      if (wing || others.some((o) => outside(o, ...at(front, u, 0.3)) < 0.3)) continue;
      // the door makes way when it can
      const door = doors.find((o) => o[0] === front);
      if (door && !pass)
        door[1] = clamp(
          door[1],
          e > 0 ? -along / 2 + 0.7 : u + wide / 2 + 0.7,
          e > 0 ? u - wide / 2 - 0.7 : along / 2 - 0.7,
        );
      if (!free(front, u, wide / 2 - 0.1)) continue;
      wing = { s: front, u, w: wide, out: clear(front, u, wide, 0.9) ? 0.55 : 0.14, tall: true };
      if (h.n > 1 && rest > 1.5) gallery = { s: front, u: (-e * wide) / 2, w: rest };
    }
  }
  let lean: Side = -1;
  if (
    !r &&
    !use &&
    (plain || shape === 'gambrel') &&
    !stilts &&
    kind !== 'shed' &&
    v[6]! < odds.lean + (alone ? 0.2 : 0)
  )
    for (const q of [...ends, eaves.find((e) => e !== front)!])
      if (lean < 0 && q !== wing?.s && free(q, 0, length(q) * 0.36) && clear(q, 0, length(q) * 0.8, 1.6)) lean = q;

  const view = wetSides.find((q) => !(wheel?.s === q)) ?? front;
  let balcony: Side = -1;
  if (gallery) balcony = -1;
  else if (!r && h.n > 1 && s.name === 'norse' ? v[7]! < odds.gallery : wetSides.length > 0 && !r && h.n > 1)
    if (
      view !== wing?.s &&
      view !== lean &&
      view !== beside?.s &&
      shape !== 'arcade' &&
      shape !== 'gallery' &&
      !others.some((o) => outside(o, ...at(view, 0, 1)) < 0.4)
    )
      balcony = view;
  let oriel: Plan['oriel'] = null;
  if (!r && h.n > 1 && plain && !gallery && v[8]! < odds.oriel && balcony < 0)
    for (const q of [front, ...ends]) {
      const u = length(q) > 4 ? (v[9]! < 0.5 ? 1 : -1) * length(q) * 0.24 : 0;
      if (!oriel && q !== wing?.s && !others.some((o) => outside(o, ...at(q, u, 0.7)) < 0.3)) oriel = { s: q, u };
    }

  const hip =
    shape === 'oven'
      ? 0.42
      : shape === 'forge' && use === SMITHY
        ? 1
        : r || use || !(plain || shape === 'turret') || kind === 'shed'
          ? 0
          : v[10]! < odds.hip
            ? kind === 'hall'
              ? 1
              : 0.42
            : 0;
  const dormers: Plan['dormers'] = [];
  if (
    !r &&
    // cloth hangs all down the roof of a weaver
    ![CHAPEL, PUB, BAKERY, SMITHY, WEAVER].includes(use) &&
    kind !== 'shed' &&
    kind !== 'barn' &&
    rise > 1.35 &&
    v[11]! < (shape === 'gambrel' ? 0.9 : odds.dormer)
  ) {
    const room = (ridge ? cover.d : cover.w) - (hip ? span * 0.5 : 0.9) - (shape === 'turret' ? 1.2 : 0),
      n = clamp(Math.floor(room / 1.9), 0, 4);
    for (const q of eaves) {
      if (q !== front && (eaves.includes(front) || v[12]! < 0.4)) continue;
      const e = q < 2 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) / n - 0.5) * room;
        if (wing?.s === q && Math.abs(wing.u - e * u) < wing.w / 2 + 0.75) continue;
        if (n > 2 && i % 2 !== (v[13]! < 0.5 ? 0 : 1)) continue;
        if (shape === 'catslide' && q === beside?.s) continue;
        dormers.push({ e, u });
      }
    }
  }
  let chimney: Plan['chimney'] = null;
  if (!r && use !== CHAPEL && use !== KEEP && kind !== 'barn' && kind !== 'shed') {
    const e = v[14]! < 0.5 ? 1 : -1,
      gable = s.name === 'stone' && !hip && plain,
      x = gable ? e * (along / 2 - 0.36) : e * along * (hip ? 0.12 : 0.27),
      z = gable ? 0 : -span * 0.16 * (front === eaves[0] || !eaves.includes(front) ? 1 : -1),
      top = h.n * FH + rise + (s.name === 'tale' ? 0.75 : 0.85) + (TALLER[use] ?? 0);
    chimney = ridge ? [z + cover.x, -x + cover.z, top] : [x + cover.x, z + cover.z, top];
    if (beside && shape === 'oven') {
      const [cx, cz] = offSide(beside.s, 0, half(beside.s) + (beside.size / 1.3) * 0.3),
        [fx, fz] = offSide(front, 0, roundAt(w, d, beside.s, beside.size));
      chimney = [cx + fx, cz + fz, Math.max(4.7, h.n * FH + rise * 0.75)];
    }
    // over the hearth, see trade.ts
    if (beside && use === SMITHY)
      chimney = [...offSide(beside.s, -0.75, half(beside.s) + 0.45), top] as [number, number, number];
    // on the lower part, away from the tall one
    if (wing?.tall) {
      const [cx, cz] = offSide(front, -Math.sign(wing.u) * along * 0.33, -span * 0.16);
      chimney = [cx, cz, top];
    }
  }
  // what belongs to a trade stands where there is room, close to the door if possible
  let stall: Plan['stall'] = null;
  if (trade && !stilts) {
    const [ds, du] = doors[0] ?? [front, 0];
    const sides = [ds, (ds + 1) % 4, (ds + 3) % 4, (ds + 2) % 4],
      find = (wide: number, out: number, big: boolean) => {
        for (const q of sides)
          for (const u of q === ds
            ? [0.6 + wide * 0.8, -0.6 - wide * 0.8].map((e) => du + e).sort((a, b) => Math.abs(a) - Math.abs(b))
            : [0, length(q) * 0.3, -length(q) * 0.3]) {
            if (stall || wheel?.s === q || pass?.axis === q % 2 || beside?.s === q) continue;
            if (wing?.s === q && Math.abs(wing.u - u) < (wing.w + wide) / 2) continue;
            if (beside && Math.abs(u) + wide / 2 > length(q) / 2 + (shape === 'turret' ? -0.3 : 0.2)) continue;
            if (big && Math.abs(u) + wide / 2 > length(q) / 2 + 0.25) continue;
            if (doors.some((o) => o[0] === q && Math.abs(o[1] - u) < wide / 2 + 0.6)) continue;
            if (clear(q, u, wide, out) && (!big || clear(q, u, wide, out / 2))) stall = { s: q, u, wide: big };
          }
      };
    // under the roof that is there for it
    if (beside && (shape === 'forge' || shape === 'loft'))
      stall = { s: beside.s, u: 0, wide: use !== WEAVER && length(beside.s) > 2.9 };
    if (beside && (use === SHOP || use === INN)) {
      const room = length(front) / 2 - 1,
        u = du > 0 ? du - 1.75 : du + 1.75;
      if (Math.abs(u) <= room + 0.15) stall = { s: front, u, wide: false };
    }
    // some want a roof over the place where they work, or room for tables, and make do with less where there is none
    if (use === PUB) find(3.2, 3.6, true);
    if (!stall && (use === SMITHY || use === JOINER)) find(3, 2.2, true);
    if (!stall) find(2, 2, false);
    // a large pub has more tables outside, where there is room for them
    const o = stall as Plan['stall'];
    if (o && isPub(use)) {
      const fits = ([x, z]: Pt) =>
        Math.abs(o.u + x) < length(o.s) / 2 + 2 &&
        !doors.some((d) => d[0] === o.s && Math.abs(d[1] - o.u - x) < 1.4) &&
        clear(o.s, o.u + x, 1.7, z + 0.9) &&
        clear(o.s, o.u + x, 1.7, z - 0.8);
      o.tables = (o.wide ? ROUND.wide : ROUND.small)
        .filter(fits)
        .slice(0, Math.max(0, Math.floor((guestsOf(h, use) - 5) / 5)));
    }
  }
  const end = (e: 1 | -1) => at(ridge ? (e > 0 ? 2 : 0) : e > 0 ? 1 : 3, 0, 1.2),
    room = (e: 1 | -1) => Math.min(9, ...others.map((o) => outside(o, ...end(e)))),
    sail: Plan['sail'] =
      shape === 'belfry' && beside
        ? beside.s === (ridge ? 2 : 1)
          ? 1
          : -1
        : use === MILL
          ? room(1) >= room(-1)
            ? 1
            : -1
          : ends.includes(front)
            ? front === (ridge ? 2 : 1)
              ? 1
              : -1
            : v[14]! < 0.5
              ? 1
              : -1;
  let garden: Side = -1;
  if (alone && !trade && use !== KEEP && !r && !stilts)
    for (const q of [1, 3, 2, 0].map((k) => (k + front) % 4))
      if (
        garden < 0 &&
        q !== lean &&
        q !== wing?.s &&
        q !== beside?.s &&
        !doors.some((o) => o[0] === q) &&
        !(wheel?.s === q)
      )
        if (clear(q, 0, length(q) * 0.9, 3)) garden = q;

  let ground = 7;
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      const p = world(h, (i / 6) * (w + 5), (j / 6) * (d + 5));
      ground = (Math.imul(ground, 31) + Math.round(samp(H, ...p) * 25 - h.y * 25)) | 0;
    }
  const trees = st.trees.filter(
    (t) => Math.abs(t[0] - h.x) < long / 2 + 3.5 && Math.abs(t[1] - h.z) < long / 2 + 3.5,
  ).length;
  return {
    shape,
    grade: use && use !== KEEP ? gradeOfHouse(whole) : 0,
    at: at0,
    beside,
    shut,
    gallery,
    kind,
    style: STYLES.indexOf(s),
    use,
    part:
      use === KEEP
        ? {
            form: outlineOf(h),
            top,
            open: h.open ?? 0,
            carry: aloft ? carryOf(h) : null,
            aloft,
            leans: leans(h, top),
            side: h.on?.at === 0,
            high: highs.get(h.s) ?? [],
          }
        : null,
    stall,
    sail,
    color: h.c % 4,
    seed: h.s,
    paint: h.q ?? 0,
    w,
    d,
    r,
    n: h.n,
    ridge,
    rise,
    front,
    doors,
    pass: r ? null : pass,
    base: aloft ? 0 : Math.min(6, drop + 0.3),
    stilts,
    decks: aloft ? [] : decks,
    wheel: use === KEEP ? null : wheel,
    wing,
    lean,
    oriel,
    balcony,
    dormers,
    hip,
    porch:
      !r &&
      shape !== 'arcade' &&
      shape !== 'gallery' &&
      (!use || use === CHAPEL) &&
      !busy &&
      v[15]! < odds.porch &&
      !stilts,
    chimney: top === GABLE && !aloft ? hearthOf(w, d, highOf(h) + rise) : chimney,
    garden,
    mossy: trees > 3 || noise(h.x * 0.1, h.z * 0.1) > 0.7,
    busy,
    ground,
    near,
  };
}
