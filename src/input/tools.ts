import { curve } from '../core/curves';
import { treeId, woodsOf } from '../core/forest';
import { B, EDGE, H, W, pathAt, samp, tilesNear } from '../core/grid';
import { clamp, noise } from '../core/math';
import { sculpt, type SculptMode } from '../core/sculpt';
import { localStyle, mark, st, undo, unmark } from '../core/village';
import { JETTY } from '../core/fun';
import type { Fun, House, Lamp, Stroke } from '../core/types';
import { outside } from '../core/terrain';
import { suit } from '../world/suit';
import { BARN, KEEP } from '../core/uses';
import { grown, outline, within } from '../core/yards';
import { MAX } from '../render/lamps';
import { U } from '../render/stage';
import { knock } from '../sound';
import { run } from '../state';
import { ct } from './camera';
import type { Hit } from './pick';
import { TREES, covers, settleAt, thingAt, type Thing } from './things';

export type ToolName =
  | 'look'
  | 'land'
  | 'stream'
  | 'bridge'
  | 'path'
  | 'house'
  | 'tower'
  | 'farm'
  | 'barn'
  | 'fun'
  | 'tree'
  | 'lamp'
  | 'erase';
/** What stands together in the toolbar, and the tools in each */
export const GROUPS = {
  look: ['look'],
  land: ['land', 'stream', 'tree'],
  roads: ['path', 'bridge', 'lamp'],
  houses: ['house'],
  castle: ['tower'],
  farm: ['farm', 'barn', 'fun'],
  erase: ['erase'],
} satisfies Record<string, ToolName[]>;
export type Group = keyof typeof GROUPS;
export const groupOf = (t: ToolName) =>
  (Object.keys(GROUPS) as Group[]).find((g) => (GROUPS[g] as ToolName[]).includes(t))!;
export const tool = { name: 'land' as ToolName, mode: 'up' as SculptMode, size: 3.2 };
/** The kind each builder makes, an index in KINDS. For houses 0 follows the neighbours and the styles come after. */
export const kinds: Partial<Record<ToolName, number>> = {};
/** What new houses are used for, see core/uses. Left open, it is whatever suits the place. */
export const trade: { use?: number } = {};
/** Among the kinds of castle building in KINDS, after the two walls */
const ROUND = 2,
  GREAT = 3;
const kind = () => kinds[tool.name] ?? 0;
/** Left out when it is the ordinary one, to keep saves small */
const chosen = () => (kind() ? { k: kind() } : {});

/** One press-drag-release. `end` returns false when nothing was changed, and then the undo mark is dropped. */
export interface Action {
  move?(q: Hit, moved: number): void;
  /** every frame while held */
  tick?(dt: number): void;
  end(): boolean;
}
export interface Feedback {
  select(h: House | null): void;
  /** look into a house, or no longer into any */
  peek(h: House | null): void;
  /** something else than a house was tapped, to be made into another kind */
  choose(t: Thing): void;
  /** that cannot be done here. The reason is only spoken. */
  no(reason: string): void;
}

const now = () => U.t.value;
const seed = () => Math.floor(Math.random() * 1e6);
const color = () => Math.floor(Math.random() * 4);
const change = () => void (run.dirty = true);

function land(q: Hit): Action {
  const level = samp(B, q.x, q.z);
  return {
    move: (p) => void (q = p),
    tick(dt) {
      sculpt(q.x, q.z, tool.size, tool.mode, level, dt);
      change();
    },
    end: () => true,
  };
}

/** The nearest house within reach */
function neighbour(x: number, z: number, reach: number) {
  let best: House | null = null;
  for (const h of st.houses) {
    const d = outside(h, x, z);
    if (d < reach) {
      reach = d;
      best = h;
    }
  }
  return best;
}
/** New houses are built like the ones around them, so that styles gather in clumps */
const styleAt = (x: number, z: number) =>
  (tool.name === 'house' && kind() ? kind() - 1 : undefined) ?? neighbour(x, z, 12)?.k ?? localStyle(x, z);

