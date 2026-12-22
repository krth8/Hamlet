import * as T from 'three/webgpu';
import { W, groundAt, samp } from '../core/grid';
import { ACTS, SAYS, busyWith, type Look } from '../life/being';
import { floorAt } from '../world/roads';
import { beings } from '../life/life';
import { indoors } from '../life/indoors';
import { touch } from '../state';
import { spots } from './air';
import { patch } from './patch';
import { U, cam, scene } from './stage';
import {
  type Bit,
  Discard,
  Fn,
  If,
  abs,
  attribute,
  cameraViewMatrix,
  cos,
  float,
  floor,
  fract,
  int,
  length,
  min,
  mix,
  normalGeometry,
  place,
  positionGeometry,
  select,
  sin,
  spot,
  sqrt,
  ss,
  texture,
  varyingProperty,
  vec2,
  vec3,
  vec4,
} from './tsl';

/** Which part of the body something belongs to, and so how it moves. Known to the shader below. */
const BODY = 0,
  LEG = 1,
  OTHER = 2,
  HEAD = 3,
  ARM = 4,
  OTHER_ARM = 5,
  /** held in the hand: a hoe while working, and a lantern after dark */
  TOOL = 6,
  LANTERN = 7,
  /** 8 is the top of the lantern */
  WING = 9,
  OTHER_WING = 10;
interface Piece {
  g: T.BufferGeometry;
  color: string;
  /** 1 to 3: coloured by the tints of the one it belongs to instead */
  tint?: 1 | 2 | 3;
  limb?: number;
  /** what a limb turns about */
  y?: number;
  z?: number;
}
const ball = (x: number, y: number, z: number, w: number, h: number, d: number, detail = 2) =>
  new T.IcosahedronGeometry(0.5, detail).scale(w, h, d).translate(x, y, z);
const leg = (x: number, z: number, y: number, w: number) =>
  new T.CylinderGeometry(w * 0.55, w * 0.45, y, 7).translate(x, y / 2, z);

/** One shape out of many bits, with everything the shader needs to move them */
function assemble(bits: Piece[]) {
  const data: Record<string, number[]> = { position: [], normal: [], aColor: [], aLimb: [] },
    c = new T.Color();
  for (const b of bits) {
    const g = b.g.index ? b.g.toNonIndexed() : b.g,
      n = g.attributes.position!.count;
    c.set(b.color);
    data.position!.push(...g.attributes.position!.array);
    data.normal!.push(...g.attributes.normal!.array);
    for (let i = 0; i < n; i++) {
      data.aColor!.push(c.r, c.g, c.b);
      data.aLimb!.push(b.y ?? 0, b.z ?? 0, b.limb ?? BODY, b.tint ?? 0);
    }
  }
  const out = new T.BufferGeometry();
  for (const [k, v] of Object.entries(data))
    out.setAttribute(k, new T.Float32BufferAttribute(v, k === 'aLimb' ? 4 : 3));
  return out;
}
const tube = (x: number, y: number, z: number, top: number, low: number, h: number, n = 12) =>
  new T.CylinderGeometry(top, low, h, n).translate(x, y, z);
