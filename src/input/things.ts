import { curve } from '../core/curves';
import { samp, H, W, tilesNear } from '../core/grid';
import type { Pt, Stroke, Tree } from '../core/types';
import { st } from '../core/village';
import { grown, outline, within } from '../core/yards';
import { TREE } from '../generators/style';
import { spans } from '../generators/bridge';
import { stands } from '../generators/trees';
import { standing } from '../world/nature';
import { floorAt } from '../world/roads';
import type { Hit } from './pick';
import type { ToolName } from './tools';

/** The number that says what sort of tree it is, for each kind */
export const TREES = [
  () => Math.random(),
  () => Math.random() * 0.39,
  () => 0.41 + Math.random() * 0.38,
  () => 0.81 + Math.random() * 0.06,
  () => 1 + Math.random() * 0.5,
  () => 0.89 + Math.random() * 0.1,
];
const sortOf = (k: number) => (k >= 1 ? 4 : k >= 0.88 ? 5 : k >= 0.8 ? 3 : k >= 0.4 ? 2 : 1);

/** Anything that is there already, except a house, and what it can be made into */
export interface Thing {
  /** whose KINDS it has */
  tool: ToolName;
  /** those of them that it can be, and the one it is */
  kinds: number[];
  now(): number;
  /** `born` is the time now, for it to grow up again */
  set(k: number, born?: number): void;
  /** left out for what is only part of something else */
  remove?(): void;
  /** a line around it or along it */
  mark: Pt[];
}

const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);
const circle = (x: number, z: number, r: number) =>
  upTo(33).map((i): Pt => [x + Math.cos((i / 32) * 6.2832) * r, z + Math.sin((i / 32) * 6.2832) * r]);

function stroke(tool: ToolName, key: 'streams' | 'paths' | 'bridges' | 'yards' | 'walls', f: Stroke, n: number): Thing {
  return {
    tool,
    kinds: upTo(n),
    now: () => f.k ?? 0,
    set(k, born) {
      if (k) f.k = k;
      else delete f.k;
      f.born = born;
    },
    remove: () => void (st[key] = st[key].filter((o) => o !== f)),
    mark: curve(f.p, 0.5),
  };
}
/** Where a path crosses water it makes its own bridge */
const crossing = (f: Stroke, p: Pt[]): Thing => ({
  tool: 'bridge',
  kinds: [0, 1, 2],
  now: () => f.b ?? 0,
  set(k, born) {
    if (k) f.b = k;
    else delete f.b;
    f.born = born;
  },
  mark: curve(p, 0.5),
});
function planted(t: Tree): Thing {
  return {
    tool: 'tree',
    kinds: [1, 2, 3, 4, 5],
    now: () => sortOf(t[3]),
    set(k, born) {
      t[3] = TREES[k]!();
      t[4] = born;
    },
    remove: () => void (st.trees = st.trees.filter((o) => o !== t)),
    mark: circle(t[0], t[1], 0.7 * t[2] + 0.2),
  };
}
/** A tree that came by itself. Made into something else, it is one of the player's own. */
function grew(id: number, w: { x: number; z: number; size: number; pine: boolean }): Thing {
  let mine: Tree | null = null;
  return {
    tool: 'tree',
    kinds: [1, 2, 3, 4, 5],
    now: () => (mine ? sortOf(mine[3]) : w.pine ? 1 : 2),
    set(k, born) {
      if (!mine) {
        st.cut.push(id);
        st.trees.push((mine = [w.x, w.z, w.size, 0]));
      }
      mine[3] = TREES[k]!();
      mine[4] = born;
    },
    remove() {
      if (mine) st.trees = st.trees.filter((o) => o !== mine);
      else st.cut.push(id);
    },
    mark: circle(w.x, w.z, 0.7 * w.size + 0.2),
  };
}

