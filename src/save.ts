import { NN } from './core/grid';
import { pack } from './core/village';
import type { Saved } from './core/types';
import { run } from './state';

const KEY = 'lysningen1';
let timer: ReturnType<typeof setTimeout> | undefined;

/** Save shortly after the last change. */
export function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(pack(run.light)));
    } catch {
      /* private mode or full storage: play on without saving */
    }
  }, 600);
}
export function readSave(): Saved | null {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    return o?.b?.length === NN ? o : null;
  } catch {
    return null;
  }
}