/** Everything above the hips. `up` is how high they sit. */
function torso(kind: 'cap' | 'dress' | 'hat' | 'helm', up = 0): Piece[] {
  const head = { limb: HEAD, y: 0.8 + up, z: 0 },
    arm = { y: 0.71 + up, z: 0 },
    x = 0.185;
  return [
    { g: tube(0, 0.58 + up, 0, 0.115, 0.165, 0.38), color: '#fff', tint: 1 },
    { g: ball(0, 0.75 + up, 0, 0.27, 0.13, 0.22), color: '#fff', tint: 1 },
    { g: tube(0, 0.46 + up, 0, 0.168, 0.172, 0.055), color: '#6d5440' },
    ...(kind === 'dress' ? [{ g: ball(0, 0.56 + up, 0.09, 0.2, 0.3, 0.16), color: '#f4ecdc' }] : []),
    { g: ball(0, 0.94 + up, 0, 0.3, 0.31, 0.29), color: '#fff', tint: 3, ...head },
    { g: ball(0, 0.92 + up, 0.15, 0.06, 0.05, 0.06, 1), color: '#fff', tint: 3, ...head },
    ...[-1, 1].map((e): Piece => ({
      g: ball(e * 0.065, 0.96 + up, 0.136, 0.032, 0.045, 0.02, 1),
      color: '#2b2118',
      ...head,
    })),
    {
      g: ball(0, 0.97 + up, -0.035, 0.32, 0.3, 0.28),
      color: kind === 'dress' ? '#fff' : '#6b4a32',
      tint: kind === 'dress' ? 2 : undefined,
      ...head,
    },
    ...(kind === 'helm'
      ? ([
          { g: ball(0, 1.0 + up, -0.01, 0.35, 0.3, 0.35), color: '#fff', tint: 2, ...head },
          { g: tube(0, 0.985 + up, 0, 0.18, 0.185, 0.05, 16), color: '#7f8a92', ...head },
          { g: new T.ConeGeometry(0.05, 0.14, 8).translate(0, 1.2 + up, -0.01), color: '#fff', tint: 2, ...head },
          { g: new T.BoxGeometry(0.035, 0.13, 0.03).translate(0, 0.95 + up, 0.175), color: '#7f8a92', ...head },
          // a spear, held upright
          { g: tube(x + 0.04, 0.78 + up, 0.09, 0.016, 0.016, 1.56, 6), color: '#a98a68', limb: ARM, ...arm },
          {
            g: new T.ConeGeometry(0.045, 0.2, 6).translate(x + 0.04, 1.65 + up, 0.09),
            color: '#c9d1d6',
            limb: ARM,
            ...arm,
          },
          { g: ball(-x - 0.06, 0.55 + up, 0.05, 0.07, 0.36, 0.28), color: '#fff', tint: 1, limb: OTHER_ARM, ...arm },
          { g: ball(-x - 0.09, 0.56 + up, 0.05, 0.04, 0.1, 0.1, 1), color: '#f3e8cf', limb: OTHER_ARM, ...arm },
        ] as Piece[])
      : kind === 'hat'
        ? ([
            { g: tube(0, 1.05 + up, 0, 0.29, 0.31, 0.03, 16), color: '#fff', tint: 2, ...head },
            { g: tube(0, 1.11 + up, 0, 0.1, 0.16, 0.12), color: '#fff', tint: 2, ...head },
          ] as Piece[])
        : kind === 'cap'
          ? ([
              { g: ball(0, 1.05 + up, -0.02, 0.35, 0.17, 0.35), color: '#fff', tint: 2, ...head },
              { g: ball(0.02, 1.13 + up, -0.08, 0.16, 0.12, 0.2), color: '#fff', tint: 2, ...head },
            ] as Piece[])
          : ([{ g: ball(0, 0.83 + up, -0.12, 0.2, 0.12, 0.14), color: '#fff', tint: 2, ...head }] as Piece[])),
    ...[1, -1].flatMap((e): Piece[] => {
      const limb = e > 0 ? ARM : OTHER_ARM;
      return [
        { g: tube(e * x, 0.6 + up, 0, 0.055, 0.05, 0.25, 8), color: '#fff', tint: 1, limb, ...arm },
        { g: ball(e * x, 0.71 + up, 0, 0.12, 0.12, 0.12, 1), color: '#fff', tint: 1, limb, ...arm },
        { g: ball(e * x, 0.455 + up, 0, 0.09, 0.09, 0.09, 1), color: '#fff', tint: 3, limb, ...arm },
      ];
    }),
    ...([
      {
        g: new T.CylinderGeometry(0.018, 0.018, 0.85, 6).rotateX(Math.PI / 2).translate(x, 0.45 + up, 0.24),
        color: '#a98a68',
      },
      { g: new T.BoxGeometry(0.13, 0.16, 0.03).translate(x, 0.38 + up, 0.66), color: '#6f757a' },
    ].map((b) => ({ ...b, limb: TOOL, ...arm })) as Piece[]),
    { g: new T.BoxGeometry(0.11, 0.14, 0.11).translate(-x, 0.32 + up, 0.02), color: '#ffd27a', limb: LANTERN, ...arm },
    {
      g: new T.ConeGeometry(0.09, 0.08, 4).rotateY(Math.PI / 4).translate(-x, 0.43 + up, 0.02),
      color: '#39424a',
      limb: LANTERN + 1,
      ...arm,
    },
  ];
}
const person = (kind: 'cap' | 'dress' | 'hat' | 'helm') => () =>
  assemble([
    ...torso(kind),
    ...[1, -1].flatMap((e): Piece[] => {
      const limb = { limb: e > 0 ? LEG : OTHER, y: 0.4, z: 0 };
      return [
        { g: tube(e * 0.075, 0.22, 0, 0.065, 0.055, 0.36, 8), color: '#7a6552', ...limb },
        { g: ball(e * 0.075, 0.05, 0.03, 0.11, 0.1, 0.18, 1), color: '#4f3d30', ...limb },
      ];
    }),
    ...(kind === 'dress' ? [{ g: tube(0, 0.29, 0, 0.15, 0.25, 0.4, 16), color: '#fff', tint: 1 } as Piece] : []),
  ]);
