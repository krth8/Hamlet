import { Matrix4 } from 'three/webgpu';
import type { House, Pt } from '../core/types';
import {
  BAKERY,
  CHAPEL,
  FISHER,
  FLORIST,
  INN,
  JOINER,
  MILL,
  POTTER,
  PUB,
  SHOP,
  SMITHY,
  WEAVER,
  isPub,
} from '../core/uses';
import * as D from './details';
import { bells } from './fittings';
import { P, RX, RY, RZ, T, any, faces, ground, mul, now, spot, type Face } from './kit';
import { EMBERS } from './parts';
import { GLAZES, STRIPES, glazed, reel } from './looks';
import { BIG, bracket, pretzel } from './marks';
import { guestsOf, staffOf } from './shape';
import { body, offSide, world, type Plan } from './plan';
import { FH } from './style';
import { chapel, florist, joiner, loaves, mug, potter, stool, taproom, weaver, workshop } from './workshops';

export const PALE = '#f3e8cf',
  WOOD = '#94785c',
  DARK = '#6d5440',
  IRON = '#4b545b',
  GOLD = '#e0b257';

/** Where people stand and sit at a place of work, in world coordinates. The things below are built around the same spots. */
export interface Posts {
  /** whoever works here, and where they look */
  keeper: { at: Pt; face: Pt };
  guests: { at: Pt; face: Pt; sit: boolean }[];
  /** where one comes to first */
  front: Pt;
  /** where others stand who work there, in a large house */
  hands: { at: Pt; face: Pt; in?: boolean }[];
  /** how many more guests there is room for indoors */
  inside: number;
}
/** how far from the middle of a table its stools stand */
const AROUND = 0.66;
export function posts(h: House, p: Plan): Posts | null {
  if (!p.stall) return null;
  const { s, u } = p.stall,
    half = (s % 2 ? p.w : p.d) / 2,
    b = body(h, p),
    // one comes to it from outside its ground
    way = (z: number) => Math.max(z, p.beside?.s === s ? p.beside.within + 0.45 : 0),
    at = (x: number, z: number) => world(b, ...offSide(s, u + x, half + z)),
    hands = [
      [1.75, 1.95],
      [-1.75, 1.95],
    ]
      .slice(0, staffOf(h, p.use) - 1)
      .map(([x, z]): Posts['hands'][number] => ({ at: at(x!, z!), face: at(x! * 0.6, 0.4) })),
    room = guestsOf(h, p.use),
    // around each of the other tables
    round = (p.stall.tables ?? []).flatMap(([x, z]) =>
      [0, 1, 2, 3].map((k) => {
        const a = k * 1.571 + 0.785;
        return { at: at(x + Math.sin(a) * AROUND, z + Math.cos(a) * AROUND), face: at(x, z), sit: true };
      }),
    ),
    /** as many as there is room for, the rest of them indoors */
    seated = (l: Posts['guests']) => {
      const guests = [...l, ...round].slice(0, room);
      return { guests, inside: room - guests.length };
    };
  // there is only so much to do outside
  while (hands.length < staffOf(h, p.use) - 1) hands.push({ ...hands[0]!, in: true });
  if (isPub(p.use) && p.stall.wide)
    return {
      keeper: { at: at(0, 0.5), face: at(0, 2) },
      ...seated(
        [
          [-0.45, 1.5, -0.45, 0.5],
          [-1.6, 2.8, -1, 2.8],
          [0.45, 1.5, 0.45, 0.5],
          [1.6, 2.8, 1, 2.8],
          [-0.42, 2.8, -1, 2.8],
          [0.42, 2.8, 1, 2.8],
        ].map(([x, z, a, b]) => ({ at: at(x!, z!), face: at(a!, b!), sit: true })),
      ),
      front: at(0, way(2.1)),
      hands,
    };
  if (isPub(p.use))
    return {
      keeper: { at: at(-0.95, 1.2), face: at(0, 1.2) },
      ...seated(
        [
          [-0.34, 0.72, 1.2],
          [0.34, 1.72, 1.2],
          [0.34, 0.72, 1.2],
          [-0.34, 1.72, 1.2],
        ].map(([x, z, f]) => ({ at: at(x!, z!), face: at(x!, f!), sit: true })),
      ),
      front: at(0, way(2.3)),
      hands,
    };
  const stands: [number, number][] =
    p.use === SMITHY || p.use === JOINER
      ? [
          [0.55, 1.75],
          [-0.35, 1.85],
        ]
      : [
          [0.3, 1.62],
          [-0.35, 1.68],
        ];
  return {
    keeper: { at: at(0, 0.5), face: at(0, 2) },
    ...seated(stands.map(([x, z]) => ({ at: at(x, z), face: at(x * 0.5, 0.5), sit: false }))),
    front: at(0, way(2.3)),
    hands,
  };
}

