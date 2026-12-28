import { openAir } from '../core/makers';
import {
  along,
  beadAt,
  beadsOf,
  drawnOut,
  isStraight,
  nearestOn,
  round,
  supple,
  swung,
  threaded,
  tidied,
  turnedAround,
  untangled,
} from '../core/bend';
import { PALISADE, outOf } from '../core/walls';
import { treeId, woodsOf } from '../core/forest';
import { curve } from '../core/curves';
import { askew, facing, further, lampTurn, lineUp, squared } from '../core/facing';
import { outside } from '../core/terrain';
import { clamp } from '../core/math';
import { B, EDGE, samp, H, W, tilesNear } from '../core/grid';
import { WALLED } from '../core/made';
import type { Fun, Pt, Stroke, Tree, Yard } from '../core/types';
import { st } from '../core/village';
import { MENU, menuOf } from '../core/catalog';
import { BOATYARD, TRADES, WATERMILL, cellsOf, tradeOf } from '../core/trades';
import {
  CAMP,
  JETTY,
  LOGGING,
  MAYPOLE,
  QUARRY,
  ashore,
  from,
  bound,
  gradeOf,
  landOf,
  spanOf,
  steps,
  isBuilt,
  longOf,
  moor,
  plot,
  rim,
} from '../core/fun';
import { SIDES, across as size, altered, begun, pulled } from '../core/size';
import { world } from '../generators/build';
import { herdIn } from '../world/rules';
import { brookBy, harbour, slips } from '../world/waters';
import { fitLine } from './fits';
import { haunt, hauntLine, lay, type Need } from './wraith';
import { STONES, grown, outline, within } from '../core/yards';
import { TREE } from '../generators/style';
import { OF_ROPE, spans, wayOf } from '../generators/bridge';
import { stands } from '../generators/trees';
import { standing } from '../world/nature';
import { HIGH } from '../world/fort';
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
  /** for a pasture: who lives there, a kind of those in core/yards */
  herd?: { now(): number; set(f: number): void };
  /** what its walls are made of, in the order of STYLES counted from one: 0 is what they always were */
  made?: { now(): number; set(m: number): void };
  /** a wall of stone around a castle, whose towers and walk can be changed */
  fort?: Stroke;
  /** the seed of what has something to tell about itself */
  seed?: number;
  /** what it is, if there may be rooms in it to look into */
  place?: Fun;
  /** left out for what is only part of something else */
  remove?(): void;
  /** a line around it or along it */
  readonly mark: Pt[];
  /** where it can be taken hold of */
  grips(): Grip[];
  /** a line can be taken hold of anywhere: the grip at a point, if that is within reach of it */
  holdAt?(x: number, z: number, reach: number): Grip | null;
}
export interface Grip {
  /** moved over the ground, one place of a line bent, pulled up and down, made wider, or turned */
  kind: 'move' | 'bend' | 'top' | 'side' | 'turn' | 'flip';
  at(): [x: number, y: number, z: number];
  /** what it is called, if that is not what its kind is called */
  name?: string;
  /** for `side`: the way that is out */
  out?: Pt;
  /** Begins a pull. What it gives back is told how far it has been pulled since then. */
  pull(): (dx: number, dz: number, dy: number) => void;
  /** what one press of an arrow key does, where a small pull would do nothing */
  nudge?(by: 1 | -1): void;
  /** what a tap on it does */
  tap?(): void;
  /** when it is let go of after a pull */
  settle?(): void;
}

const LEAST = 0.6,
  MOST = 2.4;