function drawHouse(q0: Hit, great = false): Action {
  const barn = tool.name === 'barn',
    use = great ? KEEP : barn ? BARN : trade.use;
  // close to another house, line up with it so the two can grow together
  const next = neighbour(q0.x, q0.z, 2.5),
    square = Math.PI / 2,
    a0 =
      next && !next.r
        ? next.a + Math.round((ct.yaw - next.a) / square) * square
        : Math.round(ct.yaw / (Math.PI / 12)) * (Math.PI / 12),
    c = Math.cos(a0),
    s = Math.sin(a0);
  const h: House = {
    x: q0.x,
    z: q0.z,
    w: 3.6,
    d: 2.8,
    a: a0,
    n: 1,
    s: seed(),
    c: color(),
    k: great ? 1 : styleAt(q0.x, q0.z),
    ...(use === undefined ? {} : { u: use }),
    // just a house until it is let go of
    t: 0,
    y: 0,
  };
  // a barn is bigger than a cottage
  if (great || barn) [h.w, h.d] = great ? [5.4, 5] : [6.4, 4];
  if (great) h.n = 3;
  let placed = false;
  return {
    move(q) {
      const dx = q.x - q0.x,
        dz = q.z - q0.z,
        u = c * dx - s * dz,
        v = s * dx + c * dz;
      if (!placed && Math.hypot(u, v) < 0.8) return;
      if (!placed) st.houses.push(h);
      placed = true;
      const least = great ? 3.6 : 2.2,
        w = clamp(Math.abs(u), least, 9),
        d = clamp(Math.abs(v), least, 9);
      const mu = (Math.sign(u || 1) * w) / 2,
        mv = (Math.sign(v || 1) * d) / 2;
      h.x = q0.x + c * mu + s * mv;
      h.z = q0.z - s * mu + c * mv;
      h.w = w;
      h.d = d;
      change();
    },
    end() {
      if (!placed) {
        h.born = now();
        st.houses.push(h);
      }
      h.t = suit(h);
      if (h.t) h.born = now();
      return true;
    },
  };
}

function drawTower(q0: Hit): Action {
  const h: House = {
    x: q0.x,
    z: q0.z,
    w: 0,
    d: 0,
    r: 1.2,
    a: ct.yaw,
    n: 2,
    s: seed(),
    c: color(),
    k: styleAt(q0.x, q0.z),
    y: 0,
    born: now(),
  };
  st.houses.push(h);
  change();
  return {
    move(q) {
      h.r = clamp(Math.hypot(q.x - q0.x, q.z - q0.z), 1.1, 3);
      change();
    },
    end: () => true,
  };
}

function grab(h: House, q0: Hit, ui: Feedback): Action {
  const ox = h.x - q0.x,
    oz = h.z - q0.z;
  let moving = false;
  return {
    move(q, moved) {
      moving ||= moved > 10;
      if (!moving) return;
      h.x = clamp(q.x + ox, -EDGE, EDGE);
      h.z = clamp(q.z + oz, -EDGE, EDGE);
      change();
    },
    end() {
      if (!moving) ui.select(h);
      return moving;
    },
  };
}

