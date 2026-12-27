import { FH } from '../generators/style';
import { H, samp } from './grid';
import { clamp } from './math';
import { joined, local, outside } from './terrain';
import type { Hang, House, Pt } from './types';
import { KEEP } from './uses';
import { st } from './village';

/**
 * A castle is parts that hang on each other. Any face of one can carry another: a side, at any floor, or the roof. Those
 * that stand on the ground are houses like all others, in `st.houses`, and those further up are in `st.aloft`, so that
 * whoever only asks about the ground never meets them. Where a part is follows from what it hangs on, see `settle`.
 */

/** How a part ends on top, in House.top */
export const TEETH = 0,
  SPIRE = 1,
  DOME = 2,
  ONION = 3,
  GABLE = 4;
/** What its walls open with, in House.open */
export const WINDOWS = 0,
  SLITS = 1,
  ARCADE = 2;
/** The outline of a part: a box, eight sides, or round */
export const BOX = 0,
  EIGHT = 1,
  ROUND = 2;
/** What it is fastened to, in Hang.at */
export const SIDE = 0,
  ROOF = 1;
/** Walls go this much above the last floor */
export const LID = 0.3;
/** Half of one of eight sides, for how far out it is */
export const T8 = Math.tan(Math.PI / 8);
/** No castle is higher than this many floors above the ground */
export const TALLEST = 16;
/** How far a part goes into what it hangs on, so that they are one */
const INTO = 0.35;

export const outlineOf = (h: House) => (h.r ? (h.e ? EIGHT : ROUND) : BOX);
export const isPart = (h: House) => h.u === KEEP;
export const partsOf = (): House[] => [...st.houses.filter(isPart), ...st.aloft];
/** All that is built, on the ground and further up */
export const built = (): House[] => (st.aloft.length ? [...st.houses, ...st.aloft] : st.houses);
export const spanOfPart = (h: House): Pt => (h.r ? [h.r * 2, h.r * 2] : [h.w, h.d]);
/** From its floor to its roof */
export const highOf = (h: House) => h.n * FH + LID;
export const roofAt = (h: House) => h.y + highOf(h);
/** What is built right on it */
export const onTop = (h: House) => st.aloft.filter((o) => o.on?.on === h.s && o.on.at === ROOF);
/** How it ends on top. One that carries another is flat. */
export const crownOf = (h: House) => (onTop(h).length ? TEETH : h.r && h.top === GABLE ? SPIRE : (h.top ?? TEETH));

const world = (h: Pick<House, 'x' | 'z' | 'a'>, u: number, v: number): Pt => {
  const [c, s] = [Math.cos(h.a), Math.sin(h.a)];
  return [h.x + c * u + s * v, h.z - s * u + c * v];
};

/** A face of a part: which way it looks, seen from the part, how far out it is, and half its length */
export interface Face {
  t: number;
  far: number;
  half: number;
}
export function faceOf(h: House, t: number): Face {
  const form = outlineOf(h);
  if (form === ROUND) return { t, far: h.r!, half: 0 };
  const step = form === BOX ? Math.PI / 2 : Math.PI / 4,
    k = Math.round(t / step);
  if (form === EIGHT) return { t: k * step, far: h.r!, half: h.r! * T8 };
  return k % 2 ? { t: k * step, far: h.w / 2, half: h.d / 2 } : { t: k * step, far: h.d / 2, half: h.w / 2 };
}

/** The place in a wall nearest to a point beside it, where a door fits: on which face, how far along, and where that is */
export function wallAt(h: House, x: number, z: number) {
  const [u, v] = local(h, x, z),
    turn =
      outlineOf(h) === BOX
        ? Math.abs(u) / h.w > Math.abs(v) / h.d
          ? (Math.sign(u) * Math.PI) / 2
          : v > 0
            ? 0
            : Math.PI
        : Math.atan2(u, v),
    f = faceOf(h, turn),
    room = f.half - 0.5;
  if (f.half ? room < 0 : f.far < 0.8) return null;
  const e = f.half ? clamp(Math.cos(f.t) * u - Math.sin(f.t) * v, -room, room) : 0,
    a = h.a + f.t;
  return {
    t: f.t,
    u: e,
    a,
    x: h.x + Math.sin(a) * f.far + Math.cos(a) * e,
    z: h.z + Math.cos(a) * f.far - Math.sin(a) * e,
  };
}

