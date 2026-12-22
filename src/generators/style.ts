/** Colours shared by bridges, lamps and banks */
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
  roofs: string[][];
  /** the roof colour that is grass instead of tiles */
  turf: number;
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
export const STYLES: Style[] = [
  {
    name: 'tale',
    stone: ['#b7a78e', '#a3937b', '#c9bb9f', '#958a78', '#b9a184'],
    far: '#b0a189',
    roofs: [
      ['#b9573a', '#a84a33', '#c86a48', '#9c4530'],
      ['#5d7f86', '#50727b', '#6f9094', '#476770'],
      ['#c98f3f', '#b97f35', '#d8a252', '#a8722f'],
      ['#8a5a6a', '#7b4e60', '#996877', '#6d4456'],
    ],
    turf: -1,
    wall: ['#f0dfbb', '#ecca95', '#e8bfa6', '#dfe0c8', '#efe6d2'],
    wood: '#5a3823',
    trim: '#6b4429',
    doors: ['#3f6a5c', '#8c3b2e', '#345a78', '#b07a2c'],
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
    stone: ['#d3bf93', '#c4ad80', '#dfcfa8', '#b7a27a', '#cdb58a', '#bfae8c'],
    far: '#cbb68c',
    roofs: [
      ['#8f8a78', '#7f7c6d', '#a19a84', '#777a5e'],
      ['#7d8186', '#6f747b', '#8c9092', '#747d6a'],
      ['#ab8a63', '#987856', '#bb9b74', '#84805c'],
      ['#9b6a52', '#875c49', '#ab7a60', '#7f7557'],
    ],
    turf: -1,
    wall: ['#e7dabb', '#ecd9b4', '#e2d6c2'],
    wood: '#8a7556',
    trim: '#efe6cf',
    doors: ['#6f94a3', '#f0ead8', '#7f9a78', '#a5564a'],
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
    roofs: [
      ['#7f9a45', '#8ea750', '#6d8a3c', '#a3ac58'],
      ['#54453a', '#4a3d34', '#614f42', '#423730'],
      ['#8b5a41', '#7a4d38', '#9a6a4d', '#6b4433'],
      ['#8c8a80', '#7b7a72', '#9d9a8e', '#6e6d66'],
    ],
    turf: 0,
    wall: ['#6b4a33', '#8f3b2c', '#5c4433', '#b07b3e', '#7d5a3c'],
    wood: '#4a3325',
    trim: '#e9dfc8',
    doors: ['#2f5d73', '#a63f2e', '#d9a441', '#3d5a45'],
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