type Sight = NonNullable<Hit['sight']>;
/** How far along the line of sight something upright is met, or Infinity when it is missed. `tip` is how wide its top is. */
function meets({ o, d }: Sight, x: number, z: number, y: number, tall: number, r: number, tip = 1) {
  let best = Infinity;
  for (let up = 0.1; ; up = Math.min(tall, up + 0.35)) {
    const t = (y + up - o.y) / d.y,
      wide = r * (1 + ((tip - 1) * up) / tall);
    if (t > 0 && t < best && Math.hypot(o.x + d.x * t - x, o.z + d.z * t - z) < wide) best = t;
    if (up >= tall) return best;
  }
}
/** The same for a tree: a pine is a cone, others have a crown on a trunk */
function meetsTree(sight: Sight, x: number, z: number, y: number, sort: number, s: number) {
  if (sort === 5) return meets(sight, x, z, y, 0.8 * s, 0.7 * s);
  if (sort === 1) return meets(sight, x, z, y, 3.2 * s, 0.9 * s, 0.1);
  return Math.min(meets(sight, x, z, y, 1.1 * s, 0.3 * s), meets(sight, x, z, y + 1.1 * s, 1.6 * s, 0.9 * s));
}
/** What is under the finger, if it is something that can be changed. What stands up goes before what lies on the ground. */
export function thingAt(q: Hit): Thing | null {
  const sight = q.sight;
  if (!sight) return null;
  let best = Infinity,
    found: (() => Thing) | null = null;
  // fingers are blunt, and more so from far away
  const slack = Math.max(0, q.far - 18) * 0.012;
  const add = (t: number, after: number, make: () => Thing) => {
    // hidden behind a house or a hill
    if (t > q.far + 0.6 || t + after >= best) return;
    best = t + after;
    found = make;
  };
  const line = (p: Pt[], tall: number, r: number, height = (x: number, z: number) => samp(H, x, z)) => {
    let t = Infinity;
    for (const [x, z] of p) t = Math.min(t, meets(sight, x, z, height(x, z), tall, r + slack));
    return t;
  };
  for (const l of st.lamps)
    add(meets(sight, l.x, l.z, samp(H, l.x, l.z), 2.1, 0.4 + slack), -0.5, () => ({
      tool: 'lamp',
      kinds: [0, 1, 2],
      now: () => l.k ?? 0,
      set(k, born) {
        if (k) l.k = k;
        else delete l.k;
        l.born = born;
      },
      remove: () => void (st.lamps = st.lamps.filter((o) => o !== l)),
      mark: circle(l.x, l.z, 0.6),
    }));
  for (const t of st.trees) {
    if (!stands(t)) continue;
    add(meetsTree(sight, t[0], t[1], samp(H, t[0], t[1]), sortOf(t[3]), t[2] * TREE), 0, () => planted(t));
  }
  // a tall tree is seen in front of the ground behind it
  tilesNear(q.x, q.z, 6, (tile) => {
    for (const [id, w] of standing(tile))
      add(meetsTree(sight, w.x, w.z, w.y, w.pine ? 1 : 2, w.size), 0, () => grew(id, w));
  });
  for (const f of st.bridges) add(line(curve(f.p, 0.5), 1, 0.9, floorAt), 0, () => stroke('bridge', 'bridges', f, 3));
  for (const f of st.walls) add(line(curve(f.p, 0.5), 3, 0.8), 0, () => stroke('tower', 'walls', f, 2));
  for (const f of st.yards) {
    add(line(curve(f.p, 0.5), 0.8, 0.35), 0, () => stroke('farm', 'yards', f, 7));
    if (grown(f) && within(outline(f) ?? [], q.x, q.z)) add(q.far, 2, () => stroke('farm', 'yards', f, 7));
  }
  for (const f of st.paths) {
    if (f.k !== 3) for (const s of spans(f)) add(line(curve(s.p, 0.5), 0.8, 0.9, floorAt), 0, () => crossing(f, s.p));
    add(line(curve(f.p, 0.5), 0.1, 0.8, floorAt), 1, () => stroke('path', 'paths', f, 4));
  }
  for (const f of st.streams)
    add(
      line(curve(f.p, 0.5), 0.1, [1, 0.7, 2][f.k ?? 0]!, (x, z) => Math.max(samp(H, x, z), samp(W, x, z))),
      1,
      () => stroke('stream', 'streams', f, 3),
    );
  return (found as (() => Thing) | null)?.() ?? null;
}