/** Where a part of this size is when it hangs like this */
export function stand(on: Hang, h: House, o: House): Pick<House, 'x' | 'z' | 'a' | 'y'> {
  const [w, d] = spanOfPart(h);
  if (on.at === ROOF) {
    const [W, D] = spanOfPart(o),
      [mx, mz] = [Math.max(0, (W - w) / 2), Math.max(0, (D - d) / 2)],
      [x, z] = world(o, clamp(on.u, -mx, mx), clamp(on.v ?? 0, -mz, mz));
    return { x, z, a: o.a + on.t, y: roofAt(o) };
  }
  const f = faceOf(o, on.t),
    a = o.a + f.t,
    m = h.r ? f.half : Math.max(0, f.half - w / 2),
    u = clamp(on.u, -m, m),
    // a flat wall against a round one goes in until its corners touch
    bulge =
      outlineOf(o) === ROUND ? f.far - Math.sqrt(Math.max(0, f.far ** 2 - Math.min(w / 2, f.far * 0.95) ** 2)) : 0,
    into = Math.min(d * 0.6, Math.max(INTO, bulge + (outlineOf(h) === ROUND ? 0.22 * w : h.r ? 0.12 * w : INTO))),
    e = f.far + d / 2 - into;
  return {
    x: o.x + Math.sin(a) * e + Math.cos(a) * u,
    z: o.z + Math.cos(a) * e - Math.sin(a) * u,
    a,
    y: o.y + clamp(on.f, 0, o.n - 1) * FH,
  };
}

/** Does it hang up in the air, without anything of its own on the ground? */
export function isAloft(h: House): boolean {
  const o = h.on && built().find((q) => q.s === h.on!.on);
  return !!o && (h.on!.at === ROOF || clamp(h.on!.f, 0, o.n - 1) > 0 || isAloft(o));
}
/** One more part, in the list where it belongs */
export function addPart(h: House) {
  st.houses.push(h);
  settle();
}

/** Puts every part where it belongs, and in the list it belongs in. What has lost what carried it is gone. */
export function settle() {
  if (!st.aloft.length && !st.houses.some((h) => h.on)) return;
  const by = new Map(built().map((h) => [h.s, h])),
    /** true for those that are up in the air */
    up = new Map<House, boolean | null>();
  const put = (h: House): boolean | null => {
    if (up.has(h)) return up.get(h)!;
    // around in a ring: one of them is let go of
    up.set(h, null);
    const o = h.on && by.get(h.on.on),
      under = o ? put(o) : null;
    let is: boolean | null = false;
    if (o && under !== null && isPart(o)) {
      is = under || h.on!.at === ROOF || clamp(h.on!.f, 0, o.n - 1) > 0;
      const to = stand(h.on!, h, o);
      // the ground is levelled for those that stand on it, all at once
      if (!is) to.y = h.y;
      Object.assign(h, to);
    } else if (h.on) {
      is = st.aloft.includes(h) ? null : false;
      delete h.on;
    }
    up.set(h, is);
    return is;
  };
  for (const h of by.values()) put(h);
  if (st.houses.some((h) => up.get(h)) || st.aloft.some((h) => !up.get(h))) {
    const all = [...by.values()];
    st.houses = all.filter((h) => up.get(h) === false);
    st.aloft = all.filter((h) => up.get(h));
  }
}

