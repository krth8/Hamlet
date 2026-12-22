import { view } from '../view';
import * as T from 'three/webgpu';
import { EDGE, S, groundAt } from '../core/grid';
import { outside } from '../core/terrain';
import { st } from '../core/village';
import type { House, Pt } from '../core/types';
import { FH } from '../generators/style';
import { cam } from '../render/stage';
export interface Hit {
  x: number;
  z: number;
  h: House | null;
  /** where the house was hit */
  wall: Pt | null;
  ok: boolean;
  /** the line of sight, and how far along it the house or the ground is */
  sight?: { o: T.Vector3; d: T.Vector3 };
  far: number;
}
const ray = new T.Raycaster(),
  nd = new T.Vector2();

const look = (e: PointerEvent) => {
  nd.set((e.clientX / view.w) * 2 - 1, 1 - (e.clientY / view.h) * 2);
  ray.setFromCamera(nd, cam);
};
/** Where the pointer meets a level plane */
export function level(e: PointerEvent, y: number): Pt | null {
  look(e);
  const { origin: o, direction: d } = ray.ray,
    t = (y - o.y) / d.y;
  return t > 0 && t < 2000 ? [o.x + d.x * t, o.z + d.z * t] : null;
}

export function aim(e: PointerEvent): Hit {
  look(e);
  const o = ray.ray.origin,
    d = ray.ray.direction;
  let hs: House | null = null,
    ht = 1e9;
  // only the stretch of the ray above land that can be built on matters, and nothing stands higher than this
  let from = d.y < 0 ? Math.max(1, (90 - o.y) / d.y) : 1,
    to = 1e4;
  for (const [a, b] of [
    [o.x, d.x],
    [o.z, d.z],
  ] as const) {
    const u = (-S / 2 - a) / b,
      v = (S / 2 - a) / b;
    from = Math.max(from, Math.min(u, v));
    to = Math.min(to, Math.max(u, v));
  }
  for (const h of st.houses) {
    const mid = (h.x - o.x) * d.x + (h.y - o.y) * d.y + (h.z - o.z) * d.z;
    for (let t = Math.max(1, mid - 16); t < mid + 16; t += 0.25) {
      const y = o.y + d.y * t - h.y;
      if (y < 0) break;
      if (y < h.n * FH + 1.5 + (h.r ?? Math.min(h.w, h.d) * 0.25) && outside(h, o.x + d.x * t, o.z + d.z * t) < 0.1) {
        if (t < ht) {
          ht = t;
          hs = h;
        }
        break;
      }
    }
  }
  for (let t = from, l = from; t < to; l = t, t += 0.35) {
    const f = (q: number) => o.y + d.y * q - Math.max(0, groundAt(o.x + d.x * q, o.z + d.z * q));
    if (f(t) < 0) {
      let a = l,
        b = t;
      for (let i = 0; i < 8; i++) {
        const m = (a + b) / 2;
        f(m) < 0 ? (b = m) : (a = m);
      }
      const x = o.x + d.x * b,
        z = o.z + d.z * b;
      const front = ht < b;
      return {
        x,
        z,
        h: front ? hs : null,
        wall: front ? [o.x + d.x * ht, o.z + d.z * ht] : null,
        ok: Math.abs(x) < EDGE && Math.abs(z) < EDGE,
        sight: { o: o.clone(), d: d.clone() },
        far: front ? ht : b,
      };
    }
  }
  return { x: 0, z: 0, h: hs, wall: null, ok: false, far: 0 };
}
