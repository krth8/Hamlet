import * as T from 'three';
import { W, groundAt, samp } from '../core/grid';
import { ACTS, SAYS, busyWith, type Look } from '../life/being';
import { floorAt } from '../world/roads';
import { beings } from '../life/life';
import { touch } from '../state';
import { patch } from './patch';
import { U as uniforms, cam, scene } from './stage';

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
interface Bit {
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
function assemble(bits: Bit[]) {
  const data: Record<string, number[]> = { position: [], normal: [], aColor: [], aTint: [], aLimb: [] },
    c = new T.Color();
  for (const b of bits) {
    const g = b.g.index ? b.g.toNonIndexed() : b.g,
      n = g.attributes.position!.count;
    c.set(b.color);
    data.position!.push(...g.attributes.position!.array);
    data.normal!.push(...g.attributes.normal!.array);
    for (let i = 0; i < n; i++) {
      data.aColor!.push(c.r, c.g, c.b);
      data.aTint!.push(b.tint ?? 0);
      data.aLimb!.push(b.y ?? 0, b.z ?? 0, b.limb ?? BODY);
    }
  }
  const out = new T.BufferGeometry();
  for (const [k, v] of Object.entries(data))
    out.setAttribute(k, new T.Float32BufferAttribute(v, k === 'aTint' ? 1 : 3));
  return out;
}
const tube = (x: number, y: number, z: number, top: number, low: number, h: number, n = 12) =>
  new T.CylinderGeometry(top, low, h, n).translate(x, y, z);
/** Everything above the hips. `up` is how high they sit. */
function torso(kind: 'cap' | 'dress' | 'hat' | 'helm', up = 0): Bit[] {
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
    ...[-1, 1].map((e): Bit => ({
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
        ] as Bit[])
      : kind === 'hat'
        ? ([
            { g: tube(0, 1.05 + up, 0, 0.29, 0.31, 0.03, 16), color: '#fff', tint: 2, ...head },
            { g: tube(0, 1.11 + up, 0, 0.1, 0.16, 0.12), color: '#fff', tint: 2, ...head },
          ] as Bit[])
        : kind === 'cap'
          ? ([
              { g: ball(0, 1.05 + up, -0.02, 0.35, 0.17, 0.35), color: '#fff', tint: 2, ...head },
              { g: ball(0.02, 1.13 + up, -0.08, 0.16, 0.12, 0.2), color: '#fff', tint: 2, ...head },
            ] as Bit[])
          : ([{ g: ball(0, 0.83 + up, -0.12, 0.2, 0.12, 0.14), color: '#fff', tint: 2, ...head }] as Bit[])),
    ...[1, -1].flatMap((e): Bit[] => {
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
    ].map((b) => ({ ...b, limb: TOOL, ...arm })) as Bit[]),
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
    ...[1, -1].flatMap((e): Bit[] => {
      const limb = { limb: e > 0 ? LEG : OTHER, y: 0.4, z: 0 };
      return [
        { g: tube(e * 0.075, 0.22, 0, 0.065, 0.055, 0.36, 8), color: '#7a6552', ...limb },
        { g: ball(e * 0.075, 0.05, 0.03, 0.11, 0.1, 0.18, 1), color: '#4f3d30', ...limb },
      ];
    }),
    ...(kind === 'dress' ? [{ g: tube(0, 0.29, 0, 0.15, 0.25, 0.4, 16), color: '#fff', tint: 1 } as Bit] : []),
  ]);
