import { openAir } from '../core/makers';
import type { Matrix4 } from 'three/webgpu';
import { FISHERY, LOGGING, QUARRY, from, gradeOf, hutOf } from '../core/fun';
import { BREW, DRILL, GARDEN, WARDS, YARD, brewIn, drillIn, gardenIn, schoolIn, wardsIn } from '../core/plots';
import { sizeIn } from '../core/size';
import { H, samp } from '../core/grid';
import { rng } from '../core/math';
import {
  BARRACKS,
  BATH,
  BEACON,
  BOATYARD,
  BREWERY,
  CARTWRIGHT,
  CHARCOAL,
  DOCTOR,
  FURNACES,
  HARBOUR,
  HERBS,
  HOSPITAL,
  HUNTER,
  KILNS,
  LIBRARY,
  LOFT,
  SCHOOL,
  SMELTER,
  STOREHOUSE,
  WAREHOUSES,
  WATERMILL,
  WINDMILL,
  WING,
  cellsOf,
} from '../core/trades';
import type { Fun, House, Pt } from '../core/types';
import {
  BRICK,
  CASK,
  DRY,
  MALT,
  SHEET,
  arms,
  around,
  bench,
  bones,
  bunk,
  cargo,
  cog,
  copper,
  counter,
  crew,
  dinghy,
  globe,
  guest,
  herbs,
  larder,
  linen,
  medicine,
  pupil,
  reader,
  rug,
  shaft,
  shelf,
  slate,
  telescope,
  trophy,
  vat,
  ward,
  wheels,
} from './furniture';
import { HALLS } from './halls';
import { PARLOURS } from './parlours';
import {
  barrels,
  bed,
  books,
  candle,
  chest,
  desk,
  fillWall,
  fire,
  fishy,
  hearth,
  lamp,
  net,
  noSeats,
  planking,
  planks,
  sacks,
  seat,
  setStage,
  stones,
  table,
  tools,
  type Piece,
  type R,
} from './inside';
import { highOf } from './work';
import { P, RX, RY, RZ, T, any, mul, now, spot } from './kit';
import { EMBERS, setBorn } from './parts';
import type { Side } from './plan';
import { section, type Shell } from './section';
import { STYLES } from './style';
import { DARK, GOLD, PALE, WOOD } from './trade';
import { flowerpot, mug, pot, stool, wheel } from './workshops';

/**
 * The rooms of the places in core/trades, to look into like those of a house: where the walls and the roof around each
 * are, so that they can be cut open, and what is in it. What is open to all sides anyway has none.
 */
interface Hall {
  /** the middle of the floor, with z towards the one who looks in */
  c: Matrix4;
  /** the same turned like the building itself, whichever side was opened */
  m: Matrix4;
  /** half the width, and the walls behind and in front */
  half: number;
  back: number;
  front: number;
  r: R;
}
interface Floor {
  /** above the lowest floor */
  y: number;
  /** if it is not as large as the walls are around */
  w?: number;
  d?: number;
  r?: number;
  /** how high the ceiling is. Without it no lamp hangs there. */
  high?: number;
  paved?: boolean;
  /** along the wall at the back */
  wall?: Piece[];
  /** and what else there is */
  make?(o: Hall): void;
  /** under a roof that slopes down to the floor on two sides */
  loft?: boolean;
}
export interface Room {
  /** its middle, its size, and how high its floor is over the ground at `on` */
  at: Pt;
  w?: number;
  d?: number;
  r?: number;
  base?: number;
  on?: Pt;
  /** where the roof begins above the floor, how high it rises from there, and whether the ridge goes along the depth */
  eaves: number;
  rise: number;
  ridge?: 0 | 1;
  flat?: boolean;
  /** how far out from the walls something may be and still belong to it */
  pad?: number;
  /** how far out all is its own, where rooms meet */
  claim?: number;
  floors: Floor[];
  /** only once the place has grown so many steps */
  g?: number;
}