/** A horse with its saddle on, and whoever rides it as a part of it */
function horse(rider: boolean) {
  const coat = '#a06f4b',
    mane = '#4f382a',
    neck = { limb: HEAD, y: 0.8, z: 0.4 };
  return assemble([
    ...(rider ? torso('cap', 0.52) : []),
    ...(rider ? [1, -1] : []).map((e): Piece => ({
      g: tube(0, 0, 0, 0.07, 0.055, 0.42, 8)
        .rotateZ(e * 0.35)
        .rotateX(-0.5)
        .translate(e * 0.27, 0.74, 0.1),
      color: '#7a6552',
    })),
    { g: ball(0, 0.72, 0, 0.44, 0.46, 1.06), color: coat },
    { g: ball(0, 0.76, 0.34, 0.38, 0.42, 0.42), color: coat },
    { g: tube(0, 0.93, 0, 0.19, 0.24, 0.05), color: '#b5533f' },
    { g: new T.CylinderGeometry(0.1, 0.16, 0.56, 10).rotateX(0.65).translate(0, 1, 0.56), color: coat, ...neck },
    { g: ball(0, 1.22, 0.78, 0.2, 0.22, 0.42), color: coat, ...neck },
    { g: ball(0, 1.17, 0.95, 0.17, 0.16, 0.16), color: '#c79a76', ...neck },
    { g: new T.BoxGeometry(0.06, 0.6, 0.14).rotateX(0.65).translate(0, 1.09, 0.45), color: mane, ...neck },
    { g: ball(0, 0.64, -0.6, 0.12, 0.5, 0.14), color: mane },
    ...[1, -1].flatMap((e): Piece[] => [
      { g: new T.ConeGeometry(0.045, 0.13, 6).translate(e * 0.07, 1.36, 0.66), color: coat, ...neck },
      { g: ball(e * 0.095, 1.25, 0.8, 0.03, 0.05, 0.05, 1), color: '#2b2118', ...neck },
      ...[0.34, -0.36].flatMap((z): Piece[] => {
        const limb = { limb: e * z > 0 ? LEG : OTHER, y: 0.56, z };
        return [
          { g: tube(e * 0.13, 0.32, z, 0.085, 0.05, 0.5, 8), color: coat, ...limb },
          { g: tube(e * 0.13, 0.05, z, 0.055, 0.07, 0.1, 8), color: mane, ...limb },
        ];
      }),
    ]),
  ]);
}
/** A thin wing out to one side, rounded at the tip */
const wing = (e: number, span: number, deep: number, y: number, z: number) =>
  new T.SphereGeometry(0.5, 8, 5).scale(span, 0.02, deep).translate(e * (span / 2 + 0.02), y, z);