const CLOTHS: Record<number, string> = {
  [BAKERY]: '#e6b765',
  [FLORIST]: '#a3bf88',
  [WEAVER]: '#b79ac4',
  [POTTER]: '#4f9a93',
};

/** Out in front of a large pub: a table with four stools, and something on it */
function roundTable(g: Matrix4, [x, z]: Pt) {
  const y = ground(g, x, z);
  P(g, 'trunk', x, y + 0.24, z, 0.16, 0.5, 0.16, DARK);
  P(g, 'cyl', x, y + 0.52, z, 0.9, 0.08, 0.9, WOOD);
  if (now.lod) return;
  for (let k = 0; k < 4; k++) {
    const a = k * 1.571 + 0.785,
      [u, v] = [x + Math.sin(a) * AROUND, z + Math.cos(a) * AROUND];
    stool(g, u, ground(g, u, v), v);
    if (k % 3) mug(g, x + Math.sin(a) * 0.27, y + 0.56, z + Math.cos(a) * 0.27);
  }
  P(g, 'cyl', x, y + 0.58, z, 0.26, 0.03, 0.26, PALE);
  P(g, 'bud', x, y + 0.63, z, 0.18, 0.11, 0.14, '#d9a05a');
}
/** A sign on a bracket, with a picture of what is made here on both sides */
function sign(m: Matrix4, u: number, use: number) {
  P(m, 'box', u, 2.04, 0.45, 0.07, 0.07, 0.95, now.style.wood);
  for (const k of [0.28, 0.72]) P(m, 'box', u, 1.95, k, 0.02, 0.18, 0.02, '#3a3029');
  picture(mul(m, T(u, 1.62, 0.5)), use);
}
/** The board itself, around the middle of its frame */
function picture(g: Matrix4, use: number) {
  const icon = (
    t: Parameters<typeof P>[1],
    y: number,
    z: number,
    h: number,
    w: number,
    color: string,
    rx = 0,
    x = 0.1,
  ) => P(g, t, 0, y, z, x, h, w, color, rx);
  P(g, 'stone', 0, 0, 0, 0.06, 0.56, 0.64, now.door);
  P(g, 'stone', 0, 0, 0, 0.075, 0.46, 0.54, PALE);
  if (use === INN) {
    // a bed, with the moon over it
    icon('box', -0.12, 0, 0.09, 0.42, '#8d5f38');
    icon('box', -0.03, 0.05, 0.1, 0.32, '#d26a58');
    icon('bud', 0, -0.15, 0.09, 0.14, '#fffaf0', 0, 0.13);
    icon('box', 0, -0.21, 0.28, 0.04, '#8d5f38');
    icon('bud', 0.14, 0.12, 0.13, 0.13, GOLD, 0, 0.12);
  } else if (use === PUB) {
    icon('stone', -0.03, 0.03, 0.25, 0.2, GOLD);
    icon('bud', 0.12, 0.03, 0.13, 0.25, '#fffaf0', 0, 0.13);
    for (const y of [-0.11, 0.05]) icon('box', y, -0.12, 0.04, 0.12, GOLD);
    icon('box', -0.03, -0.17, 0.18, 0.04, GOLD);
  } else if (use === SHOP) {
    icon('bud', -0.03, 0, 0.29, 0.29, '#d26a58', 0, 0.13);
    icon('bud', 0.15, -0.06, 0.08, 0.16, '#7d9a45', 0.4);
  } else if (use === BAKERY) {
    icon('bud', -0.02, 0, 0.25, 0.44, '#d9a05a', 0, 0.13);
    for (const z of [-0.1, 0, 0.1]) icon('box', 0.03, z, 0.12, 0.025, '#fff1d4', 0.5, 0.145);
  } else if (use === SMITHY)
    for (let k = 0; k < 7; k++) {
      const a = -0.5 + (k / 6) * 4.14;
      icon('box', -0.02 + Math.sin(a) * 0.14, Math.cos(a) * 0.14, 0.06, 0.09, IRON, a);
    }
  else if (use === FISHER) {
    icon('bud', 0, 0.03, 0.16, 0.36, '#7fa6bd', 0, 0.12);
    icon('cone', 0, -0.17, 0.16, 0.18, '#7fa6bd', Math.PI / 2);
  } else if (use === WEAVER) {
    icon('box', 0, 0, 0.24, 0.24, '#8d68a8', 0, 0.12);
    for (const y of [-0.15, 0.15]) icon('box', y, 0, 0.06, 0.36, '#c39a68', 0, 0.13);
  } else if (use === POTTER) {
    icon('bud', -0.04, 0, 0.3, 0.32, GLAZES[0]!, 0, 0.13);
    icon('box', 0.13, 0, 0.1, 0.16, GLAZES[0]!, 0, 0.12);
  } else {
    icon('bud', -0.04, 0, 0.28, 0.27, '#e2d3b0', 0, 0.13);
    icon('box', 0.12, 0, 0.1, 0.09, '#cdb98f');
  }
}