const on = (x: number, z: number, up = 0.2): [number, number, number] => [x, floorAt(x, z) + up, z];
/** The way across a line at some part of it */
function across(p: Pt[], u: number): Pt {
  const [a, b] = [along(p, Math.max(0, u - 0.05)), along(p, Math.min(1, u + 0.05))],
    l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
}
/** Width by its side, `u` of the way along. `half` is how wide half of it is ordinarily. */
function widen(f: Stroke, line: () => Pt[], u: number, half: number, own: 'w' | 'wide' = 'w'): Grip {
  const out = across(line(), u);
  // a bridge that a path makes is as wide as the path until it is pulled at
  const now = () => f[own] ?? f.wide ?? 1;
  return {
    kind: 'side',
    out,
    at() {
      const [x, z] = along(line(), u),
        d = half * now() + 0.9;
      return on(x + out[0] * d, z + out[1] * d);
    },
    pull() {
      const w = now();
      return (dx, dz) => void (f[own] = clamp(w + (dx * out[0] + dz * out[1]) / half, LEAST, MOST));
    },
  };
}
const ropes = (f: Stroke) => (st.bridges.includes(f) ? f.k : f.b) === OF_ROPE;
/** Beside it, across from where it is made wider, so that it never lies on top of a bead */
const arch = (f: Stroke, line: () => Pt[]): Grip => ({
  kind: 'top',
  at() {
    const [x, z] = along(line(), 0.5),
      [u, v] = across(line(), 0.5),
      d = 0.72 * (f.w ?? f.wide ?? 1) + 0.9;
    return [x - u * d, floorAt(x, z) + 1, z - v * d];
  },
  pull() {
    const h = f.h ?? 1;
    // one that hangs has its ropes pulled tight, and is no higher than that
    return (_x, _z, dy) => void (f.h = ropes(f) ? clamp(h + dy * 0.4, 0, 2) : clamp(h + dy, 0, 5));
  },
});
/** Walls around castles are pulled up and down */
const higher = (f: Stroke): Grip => ({
  kind: 'top',
  at() {
    const [x, z] = along(f.p, 0.5);
    return on(x, z, HIGH + (f.high ?? 0) + (f.k === PALISADE ? 0.2 : 1.6));
  },
  pull() {
    const h = f.high ?? 0;
    return (_x, _z, dy) => {
      const to = Math.round(clamp(h + dy, f.k === PALISADE ? 0 : -0.6, 5) * 5) / 5;
      if (to) f.high = to;
      else delete f.high;
    };
  },
});
/** On the side of a wall that is out: a tap turns the wall around, with its guards */
const flipper = (f: Stroke): Grip => ({
  kind: 'flip',
  at() {
    const [x, z] = along(f.p, 0.5),
      [u, v] = outOf(f, x, z);
    return on(x + u * 3, z + v * 3, 0.8);
  },
  pull: () => () => {},
  tap() {
    if (f.flip) delete f.flip;
    else f.flip = true;
  },
});
/**
 * Every line goes in a soft curve through its beads. Pulled by an end it grows from there. `u`: it is taken hold of
 * somewhere along it, where there may be no bead yet.
 */
function beaded(f: Stroke, tool: ToolName, n: number, settled: () => void, u?: number): Grip {
  const where = () => u ?? beadsOf(f.p, loops(f, tool))[n] ?? 1;
  return {
    kind: 'bend',
    at: () => on(...along(f.p, where())),
    pull() {
      const was = f.p,
        closed = loops(f, tool),
        p = supple(was),
        now = beadsOf(was, closed),
        { at, i } = u === undefined ? { at: now, i: n } : beadAt(p, now, u),
        [x, z] = along(p, at[i]!),
        last = i === at.length - 1;
      return (dx, dz) => {
        if (!dx && !dz) return void (f.p = was);
        if (closed || (i && !last)) return void (f.p = threaded(p, at, i, x + dx, z + dz, closed));
        // what was drawn with a shaking hand is made even first, or it would go on in any direction
        const even = threaded(p, at, i, x, z),
          line = last ? even : turnedAround(even),
          o = drawnOut(line, beadsOf(line, false), x + dx, z + dz);
        f.p = last ? o : turnedAround(o);
      };
    },
    settle: settled,
  };
}
const loops = (f: Stroke, tool: ToolName) => (tool === 'farm' || tool === 'tower') && round(f.p);
/** A straight bridge is swung by its ends, and stays straight. One that hangs always is, and cannot be bent. */
const swinger = (f: Stroke, last: boolean): Grip => ({
  kind: 'bend',
  at: () => on(...f.p[last ? f.p.length - 1 : 0]!),
  pull() {
    const p = f.p,
      [x, z] = p[last ? p.length - 1 : 0]!;
    return (dx, dz) => void (f.p = dx || dz ? swung(p, last, x + dx, z + dz) : p);
  },
});
function bends(f: Stroke, tool: ToolName, settled: () => void): Grip[] {
  if (tool === 'bridge' && ropes(f)) return [false, true].map((last) => swinger(f, last));
  const n = beadsOf(f.p, loops(f, tool)).length - +loops(f, tool),
    stiff = tool === 'bridge' && isStraight(f.p);
  return upTo(n).map((i) => (stiff && (!i || i === n - 1) ? swinger(f, i > 0) : beaded(f, tool, i, settled)));
}