function deer(horns: boolean) {
  const neck = { limb: HEAD, y: 0.72, z: 0.28 };
  return assemble([
    { g: ball(0, 0.62, 0, 0.3, 0.33, 0.78), color: '#fff', tint: 1 },
    { g: ball(0, 0.65, 0.22, 0.27, 0.32, 0.32), color: '#fff', tint: 1 },
    { g: ball(0, 0.54, 0.02, 0.24, 0.2, 0.6), color: '#fff', tint: 2 },
    { g: ball(0, 0.68, -0.38, 0.1, 0.15, 0.08, 1), color: '#fff', tint: 2 },
    {
      g: new T.CylinderGeometry(0.07, 0.115, 0.42, 9).rotateX(0.55).translate(0, 0.86, 0.37),
      color: '#fff',
      tint: 1,
      ...neck,
    },
    { g: ball(0, 1.05, 0.52, 0.15, 0.16, 0.28), color: '#fff', tint: 1, ...neck },
    { g: ball(0, 1.02, 0.64, 0.09, 0.09, 0.1, 1), color: '#fff', tint: 2, ...neck },
    { g: ball(0, 1.035, 0.69, 0.04, 0.035, 0.03, 1), color: '#2b2118', ...neck },
    ...[1, -1].flatMap((e): Piece[] => [
      {
        g: ball(0, 0, 0, 0.16, 0.05, 0.08, 1)
          .rotateZ(e * 0.35)
          .translate(e * 0.12, 1.12, 0.43),
        color: '#fff',
        tint: 1,
        ...neck,
      },
      { g: ball(e * 0.07, 1.08, 0.56, 0.025, 0.04, 0.04, 1), color: '#2b2118', ...neck },
      ...(horns
        ? [
            [0.08, 1.24, 0.42, 0.28, 0.4],
            [0.17, 1.42, 0.4, 0.22, 0.1],
            [0.2, 1.32, 0.46, 0.16, 1.1],
            [0.13, 1.36, 0.36, 0.16, -0.5],
          ].map(([x, y, z, h, lean]): Piece => ({
            g: new T.CylinderGeometry(0.012, 0.02, h!, 5).rotateZ(-e * lean!).translate(e * x!, y!, z!),
            color: '#fff',
            tint: 3,
            ...neck,
          }))
        : []),
      ...[0.26, -0.27].flatMap((z): Piece[] => {
        const limb = { limb: e * z > 0 ? LEG : OTHER, y: 0.52, z };
        return [
          { g: tube(e * 0.09, 0.3, z, 0.055, 0.028, 0.5, 7), color: '#fff', tint: 1, ...limb },
          { g: tube(e * 0.09, 0.03, z, 0.03, 0.035, 0.07, 6), color: '#4f3d30', ...limb },
        ];
      }),
    ]),
  ]);
}
const SHAPES: Record<Look, () => T.BufferGeometry> = {
  sheep() {
    const wool: Piece[] = [
      ball(0, 0.46, -0.02, 0.5, 0.46, 0.7),
      ball(0.1, 0.52, 0.14, 0.34, 0.36, 0.36, 1),
      ball(-0.1, 0.53, 0.02, 0.36, 0.36, 0.36, 1),
      ball(0.09, 0.52, -0.16, 0.36, 0.36, 0.36, 1),
      ball(-0.09, 0.5, -0.24, 0.3, 0.32, 0.28, 1),
      ball(0, 0.47, -0.39, 0.14, 0.17, 0.14, 1),
    ].map((g) => ({ g, color: '#fff', tint: 1 }));
    const head = { limb: HEAD, y: 0.56, z: 0.26 };
    return assemble([
      ...wool,
      { g: ball(0, 0.6, 0.42, 0.21, 0.24, 0.3), color: '#fff', tint: 2, ...head },
      { g: ball(0, 0.7, 0.34, 0.24, 0.17, 0.22, 1), color: '#fff', tint: 1, ...head },
      ...[-1, 1].flatMap((e): Piece[] => [
        {
          g: ball(0, 0, 0, 0.15, 0.05, 0.08, 1)
            .rotateZ(e * -0.35)
            .translate(e * 0.15, 0.64, 0.35),
          color: '#fff',
          tint: 2,
          ...head,
        },
        { g: ball(e * 0.085, 0.64, 0.51, 0.035, 0.05, 0.035, 1), color: '#2b2118', ...head },
        { g: leg(e * 0.13, 0.19, 0.32, 0.085), color: '#fff', tint: 2, limb: e > 0 ? LEG : OTHER, y: 0.32, z: 0.19 },
        { g: leg(e * 0.13, -0.24, 0.32, 0.085), color: '#fff', tint: 2, limb: e > 0 ? OTHER : LEG, y: 0.32, z: -0.24 },
      ]),
    ]);
  },
  hen() {
    const head = { limb: HEAD, y: 0.26, z: 0.07 };
    return assemble([
      { g: ball(0, 0.2, 0, 0.21, 0.22, 0.3), color: '#fff', tint: 1 },
      { g: ball(0, 0.27, -0.13, 0.1, 0.2, 0.16, 1), color: '#fff', tint: 1 },
      { g: ball(0, 0.32, 0.13, 0.13, 0.19, 0.13), color: '#fff', tint: 1, ...head },
      { g: ball(0, 0.42, 0.13, 0.04, 0.08, 0.1, 1), color: '#fff', tint: 2, ...head },
      { g: ball(0, 0.3, 0.2, 0.04, 0.07, 0.03, 1), color: '#fff', tint: 2, ...head },
      {
        g: new T.ConeGeometry(0.03, 0.08, 6).rotateX(Math.PI / 2).translate(0, 0.35, 0.22),
        color: '#fff',
        tint: 3,
        ...head,
      },
      ...[1, -1].flatMap((e): Piece[] => [
        { g: ball(e * 0.1, 0.21, -0.02, 0.06, 0.14, 0.2, 1), color: '#fff', tint: 1 },
        { g: ball(e * 0.055, 0.36, 0.17, 0.02, 0.025, 0.02, 1), color: '#2b2118', ...head },
        {
          g: tube(e * 0.05, 0.05, 0, 0.012, 0.012, 0.12, 5),
          color: '#fff',
          tint: 3,
          limb: e > 0 ? LEG : OTHER,
          y: 0.11,
        },
      ]),
    ]);
  },
  duck() {
    const head = { limb: HEAD, y: 0.12, z: 0.13 };
    return assemble([
      { g: ball(0, 0.05, 0, 0.26, 0.22, 0.44), color: '#fff', tint: 1 },
      { g: ball(0, 0.12, -0.2, 0.13, 0.1, 0.16, 1), color: '#fff', tint: 1 },
      { g: ball(0, 0.18, 0.16, 0.11, 0.24, 0.11), color: '#fff', tint: 2, ...head },
      { g: ball(0, 0.3, 0.18, 0.15, 0.15, 0.17), color: '#fff', tint: 2, ...head },
      { g: ball(0, 0.28, 0.29, 0.09, 0.035, 0.12, 1), color: '#fff', tint: 3, ...head },
      ...[1, -1].flatMap((e): Piece[] => [
        { g: ball(e * 0.11, 0.1, -0.04, 0.07, 0.14, 0.29, 1), color: '#fff', tint: 1 },
        { g: ball(e * 0.065, 0.32, 0.22, 0.02, 0.03, 0.02, 1), color: '#2b2118', ...head },
      ]),
    ]);
  },
  stag: () => deer(true),
  doe: () => deer(false),
  rabbit() {
    const head = { limb: HEAD, y: 0.16, z: 0.1 };
    return assemble([
      { g: ball(0, 0.13, -0.03, 0.18, 0.2, 0.28), color: '#fff', tint: 1 },
      { g: ball(0, 0.15, -0.18, 0.09, 0.09, 0.08, 1), color: '#fff', tint: 2 },
      { g: ball(0, 0.22, 0.13, 0.14, 0.14, 0.17), color: '#fff', tint: 1, ...head },
      { g: ball(0, 0.2, 0.2, 0.07, 0.06, 0.06, 1), color: '#fff', tint: 2, ...head },
      ...[1, -1].flatMap((e): Piece[] => [
        {
          g: ball(0, 0.09, 0, 0.045, 0.2, 0.03, 1)
            .rotateX(-0.35)
            .rotateZ(e * -0.18)
            .translate(e * 0.04, 0.28, 0.09),
          color: '#fff',
          tint: 1,
          ...head,
        },
        { g: ball(e * 0.06, 0.235, 0.17, 0.02, 0.03, 0.03, 1), color: '#2b2118', ...head },
        { g: ball(e * 0.07, 0.04, 0.08, 0.05, 0.08, 0.1, 1), color: '#fff', tint: 1, limb: LEG, y: 0.1, z: 0.08 },
        { g: ball(e * 0.085, 0.06, -0.09, 0.07, 0.11, 0.17, 1), color: '#fff', tint: 1, limb: OTHER, y: 0.1, z: -0.09 },
      ]),
    ]);
  },
  bird() {
    const head = { limb: HEAD, y: 0.14, z: 0.06 };
    return assemble([
      { g: ball(0, 0.11, 0, 0.13, 0.12, 0.24), color: '#fff', tint: 1 },
      {
        g: new T.ConeGeometry(0.06, 0.16, 4).scale(1, 1, 0.3).rotateX(-1.45).translate(0, 0.12, -0.17),
        color: '#fff',
        tint: 2,
      },
      { g: ball(0, 0.18, 0.11, 0.1, 0.1, 0.11), color: '#fff', tint: 1, ...head },
      {
        g: new T.ConeGeometry(0.018, 0.06, 5).rotateX(Math.PI / 2).translate(0, 0.175, 0.185),
        color: '#fff',
        tint: 3,
        ...head,
      },
      ...[1, -1].flatMap((e): Piece[] => [
        { g: ball(e * 0.045, 0.2, 0.14, 0.015, 0.02, 0.02, 1), color: '#2b2118', ...head },
        {
          g: tube(e * 0.03, 0.03, 0, 0.007, 0.007, 0.07, 4),
          color: '#fff',
          tint: 3,
          limb: e > 0 ? LEG : OTHER,
          y: 0.06,
        },
        {
          g: wing(e, 0.36, 0.17, 0.15, -0.01),
          color: '#fff',
          tint: 2,
          limb: e > 0 ? WING : OTHER_WING,
          y: 0.15,
          z: e * 0.05,
        },
      ]),
    ]);
  },
  moth: () =>
    assemble([
      { g: ball(0, 0.02, 0, 0.02, 0.02, 0.12, 1), color: '#fff', tint: 2 },
      ...[1, -1].flatMap((e): Piece[] => [
        { g: wing(e, 0.13, 0.12, 0.02, 0.025), color: '#fff', tint: 1, limb: e > 0 ? WING : OTHER_WING, y: 0.02, z: 0 },
        { g: wing(e, 0.1, 0.09, 0.02, -0.045), color: '#fff', tint: 1, limb: e > 0 ? WING : OTHER_WING, y: 0.02, z: 0 },
      ]),
    ]),
  cap: person('cap'),
  dress: person('dress'),
  hat: person('hat'),
  rider: () => horse(true),
  horse: () => horse(false),
  guard: person('helm'),
};
/** How far each sinks when it lies down */
const LOW: Partial<Record<Look, number>> = { sheep: 0.22, hen: 0.08, stag: 0.4, doe: 0.4, rabbit: 0.03 };