const HALF = Math.PI / 2;
const ROOMS: Record<number, Room[]> = {
  // sacks below, stones in the middle, and all that turns under the cap
  [WINDMILL]: [
    {
      at: [0, 0],
      r: 1.9,
      eaves: 5.3,
      rise: 1.5,
      pad: 0.85,
      floors: [
        {
          y: 0,
          high: 1.9,
          wall: [sacks, barrels],
          make({ c, r }) {
            sacks.make(mul(c, T(-0.75, 0, 0.1), RY(0.5)), r);
            seat(c, 0.35, 0.35, 0, -1.5, 'work', false, crew);
            seat(c, -0.1, 0.9, 1, 1.2, 'sweep', false, { ...crew, kit: 'broom' });
          },
        },
        {
          y: 1.95,
          r: 1.66,
          make({ c, back, r }) {
            const g = mul(c, T(0, 0, back));
            stones.make(g, r);
            shaft(mul(g, T(0, 1, 0.62)), 1);
          },
        },
        {
          y: 3.65,
          r: 1.42,
          make({ c, back }) {
            const g = mul(c, T(0, 0, back + 0.62));
            shaft(g, 1.5);
            cog(mul(g, T(0, 0.95, 0)), 0.62);
            // the one that the sails turn
            cog(mul(g, T(0, 1.62, 0.55), RX(Math.PI / 2)), 0.55, 12);
            seat(c, 0.75, -0.25, 0, -0.5, 'craft', false, crew);
          },
        },
      ],
    },
  ],
  // the axle comes in through the wall, and turns the stones by way of two wheels
  [WATERMILL]: [
    {
      at: [-0.6, 0],
      w: 5,
      d: 3.4,
      eaves: 2,
      rise: 1.9,
      floors: [
        {
          y: 0,
          high: 1.95,
          paved: true,
          wall: [sacks, stones, tools, barrels],
          make({ c, m, half }) {
            // it is where the axle is, from whichever side one looks
            const g = mul(m, T(1.85, 1.35, 0.3), RZ(Math.PI / 2));
            P(g, 'trunk', 0, 0, 0, 0.2, 1.2, 0.2, DARK);
            cog(mul(g, T(0, 0.25, 0)), 0.58, 14);
            counter(
              mul(c, T(-half * 0.45, 0, 0.75)),
              1.1,
              (t) => {
                P(t, 'bud', -0.2, 0.06, 0, 0.34, 0.16, 0.3, SHEET);
                P(t, 'cyl', 0.25, 0.07, 0, 0.3, 0.12, 0.3, CASK);
              },
              'work',
            );
          },
        },
        { y: 2, loft: true, wall: [sacks, chest, sacks] },
      ],
    },
  ],
  // grain below, and what has to hang in the air above
  [STOREHOUSE]: [
    {
      at: [0, 0],
      w: 2.7,
      d: 2.3,
      base: 1.1,
      eaves: 3.3,
      rise: 1.35,
      pad: 1.05,
      floors: [
        {
          y: 0,
          high: 1.65,
          wall: [sacks, barrels],
          make: ({ c }) => seat(c, 0.6, 0.2, 0, -2, 'work', false, crew),
        },
        {
          y: 1.8,
          w: 3.5,
          d: 3.1,
          high: 1.5,
          wall: [larder, chest, larder],
          make: ({ c }) => seat(c, -0.8, -0.2, 0, -2, 'read', false, { ...crew, kit: 'book' }),
        },
      ],
    },
  ],
  [HUNTER]: [
    {
      at: [0, 0],
      w: 4,
      d: 3.6,
      eaves: 0.4,
      rise: 3.45,
      ridge: 1,
      pad: 0.95,
      floors: [
        {
          y: 0,
          w: 3.3,
          high: 1.9,
          loft: true,
          wall: [hearth, trophy, bench(crew, 0.9)],
          make({ c, r }) {
            rug(mul(c, T(0.1, 0, 0.15)), '#7a5a42');
            counter(
              mul(c, T(-0.75, 0, 0.95)),
              0.95,
              (t) => {
                P(t, 'bud', 0.12, 0.08, 0, 0.32, 0.18, 0.2, '#7d6a4a');
                mug(t, -0.3, 0, 0.05);
              },
              'craft',
            );
            pot(c, 1.1, 0, 0.9, 0.26, r);
          },
        },
        { y: 1.95, w: 1.75, loft: true, wall: [bed, chest, sacks] },
      ],
    },
  ],
  // vats in the house, and in the kilns a fire below and malt to dry above it
  [BREWERY]: [
    {
      at: [-1.6, 0],
      w: 3.8,
      d: 3.4,
      eaves: 2.2,
      rise: 1.7,
      floors: [
        {
          y: 0,
          high: 2.1,
          paved: true,
          wall: [vat, vat, barrels],
          make({ c, half }) {
            copper(mul(c, T(half * 0.45, 0, 0.75)));
            table(mul(c, T(-half * 0.55, 0, 0.8)), 0.85, (t) => {
              for (const x of [-0.25, 0, 0.24]) mug(t, x, 0, x * 0.3);
            });
          },
        },
        { y: 2.2, loft: true, wall: [sacks, sacks, chest] },
      ],
    },
    // where it is tapped into barrels, and drunk to see whether it is any good
    {
      at: [-5.7, -0.2],
      w: 3.2,
      d: 4.2,
      eaves: 1.9,
      rise: 1.6,
      ridge: 1,
      floors: [
        {
          y: 0,
          high: 1.85,
          paved: true,
          wall: [barrels, barrels, larder, barrels],
          make({ c, half }) {
            counter(
              mul(c, T(-half * 0.35, 0, 0.8)),
              1.1,
              (t) => {
                for (const x of [-0.35, -0.12, 0.2]) mug(t, x, 0, x * 0.3);
                candle(t, 0.42, 0, 0);
              },
              'work',
            );
            seat(c, half * 0.55, 0.3, half * 0.5, -1.5, 'scrub', false, { ...crew, kit: 'brush' });
          },
        },
      ],
    },
    ...(
      [
        [1.6, 0.9],
        [2.2, -1.5],
      ] as const
    ).map((at): Room => ({
      at: [...at],
      r: 1.18,
      eaves: 2.5,
      rise: 3.4,
      pad: 0.5,
      floors: [
        {
          y: 0,
          paved: true,
          make({ c, r }) {
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * 6.2832;
              P(c, 'block', Math.sin(a) * 0.42, 0.2, Math.cos(a) * 0.42, 0.3, 0.26, 0.17, any(BRICK, r), 0, a);
            }
            fire(mul(c, T(0, 0.1, 0)), r);
          },
        },
        {
          y: 1.55,
          make({ c, r }) {
            for (let i = 0; i < 26; i++) {
              const [a, q] = [Math.PI / 2 + r() * Math.PI, Math.sqrt(r()) * 0.85];
              P(c, 'bud', Math.sin(a) * q, 0.09, Math.cos(a) * q - 0.05, 0.34, 0.1, 0.3, any(MALT, r), 0, r() * 3);
            }
          },
        },
      ],
    })),
  ],
  [HERBS]: [
    {
      at: [-0.8, -1],
      r: 1.68,
      eaves: 1.5,
      rise: 3.6,
      pad: 0.9,
      floors: [
        {
          y: 0,
          wall: [hearth],
          make({ c, r }) {
            around(c, 1.45, 2, 1.25, (g, i) => herbs.make(g, spot(850 + i)));
            const g = mul(c, T(0, 0, 0.45));
            counter(
              g,
              1,
              (t) => {
                P(t, 'cyl', -0.2, 0.07, 0, 0.2, 0.14, 0.2, '#a99a83');
                P(t, 'trunk', -0.15, 0.18, 0, 0.05, 0.26, 0.05, PALE, 0, 0, -0.4);
                for (const x of [0.1, 0.26])
                  P(t, 'bud', x, 0.04, 0.04, 0.16, 0.08, 0.2, any(['#8fa957', '#6f9440'], r));
                candle(t, 0.42, 0, -0.1);
              },
              'work',
              {},
            );
            for (const e of [-1, 1]) {
              stool(g, e * 0.8, 0, 0.12);
              seat(g, e * 0.8, 0.12, 0, 0, 'sit', false, guest);
            }
            // bundles over the table
            P(c, 'trunk', 0, 1.95, 0, 0.07, 2, 0.07, DARK, 0, 0, Math.PI / 2);
            for (let i = 0; i < 5; i++) P(c, 'cone', -0.6 + i * 0.3, 1.75, 0, 0.2, 0.36, 0.2, any(DRY, r), Math.PI);
          },
        },
      ],
    },
  ],
  // where one waits, where one is looked at, and where the doctor lives
  [DOCTOR]: [
    {
      at: [0, 0],
      w: 2.5,
      d: 2.9,
      base: 0.12,
      eaves: 5.48,
      rise: 1.9,
      ridge: 1,
      pad: 1.4,
      floors: [
        {
          y: 0,
          high: 2.3,
          wall: [medicine, bench(guest, 0.9)],
          make({ c }) {
            counter(
              mul(c, T(0.1, 0, 0.5)),
              1.1,
              (t) => {
                P(t, 'box', -0.2, 0.02, 0, 0.3, 0.03, 0.22, SHEET, 0, 0.2);
                P(t, 'cone', 0.25, 0.12, 0, 0.2, 0.18, 0.2, GOLD, Math.PI);
                candle(t, 0.45, 0, 0);
              },
              'work',
            );
            stool(c, -0.75, 0, 0.95);
            seat(c, -0.75, 0.95, 0, 0.4, 'sit', false, guest);
          },
        },
        {
          y: 2.43,
          high: 1.6,
          wall: [ward, medicine],
          make: ({ c, half, back }) => bones(mul(c, T(half - 0.25, 0, back + 0.75))),
        },
        { y: 4.03, high: 1.45, wall: [bed, chest, desk] },
      ],
    },
  ],
  // beds in rows, and somebody who goes between them
  [HOSPITAL]: [
    {
      at: [0, -2.8],
      w: 9.6,
      d: 2.6,
      eaves: 2.7,
      rise: 1.5,
      pad: 1.05,
      claim: 0.55,
      floors: [
        {
          y: 0,
          high: 2.5,
          wall: [linen, ward, ward, medicine, hearth, medicine, ward, ward, linen],
          make({ c, half }) {
            for (const x of [-0.5, 0.5]) seat(c, half * x, 0.75, half * x * 1.4, -0.4, 'talk', false, crew);
            seat(c, 0.6, 0.8, 0, -1, 'read', false, { ...crew, kit: 'book' });
          },
        },
      ],
    },
    ...([-3.6, 3.6] as const).map((u): Room => ({
      at: [u, 0.6],
      w: 2.6,
      d: 4.6,
      eaves: 2.7,
      rise: 1.5,
      ridge: 1,
      floors: [
        {
          y: 0,
          high: 2.5,
          wall: [ward, ward, linen, ward],
          make({ c, half, r }) {
            seat(c, half * 0.3, 0.8, half * 0.5, -0.4, 'talk', false, crew);
            flowerpot(c, -half + 0.3, 0, 0.9, 0.3, r);
          },
        },
      ],
    })),
  ],
  // wood stacked around a chimney of embers, and the hut of those who watch it
  [CHARCOAL]: [
    ...KILNS.map((u, g): Room => ({
      g,
      at: [u, 0],
      r: 2.15,
      eaves: 9,
      rise: 0,
      pad: 0.35,
      floors: [
        {
          y: 0,
          paved: true,
          make({ c, r }) {
            for (const [out, y, h, n] of [
              [1.5, 0.5, 0.95, 16],
              [1.05, 0.55, 1.05, 12],
              [0.6, 0.6, 1.1, 8],
              [0.85, 1.35, 0.6, 9],
              [0.45, 1.4, 0.65, 6],
            ] as const)
              for (let i = 0; i < n; i++) {
                const a = (i / n) * 6.2832 + out,
                  wood = out < 0.7 ? '#3a322c' : any(['#6d5440', '#5e4a3a', '#57453a'], r);
                // the front of the stack is gone as well
                if (Math.cos(a) * out > 0.35) continue;
                P(mul(c, RY(a), T(0, y, out), RX(-0.16)), 'trunk', 0, 0, 0, 0.24, h, 0.24, wood);
              }
            for (let i = 0; i < 16; i++) {
              const [x, y, z] = [(r() - 0.5) * 0.4, 0.12 + (i / 16) * 1.5, 0.1 + r() * 0.25];
              P(c, 'glass', x, y, z, 0.17, 0.13, 0.17, 0, r(), r(), 0, EMBERS);
            }
            for (let i = 0; i < 12; i++)
              P(c, 'block', (r() - 0.5) * 2.4, 0.1, 0.5 + r() * 0.5, 0.2, 0.15, 0.2, '#2f2925', r(), r() * 6);
          },
        },
      ],
    })),
    {
      at: [3.6, -2.4],
      w: 1.95,
      d: 2,
      eaves: 0.05,
      rise: 1.9,
      ridge: 1,
      pad: 0.45,
      floors: [
        {
          y: 0,
          wall: [bed],
          make({ c }) {
            stool(c, 0.3, 0, 0.45);
            seat(c, 0.3, 0.45, 0, 3, 'sit', false, crew);
          },
        },
      ],
    },
  ],
  // layers of ore and coal, hotter the further down they come
  [SMELTER]: [
    ...FURNACES.map((u, g): Room => ({
      g,
      at: [u - 0.4, 0],
      r: 1.75,
      eaves: 9,
      rise: 0,
      pad: 0.45,
      floors: [
        {
          y: 0,
          paved: true,
          make({ c, r }) {
            for (let i = 0; i < 12; i++) {
              const y = 0.25 + i * 0.36,
                out = 1.02 - i * 0.045,
                hot = i < 5,
                lump = i % 2 ? '#3a322c' : any(['#a5573a', '#8e4a34', '#b8683f'], r);
              for (let k = 0; k < 9; k++) {
                const a = Math.PI / 2 + ((k + r() * 0.6) / 9) * Math.PI,
                  q = out * (0.35 + 0.6 * r()),
                  [x, z] = [Math.sin(a) * q, Math.cos(a) * q * 0.9];
                if (hot) P(c, 'glass', x, y, z, 0.44, 0.34, 0.4, 0, r(), r() * 6, 0, EMBERS);
                else P(c, 'block', x, y, z, 0.44, 0.34, 0.4, lump, r(), r() * 6);
              }
              // bricks that have to stand it
              for (let k = 0; k < 9; k++) {
                const a = Math.PI * (0.53 + (k / 8) * 0.94),
                  [x, z] = [Math.sin(a) * (out + 0.2), Math.cos(a) * (out + 0.2)];
                P(c, 'block', x, y, z, 0.5, 0.33, 0.2, any(BRICK, r), 0, a, 0, hot ? 1.15 : 0.9);
              }
            }
          },
        },
      ],
    })),
    {
      at: [2.9, -0.8],
      w: 2.6,
      d: 1.2,
      eaves: 2,
      rise: 1.1,
      pad: 2.2,
      floors: [
        {
          y: 0,
          high: 1.9,
          wall: [tools, bench(crew)],
          make: ({ c }) => seat(c, -0.6, 0.2, -0.7, -1, 'craft', false, crew),
        },
      ],
    },
  ],
  [SCHOOL]: [
    {
      at: [0, 0],
      w: 5.4,
      d: 3.2,
      base: 0.27,
      eaves: 2.18,
      rise: 1.5,
      pad: 1.35,
      floors: [
        {
          y: 0,
          high: 2.1,
          wall: [books, slate, chest],
          make({ c, half, front, back, r }) {
            globe(mul(c, T(half - 0.4, 0, back + 1)));
            const n = Math.max(2, Math.floor((half * 2 - 0.4) / 1.05));
            for (const z of [back + 1.55, back + 2.3])
              if (z < front - 0.3)
                for (let i = 0; i < n; i++) pupil(mul(c, T(((i + 0.5) / n - 0.5) * (half * 2 - 0.5), 0, z)), i, r);
          },
        },
      ],
    },
    // the little ones on one side, and those who draw and sing on the other
    ...[-4.45, 4.45].map((u, i): Room => ({
      at: [u, 0],
      w: 3.2,
      d: 2.9,
      base: 0.27,
      eaves: 1.75,
      rise: 1.35,
      ridge: 1,
      floors: [
        {
          y: 0,
          high: 1.7,
          wall: i ? [desk, books, chest] : [slate, chest, books],
          make({ c, half, back, r }) {
            if (i) globe(mul(c, T(half - 0.35, 0, back + 1.1)));
            const n = Math.max(2, Math.floor((half * 2 - 0.2) / 1.05));
            for (let k = 0; k < n; k++)
              pupil(mul(c, T(((k + 0.5) / n - 0.5) * (half * 2 - 0.3), 0, back + 1.65)), k + i, r);
          },
        },
      ],
    })),
  ],
  // books all the way round, two floors of them, and the stars above
  [LIBRARY]: [
    {
      at: [0, 0],
      r: 2.05,
      base: 0.5,
      eaves: 9,
      rise: 0,
      pad: 0.7,
      floors: [
        {
          y: 0,
          high: 1.85,
          make({ c }) {
            around(c, 1.85, 6, 1.3, (g, i) => shelf.make(g, spot(860 + i)));
            P(c, 'cyl', 0, 0.01, 0.35, 2.2, 0.02, 1.7, '#9a4a3f');
            P(c, 'cyl', 0, 0.02, 0.35, 1.9, 0.02, 1.45, '#c98873');
            const g = mul(c, T(0, 0, 0.35));
            P(g, 'cyl', 0, 0.5, 0, 0.95, 0.06, 0.95, WOOD);
            P(g, 'trunk', 0, 0.24, 0, 0.18, 0.48, 0.18, DARK);
            candle(g, 0, 0.53, 0);
            for (const e of [-1, 1]) {
              P(g, 'box', e * 0.25, 0.55, 0.12, 0.26, 0.03, 0.2, PALE, 0, e * 0.25);
              reader(g, e * 0.78, 0.1);
            }
            seat(c, -0.55, -0.75, -1.2, -1.4, 'work', false, crew);
          },
        },
        {
          y: 1.95,
          high: 1.6,
          make({ c }) {
            around(c, 1.85, 6, 1.3, (g, i) => shelf.make(g, spot(870 + i)));
            // steps, to reach the highest
            const g = mul(c, T(0.35, 0, -1.1), RX(-0.2));
            for (const x of [-0.16, 0.16]) P(g, 'stone', x, 0.75, 0, 0.05, 1.5, 0.06, WOOD);
            for (let k = 1; k < 6; k++) P(g, 'stone', 0, k * 0.25, 0, 0.32, 0.04, 0.05, DARK);
            reader(c, -0.7, -0.45);
            reader(c, 1, -0.45);
          },
        },
        {
          y: 3.65,
          r: 1.95,
          make({ c, r }) {
            telescope(mul(c, T(0.1, 0, -0.75), RY(-0.5)));
            const t = mul(c, T(-1, 0, -0.85), RY(0.6));
            P(t, 'stone', 0, 0.5, 0, 0.7, 0.06, 0.45, WOOD);
            for (const e of [-1, 1]) P(t, 'stone', e * 0.28, 0.24, 0, 0.06, 0.48, 0.38, DARK);
            for (let i = 0; i < 3; i++)
              P(t, 'cyl', i * 0.16 - 0.18, 0.57, 0, 0.08, 0.36, 0.08, any([PALE, '#e6d9bc'], r), Math.PI / 2, i * 0.3);
          },
        },
      ],
    },
    // long tables between the shelves
    ...[1, -1].map((e, i): Room => ({
      g: i + 1,
      at: [e * WING.u, WING.v],
      w: WING.w,
      d: WING.d,
      base: 0.5,
      eaves: 2.55,
      rise: 1.15,
      pad: 0.4,
      floors: [
        {
          y: 0,
          high: 2.3,
          wall: i ? [shelf, desk, shelf, shelf, shelf] : [shelf, shelf, hearth, shelf, shelf],
          make({ c, half }) {
            P(c, 'box', 0, 0.01, 0.45, half * 1.5, 0.02, 1.3, i ? '#4f6f7a' : '#7a4a3a');
            const g = mul(c, T(0, 0, 0.45));
            P(g, 'stone', 0, 0.54, 0, half * 1.1, 0.07, 0.6, WOOD);
            for (const x of [-0.42, 0.42]) P(g, 'stone', x * half, 0.26, 0, 0.09, 0.52, 0.5, DARK);
            candle(g, 0, 0.58, 0);
            for (const x of [-0.3, 0.32]) {
              P(g, 'box', x * half, 0.59, 0.1, 0.26, 0.03, 0.2, PALE, 0, x);
              reader(g, x * half, 0.62);
            }
            seat(c, -half * 0.75, -0.35, -half * 0.75, -2, 'work', false, crew);
          },
        },
      ],
    })),
  ],
  [BARRACKS]: [
    {
      at: [0, -1.6],
      w: 7,
      d: 2.6,
      eaves: 1.7,
      rise: 1.5,
      floors: [
        {
          y: 0,
          high: 1.75,
          wall: [bunk, chest, arms, hearth, bunk],
          make({ c, half }) {
            for (const x of [-half * 0.55, half * 0.55])
              table(mul(c, T(x, 0, 0.72)), 1, (t) => {
                mug(t, -0.3, 0, 0.05);
                mug(t, 0.3, 0, -0.05);
                P(t, 'bud', 0, 0.05, 0, 0.2, 0.12, 0.15, '#c98d4b');
              });
          },
        },
      ],
    },
    // more beds along both sides of the yard
    ...[-5.75, 5.75].map((u, i): Room => ({
      at: [u, 1.1],
      w: 2.6,
      d: 5.2,
      eaves: 1.7,
      rise: 1.4,
      ridge: 1,
      floors: [
        {
          y: 0,
          high: 1.75,
          wall: i ? [bunk, arms, bunk, chest] : [bunk, chest, bunk, arms],
          make({ c, half }) {
            table(mul(c, T(-half * 0.3, 0, 0.72)), 0.9, (t) => mug(t, 0.2, 0, 0.05));
            seat(c, half * 0.6, 0.7, half * 0.6, 3, 'scrub', false, { ...crew, kit: 'brush' });
          },
        },
      ],
    })),
  ],
  [HARBOUR]: [
    {
      at: [-1.6, -1.9],
      w: 2.4,
      d: 2.2,
      on: [0, -1.9],
      eaves: 2.6,
      rise: 1.6,
      ridge: 1,
      floors: [
        {
          y: 0,
          high: 2.4,
          wall: [cargo, bench(crew, 0.7)],
          make({ c }) {
            counter(
              mul(c, T(0.35, 0, 0.5)),
              0.85,
              (t) => {
                P(t, 'box', -0.1, 0.02, 0, 0.36, 0.02, 0.24, PALE, 0, 0.15);
                candle(t, 0.3, 0, 0);
              },
              'read',
            );
            seat(c, -0.75, 0.55, -0.75, -1, 'work', false, crew);
          },
        },
        { y: 2.55, w: 2.2, loft: true, wall: [net, sacks] },
      ],
    },
    ...WAREHOUSES.map((at, i): Room => ({
      ...{ g: i + 1, at, w: 4, d: 2.8, eaves: 3.1, rise: 2, ridge: 1, pad: 0.8 },
      on: [0, -1.9],
      floors: [
        {
          y: 0,
          high: 2,
          wall: i ? [barrels, cargo, barrels] : [cargo, sacks, cargo],
          make({ c, half }) {
            for (const x of [-0.6, 0.65]) P(c, 'box', half * x, 0.19, 0.65, 0.5, 0.36, 0.5, '#a07a4c');
            seat(c, half * 0.2, 0.6, half * 0.65, 0.65, 'pick', false, crew);
            seat(c, -half * 0.2, 0.75, 0, -1, 'read', false, { ...crew, kit: 'book' });
          },
        },
        {
          y: 2.15,
          w: 3.8,
          loft: true,
          wall: i ? [net, sacks, chest] : [sacks, barrels, sacks],
          make: ({ c }) => seat(c, 0.4, 0.1, 0, 2, 'haul', false, crew),
        },
      ],
    })),
    // the stair up to the light, and oil for it
    {
      ...{ g: 2, at: BEACON, r: 0.9, eaves: 5.6, rise: 1.4, pad: 0.35 },
      on: [0, -1.9],
      floors: [
        {
          y: 0,
          paved: true,
          make({ c }) {
            for (let k = 0; k < 14; k++) {
              const a = Math.PI * (0.6 + k * 0.13);
              P(c, 'stone', Math.sin(a) * 0.5, 0.12 + k * 0.27, Math.cos(a) * 0.5, 0.42, 0.07, 0.24, WOOD, 0, a);
            }
            P(c, 'trunk', 0, 2, 0, 0.12, 4, 0.12, DARK);
            for (const x of [-0.3, 0.05]) P(c, 'cyl', x, 0.17, 0.4, 0.24, 0.34, 0.24, '#8f6a45');
          },
        },
      ],
    },
  ],
  [BOATYARD]: [
    {
      at: [-3, -3.6],
      w: 2.6,
      d: 2.6,
      on: [0, -3.6],
      eaves: 1.5,
      rise: 2.1,
      ridge: 1,
      floors: [
        {
          y: 0,
          high: 2.2,
          wall: [planks, tools],
          make: ({ c }) => dinghy(mul(c, T(0, 0, 0.45))),
        },
      ],
    },
    // a sail over the floor, and those who sew it
    {
      ...{ g: 1, at: LOFT, w: 5.6, d: 2.8, eaves: 2.2, rise: 1.7, pad: 0.7 },
      on: [0, -3.6],
      floors: [
        {
          y: 0,
          high: 2,
          wall: [net, chest, sacks, tools],
          make({ c, half }) {
            for (let k = 0; k < 6; k++)
              P(
                c,
                'box',
                half * (-0.55 + k * 0.2),
                0.03,
                0.5,
                half * 0.2,
                0.03,
                1.4 - k * 0.2,
                k % 2 ? '#c4685a' : SHEET,
              );
            for (const x of [-0.75, 0.2, 0.62]) {
              stool(c, half * x, 0, 0.45);
              seat(c, half * x, 0.45, 0, 0.5, 'work', false, crew);
            }
          },
        },
      ],
    },
  ],
  [CARTWRIGHT]: [
    {
      at: [-1, -0.8],
      w: 4.4,
      d: 3,
      eaves: 1.9,
      rise: 2.1,
      ridge: 1,
      pad: 0.75,
      floors: [
        {
          y: 0,
          high: 1.85,
          wall: [wheels, tools, planks, bench(crew, 0.9)],
          make({ c, half }) {
            const g = mul(c, T(-half * 0.45, 0, 0.55));
            P(g, 'trunk', 0, 0.22, 0, 0.5, 0.44, 0.5, '#8b6b52');
            wheel(mul(g, T(0, 0.52, 0), RX(Math.PI / 2)), 0.5);
            seat(g, 0.1, -0.8, 0, 0, 'craft', false, crew);
            // a cart that lacks its shafts
            const m = mul(c, T(half * 0.5, 0, 0.6));
            for (let i = 0; i < 4; i++) P(m, 'stone', 0, 0.42, -0.27 + i * 0.18, 1.2, 0.05, 0.17, '#c79d6c');
            for (const e of [-1, 1]) {
              P(m, 'stone', 0, 0.56, e * 0.38, 1.2, 0.2, 0.05, WOOD);
              wheel(mul(m, T(0, 0.34, e * 0.5)), 0.32);
            }
            seat(m, 0, -0.85, 0, 0, 'saw', false, { ...crew, kit: 'saw' });
          },
        },
        { y: 1.95, w: 3.4, loft: true, wall: [chest, planks, sacks] },
      ],
    },
  ],
  // a pool of warm water under the domes
  [BATH]: [
    {
      at: [-0.6, -1.2],
      w: 5.6,
      d: 3,
      eaves: 2,
      rise: 2,
      flat: true,
      pad: 0.45,
      floors: [
        {
          y: 0,
          high: 2,
          paved: true,
          wall: [linen, bench({}, 1.4), bench({}, 1.4), linen],
          make({ c, half, r }) {
            const g = mul(c, T(0, 0, 0.45)),
              [w, d] = [Math.min(3.2, half * 1.5), 1.25],
              tiles = ['#5fa3a8', '#6fb1b3', '#e8dcc0'];
            for (const e of [-1, 1]) {
              P(g, 'stone', 0, 0.2, (e * d) / 2, w + 0.2, 0.32, 0.17, '#ead9bd');
              P(g, 'stone', (e * w) / 2, 0.2, 0, 0.17, 0.32, d, '#ead9bd');
            }
            for (let i = 0; i < 24; i++) {
              const x = (((i >> 1) + 0.5) / 12 - 0.5) * w;
              P(g, 'box', x, 0.37, ((i % 2 ? 1 : -1) * d) / 2, 0.14, 0.03, 0.1, tiles[i % 3]!);
            }
            P(g, 'box', 0, 0.17, 0, w - 0.1, 0.24, d - 0.1, '#58b0b4');
            for (let i = 0; i < 7; i++)
              P(g, 'bud', (r() - 0.5) * w * 0.8, 0.29, (r() - 0.5) * d * 0.7, 0.3, 0.025, 0.2, '#a5dadb');
            for (const x of [-0.3, 0.05, 0.36]) seat(g, x * w, x * 0.4, 0, 0, 'stand', false, { up: -0.3 });
          },
        },
      ],
    },
  ],
};

