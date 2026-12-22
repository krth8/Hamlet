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
      ['#d98f75', '#cf8069', '#e5a289', '#c4745f'],
      ['#8fb1b7', '#80a4ad', '#a3c1c4', '#7598a3'],
      ['#e3bf80', '#d9b273', '#edce98', '#cda468'],
      ['#b996aa', '#ab879d', '#c8a9ba', '#9d7a91'],
    ],
    turf: -1,
    wall: ['#f3e6cb', '#f1d9b4', '#efcdbb', '#dbe4d3', '#d6e2e4', '#f2ebdc'],
    wood: '#5a3823',
    trim: '#6b4429',
    doors: ['#7aa394', '#c67a6b', '#7698b5', '#d6a866'],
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
      ['#a8a694', '#9a9988', '#b9b5a2', '#96997e'],
      ['#98a4b0', '#8a97a5', '#abb5bd', '#8d9a8f'],
      ['#cbae8b', '#bd9f7d', '#d9bf9e', '#a9a37e'],
      ['#c4977f', '#b48873', '#d2a88f', '#a59b7c'],
    ],
    turf: -1,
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
    roofs: [
      ['#7f9a45', '#8ea750', '#6d8a3c', '#a3ac58'],
      ['#7d6d63', '#716259', '#8b7a6e', '#665850'],
      ['#b68870', '#a87b65', '#c49a80', '#986e5a'],
      ['#a3aaa6', '#959d9a', '#b4b9b2', '#889089'],
    ],
    turf: 0,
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