/** A part and all that hangs on it, and on that again */
export function family(h: House): House[] {
  const out = [h],
    all = built();
  for (const p of out) for (const o of all) if (o.on?.on === p.s && !out.includes(o)) out.push(o);
  return out;
}
/** Tears down a building. What hung on it comes down with it. */
export function raze(h: House) {
  const gone = new Set(family(h));
  st.houses = st.houses.filter((o) => !gone.has(o));
  st.aloft = st.aloft.filter((o) => !gone.has(o));
}
/** All that is one castle with it */
export function whole(h: House): House[] {
  const all = partsOf(),
    out = [h];
  for (const p of out)
    for (const o of all)
      if (!out.includes(o) && (o.on?.on === p.s || p.on?.on === o.s || (!o.on && !p.on && joined(o, p)))) out.push(o);
  return out;
}

/** Parts that are in the way when one looks into `h` from its `sides`, counted in quarters around it */
export function inFront(h: House, sides: readonly number[]): House[] {
  if (!isPart(h)) return [];
  const [w, d] = spanOfPart(h),
    out = new Set<House>();
  for (const o of whole(h)) {
    if (o === h || roofAt(o) < h.y + 0.6) continue;
    const [x, z] = local(h, o.x, o.z),
      wide = Math.max(...spanOfPart(o)) / 2;
    for (const s of sides) {
      const [out1, along] = [
          [z, x],
          [x, z],
          [-z, x],
          [-x, z],
        ][s]! as [number, number],
        [deep, half] = s % 2 ? [w / 2, d / 2] : [d / 2, w / 2];
      if (out1 > deep - 0.4 && Math.abs(along) < half + wide * 0.7 + (out1 - deep) * 0.2) out.add(o);
    }
  }
  // what stands on them would be left in the air
  for (const o of out) for (const q of built()) if (q.on?.on === o.s && q !== h) out.add(q);
  return [...out];
}

/** Whether a point is within a part */
export const holds = (h: House, x: number, y: number, z: number, more = 0) =>
  y > h.y - more && y < roofAt(h) + more && outside(h, x, z) < more;

/** What a part up in the air stands on: how far down it goes from a point under it, and whether to the ground */
export function dropFrom(h: House, x: number, z: number): { drop: number; land: boolean } {
  let y = Math.max(0, samp(H, x, z)),
    land = true;
  for (const o of partsOf())
    if (o !== h && roofAt(o) <= h.y + 0.05 && roofAt(o) > y && outside(o, x, z) < 0) [y, land] = [roofAt(o), false];
  return { drop: h.y - y, land };
}
/** How a part that hangs out is carried */
export interface Carry {
  how: 'foot' | 'span' | 'brackets' | 'pillars';
  /** how far down the brackets or the arches reach */
  high: number;
  /** pillars in the frame of the part, and how far down each goes */
  posts?: [u: number, v: number, drop: number, land: boolean][];
}
export function carryOf(h: House): Carry | null {
  if (h.on?.at !== SIDE || !isAloft(h)) return null;
  const [w, d] = spanOfPart(h),
    end = dropFrom(h, ...world(h, 0, d / 2 - 0.15)),
    r2 = (v: number) => Math.round(v * 100) / 100;
  if (end.drop < 0.1) return null;
  if (h.r) return { how: 'foot', high: r2(Math.min(end.drop, w * 0.8)) };
  const [x, z] = world(h, 0, d / 2 + 0.25),
    over = partsOf().find((o) => o !== h && o.s !== h.on!.on && holds(o, x, h.y + 1, z));
  if (over) return { how: 'span', high: r2(Math.min(end.drop, 1.5, d * 0.4)) };
  if (d <= 2.1 || end.drop < 1) return { how: 'brackets', high: r2(Math.min(end.drop, 0.95)) };
  const n = Math.max(2, Math.round(w / 3.4) + 1),
    m = Math.max(1, Math.round(d / 3.6)),
    posts: NonNullable<Carry['posts']> = [];
  for (let i = 0; i < n; i++)
    for (let j = 1; j <= m; j++) {
      if (j < m && i && i < n - 1) continue;
      const u = -w / 2 + 0.35 + (i * (w - 0.7)) / (n - 1),
        v = -d / 2 + (j * (d - 0.35)) / m,
        q = dropFrom(h, ...world(h, u, v));
      if (q.drop > 0.1) posts.push([r2(u), r2(v), r2(q.drop), q.land]);
    }
  return { how: 'pillars', high: r2(Math.min(1.35, end.drop * 0.5)), posts };
}
/** Pillars that stand on the ground, where people walk around them */
export const pillars = (h: House): Pt[] =>
  (carryOf(h)?.posts ?? []).filter((p) => p[3]).map(([u, v]) => world(h, u, v));

