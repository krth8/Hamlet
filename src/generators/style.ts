/** Colours shared by bridges, lamps and banks */
export const MORTAR = '#c2b69e';
/** A wall of such stones as one piece, seen from afar */
export const ROCK = '#b1a996';
export const STONE = ['#b9ab92', '#a99a83', '#c6b99f', '#9c9484', '#b3a08a'],
  WOOD = '#5b3d29';
/** Trees are drawn this much larger than their stored size, to stand taller than a cottage */
export const TREE = 1.35;
/** Floor height */
export const FH = 1.95;

/** What a wall can be made of */
export type Wall = 'stone' | 'patchy' | 'plaster' | 'timber' | 'logs' | 'planks';
type Range = readonly [least: number, most: number];

/** Everything that sets one way of building apart from another. A new style is one more entry in STYLES. */
export interface Style {
  name: 'tale' | 'stone' | 'norse';
  stone: string[];
  /** the average of the stones, for walls seen from afar */
  far: string;
  /** what the stones are set in */
  mortar: string;
  roofs: string[][];
  /** the roof colour that is grass instead of tiles */
  turf: number;
  /** the roof colour that is straw */
  thatch: number;
  wall: string[];
  wood: string;
  trim: string;
  doors: string[];
  /** walls to choose from for the ground floor and the floors above */
  low: Wall[];
  high: Wall[];
  /** height of the roof for each unit of width */
  rise: Range;
  /** how much the roof bends outwards at the eaves, and sinks in the middle */
  flare: number;
  sag: number;
  /** overhang at the eaves and at the gable ends */
  eave: number;
  end: number;
  /** how far each floor reaches out over the one below */
  jetty: number;
  /** length of a course of tiles, and the width of each tile */
  tile: [number, number];
  /** chance of each extra */
  odds: Record<
    'wing' | 'lean' | 'dormer' | 'hip' | 'oriel' | 'porch' | 'ivy' | 'shutter' | 'flowers' | 'gallery',
    number
  >;
}
/** Take some of the strength out of a colour, towards a warm grey as light as itself */
export function mute(hex: string, by: number): string {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
    grey = c[0]! * 0.35 + c[1]! * 0.5 + c[2]! * 0.15;
  return (
    '#' +
    c
      .map((v, i) =>
        Math.round(v + (grey * [1.03, 1, 0.93][i]! - v) * by)
          .toString(16)
          .padStart(2, '0')
          .slice(-2),
      )
      .join('')
  );
}
const RAW: Style[] = [
  {
    name: 'tale',
    stone: ['#bcab90', '#ab9a80', '#cbbc9f', '#a39785', '#c4a586', '#b3a99a'],
    far: '#b0a189',
    mortar: '#c9bda4',
    roofs: [
      ['#c8714f', '#b96243', '#d5845f', '#b0583c', '#c97d58'],
      ['#7f8b8e', '#747f84', '#8d9695', '#6b777d', '#94795f'],
      ['#c8a266', '#bd965a', '#d2ae74', '#b18a52'],
      ['#9d7355', '#86855c', '#b07f5b', '#8d6a50', '#7b7a57'],
    ],
    turf: -1,
    thatch: 2,
    wall: ['#f0e2c4', '#ecd8b2', '#eed3b8', '#e3e2cb', '#f1e8d2'],
    wood: '#87623f',
    trim: '#916a47',
    doors: ['#8f6844', '#6f9486', '#b56a55', '#6f8da6', '#a0764a'],
    low: ['stone', 'patchy', 'patchy', 'timber'],
    high: ['timber', 'timber', 'timber', 'plaster', 'planks'],
    rise: [0.72, 0.95],
    flare: 0.5,
    sag: 0.16,
    eave: 0.42,
    end: 0.34,
    jetty: 0.16,
    tile: [0.31, 0.29],
    odds: {
      wing: 0.6,
      lean: 0.35,
      dormer: 0.7,
      hip: 0.3,
      oriel: 0.4,
      porch: 0.35,
      ivy: 0.3,
      shutter: 0.55,
      flowers: 0.5,
      gallery: 0,
    },
  },
  {
    name: 'stone',
    stone: ['#cdb891', '#bfa981', '#d8c7a3', '#b5a283', '#cfae88', '#bbae96', '#c9a98d'],
    far: '#cbb68c',
    mortar: '#ddd0b2',
    roofs: [
      ['#97745a', '#838260', '#ab8061', '#8b6d56', '#77785a'],
      ['#858c92', '#787f86', '#959b9c', '#7e8a80', '#9a7c62'],
      ['#c3a27c', '#b5946f', '#d0b18b', '#a39a72'],
      ['#bf7d5d', '#b07052', '#cb8d6b', '#9c8a66'],
    ],
    turf: -1,
    thatch: -1,
    wall: ['#e7dabb', '#ecd9b4', '#e2d6c2'],
    wood: '#8a7556',
    trim: '#efe6cf',
    doors: ['#93b5c0', '#f0ead8', '#a0b898', '#cb8a7c'],
    low: ['stone'],
    high: ['stone', 'stone', 'stone', 'plaster'],
    rise: [0.52, 0.68],
    flare: 0.12,
    sag: 0.07,
    eave: 0.18,
    end: 0.02,
    jetty: 0,
    tile: [0.29, 0.38],
    odds: {
      wing: 0.6,
      lean: 0.35,
      dormer: 0.75,
      hip: 0.12,
      oriel: 0.3,
      porch: 0.25,
      ivy: 0.65,
      shutter: 0.1,
      flowers: 0.4,
      gallery: 0,
    },
  },
  {
    name: 'norse',
    stone: ['#9b978d', '#86837b', '#aeaaa0', '#77756f'],
    far: '#928f86',
    mortar: '#b4b0a5',
    roofs: [
      ['#7f9a45', '#8ea750', '#6d8a3c', '#a3ac58'],
      ['#7d6d63', '#716259', '#8b7a6e', '#665850'],
      ['#b68870', '#a87b65', '#c49a80', '#986e5a'],
      ['#a3aaa6', '#959d9a', '#b4b9b2', '#889089'],
    ],
    turf: 0,
    thatch: -1,
    wall: ['#8a6a50', '#b56a58', '#7c6452', '#c99e68', '#7f9790', '#9a7a5c'],
    wood: '#4a3325',
    trim: '#e9dfc8',
    doors: ['#6b98ac', '#c97060', '#e2bb71', '#7c9c82'],
    low: ['logs', 'logs', 'logs', 'stone'],
    high: ['planks', 'planks', 'logs'],
    rise: [0.42, 0.62],
    flare: 0.1,
    sag: 0.05,
    eave: 0.5,
    end: 0.4,
    jetty: 0.15,
    tile: [0.32, 0.28],
    odds: {
      wing: 0.5,
      lean: 0.3,
      dormer: 0.35,
      hip: 0,
      oriel: 0,
      porch: 0.55,
      ivy: 0.05,
      shutter: 0.05,
      flowers: 0.35,
      gallery: 0.5,
    },
  },
];
/** What a house is painted with when it is done up. Those of stone get a wash of it. */
const PAINTS: Record<Style['name'], string[]> = {
  tale: ['#e3bf86', '#d9a592', '#b9c6a6', '#aabfc6', '#ead79a', '#f3ead6', '#cdb2c0'],
  stone: ['#ecd3a2', '#e0b6a0', '#cfd3b6', '#c3d0d2', '#f0e8d6'],
  norse: ['#a9523f', '#c9954f', '#6d8d86', '#64829a', '#d9cba8', '#7d8a55'],
};
export const blend = (a: string, b: string, k: number) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
/** The style in new colours, never the same twice in a row */
export function painted(s: Style, seed: number, times: number): { style: Style; wall: string; door: string } {
  const l = PAINTS[s.name],
    // steps through all of them, from a place of its own
    wall = l[(seed + times * (l.length % 2 ? 2 : 5)) % l.length]!,
    door = s.doors[(seed + times) % s.doors.length]!,
    wash = (c: string) => blend(c, wall, 0.62);
  if (s.name === 'norse') return { style: s, wall, door };
  return {
    // only walls of nothing but stone are washed: elsewhere it is the plaster that is painted
    style: s.name === 'stone' ? { ...s, stone: s.stone.map(wash), far: wash(s.far), mortar: wash(s.mortar) } : s,
    wall,
    door,
  };
}
export const STYLES = RAW.map((s) => ({
  ...s,
  roofs: s.roofs.map((l) => l.map((c) => mute(c, 0.36))),
  doors: s.doors.map((c) => mute(c, 0.2)),
}));