/** A counter on trestles with a striped roof over it. Returns the frame of its top. */
function counter(g: Matrix4, y: number, cloth: string) {
  for (const x of [-0.72, 0.72]) for (const z of [0.72, 1.18]) P(g, 'box', x, y + 0.24, z, 0.07, 0.6, 0.07, DARK);
  P(g, 'stone', 0, y + 0.53, 0.95, 1.66, 0.08, 0.62, WOOD);
  P(g, 'box', 0, y + 0.36, 1.2, 1.5, 0.26, 0.04, WOOD);
  for (const x of [-0.8, 0.8]) P(g, 'stone', x, y + 0.86, 1.3, 0.07, 1.86, 0.07, DARK);
  const a = mul(g, T(0, y + 1.82, 0.04), RX(0.3));
  for (let i = 0; i < 8; i++) {
    const x = (i / 7 - 0.5) * 1.68,
      c = i % 2 ? PALE : cloth;
    P(a, 'box', x, 0, 0.7, 0.24, 0.035, 1.42, c);
    P(a, 'cyl', x, -0.07, 1.41, 0.24, 0.17, 0.035, c, -0.3);
  }
  return mul(g, T(0, y + 0.57, 0.95));
}
function crate(m: Matrix4, x: number, z: number, y: number, fill: string[], r: () => number) {
  const g = mul(m, T(x, y, z), RY((r() - 0.5) * 0.4));
  P(g, 'box', 0, 0.12, 0, 0.42, 0.24, 0.34, '#b08c66');
  for (const h of [0.06, 0.18]) for (const e of [-1, 1]) P(g, 'box', 0, h, e * 0.175, 0.44, 0.07, 0.025, WOOD);
  for (let k = 0; k < 7; k++)
    P(
      g,
      'bud',
      ((k % 3) - 1) * 0.12,
      0.26 + (k > 5 ? 0.08 : 0),
      (Math.floor(k / 3) - 0.8) * 0.1,
      0.15,
      0.14,
      0.15,
      any(fill, r),
    );
}
function sack(m: Matrix4, x: number, z: number, y: number, r: () => number) {
  const s = 0.34 + r() * 0.08;
  P(m, 'bud', x, y + s * 0.55, z, s, s * 1.35, s * 0.9, '#e2d3b0', 0, r() * 6);
  P(m, 'cone', x, y + s * 1.25, z, s * 0.42, 0.16, s * 0.42, '#d2bf95', Math.PI);
}