/** What a fence closes in can be a farm of some kind. What only is a line, or is grown on, cannot. */
function pasture(y: Yard): Thing['herd'] {
  const a = grown(y) ? undefined : world.place.areas.find((o) => o.yard === y);
  return (
    a && {
      now: () => herdIn({ ...a, yard: y }),
      set: (f) => void (y.f = f),
    }
  );
}

const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);
const circle = (x: number, z: number, r: number) =>
  upTo(33).map((i): Pt => [x + Math.cos((i / 32) * 6.2832) * r, z + Math.sin((i / 32) * 6.2832) * r]);

function stroke(tool: ToolName, key: 'streams' | 'paths' | 'bridges' | 'yards' | 'walls', f: Stroke, n: number): Thing {
  const all = upTo(n),
    way = () => (tool === 'bridge' ? wayOf(f.p, f.k) : f.p);
  /** No tangles after a pull. Bridges, walls and fences may have them. */
  const settled = () => {
    if (tool === 'path' || tool === 'stream') {
      const { p } = f,
        hits = (l: Pt[]) => st.houses.filter((h) => l.some((q) => outside(h, ...q) < -0.1)).length,
        free = !fitLine(key, f);
      f.p = untangled(p, tool === 'path' ? 0.85 * (f.wide ?? 1) : (f.w ?? 1));
      if (f.p !== p && (hits(f.p) > hits(p) || (free && fitLine(key, f)))) f.p = p;
    }
    tidied(f.p, loops(f, tool));
  };
  /** It keeps the last shape that could be, and only a ghost follows the finger further. */
  const fitting = (g: Grip): Grip => ({
    ...g,
    pull() {
      const go = g.pull(),
        free = !!fitLine(key, f);
      return (...by) => {
        const was = f.p;
        go(...by);
        const need = free ? null : fitLine(key, f);
        if (need) {
          hauntLine(key, f, need);
          f.p = was;
        } else lay();
      };
    },
  });
  return {
    tool,
    // a fence is made into another fence, and a field into something else that grows
    kinds: tool === 'farm' ? all.filter((k) => k > STONES === (f.k ?? 0) > STONES) : all,
    now: () => f.k ?? 0,
    set(k, born) {
      if (k) f.k = k;
      else delete f.k;
      f.born = born;
    },
    herd: key === 'yards' ? pasture(f) : undefined,
    fort: key === 'walls' && f.k !== PALISADE ? f : undefined,
    seed: key === 'yards' ? f.s : undefined,
    remove: () => void (st[key] = st[key].filter((o) => o !== f)),
    get mark() {
      return curve(way(), 0.5);
    },
    holdAt(x, z, reach) {
      const p = curve(way(), 0.5),
        { u, far } = nearestOn(p, x, z);
      if (far > reach) return null;
      if (tool === 'bridge' && (ropes(f) || (isStraight(f.p) && Math.abs(u - 0.5) > 0.4)))
        return fitting(swinger(f, u > 0.5));
      return fitting(beaded(f, tool, 0, settled, u));
    },
    grips: () => [
      ...bends(f, tool, settled).map(fitting),
      ...(tool === 'bridge' ? [widen(f, way, 0.5, 0.72), arch(f, way)] : []),
      ...(tool === 'path' ? [widen(f, () => f.p, 0.5, 0.85, 'wide')] : []),
      ...(tool === 'tower' ? [higher(f), flipper(f)] : []),
      ...(tool === 'stream' ? [widen(f, () => f.p, 0.4, [1, 0.6, 2][f.k ?? 0]!)] : []),
    ],
  };
}
/** Where a path crosses water it makes its own bridge */
const crossing = (f: Stroke, p: Pt[]): Thing => ({
  tool: 'bridge',
  kinds: [0, 1, 2, 3],
  now: () => f.b ?? 0,
  set(k, born) {
    if (k) f.b = k;
    else delete f.b;
    f.born = born;
  },
  get mark() {
    return curve(wayOf(p, f.b), 0.5);
  },
  grips: () => [widen(f, () => wayOf(p, f.b), 0.5, 0.72), arch(f, () => wayOf(p, f.b))],
});
const move = (t: Tree): Grip => ({
  kind: 'move',
  at: () => on(t[0], t[1]),
  pull() {
    const [x, z] = t;
    return (dx, dz) => {
      t[0] = clamp(x + dx, -EDGE, EDGE);
      t[1] = clamp(z + dz, -EDGE, EDGE);
    };
  },
});
/** Trees are made larger by pulling at their tops */
const taller = (get: () => Tree): Grip => {
  const high = () => (sortOf(get()[3]) === 5 ? 1.1 : 3.4) * TREE;
  return {
    kind: 'top',
    at: () => on(get()[0], get()[1], high() * get()[2] + 0.4),
    pull() {
      const size = get()[2];
      return (_x, _z, dy) => void (get()[2] = clamp(size + dy / high(), 0.35, 2.2));
    },
  };
};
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
    get mark() {
      return circle(t[0], t[1], 0.7 * t[2] + 0.2);
    },
    grips: () => [move(t), taller(() => t)],
  };
}
/** A tree that came by itself. Once something is done to it, it is one of the player's own. */
function grew(id: number, w: { x: number; z: number; size: number; pine: boolean }): Thing {
  // it is shown a little smaller than its size, and planted ones a little larger
  const t: Tree = [w.x, w.z, w.size / TREE, w.pine ? 0.2 : 0.6],
    it = planted(t);
  let mine = false;
  const own = () => {
    if (mine) return;
    mine = true;
    st.cut.push(id);
    st.trees.push(t);
  };
  return {
    ...it,
    get mark() {
      return it.mark;
    },
    set(k, born) {
      own();
      it.set(k, born);
    },
    remove() {
      if (mine) it.remove!();
      else st.cut.push(id);
    },
    grips: () =>
      it.grips().map((g) => ({
        ...g,
        pull() {
          const go = g.pull();
          return (...by) => {
            own();
            go(...by);
          };
        },
      })),
  };
}