/** The three huts of core/fun: a bed and what they work with, and with each step more beds, a fire and a loft */
const HUTS: Record<number, (g: number) => Floor> = {
  [FISHERY]: (g) => ({
    y: 0,
    wall: [bunk, net, ...(g > 1 ? [hearth] : []), barrels, sacks],
    make({ c, half }) {
      counter(
        mul(c, T(g ? -half * 0.35 : 0, 0, 0.62)),
        0.95,
        (t) => {
          for (const x of [-0.3, -0.05, 0.2]) {
            P(t, 'bud', x, 0.04, 0, 0.3, 0.07, 0.12, '#8fb3c6', 0, 0.9);
            P(t, 'cone', x - 0.13, 0.04, 0.1, 0.12, 0.1, 0.05, '#7f9fb5', HALF, 0.9);
          }
        },
        'craft',
      );
      for (let i = 0; i < 3 + g; i++) fishy(c, -half * 0.6 + i * 0.26, 1.2, 0.05);
      // a net to be mended
      if (g) {
        for (let i = 0; i < 5; i++) P(c, 'box', half * 0.55 + (i - 2) * 0.16, 0.03, 0.55, 0.02, 0.02, 0.8, '#6d7f6b');
        for (let i = 0; i < 5; i++) P(c, 'box', half * 0.55, 0.03, 0.55 + (i - 2) * 0.16, 0.8, 0.02, 0.02, '#6d7f6b');
        stool(c, half * 0.55, 0, 0.25);
        seat(c, half * 0.55, 0.25, half * 0.55, 2, 'sit', false, crew);
      }
    },
  }),
  [LOGGING]: (g) => ({
    y: 0,
    wall: [bunk, ...(g ? [hearth] : []), tools, planks],
    make({ c, half, r }) {
      const g0 = mul(c, T(-half * 0.45, 0, 0.55));
      // a block with an axe in it, and one for whoever sits by it
      P(g0, 'trunk', 0, 0.17, 0, 0.4, 0.34, 0.4, '#8b6b52');
      P(g0, 'cyl', 0, 0.35, 0, 0.36, 0.02, 0.36, '#dcb984');
      P(g0, 'trunk', 0.12, 0.52, 0, 0.05, 0.5, 0.05, WOOD, 0, 0, -0.6);
      P(g0, 'stone', -0.02, 0.4, 0, 0.2, 0.13, 0.05, '#8f979c', 0, 0, -0.6);
      seat(g0, 0.55, 0, 0, 0, 'craft', false, crew);
      const m = mul(c, T(half * 0.55, 0, 0.6));
      stool(m, 0, 0, 0);
      seat(m, 0, 0, 0, 2, 'sit', false, crew);
      if (g > 1) table(mul(c, T(half * 0.1, 0, 0.75)), 0.8, (t) => mug(t, 0.1, 0, 0), null);
      if (g) rug(mul(c, T(half * 0.45, 0, 0.35)), any(['#7a5a42', '#8d6446'], r));
    },
  }),
  [QUARRY]: (g) => ({
    y: 0,
    wall: g ? [bunk, tools, ...(g > 1 ? [hearth] : []), chest] : [bench(crew, 0.6), tools, chest],
    make({ c, half, r }) {
      // a figure that is slowly coming out of the stone
      const m = mul(c, T(-half * 0.4, 0, 0.4));
      P(m, 'block', 0, 0.16, 0, 0.5, 0.32, 0.46, '#8a6a4c');
      P(m, 'block', 0, 0.5, 0, 0.36, 0.4, 0.32, '#d6ccb6', 0, 0.2);
      P(m, 'bud', 0, 0.82, 0, 0.24, 0.32, 0.22, '#e3dac6');
      for (let i = 0; i < 7; i++)
        P(m, 'block', (r() - 0.5) * 0.9, 0.04, (r() - 0.5) * 0.7, 0.1, 0.07, 0.1, '#cfc4ad', 0, r() * 6);
      seat(m, 0.55, 0.05, 0, 0, 'craft', false, { ...crew, kit: 'hammer' });
      if (g) {
        stool(c, half * 0.6, 0, 0.55);
        seat(c, half * 0.6, 0.55, 0, 2, 'sit', false, crew);
      }
    },
  }),
};
function hutRoom(f: Fun): Room {
  const { u, v, w, d } = hutOf(f),
    g = gradeOf(f),
    foot = samp(H, f.x, f.z),
    high = highOf(f),
    // it stands on posts where the ground falls away
    top = Math.max(
      ...[-1, 1].flatMap((e) => [-1, 1].map((q) => samp(H, ...from(f, u + (e * w) / 2, v + (q * d) / 2)))),
    );
  return {
    ...{ at: [u, v], w, d, base: top + 0.12 - foot, eaves: high, rise: d * 0.42, pad: 0.55 },
    floors: [
      { ...HUTS[f.k!]!(g), high: high + 0.1 },
      ...(g > 1 ? [{ y: high, loft: true, wall: [bed, chest, sacks] }] : []),
    ],
  };
}