const tone: Bit = varyingProperty('vec3', 'vTone'),
  lit: Bit = varyingProperty('float', 'vLit'),
  PIVOT = 0.42;
const turned = (p: Bit, a: Bit): Bit => {
  const c = cos(a).toVar(),
    s = sin(a).toVar();
  return vec2(c.mul(p.x).sub(s.mul(p.y)), s.mul(p.x).add(c.mul(p.y)));
};
/** Colours travel three to an attribute, since a mesh can only have so many of those */
const pack = (c: T.Color) => {
  const n = (v: number) => Math.round(Math.sqrt(Math.min(1, v)) * 255);
  return n(c.r) * 65536 + n(c.g) * 256 + n(c.b);
};
const unpack = (v: Bit): Bit => {
  const r = floor(v.div(65536)).toVar(),
    g = floor(v.sub(r.mul(65536)).div(256)).toVar(),
    c = vec3(r, g, v.sub(r.mul(65536)).sub(g.mul(256)))
      .div(255)
      .toVar();
  return c.mul(c);
};
/** Limbs and all else that moves. Knows the parts of the body above, and what people do by the order of ACTS. */
const moving = (look: Look) => () => {
  const M = attribute('iM', 'vec4'),
    [stride, speed, busy] = [M.x, M.y, M.z],
    act = int(M.w).toVar(),
    limbs = attribute('aLimb', 'vec4'),
    limb = int(limbs.z.add(0.5)).toVar(),
    hinge = limbs.yx,
    p = positionGeometry,
    T0 = U.t,
    t = T0.add(fract(M.w).mul(9)).toVar(),
    swing = sin(stride)
      .mul(min(speed.mul(0.55), 0.75))
      .toVar(),
    winged = look === 'bird' || look === 'moth' || look === 'hen' || look === 'duck';
  // how far a limb is bent
  const be = float(0).toVar();
  const doing = (n: number, a: Bit) => If(act.equal(n), () => be.subAssign(busy.mul(a)));
  If(limb.equal(LEG).or(limb.equal(OTHER)), () => {
    be.assign(select(act.equal(6), busy.mul(-1.35), select(limb.equal(LEG), swing, swing.negate())));
  })
    .ElseIf(limb.equal(HEAD), () => {
      be.assign(
        select(
          act.equal(1),
          busy.mul(
            sin(T0.mul(7).add(stride))
              .mul(0.12)
              .add(EAT[look] ?? 1.05),
          ),
          select(
            act.equal(2),
            busy.mul(0.45),
            select(act.equal(3), busy.mul(sin(t.mul(4))).mul(0.09), sin(stride.mul(2)).mul(min(speed, 1)).mul(0.06)),
          ),
        ),
      );
    })
    .ElseIf(limb.greaterThan(3).and(limb.lessThan(WING)), () => {
      const right = limb.equal(ARM).or(limb.equal(TOOL)).toVar();
      be.assign(select(right, swing.negate(), swing));
      If(limb.greaterThan(TOOL), () => be.mulAssign(0.3));
      doing(3, select(right, sin(t.mul(5)).mul(0.45).add(0.8), sin(t.mul(3.1)).mul(0.3).add(0.35)));
      doing(
        4,
        sin(t.mul(4))
          .mul(0.6)
          .add(select(right, 1, 1.1)),
      );
      doing(5, select(right, sin(t.mul(12)).mul(0.4).add(2.6), 0));
      // now and then a sip
      doing(
        6,
        select(
          right,
          ss(0.75, 0.95, sin(t.mul(0.9)))
            .mul(1.35)
            .add(0.75),
          0.7,
        ),
      );
      doing(
        7,
        select(
          right,
          sqrt(abs(sin(t.mul(3.2))))
            .mul(0.75)
            .add(1.35),
          0.9,
        ),
      );
      doing(8, select(right, sin(t.mul(1.3)).mul(0.06).add(0.8), 0.75));
    });
  // leaning over the work, from the hips up
  const le = select(
    act
      .equal(4)
      .and(limb.equal(BODY).or(limb.greaterThan(OTHER)))
      .and(p.y.greaterThan(PIVOT)),
    busy.mul(sin(t.mul(4)).mul(0.12).add(0.4)),
    0,
  ).toVar();
  const n = vec3(normalGeometry).toVar(),
    own = vec3(p).toVar();
  // the hoe is also a hammer when short, and a rod when long
  If(limb.equal(TOOL).and(act.equal(7)), () => own.z.mulAssign(0.55)).ElseIf(limb.equal(TOOL).and(act.equal(8)), () => {
    own.z.mulAssign(2.2);
    own.xy.assign(mix(own.xy, vec2(0.185, 0.45), 0.75));
  });
  // wings beat in the air and lie along the back on the ground
  if (winged)
    If(limb.greaterThanEqual(WING), () => {
      const beat =
          look === 'moth'
            ? sin(T0.mul(17).add(M.w.mul(60)))
                .mul(1.05)
                .add(0.35)
            : mix(
                -1.35,
                sin(T0.mul(13).add(M.w.mul(60)))
                  .mul(0.85)
                  .mul(ss(-0.6, 0.2, sin(T0.mul(0.9).add(M.w.mul(90)))))
                  .add(0.15),
                ss(0.3, 1.2, speed),
              ),
        a = beat.mul(select(limb.equal(WING), 1, -1)).toVar();
      n.xy.assign(turned(n.xy, a));
      own.xy.assign(turned(own.xy.sub(hinge), a).add(hinge));
    });
  n.zy.assign(turned(n.zy, be.add(le).negate()));
  const q = vec3(own).toVar();
  q.zy.assign(turned(own.zy.sub(hinge), be.negate()).add(hinge));
  q.zy.assign(turned(q.zy.sub(vec2(0, PIVOT)), le.negate()).add(vec2(0, PIVOT)));
  q.y.addAssign(
    abs(sin(stride))
      .mul(HOP[look] ?? 0.035)
      .mul(min(speed, 1.5)),
  );
  // lying down, and sitting
  If(act.equal(2), () => {
    If(limb.equal(LEG).or(limb.equal(OTHER)), () => q.y.mulAssign(busy.mul(-0.8).add(1))).Else(() =>
      q.y.subAssign(busy.mul(LOW[look] ?? 0)),
    );
  });
  If(act.equal(6), () => q.y.subAssign(busy.mul(0.1)));
  // put away: the tool when not at work, the lantern by day and when hands are full
  const idle = act
      .notEqual(4)
      .and(act.lessThan(7).or(act.greaterThan(8)))
      .or(busy.lessThan(0.3)),
    held = U.night.lessThan(0.55).or(act.equal(4)).or(act.greaterThan(5));
  If(
    limb
      .equal(TOOL)
      .and(idle)
      .or(limb.equal(LANTERN).or(limb.equal(8)).and(held)),
    () => q.assign(vec3(0, 0.6, 0)),
  );
  lit.assign(select(limb.equal(LANTERN), 1, 0));
  const tints = attribute('iT', 'vec3'),
    k = limbs.w;
  tone.assign(
    select(
      k.greaterThan(0.5),
      unpack(select(k.greaterThan(2.5), tints.z, select(k.greaterThan(1.5), tints.y, tints.x))),
      attribute('aColor', 'vec3'),
    ).mul(ss(0, 0.75, p.y).mul(0.3).add(0.8)),
  );
  return place(q, spot(), n);
};
const HOP: Partial<Record<Look, number>> = { rabbit: 0.11, bird: 0, moth: 0 },
  EAT: Partial<Record<Look, number>> = { hen: 1.5, duck: 1.2, stag: 1.55, doe: 1.55, horse: 1.45 };