/** The forest among the trees in KINDS: a wide brush */
const FOREST = 6;
/** A tree for a forest: the tallest in the middle, bushes along the edge, and pines in clumps and up high */
function forester(x: number, z: number, edge: number): [size: number, kind: number] {
  if (edge > 0.8 && Math.random() < 0.55) return [0.6 + Math.random() * 0.4, 0.93];
  const pines = noise(x * 0.09 + 12, z * 0.09 + 3) + samp(H, x, z) * 0.02 > 0.52;
  return [
    (1.35 - edge * 0.55) * (0.75 + Math.random() * 0.45),
    Math.random() < (pines ? 0.85 : 0.12) ? Math.random() * 0.39 : 0.4 + Math.random() * 0.42,
  ];
}
function plant(q: Hit): Action {
  let last = q;
  const forest = kind() === FOREST,
    reach = forest ? 4 : 1.2;
  const add = () => {
    for (let i = 0; i < (forest ? 14 : 2); i++) {
      const a = Math.random() * Math.PI * 2,
        far = Math.sqrt(Math.random()),
        x = last.x + Math.cos(a) * far * reach,
        z = last.z + Math.sin(a) * far * reach;
      if (st.trees.length >= 3000 || st.trees.some((t) => Math.hypot(t[0] - x, t[1] - z) < (forest ? 1.45 : 0.8)))
        continue;
      if (forest && (pathAt(x, z) > 20 || samp(H, x, z) < Math.max(0.35, samp(W, x, z) + 0.05))) continue;
      const [size, k] = forest ? forester(x, z, far) : [0.7 + Math.random() * 0.6, TREES[kind()]!()];
      st.trees.push([x, z, size, k, now() + (forest ? far * 0.35 : 0)]);
    }
    change();
  };
  add();
  return {
    move(p) {
      if (Math.hypot(p.x - last.x, p.z - last.z) < reach * (forest ? 0.6 : 0.9)) return;
      last = p;
      add();
    },
    end: () => true,
  };
}

function hang(q0: Hit, ui: Feedback): Action | null {
  const old = thingAt(q0);
  if (old?.tool === 'lamp') return { end: () => (ui.choose(old), false) };
  const dry = (q: Hit) => samp(H, q.x, q.z) > Math.max(0, samp(W, q.x, q.z)) && !q.h;
  if (!dry(q0) || st.lamps.length >= MAX) {
    ui.no(st.lamps.length >= MAX ? 'There is no room for more lanterns.' : 'Lanterns need dry land.');
    return { end: () => false };
  }
  const l: Lamp = { x: q0.x, z: q0.z, s: seed(), ...chosen(), born: now() };
  st.lamps.push(l);
  change();
  return {
    move(q) {
      if (!dry(q)) return;
      l.x = q.x;
      l.z = q.z;
      change();
    },
    end: () => true,
  };
}

function pitch(q0: Hit, ui: Feedback): Action {
  const old = thingAt(q0);
  if (old?.tool === 'fun') return { end: () => (ui.choose(old), false) };
  const f: Fun = { x: 0, z: 0, a: 0, s: seed(), ...chosen(), born: now() },
    turn = Math.round(ct.yaw / (Math.PI / 12)) * (Math.PI / 12);
  if (!settleAt(f, q0.x, q0.z, turn)) {
    ui.no(f.k === JETTY ? 'A jetty needs deep water close by.' : 'That needs dry land.');
    return { end: () => false };
  }
  st.fun.push(f);
  change();
  return {
    move(q) {
      if (settleAt(f, q.x, q.z, turn)) change();
    },
    end: () => true,
  };
}