/** The things outside that tell what goes on inside */
export function trade(p: Plan, low: Face[], rf: Matrix4, along: number, across: number, top: number, upper?: Face[]) {
  const { lod, style } = now,
    r = spot(700);
  if (p.use === MILL) sails(p, rf, along, top);
  if (p.use === CHAPEL) {
    chapel(p, low);
    return belfry(p, rf, along, across, top);
  }
  const [ds, du] = p.doors[0] ?? [0, 0],
    door = low[ds]!,
    away = du > 0 ? -1 : 1;
  if (
    upper &&
    BIG.has(p.use) &&
    !p.gallery &&
    !p.wing?.tall &&
    !(p.shape === 'arcade' && ds === p.beside!.s) &&
    !(p.oriel?.s === ds && Math.abs(p.oriel.u - du) < 1.3) &&
    p.balcony !== ds
  ) {
    const g = bracket(upper[ds]!, du, FH * 2 - 0.16);
    for (const z of [-0.24, 0.24]) P(g, 'box', 0, -0.12, z, 0.02, 0.24, 0.02, '#3a3029');
    if (p.use === BAKERY) pretzel(mul(g, T(0, -0.62, 0.05)));
    else if (p.use === WEAVER) reel(mul(g, T(0, -0.55, 0.05)), p.seed);
    else if (p.use === POTTER) glazed(mul(g, T(0, -0.95, 0.05)), 0.62, GLAZES[p.seed % GLAZES.length]!);
    else picture(mul(g, T(0, -0.62, 0.05), new Matrix4().makeScale(1.5, 1.5, 1.5)), p.use);
  } else sign(door.m, du + away * 0.98, p.use);
  if (lod < 2) D.wallLamp(door.m, du - away * 0.75, 1.45);
  if (!p.stall) return;
  const face = low[p.stall.s]!,
    g = mul(face.m, T(p.stall.u, 0, 0)),
    y = (x: number, z: number) => ground(g, x, z);
  for (const t of p.stall.tables ?? []) roundTable(g, t);
  if (isPub(p.use) && p.stall.wide) return taproom(g, p.color);
  if (p.use === JOINER) return joiner(g, p.stall.wide && p.shape !== 'forge');
  if (isPub(p.use)) {
    const h = y(0, 1.22);
    P(g, 'stone', 0, h + 0.55, 1.22, 1.5, 0.08, 0.58, WOOD);
    for (const x of [-0.55, 0.55]) P(g, 'box', x, h + 0.25, 1.22, 0.09, 0.55, 0.44, DARK);
    for (const z of [0.72, 1.72]) {
      const b = y(0, z);
      P(g, 'stone', 0, b + 0.3, z, 1.5, 0.07, 0.26, WOOD);
      for (const x of [-0.55, 0.55]) P(g, 'box', x, b + 0.13, z, 0.08, 0.3, 0.2, DARK);
    }
    if (lod) return;
    for (const [x, z] of [
      [-0.38, 1.1],
      [0.34, 1.34],
      [0.4, 1.08],
    ] as const) {
      P(g, 'cyl', x, h + 0.67, z, 0.12, 0.16, 0.12, GOLD);
      P(g, 'bud', x, h + 0.76, z, 0.14, 0.07, 0.14, '#fffaf0');
    }
    P(g, 'cyl', 0, h + 0.61, 1.22, 0.3, 0.03, 0.3, PALE);
    P(g, 'bud', 0, h + 0.67, 1.22, 0.22, 0.13, 0.18, '#d9a05a');
    const e = p.stall.u > du ? 1 : -1;
    for (const [x, z, k] of [
      [e * 1.05, 0.35, 0],
      [e * 1.15, 0.85, 0],
      [e * 1.08, 0.6, 1],
    ] as const)
      D.barrel(mul(g, T(0, y(x, z) + k * 0.62, 0)), x, z);
    // coloured flags on a string between two poles
    for (const x of [-1.05, 1.05]) P(g, 'trunk', x, y(x, 2.02) + 1, 2.02, 0.09, 2.2, 0.09, WOOD);
    for (let k = 0; k < 10; k++) {
      const t = (k + 0.5) / 10 - 0.5,
        f = mul(g, T(t * 2.1, h + 1.95 - 0.3 * (0.25 - t * t) * 4, 2.02));
      P(f, 'box', 0, 0.1, 0, 0.22, 0.02, 0.02, PALE, 0, 0, t * 0.55);
      P(f, 'cone', 0, 0, 0, 0.19, 0.22, 0.03, ['#e08f7e', '#f0c878', '#8fb7c9', '#a3bf88'][k % 4]!, Math.PI);
    }
    return;
  }
  if (p.use === SMITHY) {
    const h = y(0, 0.7);
    if (p.stall.wide) workshop(g, p.shape === 'forge');
    // the hearth against the wall
    for (let k = 0; k < 9; k++)
      P(
        g,
        'block',
        -1.05 + (k % 3) * 0.3,
        h + 0.12 + Math.floor(k / 3) * 0.22,
        0.4,
        0.29,
        0.21,
        0.62,
        any(style.stone, r),
      );
    // glowing coals, and it is their underside that is hottest
    P(g, 'glass', -0.75, h + 0.68, 0.42, 0.62, 0.05, 0.42, 0, Math.PI, 0, 0, EMBERS);
    for (let k = 0; k < 7; k++)
      P(
        g,
        'bud',
        -0.95 + r() * 0.42,
        h + 0.73,
        0.3 + r() * 0.26,
        0.13,
        0.1,
        0.13,
        any(['#3c3734', '#e07a3c', '#4a423d', '#f0a04a'], r),
      );
    for (const x of [-1.22, -0.28]) P(g, 'stone', x, h + 1.05, 0.62, 0.08, 1.1, 0.08, DARK);
    P(g, 'cone', -0.75, h + 1.55, 0.36, 1.2, 0.5, 0.8, IRON);
    if (!p.beside) P(g, 'cyl', -0.75, h + 2.2, 0.2, 0.26, 0.9, 0.26, IRON);
    // the anvil on its block
    P(g, 'trunk', 0.05, h + 0.2, 1.12, 0.5, 0.44, 0.5, '#8b6b52');
    P(g, 'stone', 0.05, h + 0.47, 1.12, 0.16, 0.12, 0.16, IRON);
    P(g, 'stone', 0.05, h + 0.57, 1.12, 0.46, 0.13, 0.2, IRON);
    P(g, 'cone', -0.26, h + 0.58, 1.12, 0.14, 0.24, 0.12, IRON, 0, 0, Math.PI / 2);
    P(g, 'box', 0.15, h + 0.65, 1.12, 0.3, 0.03, 0.05, '#f0954a');
    D.barrel(mul(g, T(0, y(0.85, 0.5), 0)), 0.85, 0.5);
    for (let k = 0; k < 3; k++) P(g, 'box', 0.75 + k * 0.12, h + 1.1, 0.1, 0.05, 0.5, 0.05, k === 1 ? IRON : WOOD);
    return;
  }
  const h = y(0, 0.95);
  if (p.use === MILL) {
    // a cart of sacks
    P(g, 'stone', 0, h + 0.36, 0.95, 1.3, 0.08, 0.72, WOOD);
    for (const z of [0.6, 1.3]) P(g, 'box', 0, h + 0.5, z, 1.3, 0.2, 0.05, WOOD);
    for (const z of [0.55, 1.35]) P(g, 'cyl', 0.1, h + 0.28, z, 0.56, 0.07, 0.56, DARK, Math.PI / 2);
    for (const z of [0.72, 1.18]) P(g, 'box', -1, h + 0.32, z, 0.9, 0.06, 0.06, WOOD, 0, 0, 0.12);
    for (const [x, z, k] of [
      [-0.35, 0.8, 0],
      [0.05, 1.05, 0],
      [0.4, 0.82, 0],
      [0, 0.85, 0.36],
    ] as const)
      sack(g, x, z, h + 0.4 + k, r);
    for (const x of [0.95, 1.25]) sack(g, x, 0.4, y(x, 0.4), r);
    return;
  }
  const c = counter(g, h, p.use === SHOP ? STRIPES[p.seed % STRIPES.length]! : (CLOTHS[p.use] ?? '#86aec4'));
  if (lod) return;
  if (p.use === FLORIST) return florist(g, c, face.m, p);
  if (p.use === WEAVER) return weaver(g, c);
  if (p.use === POTTER) return potter(g, c);
  if (p.use === SHOP) {
    crate(c, -0.5, 0.02, 0, ['#d26a58', '#e08f7e'], r);
    crate(c, 0, 0.02, 0, ['#e9b24f', '#f0c878'], r);
    crate(c, 0.5, 0.02, 0, ['#8fae5a', '#a59ac0'], r);
    crate(g, -1.15, 1, y(-1.15, 1), ['#e39a4c', '#d98a45'], r);
    for (let k = 0; k < 3; k++)
      P(
        g,
        'cyl',
        1.1,
        y(1.1, 0.5) + 0.12 + k * 0.2,
        0.5,
        0.44 - k * 0.05,
        0.19,
        0.44 - k * 0.05,
        ['#8fb0c9', PALE, '#cf9fae'][k]!,
      );
  } else if (p.use === BAKERY) {
    for (let k = 0; k < 8; k++)
      P(
        c,
        'bud',
        -0.62 + (k % 4) * 0.4,
        0.08,
        k < 4 ? -0.13 : 0.15,
        0.3,
        0.16,
        0.2,
        any(['#d9a05a', '#e3b372', '#c98d4b'], r),
        0,
        r() * 0.6,
      );
    loaves(g);
    if (p.beside) return;
    // a round oven, still warm
    P(g, 'bud', 1.3, y(1.3, 0.55) + 0.38, 0.55, 1, 1.05, 0.95, '#d8c2a0');
    P(g, 'cyl', 1.3, y(1.3, 0.55) + 0.12, 0.55, 1.05, 0.3, 1.05, any(style.stone, r));
    P(g, 'glass', 1.3, y(1.3, 0.55) + 0.42, 1, 0.34, 0.26, 0.08, 0, 0, 0, 0, 0.9);
    P(g, 'cyl', 1.3, y(1.3, 0.55) + 1.02, 0.45, 0.22, 0.4, 0.22, '#c98873');
  } else {
    for (let k = 0; k < 7; k++) fish(c, -0.6 + k * 0.2, 0.05, (k % 2) * 0.1 - 0.03, 0.4 + r() * 0.1, r);
    // the net hangs to dry on poles
    const n = mul(g, T(1.6, y(1.6, 0.7), 0.7), RY(0.5));
    for (const x of [-0.55, 0.55]) P(n, 'trunk', x, 0.75, 0, 0.09, 1.6, 0.09, WOOD);
    P(n, 'box', 0, 1.42, 0, 1.3, 0.05, 0.05, WOOD);
    for (let k = 0; k < 7; k++) {
      P(
        n,
        'box',
        -0.48 + k * 0.16,
        0.95 + Math.abs(k - 3) * 0.05,
        0.03,
        0.02,
        0.95 - Math.abs(k - 3) * 0.1,
        0.02,
        '#c9b78e',
      );
      if (k < 5) P(n, 'box', 0, 0.55 + k * 0.18, 0.03, 1.02, 0.02, 0.02, '#c9b78e');
    }
    for (const x of [-0.35, 0, 0.4]) P(n, 'bud', x, 0.42, 0.04, 0.12, 0.12, 0.12, '#d98474');
    D.barrel(mul(g, T(0, y(-1.15, 0.6), 0)), -1.15, 0.6);
  }
}
function fish(m: Matrix4, x: number, y: number, z: number, s: number, r: () => number) {
  const g = mul(m, T(x, y, z), RY((r() - 0.5) * 0.3), RX(-0.2)),
    c = any(['#8fb3c6', '#a9c0c4', '#d99a84', '#7f9fb5'], r);
  P(g, 'bud', 0, 0, 0, s * 0.32, s * 0.2, s, c);
  P(g, 'cone', 0, 0, -s * 0.52, s * 0.4, s * 0.3, s * 0.12, c, Math.PI / 2);
}