/** The way up a hillside, for a quarry to be cut into it, or null where the land is too gentle */
function uphill(x: number, z: number): number | null {
  const y = samp(H, x, z);
  let best = 0,
    a: number | null = null;
  for (let k = 0; k < 16; k++) {
    const t = (k / 16) * Math.PI * 2,
      [s, c] = [Math.sin(t), Math.cos(t)],
      // up behind it soon, and not down a precipice in front
      ups = [2.5, 4, 5.5].map((d) => samp(H, x + s * d, z + c * d) - y),
      drop = y - Math.max(0, samp(H, x - s * 2.5, z - c * 2.5)),
      all = ups[0]! + ups[1]! + ups[2]!;
    // straight up, and not along the slope
    if (all > best && Math.max(...ups) > 1.7 && drop < 1.8) [best, a] = [all, t];
  }
  return a === null ? null : a + Math.PI;
}
/** Trees enough to live off, close by */
export function wooded(x: number, z: number): boolean {
  const near = (a: number, b: number) => Math.hypot(a - x, b - z) < 18;
  let n = st.trees.filter((t) => near(t[0], t[1]) && sortsAsTree(t)).length;
  if (n < WOOD) {
    const cut = new Set(st.cut);
    tilesNear(
      x,
      z,
      18,
      (t) => void (n += woodsOf(t).filter((w, k) => near(w.x, w.z) && !cut.has(treeId(t, k))).length),
    );
  }
  return n >= WOOD;
}
const WOOD = 5,
  sortsAsTree = (t: Tree) => t[3] < 0.88 || t[3] >= 1;
