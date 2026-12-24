import type { Matrix4 } from 'three/webgpu';
import { rim } from '../core/fun';
import { H, W, samp } from '../core/grid';
import type { Fun, House, Lamp, Pt, Stroke } from '../core/types';
import { KEEP } from '../core/uses';
import { curve } from '../core/curves';
import { localStyle, st } from '../core/village';
import { bridge } from '../generators/bridge';
import { wooden } from '../generators/build';
import { keep } from '../generators/castle';
import { house } from '../generators/house';
import { plan, world } from '../generators/plan';
import { tower } from '../generators/tower';
import { yard } from '../generators/yard';
import { fun } from '../generators/fun';
import { lamp } from '../generators/lamp';
import { setKnife, type PartName } from '../generators/parts';
import { run } from '../state';

/** What a place lacks for something to be built there */
export type Need = 'water' | 'lake' | 'cliff' | 'trees' | 'land' | 'room' | 'shore' | 'level' | 'banks' | 'brook';
/**
 * What cannot stand where the finger is: it is seen there in red, with a sign of what it needs, and the nearest place
 * where that is found is marked. None of it is in the village.
 */
export interface Wraith {
  need: Need;
  at: [number, number, number];
  /** how high it reaches over that */
  top: number;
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
  sought: { key: string; x: number; z: number; there: Pt[] | null } | null = null;

/** `y` is given for what knows how high it stands. All else is lifted out of the water. */
function show(need: Need, x: number, z: number, build: (() => void) | null, there: Pt[] | null, y?: number) {
  const parts: Wraith['parts'] = [],
    lift = y === undefined ? Math.max(0, Math.max(0, samp(W, x, z)) - samp(H, x, z)) : 0,
    foot = y ?? samp(H, x, z) + lift;
  let top = build ? 1.6 : 0;
  if (build) {
    setKnife((t, m) => {
      const own = m.clone();
      own.elements[13]! += lift;
      top = Math.max(top, own.elements[13]! - foot);
      parts.push([t, own]);
      return [];
    });
    try {
      build();
    } finally {
      setKnife(null);
    }
  }
  wraith = { need, at: [x, foot, z], top, parts, there, until: Infinity, n: ++count };
}
/** The nearest place that will do, looked for again only when the finger has gone some way */
function seek(key: string, x: number, z: number, fits: (x: number, z: number) => Pt[] | null) {
  if (sought && sought.key === key && Math.hypot(sought.x - x, sought.z - z) <= 4) return sought.there;
  sought = { key, x, z, there: null };
  // around and around, further and further out
  for (let i = 1; i < 130 && !sought.there; i++) {
    const d = 1.6 * Math.sqrt(i) * 1.7;
    sought.there = fits(x + Math.sin(i * 2.4) * d, z + Math.cos(i * 2.4) * d);
  }
  return sought.there;
}
/** `fits` tries a place for it, and leaves the place it found in what it is given */
export function haunt(f: Fun, need: Need, fits: (o: Fun, x: number, z: number) => boolean) {
  const there = seek('u' + (f.k ?? 0), f.x, f.z, (x, z) => {
    const o = { ...f };
    return fits(o, x, z) ? rim(o) : null;
  });
  show(need, f.x, f.z, () => fun({ ...f, born: undefined }), there);
}
/** A house, painted rather than laid stone by stone */
export function hauntHouse(h: House, need: Need, y: number, fits: (o: House) => boolean) {
  const ghost: House = { ...h, y, born: undefined, t: h.t ?? 0 },
    p = plan(
      ghost,
      st.houses.filter((o) => o.s !== h.s),
    ),
    there = seek('h' + h.s, h.x, h.z, (x, z) => {
      const o = { ...h, x, z },
        [w, d] = h.r ? [h.r, h.r] : [h.w / 2, h.d / 2];
      return fits(o)
        ? [
            [-w, -d],
            [w, -d],
            [w, d],
            [-w, d],
            [-w, -d],
          ].map(([u, v]) => world(o, u!, v!))
        : null;
    });
  show(
    need,
    h.x,
    h.z,
    () => (h.r ? tower(ghost, p, 1) : p.use === KEEP ? keep(ghost, p, 1) : house(ghost, p, 1)),
    there,
    y,
  );
}
/** A bridge, a fence or a field. The sign is over its middle. */
export function hauntLine(key: string, f: Stroke, need: Need) {
  const p = curve(f.p, 0.34),
    [x, z] = p[p.length >> 1]!,
    ghost = { ...f, born: undefined };
  // over water it is seen on top of it
  const y = Math.max(0, samp(W, x, z), samp(H, x, z));
  show(
    need,
    x,
    z,
    () =>
      key === 'bridges'
        ? bridge(f.p, f.s, undefined, wooden(f), f.w, f.h, true)
        : yard(ghost, localStyle(...f.p[0]!), true),
    null,
    key === 'bridges' ? y : undefined,
  );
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