/** Sails on the gable that has the most room, turning slowly */
function sails(p: Plan, rf: Matrix4, along: number, top: number) {
  const e = p.sail,
    hub = Math.max(top + p.rise * 0.28, 2.3),
    size = Math.min(2.9, hub - 0.45),
    g = mul(rf, RY((e * Math.PI) / 2), T(0, hub, along / 2 + 0.55));
  P(g, 'trunk', 0, 0, -0.3, 0.2, 0.9, 0.2, now.style.wood, Math.PI / 2);
  P(g, 'spar', 0, 0, 0.06, size, size, 1, '#7d624a');
  P(g, 'sail', 0, 0, 0.06, size, size, 1, '#f3e8cf');
  P(g, 'bud', 0, 0, 0.16, 0.36, 0.36, 0.26, '#d98474');
}
/** A bell in a little tower astride the ridge, coloured glass and a door with a cross above it */
function belfry(p: Plan, rf: Matrix4, along: number, across: number, top: number) {
  const { style, lod } = now,
    e = p.sail,
    // a tower of its own, or astride the ridge
    tower = p.beside ? p.beside.size / 0.8 : 0,
    w = tower || Math.min(1.35, across * 0.42),
    ridge = top + p.rise,
    g = mul(rf, T(e * (tower ? along / 2 + w * 0.3 : along / 2 - w / 2 - 0.05), 0, 0)),
    wall = style.name === 'norse' ? now.wall : style.name === 'stone' ? style.far : PALE,
    y1 = ridge + 0.55;
  if (!tower) P(g, 'box', 0, (top + y1) / 2, 0, w, y1 - top, w, wall);
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      P(g, 'stone', a * (w / 2 - 0.07), y1 + 0.42, b * (w / 2 - 0.07), 0.15, 0.95, 0.15, style.wood);
  for (const y of [y1, y1 + 0.88]) P(g, 'stone', 0, y, 0, w + 0.14, 0.12, w + 0.14, style.wood);
  // the bell itself moves, see life/church
  P(g, 'box', 0, y1 + 0.78, 0, 0.09, 0.1, w, style.wood);
  const e0 = mul(g, T(0, y1 + 0.74, 0)).elements;
  bells.set(now.h.s, { x: e0[12]!, y: e0[13]!, z: e0[14]!, a: Math.atan2(e0[8]!, e0[10]!) + Math.PI / 2, w: w * 0.62 });
  const rise = w * 1.9,
    n = lod ? 0 : 7;
  P(g, 'cone', 0, y1 + 0.92 + rise / 2, 0, w * 1.42, rise, w * 1.42, now.roof[1]!);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.7) / n,
      q = w * 0.72 * t,
      k = Math.max(5, Math.round((q * 6.283) / 0.26)),
      r = spot(720, i);
    for (let j = 0; j < k; j++)
      P(
        mul(g, RY(((j + (i % 2) / 2) / k) * 6.283), T(0, y1 + 0.94 + rise * (1 - t), q), RX(1.12)),
        'tile',
        0,
        0.04,
        0,
        (6.283 * q) / k,
        0.06,
        (rise / n) * 1.5,
        any(now.roof, r),
        0,
        0,
        0,
        0.94 + r() * 0.12,
      );
  }
  const tip = y1 + 0.92 + rise;
  P(g, 'box', 0, tip + 0.25, 0, 0.05, 0.62, 0.05, GOLD);
  P(g, 'box', 0, tip + 0.34, 0, 0.05, 0.05, 0.3, GOLD);
  // a rose window in each gable
  for (const s of tower ? [-e] : [-1, 1]) {
    const f = mul(rf, RY((s * Math.PI) / 2), T(0, top + p.rise * 0.3, along / 2 + 0.05)),
      R = Math.min(0.42, across * 0.13);
    P(f, 'cyl', 0, 0, 0, R * 2.4, 0.1, R * 2.4, style.trim, Math.PI / 2);
    P(f, 'glass', 0, 0, 0.05, R * 1.3, R * 1.3, 0.06, 0, 0, 0, Math.PI / 4);
    for (let k = 0; k < 8; k++)
      P(
        mul(f, RZ((k / 8) * 6.283)),
        'bud',
        0,
        R * 0.72,
        0.07,
        R * 0.5,
        R * 0.55,
        0.05,
        ['#d98474', '#8fb7c9', '#efc872', '#a3bf88'][k % 4]!,
      );
  }
  // tall windows down the sides are the business of the house; here only a bench by the door
  const [ds, du] = p.doors[0] ?? [0, 0],
    d = faces(now.m, p.w, p.d)[ds]!;
  if (!lod && d.len > 3) {
    const u = du + (du > 0 ? -1.35 : 1.35),
      h = ground(d.m, u, 0.4);
    P(d.m, 'stone', u, h + 0.3, 0.38, 0.95, 0.08, 0.3, style.wood);
    for (const x of [-0.35, 0.35]) P(d.m, 'box', u + x, h + 0.13, 0.38, 0.08, 0.3, 0.26, style.wood);
  }
}