const put = (o: Room, u: number, v: number, more: Partial<Room> = {}): Room => ({ ...o, ...more, at: [u, v] });
/** Those whose rooms are where there is room for them */
const LAID: Record<number, (f: Fun, all: Room[]) => Room[]> = {
  [BREWERY](f, [first, tap, low, high]) {
    const { at, tap: more, pairs } = brewIn(...sizeIn(BREW, f)),
      on = (o: Room, off = 0) => put(o, o.at[0] + at[0] + off, o.at[1] + at[1]);
    return [
      on(first!),
      ...(more ? [on(tap!)] : []),
      ...Array.from({ length: pairs }, (_, i) => [on(low!, i * 4.9), on(high!, i * 4.9)]).flat(),
    ];
  },
  [HERBS](f, [o]) {
    const [u, v] = gardenIn(...sizeIn(GARDEN, f)).hut;
    return [put(o!, o!.at[0] + u, o!.at[1] + v)];
  },
  [HOSPITAL](f, [main, ...wings]) {
    const { side, long, deep, back } = wardsIn(...sizeIn(WARDS, f)),
      // more beds where there is room for more
      wider = (o: Room, more: Piece[], size: Partial<Room>): Room => ({
        ...o,
        ...size,
        floors: o.floors.map((q) => ({ ...q, wall: [...q.wall!, ...more] })),
      });
    return [
      wider(main!, [ward, ward, medicine, ward, ward, linen, ward, ward], { at: [0, back], w: long }),
      ...wings.map((o, i) => wider(o, [ward, ward, medicine, ward], { at: [i ? side : -side, 0.6], d: deep })),
    ];
  },
  [SCHOOL](f, [first, ...wings]) {
    const s = schoolIn(...sizeIn(YARD, f));
    return [put(first!, s.main, s.back), ...s.wings.map(({ u }, i) => put(wings[i % 2]!, u, s.back))];
  },
  [BARRACKS](f, [first, ...wings]) {
    const s = drillIn(...sizeIn(DRILL, f));
    return [
      put(first!, s.main, s.back - 1.6, { w: s.long }),
      ...s.wings.map(({ u }, i) => put(wings[i]!, u, 1.1, { d: 5.2 - 2 * s.back })),
    ];
  },
};
export interface Chamber {
  room: Room;
  /** its middle, floor, turn and size, like those of a house */
  h: House;
}
export const hasRooms = (f: Pick<Fun, 'k' | 'g' | 'w' | 'd'>) =>
  !openAir(f) && [ROOMS, HUTS, HALLS, PARLOURS].some((o) => o[f.k ?? 0]);