/* ---- where to build ---- */
/** What is held just now, and is not in its own way */
export const unseen = new Set<House>();
/** A place on the outside of a castle: how something put there would hang */
export type Spot = Hang;
/** What a line of sight meets of a part: how far along it, and the place there. */
export function strike(
  h: House,
  o: { x: number; y: number; z: number },
  d: { x: number; y: number; z: number },
): { t: number; spot: Spot } | null {
  const top = highOf(h),
    [px, pz] = local(h, o.x, o.z),
    // the way it goes, in the frame of the part
    [c, s] = [Math.cos(h.a), Math.sin(h.a)],
    [dx, dz] = [c * d.x - s * d.z, s * d.x + c * d.z],
    py = o.y - h.y,
    [w, l] = spanOfPart(h);
  /** where it goes into and comes out of something upright, as large as `k` of the part */
  const through = (k: number, y0: number, y1: number) => {
    let [a, b] = [0, Infinity];
    const clip = (p: number, v: number, lo: number, hi: number) => {
      if (Math.abs(v) < 1e-9) {
        if (p < lo || p > hi) b = -1;
        return;
      }
      const [q, r] = [(lo - p) / v, (hi - p) / v];
      a = Math.max(a, Math.min(q, r));
      b = Math.min(b, Math.max(q, r));
    };
    clip(py, d.y, y0, y1);
    if (outlineOf(h) === ROUND) {
      const R = h.r! * k,
        A = dx * dx + dz * dz,
        B = px * dx + pz * dz,
        q = B * B - A * (px * px + pz * pz - R * R);
      if (q < 0) return null;
      a = Math.max(a, (-B - Math.sqrt(q)) / A);
      b = Math.min(b, (-B + Math.sqrt(q)) / A);
    } else {
      clip(px, dx, (-w / 2) * k, (w / 2) * k);
      clip(pz, dz, (-l / 2) * k, (l / 2) * k);
      if (h.r)
        for (const e of [1, -1]) {
          const R = h.r * k * Math.SQRT2;
          clip(px + e * pz, dx + e * dz, -R, R);
        }
    }
    return a < b ? a : null;
  };
  const wall = through(1, 0, top),
    // what stands on the roof counts as the roof
    lid = crownOf(h) === TEETH ? null : through(0.8, top, top + Math.min(w, l) * 0.8),
    t = Math.min(wall ?? Infinity, lid ?? Infinity);
  if (t === Infinity) return null;
  const [x, y, z] = [px + dx * t, py + d.y * t, pz + dz * t];
  if (lid === t || y > top - 0.02) {
    const near = (v: number) => (Math.abs(v) < 0.6 ? 0 : Math.round(v * 5) / 5);
    return { t, spot: { on: h.s, at: ROOF, t: 0, u: near(x), v: near(z), f: 0 } };
  }
  const box = outlineOf(h) === BOX,
    turn = Math.atan2(x, z),
    f = faceOf(
      h,
      box ? (Math.abs(x) / w > Math.abs(z) / l ? (Math.sign(x) * Math.PI) / 2 : z > 0 ? 0 : Math.PI) : turn,
    ),
    side = Math.cos(f.t) * x - Math.sin(f.t) * z;
  // to the middle, or out to the corner when that is near
  let u = Math.round(side * 5) / 5;
  if (Math.abs(u) < 0.5) u = 0;
  if (f.half && f.half - Math.abs(u) < 0.8) u = Math.sign(u) * f.half;
  const step = Math.PI / 24;
  return {
    t,
    spot: {
      on: h.s,
      at: SIDE,
      t: f.half ? f.t : Math.round(turn / step) * step,
      u: f.half ? u : 0,
      f: clamp(Math.floor(y / FH), 0, h.n - 1),
    },
  };
}
/** The middle of the patch that something new would grow out of, which way it grows, and how wide it is */
export function patchOf(s: Spot, host: House) {
  const w = roomAt(s, host, BOX);
  if (s.at === ROOF) {
    const [W, D] = spanOfPart(host),
      [mx, mz] = [Math.max(0, (W - w) / 2), Math.max(0, (D - w) / 2)],
      [x, z] = world(host, clamp(s.u, -mx, mx), clamp(s.v ?? 0, -mz, mz));
    return { x, y: roofAt(host) + 0.1, z, a: host.a, w, h: w, out: [0, 1, 0] as const };
  }
  const f = faceOf(host, s.t),
    m = Math.max(0, f.half - w / 2),
    u = clamp(s.u, -m, m),
    a = host.a + f.t,
    e = f.far + 0.3;
  return {
    x: host.x + Math.sin(a) * e + Math.cos(a) * u,
    y: host.y + (s.f + 0.5) * FH,
    z: host.z + Math.cos(a) * e - Math.sin(a) * u,
    a,
    w,
    h: FH - 0.15,
    out: [Math.sin(a), 0, Math.cos(a)] as const,
  };
}
/** How wide something new is there */
export function roomAt(s: Spot, host: House, form: number): number {
  const [w, d] = spanOfPart(host),
    snap = (v: number) => Math.round(v * 5) / 5;
  if (s.at === ROOF) return snap(clamp(Math.min(w, d) * 0.6, 1.6, 8));
  const f = faceOf(host, s.t);
  return snap(form === BOX && f.half ? clamp(2 * f.half, 1.6, 3) : clamp(w * 0.42, 1.6, 2.8));
}

