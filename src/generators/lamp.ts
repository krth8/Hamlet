import { lampTurn } from '../core/facing';
import { H, samp } from '../core/grid';
import { pick, rng } from '../core/math';
import type { Lamp } from '../core/types';
import { BURNS, frame, put, setBorn } from './parts';
import { STONE } from './style';

/** Height of the flame above the ground, for each kind */
const FLAMES = [1.66, 0.62, 1.02],
  /** how far out from its post a lantern hangs */
  REACH = 0.46,
  IRON = '#39424a',
  WOOD = '#6b5140';
const height = (l: Lamp) => FLAMES[l.k ?? 0]!;
/** Where the light comes from */
export function flame(l: Lamp): [x: number, y: number, z: number] {
  const out = l.k ? 0 : REACH,
    a = lampTurn(l);
  return [l.x + Math.cos(a) * out, samp(H, l.x, l.z) + height(l), l.z - Math.sin(a) * out];
}
export function lamp(l: Lamp) {
  const y = height(l),
    r = rng(l.s),
    any = () => pick(STONE, r);
  setBorn(l.born);
  frame(l.x, samp(H, l.x, l.z), l.z, lampTurn(l));
  if (l.k === 1) {
    // a low stone lantern
    put('stone', 0, 0.05, 0, 0.5, 0.2, 0.5, any());
    put('stone', 0, 0.26, 0, 0.26, 0.3, 0.26, any(), 0.1);
    put('stone', 0, 0.43, 0, 0.44, 0.1, 0.44, any(), 0.15);
    put('glass', 0, y, 0, 0.2, 0.26, 0.2, 0, 0.2, 0, 0, 0, BURNS);
    for (const a of [-1, 1]) for (const b of [-1, 1]) put('stone', a * 0.14, y, b * 0.14, 0.07, 0.28, 0.07, any(), 0.2);
    put('stone', 0, 0.8, 0, 0.52, 0.1, 0.52, any(), 0.25);
    put('stone', 0, 0.89, 0, 0.3, 0.1, 0.3, any(), 0.3);
    return;
  }
  if (l.k === 2) {
    // an iron basket with fire in it
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * 6.283;
      put(
        'box',
        Math.sin(a) * 0.15,
        0.42,
        Math.cos(a) * 0.15,
        0.05,
        0.9,
        0.05,
        IRON,
        0.05,
        Math.cos(a) * -0.18,
        0,
        Math.sin(a) * 0.18,
      );
    }
    put('cyl', 0, 0.84, 0, 0.44, 0.06, 0.44, IRON, 0.15);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.283;
      put(
        'box',
        Math.sin(a) * 0.23,
        0.97,
        Math.cos(a) * 0.23,
        0.035,
        0.28,
        0.035,
        IRON,
        0.2,
        Math.cos(a) * 0.2,
        0,
        Math.sin(a) * -0.2,
      );
    }
    for (let k = 0; k < 3; k++) put('trunk', 0, 0.94, 0, 0.09, 0.42, 0.09, '#6d5440', 0.2, 1.3, k * 1.05, 0);
    for (const [x, z, h] of [
      [0, 0, 0.34],
      [0.08, 0.05, 0.24],
      [-0.07, 0.04, 0.2],
    ] as const)
      put('glass', x, 0.92 + h / 2, z, 0.13, h, 0.13, 0, 0.3, 0, x * 9 + 0.6, 0, BURNS);
    return;
  }
  // a crooked post with a lantern that hangs from its arm
  const lean = (r() - 0.5) * 0.07,
    out = REACH;
  put('block', 0, 0.05, 0, 0.34, 0.24, 0.34, STONE[l.s % 5]!);
  put('box', 0.02, 1.16, 0, 0.1, 2.1, 0.1, WOOD, 0.1, 0, 0, lean);
  put('box', out / 2 - 0.03, 2.13, 0, out + 0.24, 0.075, 0.08, WOOD, 0.15, 0, 0, 0.06);
  put('box', 0.17, 1.96, 0, 0.4, 0.055, 0.055, WOOD, 0.15, 0, 0, 0.8);
  put('box', out, y + 0.36, 0, 0.022, 0.18, 0.022, IRON, 0.2);
  // its hat, the panes in a frame that narrows downwards, and the foot
  put('cone', out, y + 0.25, 0, 0.15, 0.13, 0.15, IRON, 0.25);
  put('cone', out, y + 0.18, 0, 0.42, 0.15, 0.42, IRON, 0.25);
  put('box', out, y + 0.105, 0, 0.29, 0.03, 0.29, IRON, 0.25);
  put('glass', out, y - 0.03, 0, 0.19, 0.25, 0.19, 0, 0.25, 0, 0, 0, BURNS);
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      put('box', out + a * 0.108, y - 0.03, b * 0.108, 0.024, 0.27, 0.024, IRON, 0.25, b * 0.1, 0, a * -0.1);
  put('box', out, y - 0.03, 0.108, 0.2, 0.018, 0.018, IRON, 0.25);
  put('box', out, y - 0.03, -0.108, 0.2, 0.018, 0.018, IRON, 0.25);
  put('box', out, y - 0.175, 0, 0.23, 0.04, 0.23, IRON, 0.2);
  put('box', out, y - 0.21, 0, 0.12, 0.04, 0.12, IRON, 0.2);
}