/** The rooms of a place as large as it is, where it stands */
export const roomsOf = (f: Fun): Chamber[] => {
  const g = gradeOf(f),
    k = f.k ?? 0,
    own = ROOMS[k] ?? [],
    laid = HALLS[k] ?? PARLOURS[k],
    all = HUTS[k] ? [hutRoom(f)] : laid ? laid(f) : (LAID[k]?.(f, own) ?? own.filter((o) => (o.g ?? 0) <= g));
  return cellsOf(f)
    .flatMap(([u, v]) => (u || v ? all.map((o) => put(o, o.at[0] + u, o.at[1] + v)) : all))
    .map((room, i) => {
      const [x, z] = from(f, ...room.at),
        y = samp(H, ...from(f, ...(room.on ?? [0, 0]))) + (room.base ?? 0),
        { r, w = r! * 2, d = r! * 2 } = room;
      return { room, h: { x, z, y, a: f.a, w, d, r, n: room.floors.length, s: f.s * 7 + i, c: 0 } };
    });
};
/** How the walls around them are cut */
export const shellsOf = (f: Fun): Shell[] =>
  roomsOf(f).map(({ room, h }) => ({
    h,
    // half of a round one is all there is to take
    sides: h.r ? section.sides.slice(0, 1) : section.sides,
    eaves: room.eaves - 0.05,
    pad: room.pad ?? 0.6,
    claim: room.claim,
    cut(s) {
      if (h.r) return [h.r * 0.1, h.r * 0.1];
      const half = (s % 2 ? h.w : h.d) / 2,
        wall = half - 0.3;
      return [wall, (room.flat ? s === section.sides[0] : s % 2 === (room.ridge ?? 0)) ? half * 0.1 : wall];
    },
  }));