const CAP = touch ? 90 : 240;
interface Crowd {
  mesh: T.InstancedMesh;
  move: T.InstancedBufferAttribute;
  tints: T.InstancedBufferAttribute;
}
function crowd(look: Look): Crowd {
  const g = SHAPES[look](),
    add = (name: string, n: number) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(CAP * n), n);
      a.setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    },
    move = add('iM', 4),
    tints = add('iT', 3);
  const m = patch({
    gloss: [0.1, 12, 1],
    at: moving(look),
    color: () => tone,
    shines: () => vec3(2.4, 1.5, 0.55).mul(lit),
  });
  const mesh = new T.InstancedMesh(g, m, CAP);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, move, tints };
}
const crowds = {} as Partial<Record<Look, Crowd>>;

/** The real shadows are only redrawn when the village changes, so those who move have a soft one of their own */
const shade = new T.InstancedMesh(new T.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2), new T.NodeMaterial(), CAP * 2);
Object.assign(shade.material, {
  transparent: true,
  depthWrite: false,
  fog: false,
  lights: false,
  polygonOffset: true,
  polygonOffsetFactor: -4,
  polygonOffsetUnits: -4,
  positionNode: Fn(() => place(positionGeometry))(),
  fragmentNode: vec4(0.06, 0.07, 0.05, ss(1, 0.25, length(positionGeometry.xz.mul(2))).mul(0.42)),
});
shade.frustumCulled = false;
shade.renderOrder = 1;
scene.add(shade);

