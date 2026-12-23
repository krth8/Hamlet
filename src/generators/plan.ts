import { TALLER } from './marks';
import { curve } from '../core/curves';
import { H, W, pathAt, samp } from '../core/grid';
import { clamp, mix, noise, rng } from '../core/math';
import { joined, local, outside } from '../core/terrain';
import type { House, Pt } from '../core/types';
import { st } from '../core/village';
import { grown } from '../core/yards';
import { BARN, CHAPEL, HOME, JOINER, KEEP, MILL, PUB, SMITHY, TRADES } from '../core/uses';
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
export type Block = Pick<House, 'x' | 'z' | 'a' | 'w' | 'd' | 'r'> & { top: number; rise: number };
export const inside = (b: Block, x: number, y: number, z: number) => {
  const o = outside(b, x, z);
  return o < -0.05 && y < b.top + b.rise * 0.9 * Math.min(1, (-2 * o) / (b.r ? b.r * 2 : Math.min(b.w, b.d)));
};

/**
 * Everything decided about a building before a single part is placed: what it is, and how it answers to the paths,
 * water, slopes and neighbours around it. It is plain data, and the building is made again only when it changes.
 */
export interface Plan {
  kind: 'shed' | 'cottage' | 'town' | 'barn' | 'hall' | 'tower';
  style: number;
  /** what it is used for, see core/uses. 0: a home like any other */
  use: number;
  /** where the things of the trade stand, beside a wall */
  stall: { s: Side; u: number; wide: boolean } | null;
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
  wing: { s: Side; u: number; w: number; out: number } | null;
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
const riseOf = (h: House, v: number[]) => {
  const s = styleOf(h);
  return h.r
    ? h.r * (s.name === 'tale' ? 2.9 : s.name === 'stone' ? 1.9 : 2.6)
    : Math.min(3.6, mix(...s.rise, v[0]!) * Math.min(h.w, h.d));
};
const wet = (x: number, z: number) => samp(H, x, z) < Math.max(0, samp(W, x, z)) - 0.02;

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

export function plan(h: House, all: House[] = st.houses): Plan {
  const use = h.r ? 0 : h.u === HOME ? 0 : (h.u ?? h.t ?? 0),
    trade = TRADES.includes(use);
  const v = luck(h),
    s = styleOf(h),
    { odds } = s,
    r = h.r ?? 0,
    w = r ? r * 2 : h.w,
    d = r ? r * 2 : h.d,
    box = r ? { ...h, w, d, r: undefined } : h,
    area = w * d,
    long = Math.max(w, d),
    span = Math.min(w, d),
    length = (q: Side) => (q % 2 ? d : w),
    half = (q: Side) => (q % 2 ? w : d) / 2;
  const others = all.filter((o) => o !== h && Math.abs(o.x - h.x) < 26 && Math.abs(o.z - h.z) < 26),
    around = others.filter((o) => outside(o, h.x, h.z) < long / 2 + 9).length,
    busy = around >= 3,
    alone = !others.some((o) => outside(o, h.x, h.z) < 15),
    near = others
      .filter((o) => joined(h, o))
      .map((o): Block => ({
        x: o.x,
        z: o.z,
        a: o.a,
        w: o.w,
        d: o.d,
        r: o.r,
        top: o.y + o.n * FH + (o.r ? 1 : 0),
        rise: riseOf(o, luck(o)),
      }));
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

  const { doors, pass } = paths(box as House, length),
    front = pass && doors.length < 1 ? pass.axis : doors[0]![0];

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

  // in a crowd, houses that are nearly square turn their gables to the street
  const square = long / span < 1.3,
    ridge: 0 | 1 = square && (busy ? v[2]! < 0.8 : v[2]! < 0.3) ? (front % 2 ? 0 : 1) : w >= d ? 0 : 1,
    rise = use === KEEP ? 0.6 : riseOf(h, v),
    along = ridge ? d : w,
    eaves: Side[] = ridge ? [1, 3] : [0, 2],
    ends: Side[] = ridge ? [0, 2] : [1, 3],
    free = (q: Side, u: number, half: number) =>
      !doors.some((o) => o[0] === q && Math.abs(o[1] - u) < half + 0.65) &&
      !(pass && pass.axis === q % 2 && Math.abs((q === 0 || q === 3 ? pass.u : -pass.u) - u) < half + 0.9) &&
      !(wheel && wheel.s === q);

  let wing: Plan['wing'] = null;
  const wide = clamp(along * 0.42, 2.1, 3);
  if (!r && !use && kind !== 'shed' && along > 4.3 && v[3]! < odds.wing)
    for (const q of [front, ...eaves])
      for (const e of v[4]! < 0.5 ? [1, -1] : [-1, 1]) {
        const u = e * (along / 2 - wide / 2 - 0.25);
        if (!wing && eaves.includes(q) && free(q, u, wide / 2) && clear(q, u, wide, 1.3))
          wing = { s: q, u, w: wide, out: mix(0.6, 1.2, v[5]!) };
      }
  let lean: Side = -1;
  if (!r && !use && !stilts && kind !== 'shed' && v[6]! < odds.lean + (alone ? 0.2 : 0))
    for (const q of [...ends, eaves.find((e) => e !== front)!])
      if (lean < 0 && q !== wing?.s && free(q, 0, length(q) * 0.36) && clear(q, 0, length(q) * 0.8, 1.6)) lean = q;

  const view = wetSides.find((q) => !(wheel?.s === q)) ?? front;
  let balcony: Side = -1;
  if (!r && h.n > 1 && s.name === 'norse' ? v[7]! < odds.gallery : wetSides.length > 0 && !r && h.n > 1)
    if (view !== wing?.s && view !== lean && !others.some((o) => outside(o, ...at(view, 0, 1)) < 0.4)) balcony = view;
  let oriel: Plan['oriel'] = null;
  if (!r && h.n > 1 && v[8]! < odds.oriel && balcony < 0)
    for (const q of [front, ...ends]) {
      const u = length(q) > 4 ? (v[9]! < 0.5 ? 1 : -1) * length(q) * 0.24 : 0;
      if (!oriel && q !== wing?.s && !others.some((o) => outside(o, ...at(q, u, 0.7)) < 0.3)) oriel = { s: q, u };
    }

  const hip = r || use || kind === 'shed' ? 0 : v[10]! < odds.hip ? (kind === 'hall' ? 1 : 0.42) : 0;
  const dormers: Plan['dormers'] = [];
  if (!r && use !== CHAPEL && kind !== 'shed' && kind !== 'barn' && rise > 1.35 && v[11]! < odds.dormer) {
    const room = along - (hip ? span * 0.5 : 0.9),
      n = clamp(Math.floor(room / 1.9), 0, 4);
    for (const q of eaves) {
      if (q !== front && (eaves.includes(front) || v[12]! < 0.4)) continue;
      const e = q < 2 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) / n - 0.5) * room;
        if (wing?.s === q && Math.abs(wing.u - e * u) < wing.w / 2 + 0.75) continue;
        if (n > 2 && i % 2 !== (v[13]! < 0.5 ? 0 : 1)) continue;
        dormers.push({ e, u });
      }
    }
  }
  let chimney: Plan['chimney'] = null;
  if (!r && use !== CHAPEL && use !== KEEP && kind !== 'barn' && kind !== 'shed') {
    const e = v[14]! < 0.5 ? 1 : -1,
      gable = s.name === 'stone' && !hip,
      x = gable ? e * (along / 2 - 0.36) : e * along * (hip ? 0.12 : 0.27),
      z = gable ? 0 : -span * 0.16 * (front === eaves[0] || !eaves.includes(front) ? 1 : -1),
      top = h.n * FH + rise + (s.name === 'tale' ? 0.75 : 0.85) + (TALLER[use] ?? 0);
    chimney = ridge ? [z, -x, top] : [x, z, top];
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
            if (stall || wheel?.s === q || pass?.axis === q % 2) continue;
            if (big && Math.abs(u) + wide / 2 > length(q) / 2 + 0.25) continue;
            if (doors.some((o) => o[0] === q && Math.abs(o[1] - u) < wide / 2 + 0.6)) continue;
            if (clear(q, u, wide, out) && (!big || clear(q, u, wide, out / 2))) stall = { s: q, u, wide: big };
          }
      };
    // some want a roof over the place where they work, or room for tables, and make do with less where there is none
    if (use === PUB) find(3.2, 3.6, true);
    if (use === SMITHY || use === JOINER) find(3, 2.2, true);
    find(2, 2, false);
  }
  const end = (e: 1 | -1) => at(ridge ? (e > 0 ? 2 : 0) : e > 0 ? 1 : 3, 0, 1.2),
    room = (e: 1 | -1) => Math.min(9, ...others.map((o) => outside(o, ...end(e)))),
    sail: Plan['sail'] =
      use === MILL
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
      if (garden < 0 && q !== lean && q !== wing?.s && !doors.some((o) => o[0] === q) && !(wheel?.s === q))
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
    kind,
    style: STYLES.indexOf(s),
    use,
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
    base: Math.min(6, drop + 0.3),
    stilts,
    decks,
    wheel,
    wing,
    lean,
    oriel,
    balcony,
    dormers,
    hip,
    porch: !r && (!use || use === CHAPEL) && !busy && v[15]! < odds.porch && !stilts,
    chimney,
    garden,
    mossy: trees > 3 || noise(h.x * 0.1, h.z * 0.1) > 0.7,
    busy,
    ground,
    near,
  };
}
