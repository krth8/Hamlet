import { H, samp } from '../core/grid';
import { pick, rng } from '../core/math';
import type { Rand } from '../core/types';
import type { Thing } from '../world/rules';
import { BURNS, frame, put, setBorn } from './parts';
import { STONE } from './style';

const WOOD = '#94785c',
  STRAW = ['#e3c57c', '#d9b96d', '#ecd395'];

/** How each thing the rules ask for is built, in its own frame */
const BUILD: Record<Thing['what'], (r: Rand) => void> = {
  trough() {
    for (const e of [-1, 1]) {
      put('box', 0, 0.28, e * 0.22, 1.3, 0.32, 0.07, WOOD, 0, e * 0.2);
      put('box', e * 0.62, 0.26, 0, 0.07, 0.34, 0.46, WOOD);
      put('box', e * 0.45, 0.08, 0, 0.1, 0.18, 0.56, '#7d624a');
    }
    put('box', 0, 0.36, 0, 1.2, 0.03, 0.4, '#9cc4cc', 0.2);
  },
  mud(r) {
    // puddles that run into one another
    for (let k = 0; k < 7; k++) {
      const a = k * 1.05,
        d = k ? 0.55 : 0,
        w = k ? 0.75 + r() * 0.35 : 1.5;
      put(
        'bud',
        Math.sin(a) * d,
        0,
        Math.cos(a) * d,
        w,
        0.09,
        w,
        pick(['#8a6a4e', '#81624a', '#927152'], r),
        k * 0.03,
        0,
        r() * 6,
      );
    }
    for (let k = 0; k < 3; k++) {
      const a = r() * 6.283;
      put(
        'cyl',
        Math.sin(a) * 0.35,
        0.045,
        Math.cos(a) * 0.35,
        0.5 + r() * 0.25,
        0.02,
        0.4 + r() * 0.2,
        '#6f6257',
        0.2,
        0,
        r() * 6,
      );
    }
  },
  // the stone stands at the back and faces +z
  grave(r) {
    const c = pick(['#b9b5aa', '#a9a89f', '#c4beaf', '#9fa39b'], r),
      moss = '#8a9a66',
      kind = r(),
      h = 0.5 + r() * 0.22,
      lean = (r() - 0.5) * 0.12;
    // what lies in front of it, grown over long ago
    put('bud', 0, 0.0, 0.42, 0.56, 0.16, 1.02, pick(['#8fae5c', '#86a556', '#99b566'], r), 0.1);
    if (kind < 0.42) {
      put('stone', 0, h * 0.42, -0.12, 0.46, h * 0.95, 0.13, c, 0, lean, 0, lean);
      put('cyl', 0, h * 0.87, -0.12 + lean * h * 0.6, 0.46, 0.13, 0.46, c, 0.05, Math.PI / 2 + lean, 0, 0);
      put('box', 0, h * 0.72, -0.045 + lean * h * 0.4, 0.2, 0.025, 0.02, '#8b887e', 0.1, lean);
      put('box', 0, h * 0.58, -0.045 + lean * h * 0.3, 0.26, 0.025, 0.02, '#8b887e', 0.1, lean);
    } else if (kind < 0.68) {
      put('stone', 0, 0.09, -0.12, 0.44, 0.2, 0.3, c);
      put('stone', 0, 0.55, -0.12, 0.13, 0.86, 0.12, c, 0.05, 0, 0, lean);
      put('stone', 0, 0.68, -0.12, 0.46, 0.13, 0.12, c, 0.1, 0, 0, lean);
    } else if (kind < 0.84) {
      put('stone', 0, h * 0.4, -0.12, 0.5, h * 0.9, 0.12, c, 0, lean, 0, lean * 0.5);
      put('stone', 0, h * 0.86, -0.12, 0.58, 0.09, 0.19, c, 0.05, lean, 0, lean * 0.5);
    } else {
      // of wood, until there is money for a stone
      put('stone', 0, 0.38, -0.12, 0.08, 0.86, 0.07, WOOD, 0, lean, 0, lean);
      put('stone', 0, 0.56, -0.1, 0.42, 0.08, 0.06, WOOD, 0.05, lean, 0, lean + 0.05);
    }
    if (r() < 0.45) put('bud', (r() - 0.5) * 0.3, 0.06, -0.08, 0.26, 0.2, 0.24, moss, 0.15);
    if (r() < 0.4)
      for (let k = 0; k < 4; k++) {
        const x = (r() - 0.5) * 0.34,
          z = 0.08 + r() * 0.2;
        put('trunk', x, 0.1, z, 0.02, 0.18, 0.02, '#7d9a4a', 0.2);
        put('bud', x, 0.21, z, 0.1, 0.08, 0.1, pick(['#e8a9b6', '#f5efe4', '#f1cd62', '#b9a4d6'], r), 0.25);
      }
    // a light for somebody
    if (r() < 0.3) {
      put('cyl', 0.2, 0.07, 0.1, 0.1, 0.13, 0.1, '#a5503f', 0.2);
      put('glass', 0.2, 0.17, 0.1, 0.07, 0.09, 0.07, 0, 0.25, 0, 0, 0, BURNS);
    }
  },
  // two posts, a little roof and a lot of old paper. It is read from +z.
  board(r) {
    for (const e of [-1, 1]) put('stone', e * 0.52, 0.72, 0, 0.1, 1.5, 0.1, '#7a5a40');
    put('box', 0, 0.88, 0, 1.0, 0.72, 0.06, '#a5825c', 0.1);
    for (const y of [0.52, 1.24]) put('box', 0, y, 0.01, 1.08, 0.07, 0.1, '#7a5a40', 0.15);
    for (const e of [-1, 1]) put('box', 0, 1.5, e * 0.13, 1.3, 0.05, 0.36, '#b5654a', 0.2, e * 0.55);
    for (let i = 0; i < 6; i++)
      put(
        'box',
        -0.34 + (i % 3) * 0.33 + (r() - 0.5) * 0.07,
        0.74 + (i > 2 ? 0.31 : 0) + (r() - 0.5) * 0.04,
        0.036 + i * 0.002,
        0.18 + r() * 0.08,
        0.2 + r() * 0.07,
        0.01,
        pick(['#efe2c4', '#e4d3ae', '#f3ead2', '#d9c7a0'], r),
        0.25 + i * 0.04,
        0,
        0,
        (r() - 0.5) * 0.2,
      );
  },
  // planks at the edge of the water, which lies towards +z
  laundry() {
    for (let i = 0; i < 4; i++)
      put(
        'box',
        0,
        0.07,
        -0.25 + i * 0.27,
        1.75,
        0.06,
        0.25,
        ['#b08a5e', '#a37d52', '#b9946a', '#a8845a'][i]!,
        i * 0.04,
      );
    for (const e of [-1, 1]) put('trunk', e * 0.75, -0.1, 0.55, 0.11, 0.6, 0.11, '#7d624a');
    // a tub, a basket of linen, and boards to rub it on
    put('cyl', -1.15, 0.2, -0.35, 0.56, 0.36, 0.56, '#9a7450', 0.1);
    put('cyl', -1.15, 0.28, -0.35, 0.59, 0.05, 0.59, '#6d6f70', 0.12);
    put('cyl', -1.15, 0.385, -0.35, 0.5, 0.01, 0.5, '#bcd7dc', 0.14);
    put('cyl', 1.12, 0.14, -0.4, 0.46, 0.26, 0.46, '#c49a5e', 0.1);
    for (const [x, z, c] of [
      [1.05, -0.45, '#f3ead6'],
      [1.2, -0.33, '#d99a86'],
      [1.1, -0.28, '#c9d7dc'],
    ] as const)
      put('bud', x, 0.29, z, 0.26, 0.15, 0.24, c, 0.2);
    for (const e of [-1, 1]) {
      put('box', e * 0.42, 0.16, 0.58, 0.3, 0.03, 0.42, '#c6a478', 0.15, 0.35);
      put('bud', e * 0.42, 0.2, 0.62, 0.2, 0.08, 0.16, e > 0 ? '#f3ead6' : '#9db8c4', 0.2);
    }
  },
  hay(r) {
    put('trunk', 0, 1.05, 0, 0.09, 2.3, 0.09, WOOD, 0.2);
    for (let k = 0; k < 4; k++)
      put('leaf', 0, 0.3 + k * 0.38, 0, 1.75 - k * 0.4, 0.95, 1.75 - k * 0.4, pick(STRAW, r), k * 0.08, 0, r() * 6);
    for (let k = 0; k < 14; k++) {
      const a = r() * 6.283;
      put(
        'straw',
        Math.cos(a) * 0.8,
        0.02,
        Math.sin(a) * 0.8,
        0.5,
        0.3 + r() * 0.25,
        0.5,
        pick(STRAW, r),
        0.3,
        Math.sin(a) * 0.6,
        a,
        -Math.cos(a) * 0.6,
      );
    }
  },
  flowers(r) {
    const c = pick(['#f3d58a', '#f5efe4', '#e8a9b6', '#b9a4d6', '#e79a86'], r),
      n = 2 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const x = (r() - 0.5) * 0.7,
        z = (r() - 0.5) * 0.7,
        h = 0.22 + r() * 0.2;
      put('trunk', x, h / 2, z, 0.03, h, 0.03, '#84a35c');
      put('bud', x, h, z, 0.15, 0.1, 0.15, c, 0.15);
      put('bud', x, h + 0.04, z, 0.06, 0.06, 0.06, '#f1cd62', 0.2);
    }
  },
  // something to split wood on, and what has been split
  block(r) {
    put('trunk', 0, 0.16, 0, 0.42, 0.36, 0.42, '#8b6b52');
    put('cyl', 0, 0.345, 0, 0.37, 0.03, 0.37, '#d2b083', 0.1);
    put('stone', 0.03, 0.43, 0, 0.15, 0.17, 0.12, '#c39c6c', 0.2, 0, 0.5);
    for (let k = 0; k < 9; k++) {
      const row = k < 4 ? 0 : k < 7 ? 1 : 2,
        at = k - [0, 4, 7][row]! - [1.5, 1, 0.5][row]!;
      put(
        'trunk',
        -0.72,
        0.09 + row * 0.15,
        at * 0.17,
        0.17,
        0.52 + r() * 0.08,
        0.17,
        pick(['#a9825a', '#9a744e', '#b8916a'], r),
        0.2 + k * 0.03,
        0,
        0,
        Math.PI / 2,
      );
    }
    for (let k = 0; k < 4; k++)
      put('stone', 0.35 + r() * 0.35, 0.05, (r() - 0.5) * 0.7, 0.3, 0.09, 0.1, '#c39c6c', 0.3, 0, r() * 6);
  },
  dummy() {
    put('trunk', 0, 0.6, 0, 0.12, 1.5, 0.12, WOOD);
    put('trunk', 0, 1.08, 0, 0.09, 1.1, 0.09, WOOD, 0.1, 0, 0, Math.PI / 2);
    put('cyl', 0, 0.98, 0, 0.4, 0.62, 0.36, STRAW[0]!, 0.15);
    for (const y of [0.8, 1.15]) put('cyl', 0, y, 0, 0.43, 0.05, 0.39, '#a8845f', 0.15);
    put('bud', 0, 1.46, 0, 0.32, 0.34, 0.32, STRAW[2]!, 0.2);
    put('cyl', 0.46, 1.05, 0.08, 0.42, 0.06, 0.42, '#d26a58', 0.25, Math.PI / 2);
    put('bud', 0.46, 1.05, 0.12, 0.14, 0.14, 0.08, '#f3e8cf', 0.25);
  },
  rack(r) {
    for (const e of [-0.7, 0.7]) put('stone', e, 0.5, 0, 0.1, 1.1, 0.1, WOOD);
    for (const y of [0.4, 0.92]) put('box', 0, y, 0, 1.5, 0.08, 0.1, WOOD, 0.1);
    for (let k = 0; k < 5; k++) {
      const x = -0.52 + k * 0.26;
      put('trunk', x, 0.85, 0.1, 0.045, 1.7 + r() * 0.2, 0.045, '#b08c66', 0.15, -0.12);
      put('cone', x, 1.78, -0.01, 0.1, 0.24, 0.05, '#aab4bb', 0.2, -0.12);
    }
    put('cyl', -0.95, 0.4, 0.05, 0.62, 0.07, 0.62, '#6f9ab5', 0.2, 1.25);
    put('bud', -0.95, 0.41, 0.09, 0.2, 0.2, 0.09, '#f3e8cf', 0.2);
  },
  tent(r) {
    const c = pick(['#d98474', '#86aec4', '#e6b765'], r);
    put('trunk', 0, 1.1, 0, 0.09, 2.6, 0.09, WOOD);
    put('cyl', 0, 0.5, 0, 1.9, 1.05, 1.9, '#f3e8cf', 0.05);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.283;
      put('box', Math.sin(a) * 0.93, 0.5, Math.cos(a) * 0.93, 0.34, 1.04, 0.06, c, 0.1, 0, a);
    }
    put('cone', 0, 1.6, 0, 2.3, 1.25, 2.3, c, 0.15);
    put('box', 0, 0.45, 0.95, 0.5, 0.9, 0.06, '#5c4a3a', 0.2);
    put('box', 0.22, 2.3, 0, 0.42, 0.24, 0.03, '#f3e8cf', 0.3);
  },
  scarecrow(r) {
    const coat = pick(['#c67a6b', '#7698b5', '#8fae7a', '#b98ac0'], r);
    put('trunk', 0, 0.7, 0, 0.1, 1.6, 0.1, WOOD);
    put('box', 0, 1.18, 0, 1.3, 0.07, 0.07, WOOD, 0.1);
    put('stone', 0, 1.02, 0, 0.42, 0.55, 0.22, coat, 0.15);
    for (const e of [-1, 1]) {
      put('stone', e * 0.36, 1.17, 0, 0.4, 0.19, 0.19, coat, 0.2, 0, 0, e * -0.12);
      put('straw', e * 0.56, 1.12, 0, 0.32, 0.3, 0.32, STRAW[0]!, 0.25, 0, 0, e * -1.6);
    }
    put('bud', 0, 1.47, 0, 0.36, 0.36, 0.36, '#ecd9ae', 0.25);
    put('cone', 0, 1.78, 0, 0.36, 0.36, 0.36, '#a8845f', 0.3, 0.12);
    put('cyl', 0, 1.6, 0, 0.62, 0.04, 0.62, '#a8845f', 0.3, 0.08);
  },
  hive(r) {
    for (const [x, z] of [
      [-0.16, -0.12],
      [0.16, -0.12],
      [0, 0.16],
    ] as const)
      put('box', x, 0.2, z, 0.06, 0.45, 0.06, WOOD);
    put('box', 0, 0.42, 0, 0.6, 0.06, 0.5, WOOD, 0.05);
    for (let k = 0; k < 4; k++)
      put(
        'cyl',
        0,
        0.52 + k * 0.12,
        0,
        [0.46, 0.5, 0.42, 0.26][k]!,
        0.13,
        [0.46, 0.5, 0.42, 0.26][k]!,
        pick(STRAW, r),
        0.1 + k * 0.05,
      );
    put('box', 0, 0.54, 0.24, 0.1, 0.08, 0.04, '#5a4436', 0.3);
  },
  well(r) {
    for (let row = 0; row < 3; row++)
      for (let k = 0; k < 10; k++) {
        const a = ((k + (row % 2) * 0.5) / 10) * 6.283;
        put(
          'block',
          Math.sin(a) * 0.56,
          0.08 + row * 0.23,
          Math.cos(a) * 0.56,
          0.36,
          0.23,
          0.24,
          pick(STONE, r),
          row * 0.06,
          0,
          a,
          0,
          0.92 + r() * 0.16,
        );
      }
    put('cyl', 0, 0.36, 0, 0.92, 0.04, 0.92, '#6f9aa8', 0.1);
    for (const e of [-1, 1]) put('stone', e * 0.58, 1.05, 0, 0.12, 1.2, 0.12, WOOD, 0.2);
    put('trunk', 0, 1.35, 0, 0.13, 1.15, 0.13, '#7d624a', 0.25, 0, 0, Math.PI / 2);
    put('box', 0.1, 1.1, 0, 0.025, 0.5, 0.025, '#d8c8a4', 0.3);
    put('cyl', 0.1, 0.84, 0, 0.24, 0.22, 0.24, '#a8845f', 0.3);
    // a little roof of tiles
    for (const e of [0, 1])
      for (let i = 0; i < 2; i++)
        for (let k = 0; k < 5; k++) {
          const s = e ? -1 : 1,
            x = (k - 2) * 0.31;
          put(
            'tile',
            x,
            1.92 - i * 0.2,
            s * (0.2 + i * 0.3),
            0.3,
            0.07,
            0.46,
            pick(['#d98f75', '#cf8069', '#e5a289'], r),
            0.35,
            s * 0.56,
            e ? Math.PI : 0,
            0,
            0.94 + r() * 0.12,
          );
        }
    put('stone', 0, 2, 0, 1.6, 0.12, 0.18, '#c4745f', 0.45);
  },
};
export function thing(t: Thing) {
  setBorn(t.born);
  frame(t.x, samp(H, t.x, t.z), t.z, t.a);
  BUILD[t.what](rng(t.s));
}