function erase(q0: Hit): Action {
  let removed = 0;
  const total = () =>
    -st.cut.length +
    st.lamps.length +
    st.fun.length +
    st.trees.length +
    st.houses.length +
    st.streams.length +
    st.paths.length +
    st.bridges.length +
    st.yards.length +
    st.walls.length;
  const wipe = (q: Hit) => {
    const before = total();
    const far = (r: number) => (f: Stroke) => !curve(f.p, 0.3).some((p) => Math.hypot(p[0] - q.x, p[1] - q.z) < r);
    if (q.h) {
      if (removed === 0) st.houses = st.houses.filter((h) => h !== q.h);
    } else {
      // topmost first, so a bridge goes before the path or stream under it
      st.trees = st.trees.filter((t) => Math.hypot(t[0] - q.x, t[1] - q.z) > 1.2);
      tilesNear(q.x, q.z, 1.2, (t) =>
        woodsOf(t).forEach((w, k) => {
          const id = treeId(t, k);
          if (Math.hypot(w.x - q.x, w.z - q.z) < 1.2 && !st.cut.includes(id)) st.cut.push(id);
        }),
      );
      st.lamps = st.lamps.filter((l) => Math.hypot(l.x - q.x, l.z - q.z) > 0.9);
      st.fun = st.fun.filter((f) => !covers(f, q.x, q.z));
      if (total() === before) st.bridges = st.bridges.filter(far(0.8));
      if (total() === before) st.walls = st.walls.filter(far(1.3));
      if (total() === before) st.yards = st.yards.filter(far(0.7));
      if (total() === before) st.yards = st.yards.filter((y) => !(grown(y) && within(outline(y) ?? [], q.x, q.z)));
      if (total() === before) st.paths = st.paths.filter(far(0.6));
      if (total() === before) st.streams = st.streams.filter(far(0.8));
    }
    if (total() === before) return;
    removed++;
    run.shadow = 1;
    change();
  };
  wipe(q0);
  return { move: wipe, end: () => removed > 0 };
}

function draw(q0: Hit, list: Stroke[], ui: Feedback, isBridge: boolean): Action {
  const stops = list === st.paths || list === st.yards;
  const f: Stroke = { p: [(stops && q0.wall) || [q0.x, q0.z]], s: seed(), ...chosen(), born: -99 };
  let placed = false;
  return {
    move(q) {
      const l = f.p[f.p.length - 1]!,
        // a path or fence drawn onto a house ends at its wall. Past the house it comes out on the other side.
        [x, z] = (stops && q.wall) || [q.x, q.z];
      if (Math.hypot(x - l[0], z - l[1]) < 0.7) return;
      f.p.push([x, z]);
      if (!placed) list.push(f);
      placed = true;
      change();
    },
    end() {
      if (placed && isBridge && curve(f.p, 0.34).length < 4) {
        list.splice(list.indexOf(f), 1);
        placed = false;
        change();
        ui.no('Draw a longer bridge.');
      }
      f.born = now();
      // a tap draws nothing, but may be meant for one that is there
      const old = placed ? null : thingAt(q0);
      if (old && groupOf(old.tool) === groupOf(tool.name)) ui.choose(old);
      return placed;
    },
  };
}

/** Does this tool take hold of a house that is there already? A wall may well start at one. */
export const grabs = () => tool.name === 'house' || tool.name === 'barn' || (tool.name === 'tower' && kind() >= ROUND);

/** Start the current tool at a point. Null means the press should turn the camera instead. */
export function begin(q: Hit, ui: Feedback): Action | null {
  const t = tool.name;
  if (t === 'look') {
    // a tap opens the house, a drag turns the camera
    return null;
  }
  const onHouse = grabs() && q.h;
  if (!onHouse) ui.select(null);
  if (!onHouse && !q.ok) return null;
  mark();
  if (onHouse) return grab(onHouse, q, ui);
  switch (t) {
    case 'land':
      return land(q);
    case 'house':
    case 'barn':
      return drawHouse(q);
    case 'tower':
      return kind() === ROUND ? drawTower(q) : kind() === GREAT ? drawHouse(q, true) : draw(q, st.walls, ui, false);
    case 'tree':
      return plant(q);
    case 'lamp':
      return hang(q, ui);
    case 'fun':
      return pitch(q, ui);
    case 'erase':
      return erase(q);
    case 'stream':
      return draw(q, st.streams, ui, false);
    case 'path':
      return draw(q, st.paths, ui, false);
    case 'farm':
      return draw(q, st.yards, ui, false);
    case 'bridge':
      return draw(q, st.bridges, ui, true);
  }
}

export function finish(a: Action, cancelled: boolean) {
  if (cancelled) {
    if (undo()) run.dirty = true;
  } else if (a.end()) {
    run.dirty = true;
    run.shadow = 3;
    if (tool.name !== 'land') knock();
  } else unmark();
}