/** A box around them all, for the light in them */
export function boundOf(f: Fun) {
  const all = roomsOf(f).map(({ room, h }) => ({
      ...{ u: room.at[0], v: room.at[1], w: h.w / 2, d: h.d / 2 },
      ...{ y: h.y, top: h.y + Math.min(room.eaves + room.rise, 8) },
    })),
    [u0, v0, y] = [(o: Box) => o.u - o.w, (o: Box) => o.v - o.d, (o: Box) => o.y].map((fn) => Math.min(...all.map(fn))),
    [u1, v1, top] = [(o: Box) => o.u + o.w, (o: Box) => o.v + o.d, (o: Box) => o.top].map((fn) =>
      Math.max(...all.map(fn)),
    ),
    [x, z] = from(f, (u0! + u1!) / 2, (v0! + v1!) / 2);
  return { x, y: y!, z, a: f.a, w: u1! - u0!, d: v1! - v0!, high: top! - y! };
}
type Box = Record<'u' | 'v' | 'w' | 'd' | 'y' | 'top', number>;

/** The side a room is seen from. A long one is seen from one of its long sides. */
function frontOf(h: House): Side {
  if (h.r) return section.front;
  const fits = (s: number) => (s % 2 ? h.d : h.w) >= (s % 2 ? h.w : h.d) * 0.8,
    way = section.yaw ?? h.a + (section.front * Math.PI) / 2,
    turn = (s: number) => Math.cos(way - h.a - (s * Math.PI) / 2);
  return fits(section.front) ? section.front : [0, 1, 2, 3].filter(fits).sort((a, b) => turn(b) - turn(a))[0]!;
}
/** Floors, furniture and lamps in the rooms of a place that is cut open */
export function furnish(f: Fun) {
  noSeats();
  roomsOf(f).forEach(({ room, h }, i) => {
    const m = mul(T(h.x, h.y, h.z), RY(h.a));
    Object.assign(now, { style: STYLES[0], lod: 0, h, m, r: rng(h.s), plan: { near: [] } });
    setBorn(section.since, h.y);
    const q = frontOf(h),
      c = mul(m, RY((q * Math.PI) / 2)),
      ridged = !room.r && q % 2 === (room.ridge ?? 0);
    room.floors.forEach((o, n) => {
      const round = o.r ?? room.r,
        [w, d] = [o.w ?? h.w, o.d ?? h.d],
        [along, deep] = q % 2 ? [d, w] : [w, d],
        wall = -(round ?? deep / 2) + 0.15,
        // under a roof that comes down behind, things stand further in
        back = round ? -round * 0.66 : o.loft && ridged ? wall + (n ? 0.75 : 0.45) : wall,
        half = round ? round * 0.68 : along / 2 - 0.15,
        // floors above reach halfway, so that one can see down to the one below
        front = !n
          ? (round ?? deep / 2) - 0.13
          : (round ? round * 0.1 : (deep / 2) * (ridged || room.flat ? 0.1 : 0.45)) - 0.03,
        y = o.y + 0.075;
      planking(c, { y: o.y, back: wall, front, half, r: round, paved: o.paved });
      setStage({ y, floor: i * 10 + n, front: Math.min(front - 0.22, back + (n ? 1.25 : 1.4)), c });
      if (o.wall) fillWall(c, o.wall, y, back, o.loft && !ridged && n ? half - 0.2 : half);
      o.make?.({ c: mul(c, T(0, y, 0)), m: mul(m, T(0, y, 0)), half, back, front, r: spot(840, n) });
      if (o.high) lamp(c, 0, o.y + o.high, round ? -0.2 : Math.min(front - 0.3, back + 1.3));
    });
  });
}