/**
 * Put a place for leisure or work somewhere, if it can be there, or else say what is missing. What needs water goes to
 * the nearest shore and finds its own way out, and a quarry turns its face to the hill.
 */
export function fitAt(f: Fun, x: number, z: number, a = f.a): Need | null {
  if (ashore(f)) {
    const m = f.k === JETTY ? moor(x, z) : harbour(x, z, f.k);
    const need = m && fitShore({ ...f, ...m });
    if (need) return need;
    if (m) Object.assign(f, m);
    return m ? null : f.k === JETTY ? 'water' : 'lake';
  }
  if (Math.abs(x) > EDGE || Math.abs(z) > EDGE || samp(H, x, z) <= Math.max(0.1, samp(W, x, z))) return 'land';
  const trade = TRADES[f.k ?? 0];
  if (f.k === WATERMILL) {
    const m = brookBy(x, z);
    if (!m) return 'brook';
    [x, z, a] = [m.x, m.z, m.a];
  }
  if (st.houses.some((h) => outside(h, x, z) < (isBuilt(f) && !trade ? 2.4 : 0.6))) return 'room';
  if (isBuilt(f) && st.fun.some((o) => o.s !== f.s && covers(o, x, z))) return 'room';
  if ((f.k === LOGGING || trade?.needs === 'trees') && !wooded(x, z)) return 'trees';
  if (trade ? trade.needs !== 'cliff' : altered(f) && !isBuilt(f)) {
    const need = fitGround({ ...f, x, z, a });
    if (need) return need;
  }
  if (f.k === QUARRY || trade?.needs === 'cliff') {
    // the foot of the hill may be a few steps away
    for (const [u, v] of FOOT) {
      const to = uphill(x + u, z + v);
      if (to === null || samp(H, x + u, z + v) <= Math.max(0.1, samp(W, x + u, z + v))) continue;
      return (Object.assign(f, { x: x + u, z: z + v, a: to }), null);
    }
    return 'cliff';
  }
  Object.assign(f, { x, z, a });
  return null;
}
/** Large ones need land that can be levelled, without anything else on it */
function fitGround(f: Fun): Need | null {
  const p = plot(f),
    others = st.fun.filter((o) => o.s !== f.s && isBuilt(o)),
    h: number[] = [];
  // close enough for no house to stand between them
  const evenly = (long: number) => {
    const n = Math.max(4, Math.ceil(long / 1.2));
    return upTo(n + 1).map((i) => (i / n) * 2 - 1);
  };
  for (const i of evenly(p.r ? 0 : p.w))
    for (const j of evenly(p.r ? 0 : p.d)) {
      if (p.r && Math.hypot(i, j) > 1.05) continue;
      const [u, v] = p.r ? [i * p.r, j * p.r] : [(i * p.w) / 2, (j * p.d) / 2],
        ahead = v + (landOf(f)[2] ?? 0),
        [x, z] = from(p, u, v),
        y = samp(H, x, z);
      // at the shore it is only what is behind that has to be land
      if (ashore(f) && ahead > -1.1) continue;
      // the wheel of a mill hangs over the water
      if (f.k !== WATERMILL && y <= Math.max(0.05, samp(W, x, z))) return 'land';
      if (st.houses.some((o) => outside(o, x, z) < 0.2) || others.some((o) => covers(o, x, z))) return 'room';
      h.push(samp(B, x, z));
    }
  return Math.max(...h) - Math.min(...h) > 3.2 ? 'level' : null;
}
/** A harbour or a yard for boats that has grown goes further in over land, and out into the water in more places */
function fitShore(f: Fun): Need | null {
  if (!gradeOf(f) || !TRADES[f.k ?? 0]) return null;
  return f.k === BOATYARD && gradeOf(f) > 1 && !slips(f) ? 'lake' : fitGround(f);
}
/** Is there room for it to grow so large? The huts by the water, in the wood and at a cliff always have it. */
function fitGrown(f: Fun, g: number): Need | null {
  if (g <= gradeOf(f) || !(TRADES[f.k ?? 0] || !(isBuilt(f) || ashore(f)))) return null;
  return ashore(f) ? fitShore({ ...f, g }) : fitGround({ ...f, g });
}
/** How far to the side the edge of it is */
const edgeOf = (f: Fun) => {
  const [w, d, , side = 0] = landOf(f);
  return d === undefined ? w : w / 2 + side;
};
const FOOT: Pt[] = [
  [0, 0],
  ...Array.from({ length: 12 }, (_, i): Pt => [Math.sin(i * 2.4) * (1 + i / 5), Math.cos(i * 2.4) * (1 + i / 5)]),
];
const ASIDE = [2.5, 5].flatMap((d) => upTo(8).map((k): Pt => [Math.sin(k * 0.785) * d, Math.cos(k * 0.785) * d]));
export const settleAt = (f: Fun, x: number, z: number, a = f.a) => !fitAt(f, x, z, a);
/** The same, but where it cannot be it is seen as a ghost with what it needs. True when it is in its place. */
export function tryAt(f: Fun, x: number, z: number, a = f.a): boolean {
  const need = fitAt(f, x, z, a);
  // the shore may be good a few steps to the side
  if (need && ashore(f)) for (const [u, v] of ASIDE) if (settleAt(f, x + u, z + v)) return (lay(), true);
  if (need) {
    // it is held as it would stand: at the shore if it has come to one, and else turned to what it is looking for
    const at = (ashore(f) && moor(x, z, longOf(f))) || {
      x,
      z,
      a: isBuilt(f) || ashore(f) ? (facing(f, x, z, a) ?? a) : a,
    };
    haunt({ ...f, ...at }, need, settleAt);
  } else lay();
  return !need;
}
/** Is a point on what stands there? */
export const covers = (f: Fun, x: number, z: number) => (ashore(f) ? within(rim(f), x, z) : outside(plot(f), x, z) < 0);
/** How far out the handle for turning is */
const HANDLE = [3.2, 2.6, 1.6, 0, 2.2, 3.4, 3.2, 0, 3.1, 3.7];
const reachOf = (f: Fun) => {
  const land = landOf(f);
  if (TRADES[f.k ?? 0] || (altered(f) && !isBuilt(f)))
    return land[1] === undefined ? land[0] + 0.5 : land[1] / 2 + land[2]! + 0.5;
  return (HANDLE[f.k ?? 0] ?? 3) + gradeOf(f) * 0.7;
};
/** The same place as another kind, which begins on land or at the water */
const stepTo = (f: Fun, k: number): Pt => (ashore(f) && !(ashore({ k }) && ashore(f)) ? from(f, 0, -3.4) : [f.x, f.z]);
/** Made into another kind: what has room in it is as large as it was, and the rest has steps or neither */
function trim(f: Fun): Fun {
  if (!WALLED.has(f.k ?? 0)) delete f.m;
  if (!steps(f)) delete f.g;
  if (!spanOf(f)) {
    delete f.w;
    delete f.d;
  } else if (!f.w) Object.assign(f, begun(spanOf(f)));
  return f;
}
/** It is changed to what it would be if there is room for that, and else a ghost shows it and what it lacks */
function become(f: Fun, next: Fun, free: boolean) {
  const need = free ? null : fitAt(next, next.x, next.z);
  if (need) return haunt(next, need, settleAt);
  lay();
  Object.assign(f, next);
  if (next.w) delete f.g;
}
function grade(f: Fun, to: number) {
  const now = clamp(Math.round(to), 0, 2);
  if (now === gradeOf(f)) return lay();
  // seen as it would be, and what it lacks there
  const need = fitGrown(f, now);
  if (need) return haunt({ ...f, g: now }, need, settleAt);
  lay();
  if (now) f.g = now;
  else delete f.g;
}
const fits = (f: Fun) => !fitAt({ ...f }, f.x, f.z);
const FIVE = Math.PI / 36;
/**
 * The handle that turns a place. It catches where it is in line with what is around it, and stops where there is no
 * room. What stands at a cliff, or where none should, goes any way at all.
 */