/** Points through a part, to see whether anything is in its way */
const inner = (h: House): [number, number, number][] => {
  const [w, d] = spanOfPart(h),
    out: [number, number, number][] = [];
  for (const i of [-0.35, 0, 0.35])
    for (const j of [-0.35, 0, 0.35])
      for (let y = 0.5; y < highOf(h); y += 0.9) out.push([...world(h, i * w, j * d), h.y + y] as never);
  return out;
};
/** Whether a part mostly lies inside others, where it would hardly be seen */
export function buried(h: House, but: readonly House[] = [h]): boolean {
  const mine = inner(h),
    others = partsOf().filter((o) => o.s !== h.s && !but.some((q) => q.s === o.s));
  return mine.filter(([x, z, y]) => others.some((o) => holds(o, x, y, z))).length > mine.length * 0.6;
}
/** How many floors over the ground it reaches */
export const reachOf = (h: House) => (roofAt(h) - Math.max(0, samp(H, h.x, h.z))) / FH;

/** Something new, made the way what it hangs on is made */
export function sprout(s: Spot, host: House, form: number, seed: number, more: Partial<House> = {}): House {
  const w = roomAt(s, host, form),
    side = s.at === SIDE,
    h: House = {
      ...{ x: 0, z: 0, a: 0, y: 0, w: form ? 0 : w, d: form ? 0 : side ? 1.6 : w },
      ...(form ? { r: w / 2 } : {}),
      ...(form === EIGHT ? { e: 1 as const } : {}),
      n: side && !form ? 1 : 2,
      s: seed,
      c: host.c,
      k: host.k,
      u: KEEP,
      t: 0,
      top: form || side ? SPIRE : TEETH,
      ...(host.open ? { open: host.open } : {}),
      on: { ...s },
      ...more,
    };
  Object.assign(h, stand(h.on!, h, host));
  return h;
}
/** Grows by itself: something that suits, somewhere there is room. Null when none was found. */
export function growOn(h: House, r: () => number, seed: () => number): House | null {
  const some = <V>(l: readonly V[]) => l[Math.floor(r() * l.length)]!,
    all = whole(h);
  for (let i = 0; i < 90; i++) {
    const o = some(all),
      form = some([BOX, BOX, EIGHT, ROUND]),
      up = r() < 0.25,
      [w, d] = spanOfPart(o);
    if (up && (Math.min(w, d) < 2.6 || reachOf(o) > 9 || onTop(o).length)) continue;
    const f = faceOf(o, (Math.floor(r() * 8) * Math.PI) / 4),
      spot: Spot = up
        ? { on: o.s, at: ROOF, t: 0, u: 0, v: 0, f: 0 }
        : { on: o.s, at: SIDE, t: f.t, u: some([0, -1, 1]) * f.half, f: Math.floor(r() * o.n) },
      more: Partial<House> = {
        top: some([SPIRE, SPIRE, DOME, TEETH, form ? ONION : GABLE]),
        n: 1 + Math.floor(r() * (form ? 4 : 2)),
      };
    if (!up && !form) more.d = Math.round((1.4 + r() * 3.6) * 5) / 5;
    const part = sprout(spot, o, form, seed(), more);
    if (reachOf(part) > 12) continue;
    // a little further out than itself, and only what carries it may be there
    const [pw, pd] = spanOfPart(part);
    if (
      [-0.5, 0, 0.5].some((x) =>
        [-0.1, 0.5].some((z) => {
          const q = world(part, x * (pw + 0.3), z * (pd + 0.3));
          if (st.houses.some((b) => !isPart(b) && part.y < b.y + b.n * FH + 1 && outside(b, ...q) < 0.4)) return true;
          for (let y = 0.4; y < highOf(part) + 1; y += 0.8)
            if (partsOf().some((b) => b !== o && holds(b, q[0], part.y + y, q[1]))) return true;
          return false;
        }),
      )
    )
      continue;
    return part;
  }
  return null;
}

