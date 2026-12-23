import { Matrix4, Vector3 } from 'three/webgpu';
import type { House } from '../core/types';
import { setKnife, type Knife, type PartName } from './parts';
import { body, type Plan, type Side } from './plan';
import { FH } from './style';

/**
 * The one house that is cut open. `sides` are the walls towards the camera, which are taken away and come back as it
 * goes round. `front` is where it was opened from: the rooms are furnished to be seen from there, and stay like that.
 */
export const section: { h: House | null; sides: Side[]; front: Side; since: number } = {
  h: null,
  sides: [0],
  front: 0,
  since: -99,
};
/** Larger parts that were taken away, to be hinted at with a few lines */
export let ghosts: Matrix4[] = [];

/** How far out from the middle the house still stands on a side that is open: its walls, and its roof */
function cutAt(p: Plan, s: Side): [walls: number, roof: number] {
  const half = (s % 2 ? p.w : p.d) / 2;
  if (p.r) return [p.r * 0.1, p.r * 0.1];
  // a slope of the roof goes up to the ridge, but at a gable only the gable itself
  return [half - 0.3, s % 2 === (p.ridge ? 1 : 0) ? half * 0.1 : half - 0.3];
}

const V = new Vector3(),
  X = [new Vector3(), new Vector3(), new Vector3()] as const;
/** Parts with flat sides, which can be made shorter */
const LONG = new Set<PartName>(['stone', 'box', 'block', 'wall', 'slab', 'tile', 'thatch', 'glass', 'trunk', 'door']);

/** Takes the front off every part of a house, and makes what is solid inside hollow */
function knife(whole: House, p: Plan): Knife {
  const h = body(whole, p);
  const planes = section.sides.flatMap((s) => {
    const [at, roof] = cutAt(p, s),
      a = h.a + (s * Math.PI) / 2,
      n = new Vector3(Math.sin(a), 0, Math.cos(a));
    return [
      {
        n,
        d: n.x * h.x + n.z * h.z + at,
        out: (p.r || (s % 2 ? p.w : p.d) / 2) + (p.beside?.s === s ? p.beside.size : 0) - at,
        more: at - roof,
      },
    ];
  });
  const eaves = p.n * FH - 0.05;
  const slice: Knife = (t, m0) => {
    const m = m0.clone();
    m.extractBasis(...X);
    const size = X.map((x) => x.length()),
      up = X.reduce((s, x) => s + Math.abs(x.y) / 2, 0),
      y = m.elements[13]! - h.y;
    // what lies under the floor stays
    if (y + up < 0.16) return [[t, m]];
    // solid through and through: leave only its walls
    if ((t === 'box' || t === 'wall') && Math.min(...size) > 0.6) {
      const [a, , c] = size as [number, number, number],
        k = 0.13;
      ghosts.push(m);
      return [
        [0, 0.5 - k / 2 / c, 1, k / c],
        [0, -0.5 + k / 2 / c, 1, k / c],
        [0.5 - k / 2 / a, 0, k / a, 1],
        [-0.5 + k / 2 / a, 0, k / a, 1],
      ].flatMap(([x, z, w, d]) =>
        slice(t, m.clone().multiply(new Matrix4().makeScale(w!, 1, d!).setPosition(x!, 0, z!))),
      );
    }
    if ((t === 'cyl' || t === 'drum') && size[0]! > 1 && size[1]! > 0.5) {
      const n = 18,
        out: [PartName, Matrix4][] = [];
      for (let i = 0; i < n; i++)
        out.push(
          ...slice(
            'box',
            m
              .clone()
              .multiply(new Matrix4().makeRotationY((i / n) * Math.PI * 2))
              .multiply(new Matrix4().makeScale(0.185, 1, 0.13 / size[0]!).setPosition(0, 0, 0.5 - 0.09 / size[0]!)),
          ),
        );
      return out;
    }
    // the filling under the tiles of a pointed roof
    if ((t === 'cone' || t === 'spire') && size[0]! > 1.6) return [];
    for (const { n, d: wall, out, more } of planes) {
      const d = y > eaves ? wall - more : wall;
      m.extractBasis(...X);
      const reach = X.map((x) => Math.abs(x.dot(n)) / 2),
        ext = reach.reduce((a, b) => a + b, 0),
        far = V.setFromMatrixPosition(m).dot(n) - d;
      if (far + ext < 0.01) continue;
      // tables and barrels in front of the house are not part of it
      if (far > out + 0.36 && y + up < 1.36 && t !== 'block') continue;
      const gone = () => {
        if (Math.max(...size) > 1.15 || t === 'glass') ghosts.push(m);
        return [];
      };
      if (far - ext > -0.02) return gone();
      const i = reach.indexOf(Math.max(...reach)),
        left = 1 - (far + ext) / (2 * reach[i]!);
      if (!LONG.has(t) || size[i]! < 0.45) {
        if (far > 0) return gone();
        continue;
      }
      if (left * size[i]! < 0.06) return gone();
      const side = Math.sign(X[i]!.dot(n)),
        e = m.elements;
      for (let k = 0; k < 3; k++) {
        e[12 + k]! -= (side * X[i]!.getComponent(k) * (1 - left)) / 2;
        e[i * 4 + k]! *= left;
      }
    }
    return [[t, m]];
  };
  return slice;
}
/** Make a house with its front taken off */
export function carve(h: House, p: Plan, make: () => void) {
  ghosts = [];
  setKnife(knife(h, p));
  make();
  setKnife(null);
}
/** Which walls the camera looks at. Leans towards the ones already open, so that they do not flicker. */
export function sidesBy(yaw: number, h: House): Side[] {
  const was = section.h === h ? section.sides : [],
    score = [0, 1, 2, 3].map((s) => ({
      s,
      k: Math.cos(yaw - h.a - (s * Math.PI) / 2) + (was[0] === s ? 0.16 : 0),
      open: Math.cos(yaw - h.a - (s * Math.PI) / 2) > (was.includes(s) ? 0.12 : 0.24),
    }));
  score.sort((a, b) => b.k - a.k);
  return [score[0]!.s, ...(!h.r && score[1]!.open ? [score[1]!.s] : [])];
}