/** What people say has no words: a few painted signs in a bubble */
const TALK = 40;
function signs() {
  const c = document.createElement('canvas');
  c.width = 128 * SAYS.length;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.lineWidth = 7;
  g.lineCap = g.lineJoin = 'round';
  SAYS.forEach((what, i) => {
    g.setTransform(1, 0, 0, 1, i * 128, 0);
    g.strokeStyle = '#2b2118';
    g.fillStyle = '#fbf3df';
    const p = new Path2D(
      what === 'cross'
        ? 'M64 8 78 24 98 14 98 34 120 40 106 56 118 74 96 78 90 96 72 88 60 120 52 88 32 96 30 78 8 72 22 56 10 38 32 34 34 14 52 24Z'
        : 'M20 14H108Q118 14 118 26V76Q118 88 108 88H72L58 114 52 88H20Q10 88 10 76V26Q10 14 20 14Z',
    );
    g.fill(p);
    g.stroke(p);
    g.fillStyle = g.strokeStyle = what === 'cross' ? '#b5432f' : what === 'heart' ? '#d0574a' : '#5c4a3a';
    if (what === 'chat')
      for (const x of [40, 64, 88]) {
        g.beginPath();
        g.arc(x, 52, 7.5, 0, 7);
        g.fill();
      }
    if (what === 'cross') g.stroke(new Path2D('M38 56C44 40 56 44 50 56S66 70 68 54M84 36V56M84 70V71'));
    if (what === 'heart')
      g.fill(new Path2D('M64 78C28 54 40 28 56 32 61 33 63 37 64 41 65 37 67 33 72 32 88 28 100 54 64 78Z'));
    if (what === 'tune') {
      g.stroke(new Path2D('M52 68V32L84 26V62'));
      for (const [x, y] of [
        [45, 69],
        [77, 63],
      ] as const) {
        g.beginPath();
        g.ellipse(x, y, 10, 8, -0.3, 0, 7);
        g.fill();
      }
    }
  });
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
const painting = signs(),
  say = spots(
    TALK,
    { aSay: 2 },
    (p) => {
      const what = attribute('aSay', 'vec2'),
        far = cameraViewMatrix.mul(vec4(p, 1)).z.negate();
      // at most 120 pixels high
      return { at: p, size: min(min(1, what.y.mul(5)).mul(0.5), far.mul(120).div(U.px)), pass: what.x };
    },
    (what, q) => {
      const c = texture(
        painting,
        vec2(
          q.x
            .mul(0.5)
            .add(0.5)
            .add(floor(what.add(0.5)))
            .div(SAYS.length),
          q.y.mul(0.5).add(0.5),
        ),
      )
        .level(0)
        .toVar();
      If(c.a.lessThan(0.05), () => void Discard());
      return vec4(c.rgb.mul(0.9), c.a);
    },
  );
say.mesh.renderOrder = 4;

const M = new T.Matrix4(),
  Q = new T.Quaternion(),
  L = new T.Quaternion(),
  E = new T.Euler(),
  V = new T.Vector3(),
  N = new T.Vector3(),
  Z = new T.Vector3(),
  UP = new T.Vector3(0, 1, 0),
  col = new T.Color();
const SMALL = new Set<Look>(['sheep', 'horse', 'hen', 'stag', 'doe', 'rabbit']),
  WIDE: Partial<Record<Look, [number, number]>> = {
    sheep: [0.72, 1.05],
    rider: [0.8, 1.6],
    horse: [0.7, 1.5],
    hen: [0.34, 0.42],
    duck: [0.36, 0.55],
    stag: [0.55, 1.15],
    doe: [0.55, 1.1],
    rabbit: [0.26, 0.4],
    bird: [0.3, 0.3],
    moth: [0.12, 0.12],
  };
const FAR = touch ? 70 : 110;

/** Show everyone who is near enough to be seen */
export function drawCreatures() {
  const n: Partial<Record<Look, number>> = {};
  let shadows = 0,
    bubbles = 0;
  for (const b of indoors.length ? [...beings, ...indoors] : beings) {
    if (b.here < 0.02) continue;
    const swims = b.look === 'duck',
      y = swims ? Math.max(groundAt(b.x, b.z), samp(W, b.x, b.z), 0) : (b.level?.(b.x, b.z) ?? floorAt(b.x, b.z));
    if (V.set(b.x, y, b.z).distanceToSquared(cam.position) > FAR * FAR) continue;
    const c = (crowds[b.look] ??= crowd(b.look)),
      i = n[b.look] ?? 0;
    if (i >= CAP) continue;
    n[b.look] = i + 1;
    const e = 0.25,
      // pops up a little too big before it settles, like the buildings do
      q = b.here - 1,
      size = b.size * Math.max(0.001, 1 + 2.7 * q * q * q + 1.7 * q * q);
    if (swims || y > groundAt(b.x, b.z) + 0.05) N.copy(UP);
    else
      N.set(
        groundAt(b.x - e, b.z) - groundAt(b.x + e, b.z),
        2 * e,
        groundAt(b.x, b.z - e) - groundAt(b.x, b.z + e),
      ).normalize();
    // people stand upright, animals along the slope
    L.setFromUnitVectors(UP, SMALL.has(b.look) ? N : UP);
    const up = b.up ?? 0;
    V.y += up;
    // in bed: on the back, with the head behind
    const lies = b.act === 'sleep' && !b.route.length && !b.halt;
    M.compose(V, Q.setFromEuler(E.set(lies ? -Math.PI / 2 : 0, b.a, 0, 'YXZ')).premultiply(L), Z.setScalar(size));
    V.y -= up;
    c.mesh.setMatrixAt(i, M);
    c.move.setXYZW(i, b.step, b.v / b.size, b.settled, ACTS.indexOf(busyWith(b)) + (b.s % 97) / 100);
    const [t1 = 0, t2 = 0, t3 = 0] = b.tints.map((t) => pack(col.set(t)));
    c.tints.setXYZ(i, t1, t2, t3);
    if (b.say && bubbles < TALK) {
      say.at.setXYZ(bubbles, b.x, y + (b.look === 'rider' ? 2.05 : 1.5) * size, b.z);
      say.rest.aSay!.setXY(bubbles++, SAYS.indexOf(b.say.what), b.say.time);
    }
    if (shadows >= shade.instanceMatrix.count) continue;
    L.setFromUnitVectors(UP, N);
    const [wide, long] = WIDE[b.look] ?? [0.5, 0.5];
    M.compose(
      V.addScaledVector(N, 0.03),
      Q.setFromEuler(E.set(0, b.a, 0)).premultiply(L),
      Z.set(size * wide, size, size * long),
    );
    shade.setMatrixAt(shadows++, M);
  }
  say.geometry.instanceCount = bubbles;
  say.mesh.visible = bubbles > 0;
  say.at.needsUpdate = say.rest.aSay!.needsUpdate = true;
  shade.count = shadows;
  if (shadows) shade.instanceMatrix.needsUpdate = true;
  for (const [k, c] of Object.entries(crowds) as [Look, Crowd][]) {
    c.mesh.count = n[k] ?? 0;
    if (c.mesh.count) for (const a of [c.mesh.instanceMatrix, c.move, c.tints]) a.needsUpdate = true;
  }
}