/** What a castle that is put down whole has besides its middle: a turret on each corner, and a tier on the roof */
export function turrets(h: House, seed: (k: number) => number): House[] {
  const n = Math.max(2, h.n),
    host = { ...h, n },
    [w, d] = [h.w, h.d],
    out = [0, Math.PI].flatMap((t, i) =>
      [-1, 1].map((e, j) =>
        sprout({ on: h.s, at: SIDE, t, u: (e * w) / 2, f: n - 1 }, host, ROUND, seed(i * 2 + j), { r: 0.85, n: 2 }),
      ),
    );
  if (Math.min(w, d) > 2.8)
    out.push(
      sprout({ on: h.s, at: ROOF, t: 0, u: 0, v: 0, f: 0 }, host, BOX, seed(4), {
        w: Math.round(w * 4.6) / 10,
        d: Math.round(d * 4.6) / 10,
        n: 1,
        top: TEETH,
      }),
    );
  return out;
}
/** From when a castle was a few kinds of buildings: a great tower, a block, a hall, and round towers */
export function parted(v: { houses: House[]; aloft?: House[] }) {
  const more: House[] = [];
  v.houses = v.houses.map((h) => {
    if (h.top !== undefined || !(h.r || h.u === KEEP)) return h;
    const { f, ...o } = h;
    if (h.r) {
      if (h.k === 2) return { ...o, r: undefined, w: h.r * 1.75, d: h.r * 1.75, u: KEEP, top: SPIRE };
      return { ...o, u: KEEP, top: h.k && h.s % 3 === 0 ? TEETH : SPIRE };
    }
    const now = { ...o, y: h.y ?? 0, top: f === 2 ? GABLE : TEETH };
    if (f) return now;
    now.n = Math.max(2, h.n);
    more.push(...turrets(now, (k) => 1e6 + h.s * 8 + k));
    return now;
  });
  v.aloft = [...(v.aloft ?? []), ...more];
}