function turning(f: Fun, at: () => Pt): Grip {
  const loose = () => f.k === QUARRY || TRADES[f.k ?? 0]?.needs === 'cliff' || !fits(f);
  return {
    kind: 'turn',
    at: () => on(...at()),
    pull() {
      const [x, z] = at(),
        // it turns around where it stands
        { x: mx, z: mz, a } = f,
        angle = (u: number, v: number) => Math.atan2(u - mx, v - mz),
        a0 = angle(x, z),
        free = loose(),
        // as far around as it looks when it is put down
        line = lineUp(mx, mz, f.s, 2 + further(f));
      return (dx, dz) => {
        const now = a + angle(x + dx, z + dz) - a0,
          to = line !== null && askew(line, now) < FIVE ? squared(line, now) : Math.round(now / FIVE) * FIVE;
        if (Math.abs(to - f.a) > 1e-6) become(f, { ...f, a: to }, free);
        else lay();
      };
    },
    nudge: (by) => become(f, { ...f, a: f.a + by * FIVE }, loose()),
  };
}
/** Each side is pulled by itself, and one corner turns it: the same handles as those around a house in ui/knobs */
function stretching(f: Fun): Grip[] {
  const span = spanOf(f)!,
    way = (side: number): Pt => {
      const [u, v] = SIDES[side]!,
        [c, s] = [Math.cos(f.a), Math.sin(f.a)];
      return [c * u + s * v, c * v - s * u];
    },
    corner = () => {
      const p = plot(f);
      return from(p, p.w / 2 + 1.3, p.d / 2 + 1.3);
    };
  return [
    ...[0, 1, 2, 3].map((side): Grip => ({
      kind: 'side',
      name: 'Move this side',
      get out() {
        return way(side);
      },
      at() {
        const p = plot(f),
          [u, v] = way(side),
          out = size(p, side) / 2 + 0.9;
        return on(p.x + u * out, p.z + v * out);
      },
      pull() {
        const was = { ...f },
          p = plot(f),
          [u, v] = way(side),
          free = !fits({ ...f, w: p.w, d: p.d });
        return (dx, dz) => {
          const o = pulled(
              p,
              side,
              size(p, side) / 2 + dx * u + dz * v,
              ...((side % 2 ? span.w : span.d).slice(1) as Pt),
            ),
            now = plot(f);
          if (o.w === now.w && o.d === now.d) return lay();
          become(f, { ...was, x: was.x + o.x - p.x, z: was.z + o.z - p.z, w: o.w, d: o.d }, free);
        };
      },
    })),
    turning(f, corner),
  ];
}
const leisure = (f: Fun): Thing => ({
  place: f,
  seed: f.s,
  // asked for every time, as it can be made into something else
  get made() {
    return WALLED.has(f.k ?? 0) && !openAir(f)
      ? {
          now: () => f.m ?? 0,
          set(m: number) {
            if (m) f.m = m;
            else delete f.m;
          },
        }
      : undefined;
  },
  tool: menuOf(f),
  kinds: upTo(MENU[menuOf(f)].length).filter((i) => {
    const k = MENU[menuOf(f)][i]!;
    if (k === (f.k ?? 0)) return true;
    if (k === JETTY) return !!moor(f.x, f.z);
    return (!isBuilt({ k }) && !isBuilt(f)) || settleAt(trim({ ...f, k }), ...stepTo(f, k));
  }),
  now: () => MENU[menuOf(f)].indexOf(f.k ?? 0),
  set(kind, born) {
    const k = MENU[menuOf(f)][kind]!;
    const was = { ...f };
    if (k) f.k = k;
    else delete f.k;
    trim(f);
    // out of the water with it, unless it is a jetty
    if (!settleAt(f, ...stepTo(was, k))) Object.assign(f, { k: undefined }, was);
    f.born = born;
  },
  remove: () => void (st.fun = st.fun.filter((o) => o !== f)),
  get mark() {
    return rim(f);
  },
  grips: () => [
    {
      kind: 'move',
      at: () => on(f.x, f.z),
      pull() {
        const { x, z, a } = f,
          // turned by hand it stays as it is, and else it goes on looking to what is around it
          own = facing(f, x, z, a),
          free = own === null || Math.cos(own - a) > 0.999;
        return (dx, dz) => void tryAt(f, x + dx, z + dz, (free ? facing(f, x + dx, z + dz, a) : null) ?? a);
      },
    },
    ...(spanOf(f) ? stretching(f) : []),
    ...(bound(f) || spanOf(f) ? [] : [turning(f, () => from(f, 0, reachOf(f)))]),
    // what is one thing becomes a greater one, step by step
    ...(steps(f)
      ? [
          {
            kind: 'side' as const,
            out: [Math.cos(f.a), -Math.sin(f.a)] as Pt,
            at: () => on(...from(f, edgeOf(f) + 0.6, ashore(f) ? -1.6 : 0)),
            pull() {
              const g = gradeOf(f),
                [c, s] = [Math.cos(f.a), -Math.sin(f.a)];
              return (dx: number, dz: number) => grade(f, g + (dx * c + dz * s) / 1.1);
            },
            nudge: (by: 1 | -1) => grade(f, gradeOf(f) + by),
          },
        ]
      : []),
  ],
});