/** Horse and rider in one */
function horseman() {
  const coat = '#a06f4b',
    mane = '#4f382a',
    neck = { limb: HEAD, y: 0.8, z: 0.4 };
  return assemble([
    ...torso('cap', 0.52),
    ...[1, -1].map((e): Bit => ({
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
    ...[1, -1].flatMap((e): Bit[] => [
      { g: new T.ConeGeometry(0.045, 0.13, 6).translate(e * 0.07, 1.36, 0.66), color: coat, ...neck },
      { g: ball(e * 0.095, 1.25, 0.8, 0.03, 0.05, 0.05, 1), color: '#2b2118', ...neck },
      ...[0.34, -0.36].flatMap((z): Bit[] => {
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
    ...[1, -1].flatMap((e): Bit[] => [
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
          ].map(([x, y, z, h, lean]): Bit => ({
            g: new T.CylinderGeometry(0.012, 0.02, h!, 5).rotateZ(-e * lean!).translate(e * x!, y!, z!),
            color: '#fff',
            tint: 3,
            ...neck,
          }))
        : []),
      ...[0.26, -0.27].flatMap((z): Bit[] => {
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
    const wool: Bit[] = [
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
      ...[-1, 1].flatMap((e): Bit[] => [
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
      ...[1, -1].flatMap((e): Bit[] => [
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
      ...[1, -1].flatMap((e): Bit[] => [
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
      ...[1, -1].flatMap((e): Bit[] => [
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
      ...[1, -1].flatMap((e): Bit[] => [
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
      ...[1, -1].flatMap((e): Bit[] => [
        { g: wing(e, 0.13, 0.12, 0.02, 0.025), color: '#fff', tint: 1, limb: e > 0 ? WING : OTHER_WING, y: 0.02, z: 0 },
        { g: wing(e, 0.1, 0.09, 0.02, -0.045), color: '#fff', tint: 1, limb: e > 0 ? WING : OTHER_WING, y: 0.02, z: 0 },
      ]),
    ]),
  cap: person('cap'),
  dress: person('dress'),
  hat: person('hat'),
  rider: horseman,
  guard: person('helm'),
};
/** How far each sinks when it lies down */
const LOW: Partial<Record<Look, number>> = { sheep: 0.22, hen: 0.08, stag: 0.4, doe: 0.4, rabbit: 0.03 };

const MOVE = `
attribute vec3 aColor,aLimb,iTa,iTb,iTc;attribute float aTint;attribute vec4 iM;varying vec3 vTone;varying float vLit;uniform float uNight;
// iM: stride, how fast, how settled, what they are busy with (the order of ACTS)
float bend(){float swing=sin(iM.x)*min(iM.y*.55,.75),busy=iM.z,t=uT+fract(iM.w)*9.;int act=int(iM.w),limb=int(aLimb.z+.5);
 if(limb==1||limb==2)return act==6?-1.35*busy:limb==1?swing:-swing;
 if(limb==3)return act==1?busy*(EAT+.12*sin(uT*7.+iM.x)):act==2?busy*.45:act==3?busy*.09*sin(t*4.):.06*sin(iM.x*2.)*min(iM.y,1.);
 if(limb>3&&limb<9){bool right=limb==4||limb==6;float a=right?-swing:swing;
  if(limb>6)a*=.3;
  if(act==3)a-=busy*(right?.8+.45*sin(t*5.):.35+.3*sin(t*3.1));
  if(act==4)a-=busy*(right?1.+.6*sin(t*4.):1.1+.6*sin(t*4.));
  if(act==5&&right)a-=busy*(2.6+.4*sin(t*12.));
  // now and then a sip
  if(act==6)a-=busy*(right?.75+1.35*smoothstep(.75,.95,sin(t*.9)):.7);
  if(act==7)a-=busy*(right?1.35+.75*pow(abs(sin(t*3.2)),.5):.9);
  if(act==8)a-=busy*(right?.8+.06*sin(t*1.3):.75);
  return a;}
 return 0.;}
// leaning over the work, from the hips up
float lean(){return int(iM.w)==4&&(aLimb.z<.5||aLimb.z>2.5)&&position.y>.42?iM.z*(.4+.12*sin((uT+fract(iM.w)*9.)*4.)):0.;}
// wings beat in the air and lie along the back on the ground
float beat(){int l=int(aLimb.z+.5);if(l<9)return 0.;float e=l==9?1.:-1.;
#ifdef MOTH
 return e*(.35+1.05*sin(uT*17.+iM.w*60.));
#else
 return e*mix(-1.35,.15+.85*sin(uT*13.+iM.w*60.)*smoothstep(-.6,.2,sin(uT*.9+iM.w*90.)),smoothstep(.3,1.2,iM.y));
#endif
}
vec2 turned(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
`;
const LAY = `if(int(iM.w)==2){float k=iM.z;bool l=aLimb.z>.5&&aLimb.z<2.5;if(l)transformed.y*=1.-.8*k;else transformed.y-=LOW*k;}
if(int(iM.w)==6)transformed.y-=.1*iM.z;
int lb=int(aLimb.z+.5),ac=int(iM.w);if(lb>8){}else if(lb==6&&((ac!=4&&ac<7)||iM.z<.3))transformed=vec3(0.,.6,0.);if(lb>6&&lb<9&&(uNight<.55||ac==4||ac>5))transformed=vec3(0.,.6,0.);vLit=lb==7?1.:0.;`;

const CAP = touch ? 90 : 240;
interface Crowd {
  mesh: T.InstancedMesh;
  move: T.InstancedBufferAttribute;
  tints: T.InstancedBufferAttribute[];
}
function crowd(look: Look): Crowd {
  const g = SHAPES[look](),
    attribute = (name: string, n: number) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(CAP * n), n);
      a.setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    },
    move = attribute('iM', 4),
    tints = [attribute('iTa', 3), attribute('iTb', 3), attribute('iTc', 3)];
  const material = new T.MeshLambertMaterial();
  material.defines = {
    LOW: (LOW[look] ?? 0).toFixed(2),
    HOP: look === 'rabbit' ? '.11' : look === 'bird' || look === 'moth' ? '.0' : '.035',
    ...(look === 'moth' ? { MOTH: 1 } : {}),
    EAT: look === 'hen' ? '1.5' : look === 'duck' ? '1.2' : look === 'stag' || look === 'doe' ? '1.55' : '1.05',
  };
  const m = patch(
    material,
    (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT;' + MOVE)
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\nfloat be=bend(),le=lean(),fl=beat();objectNormal.xy=turned(objectNormal.xy,fl);objectNormal.zy=turned(objectNormal.zy,-be-le);',
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vTone=aTint>2.5?iTc:aTint>1.5?iTb:aTint>.5?iTa:aColor;vTone*=.8+.3*smoothstep(0.,.75,position.y);
vec3 own=position;
// the hoe is also a hammer when short, and a rod when long
if(int(aLimb.z+.5)==6){int ac=int(iM.w);if(ac==7)own.z*=.55;if(ac==8){own.z*=2.2;own.xy=mix(own.xy,vec2(.185,.45),.75);}}
if(aLimb.z>8.5)own.xy=turned(own.xy-aLimb.yx,fl)+aLimb.yx;
transformed.zy=turned(own.zy-aLimb.yx,-be)+aLimb.yx;
transformed.x=own.x;
transformed.zy=turned(transformed.zy-vec2(0.,.42),-le)+vec2(0.,.42);
transformed.y+=abs(sin(iM.x))*HOP*min(iM.y,1.5);${LAY}`,
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTone;varying float vLit;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=vTone;')
        .replace('#include <opaque_fragment>', 'outgoingLight+=vec3(2.4,1.5,.55)*vLit;\n#include <opaque_fragment>');
    },
    [0.1, 12, 1],
  );
  const mesh = new T.InstancedMesh(g, m, CAP);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, move, tints };
}
const crowds = {} as Partial<Record<Look, Crowd>>;

/** The real shadows are only redrawn when the village changes, so those who move have a soft one of their own */
const shade = new T.InstancedMesh(
  new T.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2),
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    vertexShader:
      'varying vec2 vP;void main(){vP=position.xz*2.;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 vP;void main(){gl_FragColor=vec4(.06,.07,.05,.42*smoothstep(1.,.25,length(vP)));}',
  }),
  CAP * 2,
);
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
const say = new T.Points(
  new T.BufferGeometry()
    .setAttribute('position', new T.BufferAttribute(new Float32Array(TALK * 3), 3))
    .setAttribute('aSay', new T.BufferAttribute(new Float32Array(TALK * 2), 2)),
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { tS: { value: signs() }, uPx: uniforms.px },
    vertexShader:
      'attribute vec2 aSay;uniform float uPx;varying float vS;void main(){vS=aSay.x;vec4 v=viewMatrix*vec4(position,1.);float o=min(1.,aSay.y*5.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(.5*o*uPx/-v.z,0.,120.);}',
    fragmentShader: `uniform sampler2D tS;varying float vS;void main(){vec4 c=texture2D(tS,vec2((gl_PointCoord.x+floor(vS+.5))/${SAYS.length}.,1.-gl_PointCoord.y));if(c.a<.05)discard;gl_FragColor=vec4(c.rgb*.9,c.a);}`,
  }),
);
say.frustumCulled = false;
say.renderOrder = 4;
scene.add(say);

const M = new T.Matrix4(),
  Q = new T.Quaternion(),
  L = new T.Quaternion(),
  E = new T.Euler(),
  V = new T.Vector3(),
  U = new T.Vector3(),
  Z = new T.Vector3(),
  UP = new T.Vector3(0, 1, 0),
  col = new T.Color();
const SMALL = new Set<Look>(['sheep', 'hen', 'stag', 'doe', 'rabbit']),
  WIDE: Partial<Record<Look, [number, number]>> = {
    sheep: [0.72, 1.05],
    rider: [0.8, 1.6],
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
  for (const b of beings) {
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
    if (swims || y > groundAt(b.x, b.z) + 0.05) U.copy(UP);
    else
      U.set(
        groundAt(b.x - e, b.z) - groundAt(b.x + e, b.z),
        2 * e,
        groundAt(b.x, b.z - e) - groundAt(b.x, b.z + e),
      ).normalize();
    // people stand upright, animals along the slope
    L.setFromUnitVectors(UP, SMALL.has(b.look) ? U : UP);
    const up = b.up ?? 0;
    V.y += up;
    M.compose(V, Q.setFromEuler(E.set(0, b.a, 0)).premultiply(L), Z.setScalar(size));
    V.y -= up;
    c.mesh.setMatrixAt(i, M);
    c.move.setXYZW(i, b.step, b.v / b.size, b.settled, ACTS.indexOf(busyWith(b)) + (b.s % 97) / 100);
    b.tints.forEach((t, k) => col.set(t).toArray(c.tints[k]!.array, i * 3));
    if (b.say && bubbles < TALK) {
      const p = say.geometry.attributes.position!,
        k = say.geometry.attributes.aSay!;
      p.setXYZ(bubbles, b.x, y + (b.look === 'rider' ? 2.05 : 1.5) * size, b.z);
      k.setXY(bubbles++, SAYS.indexOf(b.say.what), b.say.time);
    }
    if (shadows >= shade.instanceMatrix.count) continue;
    L.setFromUnitVectors(UP, U);
    const [wide, long] = WIDE[b.look] ?? [0.5, 0.5];
    M.compose(
      V.addScaledVector(U, 0.03),
      Q.setFromEuler(E.set(0, b.a, 0)).premultiply(L),
      Z.set(size * wide, size, size * long),
    );
    shade.setMatrixAt(shadows++, M);
  }
  say.geometry.setDrawRange(0, bubbles);
  say.visible = bubbles > 0;
  for (const k of ['position', 'aSay']) say.geometry.attributes[k]!.needsUpdate = true;
  shade.count = shadows;
  if (shadows) shade.instanceMatrix.needsUpdate = true;
  for (const [k, c] of Object.entries(crowds) as [Look, Crowd][]) {
    c.mesh.count = n[k] ?? 0;
    if (c.mesh.count) for (const a of [c.mesh.instanceMatrix, c.move, ...c.tints]) a.needsUpdate = true;
  }
}
