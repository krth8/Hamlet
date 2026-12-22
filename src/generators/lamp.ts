import { H, samp } from '../core/grid';
import type { Lamp } from '../core/types';
import { frame, put, setBorn } from './parts';
import { STONE } from './style';

/** Height of the flame above the ground */
export const FLAME = 2.05;
const IRON = '#39424a';
export function lamp(l: Lamp) {
  setBorn(l.born);
  frame(l.x, samp(H, l.x, l.z), l.z, l.s % 7);
  put('stone', 0, 0.06, 0, 0.36, 0.26, 0.36, STONE[l.s % 5]!);
  put('box', 0, 1, 0, 0.09, 1.75, 0.09, IRON, 0.1);
  put('box', 0, FLAME - 0.18, 0, 0.32, 0.06, 0.32, IRON, 0.2);
  put('glass', 0, FLAME, 0, 0.2, 0.3, 0.2, 0, 0.25, 0, 0, 0, 0.5);
  for (const a of [-1, 1]) for (const b of [-1, 1]) put('box', a * 0.12, FLAME, b * 0.12, 0.03, 0.34, 0.03, IRON, 0.25);
  put('cone', 0, FLAME + 0.27, 0, 0.5, 0.24, 0.5, IRON, 0.3);
}