/** A place that is known by its seed */
export const placeBy = (seed: number): Thing | null => {
  const f = st.fun.find((o) => o.s === seed);
  return f ? leisure(f) : null;
};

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
  for (const l of st.lamps) {
    const arm = (): Pt => [l.x + Math.cos(lampTurn(l)) * 1.5, l.z - Math.sin(lampTurn(l)) * 1.5];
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
      get mark() {
        return circle(l.x, l.z, 0.6);
      },
      grips: () => [
        {
          kind: 'move',
          at: () => on(l.x, l.z),
          pull() {
            const { x, z } = l;
            return (dx, dz) => {
              const [a, b] = [x + dx, z + dz];
              if (samp(H, a, b) <= Math.max(0, samp(W, a, b)) || st.houses.some((h) => outside(h, a, b) < 0.1)) return;
              [l.x, l.z] = [a, b];
            };
          },
        },
        {
          kind: 'turn',
          at: () => on(...arm()),
          pull() {
            const [x, z] = arm();
            return (dx, dz) => void (l.a = Math.atan2(-(z + dz - l.z), x + dx - l.x));
          },
          nudge: (by) => void (l.a = lampTurn(l) + (by * Math.PI) / 36),
        },
      ],
    }));
  }
  for (const f of st.fun) {
    const k = f.k ?? 0,
      tall = k === MAYPOLE ? 4.4 : k === CAMP ? 1.2 : k === QUARRY ? 1.6 : 0;
    const high = tradeOf(f)?.tall;
    if (high) {
      const [y, r, u = 0, v = 0] = high,
        all = cellsOf(f);
      // the others stand as the first does
      for (const [a, b] of all)
        add(meets(sight, ...from(f, u + a - all[0]![0], v + b - all[0]![1]), samp(H, f.x, f.z), y, r, 0.6), 0, () =>
          leisure(f),
        );
    }
    if (tall) add(meets(sight, f.x, f.z, samp(H, f.x, f.z), tall, 0.5), 0, () => leisure(f));
    if (covers(f, q.x, q.z)) add(q.far, 0.5, () => leisure(f));
  }
  for (const t of st.trees) {
    if (!stands(t)) continue;
    add(meetsTree(sight, t[0], t[1], samp(H, t[0], t[1]), sortOf(t[3]), t[2] * TREE), 0, () => planted(t));
  }
  // a tall tree is seen in front of the ground behind it
  tilesNear(q.x, q.z, 6, (tile) => {
    for (const [id, w] of standing(tile))
      add(meetsTree(sight, w.x, w.z, w.y, w.pine ? 1 : 2, w.size), 0, () => grew(id, w));
  });
  for (const f of st.bridges)
    add(line(curve(wayOf(f.p, f.k), 0.5), 1, 0.9, floorAt), 0, () => stroke('bridge', 'bridges', f, 4));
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
