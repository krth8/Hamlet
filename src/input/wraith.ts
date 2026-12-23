import type { Matrix4 } from 'three/webgpu';
import { rim } from '../core/fun';
import { H, W, samp } from '../core/grid';
import type { Fun, Lamp, Pt } from '../core/types';
import { fun } from '../generators/fun';
import { lamp } from '../generators/lamp';
import { setKnife, type PartName } from '../generators/parts';
import { run } from '../state';

/** What a place lacks for something to be built there */
export type Need = 'water' | 'lake' | 'cliff' | 'trees' | 'land' | 'room';
/**
 * What cannot stand where the finger is: it is seen there in red, with a sign of what it needs, and the nearest place
 * where that is found is marked. None of it is in the village.
 */
export interface Wraith {
  need: Need;
  at: [number, number, number];
  parts: [PartName, Matrix4][];
  /** around the nearest place that will do */
  there: Pt[] | null;
  /** when it was let go of, and until when it is seen after that */
  until: number;
  /** how often it was shown, for the ones who draw it */
  n: number;
}
export let wraith: Wraith | null = null;
let count = 0,
  sought: { k: number; x: number; z: number; there: Pt[] | null } | null = null;

function show(need: Need, x: number, z: number, build: (() => void) | null, there: Pt[] | null) {
  const parts: Wraith['parts'] = [],
    lift = Math.max(0, Math.max(0, samp(W, x, z)) - samp(H, x, z));
  if (build) {
    setKnife((t, m) => {
      const own = m.clone();
      own.elements[13]! += lift;
      parts.push([t, own]);
      return [];
    });
    try {
      build();
    } finally {
      setKnife(null);
    }
  }
  wraith = { need, at: [x, samp(H, x, z) + lift, z], parts, there, until: Infinity, n: ++count };
}
/** `fits` tries a place for it, and leaves the place it found in what it is given */
export function haunt(f: Fun, need: Need, fits: (o: Fun, x: number, z: number) => boolean) {
  const k = f.k ?? 0;
  if (!sought || sought.k !== k || Math.hypot(sought.x - f.x, sought.z - f.z) > 4) {
    sought = { k, x: f.x, z: f.z, there: null };
    // around and around, further and further out
    for (let i = 1; i < 130; i++) {
      const d = 1.6 * Math.sqrt(i) * 1.7,
        o = { ...f };
      if (!fits(o, f.x + Math.sin(i * 2.4) * d, f.z + Math.cos(i * 2.4) * d)) continue;
      sought.there = rim(o);
      break;
    }
  }
  show(need, f.x, f.z, () => fun({ ...f, born: undefined }), sought.there);
}
export const hauntLamp = (l: Lamp, need: Need) => show(need, l.x, l.z, () => lamp({ ...l, born: undefined }), null);
export const sigh = (x: number, z: number, need: Need) => show(need, x, z, null, null);
/** It found its place after all */
export function lay() {
  wraith = null;
  sought = null;
}
/** Let go of where it cannot be: it stays long enough to be understood, and fades */
export function release() {
  if (wraith && wraith.until === Infinity) wraith.until = run.time + 2.2;
  sought = null;
}
/** Seen this much, from 0 to 1. It is gone after that. */
export function dim(): number {
  if (!wraith) return 0;
  const left = wraith.until - run.time;
  if (left <= 0) wraith = null;
  return Math.max(0, Math.min(1, left / 0.6));
}
