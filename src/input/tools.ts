import { flowing, round, rub, untangled } from '../core/bend';
import {
  BOX,
  DOME,
  EIGHT,
  GABLE,
  ROOF,
  ROUND,
  SPIRE,
  TEETH,
  family,
  isAloft,
  carryOf,
  isPart,
  patchOf,
  raze,
  settle,
  spanOfPart,
  sprout,
  stand,
  turrets,
  unseen,
} from '../core/castle';
import { curve } from '../core/curves';
import { askew, facing, lineUp, squared, wayBy } from '../core/facing';
import { treeId, woodsOf } from '../core/forest';
import { B, EDGE, H, W, pathAt, samp, tilesNear } from '../core/grid';
import { fitHouse, fitLine, levelOf } from './fits';
import { hauntHouse, hauntLamp, hauntLine, lay, release, sigh, wraith, type Need } from './wraith';
import { OF_ROPE, wayOf } from '../generators/bridge';
import { clamp, noise } from '../core/math';
import { begun } from '../core/size';
import { clay, heap, hill, sculpt, slope, steady, type SculptMode } from '../core/sculpt';
import { localStyle, mark, st, undo, unmark } from '../core/village';
import { MENU, type Branch } from '../core/catalog';
import { JETTY, spanOf } from '../core/fun';
import { WALLED } from '../core/made';
import type { Fun, Hang, House, Lamp, Pt, Stroke } from '../core/types';
import { outside } from '../core/terrain';
import { suit } from '../world/suit';
import { BARN, INN, KEEP } from '../core/uses';
import { styleOf } from '../generators/plan';
import { fittingRoof } from '../generators/shape';
import { STYLES } from '../generators/style';
import { grown, outline, within } from '../core/yards';
import { guardThe, wallBy } from '../core/walls';
import { MAX } from '../render/lamps';
import { U } from '../render/stage';
import { dig } from '../sound';
import { run } from '../state';
import { ct } from './camera';
import type { Hit } from './pick';
import { TREES, covers, thingAt, tryAt, type Thing } from './things';

export type ToolName =
  | 'look'
  | 'land'
  | 'stream'
  | 'bridge'
  | 'path'
  | 'house'
  | 'tower'
  | 'farm'
  | 'raw'
  | 'craft'
  | 'serve'
  | 'watch'
  | 'fun'
  | 'tree'
  | 'lamp'
  | 'erase';
/** What stands together in the toolbar, and the tools in each */
export const GROUPS = {
  look: ['look'],
  land: ['land', 'stream', 'tree'],
  roads: ['path', 'bridge', 'lamp'],
  // what is on its shelves is sorted by what it is for, see TABS
  build: ['house', 'farm', 'raw', 'craft', 'serve'],
  fun: ['fun'],
  castle: ['tower', 'watch'],
  erase: ['erase'],
} satisfies Record<string, ToolName[]>;
export type Group = keyof typeof GROUPS;
export const groupOf = (t: ToolName) =>
  (Object.keys(GROUPS) as Group[]).find((g) => (GROUPS[g] as ToolName[]).includes(t))!;
/** Tools that are on the shelf of another group as well: a church where people meet, and a fence along a road. See `shelf` and `too` in core/catalog. */
const LENT: Partial<Record<Group, ToolName[]>> = {
  roads: ['farm', 'serve'],
  fun: ['house'],
  castle: ['serve'],
};
/** The group whose shelf the tool was taken from */
export const groupNow = () => (bench.at && LENT[bench.at]?.includes(tool.name) ? bench.at : groupOf(tool.name));
/** The shelves for buildings, in the order goods go through them, and the one that is open */
export const TABS = ['raw', 'craft', 'serve', 'home'] as const satisfies Branch[];
export type Tab = (typeof TABS)[number];
export const bench = { tab: 'home' as Tab, at: undefined as Group | undefined };
export const tool = { name: 'look' as ToolName, mode: 'up' as SculptMode, size: 3.2 };
/** The kind each builder makes, an index in KINDS. For houses 0 follows the neighbours and the styles come after. */
export const kinds: Partial<Record<ToolName, number>> = {};
/** What new houses are used for, see core/uses. Left open, it is whatever suits the place. */
export const trade: { use?: number } = {};
/** What castles are built of */
export const castle = { wood: false };
/** What there is in a castle, in the order of CASTLE in ui/builders: walls first, then the parts */
const FIRST = 1;
interface PieceKind {
  form: number;
  top: number;
  /** the size it has when it is only put down, and the least it can be */
  w: number;
  d: number;
  n: number;
  least: number;
  /** floors when it is built onto another part */
  hung: number;
  /** it comes with turrets and all */
  whole?: boolean;
}
const PIECES: PieceKind[] = [
  { form: ROUND, top: SPIRE, w: 2.6, d: 2.6, n: 3, least: 2, hung: 2 },
  { form: BOX, top: TEETH, w: 2.8, d: 2.8, n: 4, least: 2.2, hung: 2 },
  { form: BOX, top: TEETH, w: 5.4, d: 4.4, n: 2, least: 2.2, hung: 1 },
  { form: BOX, top: GABLE, w: 7, d: 4.2, n: 2, least: 3, hung: 1 },
  { form: BOX, top: TEETH, w: 5.4, d: 5, n: 3, least: 3.6, hung: 2, whole: true },
  { form: EIGHT, top: DOME, w: 4.8, d: 4.8, n: 2, least: 2.6, hung: 1 },
];
const kind = () => kinds[tool.name] ?? 0;
/** Left out when it is the ordinary one, to keep saves small */
const chosen = () => {
  const t = tool.name,
    k = t === 'tower' ? +castle.wood : t in MENU ? MENU[t as keyof typeof MENU][kind()]! : kind();
  return k ? { k } : {};
};

/** One press-drag-release. `end` returns false when nothing was changed, and then the undo mark is dropped. */
export interface Action {
  move?(q: Hit, moved: number): void;
  /** every frame while held */
  tick?(dt: number): void;
  /** what is to have the ring around it instead of where the pointer is */
  ring?(): { x: number; z: number; r: number } | null;
  end(): boolean;
  /** put everything back. Without it, the whole village goes back to the mark. */
  cancel?(): void;
}
export interface Feedback {
  select(h: House | null): void;
  /** look into a house, or no longer into any. `spot` is the face of a castle that was tapped. */
  peek(h: House | null, spot?: Hang): void;
  /** something else than a house was tapped, to be made into another kind */
  choose(t: Thing): void;
  /** the chosen line, pulled at a point */
  pull(x: number, z: number, q: Hit): Action | null;
  /** that cannot be done here. The reason is only spoken. */
  no(reason: string): void;
}

const now = () => U.t.value;
const seed = () => Math.floor(Math.random() * 1e6);
const color = () => Math.floor(Math.random() * 4);
const change = () => void (run.dirty = true);

/** Something new that is in the village only while it can be where it is held, and is a ghost there otherwise */
function newcomer<K extends 'houses' | 'aloft' | 'bridges' | 'paths' | 'streams' | 'yards' | 'walls' | 'fun' | 'lamps'>(
  key: K,
  it: (typeof st)[K][number],
  ui: Feedback,
) {
  const out = () => void ((st[key] as object[]) = (st[key] as object[]).filter((o) => o !== it));
  let stands = false;
  return {
    put(fits: boolean) {
      if (fits) lay();
      if (fits && !stands) (st[key] as object[]).push(it);
      if (!fits && stands) out();
      if (fits || stands) change();
      stands = fits;
    },
    /** let go of: is it there to stay? */
    settle() {
      if (!stands && wraith) ui.no(LACKS[wraith.need]);
      release();
      return stands;
    },
    cancel() {
      lay();
      out();
      change();
    },
  };
}
/** Shows a house in red where it cannot stand. True when it can. */
export function tryHouse(h: House): boolean {
  const need = fitHouse(h);
  if (need) hauntHouse(h, need, levelOf(h), (o) => !fitHouse(o));
  return !need;
}

/** Pulled out from where it was pressed: a hill as wide as that, or an even way up or down to there */
function pullLand(q: Hit, mode: 'hill' | 'slope'): Action {
  const c = clay(),
    from: Pt = [q.x, q.z],
    /** where a slope has been drawn so far, and how far it is from one point to the next */
    line: Pt[] = [from],
    gap = Math.max(1.2, tool.size * 0.4);
  let to = from,
    due = mode === 'hill',
    done = false;
  const wide = () => clamp(Math.hypot(to[0] - from[0], to[1] - from[1]), Math.max(2.5, tool.size), 40),
    lay = () => {
      if (!due) return;
      due = false;
      done = true;
      if (mode === 'hill') hill(c, ...from, wide());
      else slope(c, steady([...line, to]), tool.size);
      change();
    };
  return {
    move(p) {
      to = [p.x, p.z];
      // the ground comes up under the pointer, so look for where it would have met it before
      if (p.sight) {
        const { o, d } = p.sight,
          at = (t: number): Pt => [o.x + d.x * t, o.z + d.z * t];
        for (let t = 1; t < 700; t += 0.35)
          if (o.y + d.y * t < Math.max(0, c.was(...at(t)))) {
            const [x, z] = at(t);
            if (Math.abs(x) < EDGE && Math.abs(z) < EDGE) to = [x, z];
            break;
          }
      }
      if (mode === 'slope') {
        // whoever goes back the way they came takes away what they drew
        const back = line.findIndex((p) => Math.hypot(p[0] - to[0], p[1] - to[1]) < gap);
        if (back >= 0) line.length = back + 1;
        else line.push(to);
      }
      due = mode === 'hill' || done || Math.hypot(to[0] - from[0], to[1] - from[1]) > 1.5;
    },
    tick(dt) {
      if (due) dig(dt);
      lay();
    },
    ring: () => (mode === 'hill' ? { x: from[0], z: from[1], r: wide() } : { x: to[0], z: to[1], r: tool.size }),
    end() {
      lay();
      return done;
    },
  };
}
function land(q: Hit): Action {
  const { mode } = tool;
  if (mode === 'hill' || mode === 'slope') return pullLand(q, mode);
  const level = samp(B, q.x, q.z);
  let held = 0,
    wide = tool.size;
  return {
    move: (p) => void (q = p),
    tick(dt) {
      // gentle at first, so that a tap is a small change, and at full strength within a second
      held += dt;
      const strong = dt * Math.min(1.25, 0.5 + held);
      if (mode === 'up') wide = heap(q.x, q.z, tool.size, wide, strong);
      sculpt(q.x, q.z, wide, mode, level, strong);
      // a finger that only came to move the view is gone again by now
      if (held > 0.15) dig(dt);
      change();
    },
    ring: () => ({ x: q.x, z: q.z, r: wide }),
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

/** What goes with the use of a house. Homes come in all colours. */
export const roofFor = (h: House) => fittingRoof(h.u ?? h.t ?? 0, STYLES.indexOf(styleOf(h)));

/** As seen from the camera, in steps */
const looking = () => Math.round(ct.yaw / (Math.PI / 12)) * (Math.PI / 12);
/** A new house beside a path keeps clear of it. Only one that is put right on it has it go through. */
function setBack(h: House) {
  const way = wayBy(h.x, h.z, h.d / 2 + 0.9);
  if (!way || way.d < 0.7 || askew(h.a, way.a) > 0.2) return;
  const by = h.d / 2 + 0.9 - way.d,
    to = { ...h, x: h.x - Math.sin(way.a) * by, z: h.z - Math.cos(way.a) * by };
  if (!fitHouse(to)) Object.assign(h, { x: to.x, z: to.z });
}

function drawHouse(q0: Hit, ui: Feedback, great?: PieceKind): Action {
  const use = great ? KEEP : trade.use,
    barn = use === BARN;
  // in line with the house next to it, so the two can grow together, or with the path it stands at
  // and a part of a castle is put right on a wall that is close
  const wall = great ? wallBy(st.walls, q0.x, q0.z, 2) : null,
    a0 = wall?.a ?? lineUp(q0.x, q0.z) ?? looking(),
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
    k: great ? (castle.wood ? LOGS : 1) : styleAt(q0.x, q0.z),
    ...(use === undefined ? {} : { u: use }),
    // just a house until it is let go of
    t: 0,
    y: 0,
  };
  // a barn is bigger than a cottage
  if (barn) [h.w, h.d] = [6.4, 4];
  if (great) {
    const { w, d, n, top, form } = great;
    Object.assign(h, { w, d, n, top }, form && { w: 0, d: 0, r: w / 2 }, form === EIGHT && { e: 1 });
  }
  if (wall) Object.assign(h, { x: wall.x, z: wall.z });
  if (use === INN) Object.assign(h, { w: 6, d: 4.8, n: 2 });
  h.c = roofFor(h) ?? h.c;
  const it = newcomer('houses', h, ui);
  let placed = false;
  return {
    move(q) {
      const dx = q.x - q0.x,
        dz = q.z - q0.z,
        u = c * dx - s * dz,
        v = s * dx + c * dz;
      if (!placed && Math.hypot(u, v) < 0.8) return;
      placed = true;
      // what is round grows around where it was put
      if (great?.form) {
        h.r = clamp(Math.hypot(u, v), great.least / 2, 4.5);
        return it.put(tryHouse(h));
      }
      const least = great?.least ?? 2.2,
        most = great ? 13 : 9,
        w = clamp(Math.abs(u), least, most),
        d = clamp(Math.abs(v), least, most);
      const mu = (Math.sign(u || 1) * w) / 2,
        mv = (Math.sign(v || 1) * d) / 2;
      h.x = q0.x + c * mu + s * mv;
      h.z = q0.z - s * mu + c * mv;
      h.w = w;
      h.d = d;
      it.put(tryHouse(h));
    },
    end() {
      if (!placed) {
        if (!wall) setBack(h);
        it.put(tryHouse(h));
      }
      if (!it.settle()) return false;
      h.t = suit(h);
      h.c = roofFor(h) ?? h.c;
      // it goes up when its size is settled
      h.born = now();
      if (great?.whole) {
        h.n = Math.max(2, h.n);
        const all = turrets(h, seed);
        for (const o of all) st.aloft.push({ ...o, born: now() });
        settle();
      }
      return true;
    },
    cancel: it.cancel,
  };
}

/** The style of log houses, which wooden castles are built in too */
const LOGS = 2;
/** Something that grows out of the face of a castle that was pressed. Pulled, it reaches further out. */
export function buildOn(host: House, spot: Hang, great: PieceKind, ui: Feedback): Action & { part: House } {
  const h = sprout(spot, host, great.form, seed(), { top: great.top, n: great.hung, born: now() }),
    it = newcomer(isAloft(h) ? 'aloft' : 'houses', h, ui),
    patch = patchOf(spot, host),
    put = () => {
      Object.assign(h, stand(h.on!, h, host));
      // one that reaches another tower becomes a bridge to walk on
      if (!h.r && great.top === SPIRE) h.top = carryOf(h)?.how === 'span' ? TEETH : SPIRE;
      it.put(tryHouse(h));
    };
  put();
  let pulled = false;
  return {
    part: h,
    move(q, moved) {
      if (!q.sight || !(pulled ||= moved > 10)) return;
      // where the finger is, as high up as the face that was pressed
      const { o, d } = q.sight,
        t = (patch.y - o.y) / d.y,
        x = o.x + d.x * t - patch.x,
        z = o.z + d.z * t - patch.z;
      if (t > 0 && Number.isFinite(t)) {
        const far = spot.at === ROOF ? Math.hypot(x, z) * 2 : x * patch.out[0] + z * patch.out[2],
          to = Math.round(far * 5) / 5,
          [w, l] = spanOfPart(host);
        if (h.r) h.r = clamp(to, 1.6, spot.at === ROOF ? Math.min(w, l) : 6) / 2;
        else if (spot.at === ROOF) [h.w, h.d] = [clamp(to, 1.4, w), clamp(to, 1.4, l)];
        else h.d = clamp(to, 1, 13);
      }
      // whole while it is pulled at, and goes up once let go of
      h.born = undefined;
      put();
    },
    end() {
      if (pulled) h.born = now();
      return it.settle();
    },
    cancel: it.cancel,
  };
}
/** The plainest of parts, for the arrow on a face */
export const PLAIN: PieceKind[] = [BOX, EIGHT, ROUND].map((form) => ({
  ...{ form, top: SPIRE, w: 3, d: 3, n: 2, least: 1.6 },
  hung: form ? 2 : 1,
}));
/** Takes a part to another face of the castle, or down on the ground, with all that hangs on it */
export function carryPart(h: House, q0: Hit, tap: () => void): Action {
  const was = { ...h, on: h.on && { ...h.on } },
    back = (o: House) => {
      delete h.on;
      Object.assign(h, o);
      if (!h.on) delete h.on;
      settle();
    },
    // as high up as it was taken hold of, so that it stays under the finger
    high = q0.sight ? q0.sight.o.y + q0.sight.d.y * q0.far : 0,
    under = ({ sight: s }: Hit): Pt | null => {
      const t = s ? (high - s.o.y) / s.d.y : -1;
      return s && t > 0 && t < 400 ? [s.o.x + s.d.x * t, s.o.z + s.d.z * t] : null;
    },
    from = under(q0) ?? [q0.x, q0.z];
  let moving = false,
    went = false,
    last = { ...was };
  return {
    move(q, moved) {
      if (!moving && moved <= 10) return;
      if (!moving) for (const o of family(h)) unseen.add(o);
      // the first look was at the part itself
      if (!moving) return void (moving = true);
      const now = { ...h, on: h.on && { ...h.on } };
      if (q.h && q.spot) h.on = { ...q.spot };
      else {
        const to = was.on ? null : under(q);
        delete h.on;
        h.x = clamp(to ? was.x + to[0] - from[0] : q.x, -EDGE, EDGE);
        h.z = clamp(to ? was.z + to[1] - from[1] : q.z, -EDGE, EDGE);
        h.a = lineUp(h.x, h.z, h.s) ?? h.a;
        h.y = levelOf(h);
      }
      settle();
      if (!tryHouse(h)) back(now);
      else {
        lay();
        last = { ...h, on: h.on && { ...h.on } };
        went = true;
      }
      change();
    },
    end() {
      unseen.clear();
      if (!moving) tap();
      if (wraith) sorry(wraith.need);
      release();
      if (went) back(last);
      return went;
    },
    cancel() {
      unseen.clear();
      lay();
      back(was);
      change();
    },
  };
}
let sorry = (_: Need) => {};

function grab(h: House, q0: Hit, ui: Feedback): Action {
  if (isPart(h)) return carryPart(h, q0, () => ui.select(h));
  const ox = h.x - q0.x,
    oz = h.z - q0.z;
  // one that stands where none should is left to be moved any way at all
  const free = !!fitHouse(h),
    // turned by hand it stays as it is, and else it lines up with what it comes to
    a0 = h.a,
    own = lineUp(h.x, h.z, h.s),
    turns = own === null || askew(own, a0) < 0.02;
  let moving = false,
    went = false;
  return {
    move(q, moved) {
      moving ||= moved > 10;
      if (!moving) return;
      const x = clamp(q.x + ox, -EDGE, EDGE),
        z = clamp(q.z + oz, -EDGE, EDGE);
      const to = turns ? lineUp(x, z, h.s) : null,
        a = to === null ? h.a : squared(to, h.a);
      // it stays where it last could be, and only its ghost goes on
      if (!free && !tryHouse({ ...h, x, z, a })) return;
      lay();
      h.a = a;
      h.x = x;
      h.z = z;
      went = true;
      change();
    },
    end() {
      if (!moving) ui.select(h);
      if (wraith) ui.no(LACKS[wraith.need]);
      release();
      return went;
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
  const before = st.trees.length,
    forest = kind() === FOREST,
    reach = forest ? 4 : 1.2;
  const add = () => {
    // nothing would be seen of trees under water
    if (samp(H, last.x, last.z) < Math.max(0.35, samp(W, last.x, last.z) + 0.05)) return sigh(last.x, last.z, 'land');
    lay();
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
    end() {
      release();
      return st.trees.length > before;
    },
  };
}

function hang(q0: Hit, ui: Feedback): Action | null {
  const old = thingAt(q0);
  if (old?.tool === 'lamp') return { end: () => (ui.choose(old), false) };
  const dry = (q: Hit) => samp(H, q.x, q.z) > Math.max(0, samp(W, q.x, q.z)) && !q.h;
  if (st.lamps.length >= MAX) {
    ui.no('There is no room for more lanterns.');
    return { end: () => false };
  }
  const l: Lamp = { x: q0.x, z: q0.z, s: seed(), ...chosen(), born: now() };
  const it = newcomer('lamps', l, ui);
  const put = (q: Hit) => {
    l.x = q.x;
    l.z = q.z;
    if (!dry(q)) hauntLamp(l, q.h ? 'room' : 'land');
    it.put(dry(q));
  };
  put(q0);
  return { move: put, end: it.settle, cancel: it.cancel };
}

function pitch(q0: Hit, ui: Feedback): Action {
  const old = thingAt(q0);
  if (old && old.tool in MENU) return { end: () => (ui.choose(old), false) };
  const what = chosen(),
    // of the same as houses are, when something was chosen for those
    m = kinds.house && WALLED.has(what.k ?? 0) ? { m: kinds.house } : {},
    f: Fun = { x: 0, z: 0, a: 0, s: seed(), ...what, ...begun(spanOf(what)), ...m, born: now() },
    turn = looking();
  const it = newcomer('fun', f, ui),
    put = (q: Hit) => it.put(tryAt(f, q.x, q.z, facing(f, q.x, q.z, turn) ?? turn));
  put(q0);
  return { move: put, end: it.settle, cancel: it.cancel };
}
/** Only spoken, for the sign shows it */
const LACKS: Record<Need, string> = {
  water: 'That needs deep water close by.',
  lake: 'That needs the shore of a large water.',
  cliff: 'That needs a steep hillside.',
  trees: 'That needs a wood close by.',
  brook: 'A mill like that needs a brook.',
  land: 'That needs dry land.',
  room: 'There is no room for that here.',
  shore: 'A house over water has to be near the shore.',
  level: 'That is too steep to build on.',
  banks: 'A bridge goes from one bank to the other.',
};

/** Lines that can be rubbed out bit by bit, topmost first, and how wide they are to the finger */
const LINES = [
  ['walls', () => 1.3],
  ['yards', () => 0.7],
  ['paths', () => 0.7],
  ['streams', (f: Stroke) => [0.9, 0.7, 1.7][f.k ?? 0]! * (f.w ?? 1)],
] as const;
/** How much of a line one touch takes. Water needs more, for its ends are round and reach into the hole. */
const RUB = 1.2;
function erase(q0: Hit): Action {
  let removed = 0,
    /** when it began on a line, only such lines are rubbed out */
    only: (typeof LINES)[number][0] | null = null;
  const total = () =>
    st.lamps.length +
    st.fun.length +
    st.trees.length +
    st.houses.length +
    st.aloft.length +
    st.bridges.length -
    st.cut.length;
  const things = (q: Hit) => {
    const before = total();
    if (q.h) {
      if (removed === 0) raze(q.h);
      return total() !== before;
    }
    st.trees = st.trees.filter((t) => Math.hypot(t[0] - q.x, t[1] - q.z) > 1.2);
    tilesNear(q.x, q.z, 1.2, (t) =>
      woodsOf(t).forEach((w, k) => {
        const id = treeId(t, k);
        if (Math.hypot(w.x - q.x, w.z - q.z) < 1.2 && !st.cut.includes(id)) st.cut.push(id);
      }),
    );
    st.lamps = st.lamps.filter((l) => Math.hypot(l.x - q.x, l.z - q.z) > 0.9);
    st.fun = st.fun.filter((f) => !covers(f, q.x, q.z));
    // a bridge goes before the path or stream under it
    if (total() === before)
      st.bridges = st.bridges.filter(
        (f) => !curve(wayOf(f.p, f.k), 0.3).some((p) => Math.hypot(p[0] - q.x, p[1] - q.z) < 0.8),
      );
    return total() !== before;
  };
  const lines = (q: Hit) => {
    for (const [key, wide] of LINES) {
      if (only && only !== key) continue;
      let hit = false;
      st[key] = st[key].flatMap((f): Stroke[] => {
        const field = key === 'yards' && grown(f);
        // a field is one thing, and goes whole
        if (field && within(outline(f) ?? [], q.x, q.z)) return ((hit = true), []);
        const near = curve(f.p, 0.3).some((p) => Math.hypot(p[0] - q.x, p[1] - q.z) < wide(f));
        const left =
          near && !field
            ? rub(
                f.p,
                q.x,
                q.z,
                RUB + (key === 'streams' ? wide(f) * 1.15 : 0),
                key === 'walls' ? 3 : 1.5,
                key !== 'streams' && round(f.p),
              )
            : null;
        if (!left && !(near && field)) return [f];
        hit = true;
        return (left ?? []).map((p, i) => ({ ...f, p, s: i ? seed() : f.s, born: undefined }));
      });
      if (!hit) continue;
      only = key;
      return true;
    }
    return false;
  };
  const wipe = (q: Hit) => {
    if (!(only ? lines(q) : things(q) || (!removed && !q.h && lines(q)))) return;
    removed++;
    run.shadow = 1;
    change();
  };
  wipe(q0);
  return { move: wipe, end: () => removed > 0 };
}

/** A path that begins or ends close to another one is drawn all the way to it: to its end if that is near */
function meet(f: Stroke) {
  const others = st.paths.filter((o) => o !== f && o.p.length > 1);
  for (const last of [false, true]) {
    const [x, z] = f.p[last ? f.p.length - 1 : 0]!,
      far = (q: Pt) => Math.hypot(q[0] - x, q[1] - z),
      nearest = (l: Pt[]) => l.reduce<Pt | null>((a, b) => (far(b) < (a ? far(a) : 2.2) ? b : a), null),
      to =
        nearest(others.flatMap((o) => [o.p[0]!, o.p[o.p.length - 1]!])) ??
        nearest(others.flatMap((o) => curve(o.p, 0.3)));
    // it is there already, or it leads to a door
    if (!to || far(to) < 0.3 || st.houses.some((h) => outside(h, x, z) < 0.5)) continue;
    if (last) f.p.push([...to]);
    else f.p.unshift([...to]);
  }
}
function draw(q0: Hit, key: 'streams' | 'paths' | 'yards' | 'walls' | 'bridges', ui: Feedback): Action {
  const stops = key === 'paths' || key === 'yards';
  const f: Stroke = { p: [(stops && q0.wall) || [q0.x, q0.z]], s: seed(), ...chosen(), born: -99 };
  const it = newcomer(key, f, ui);
  let drawn = false;
  return {
    move(q) {
      const l = f.p[f.p.length - 1]!,
        // a path or fence drawn onto a house ends at its wall. Past the house it comes out on the other side.
        [x, z] = (stops && q.wall) || [q.x, q.z];
      if (Math.hypot(x - l[0], z - l[1]) < 0.7) return;
      // ropes are straight, whatever the finger went over down in a gorge
      if (key === 'bridges' && f.k === OF_ROPE) {
        const [a, b] = f.p[0]!;
        f.p = [
          [a, b],
          [(a + x) / 2, (b + z) / 2],
          [x, z],
        ];
      } else f.p.push([x, z]);
      drawn = true;
      // a bridge is red until it has reached the other side
      const need = fitLine(key, f);
      if (need) hauntLine(key, f, need);
      it.put(!need);
    },
    end() {
      f.born = now();
      if (drawn && key === 'paths') {
        meet(f);
        const soft = flowing(untangled(f.p, 0.85 * (f.wide ?? 1)), 2),
          hits = (p: Pt[]) => st.houses.filter((h) => p.some((q) => outside(h, ...q) < -0.1)).length;
        // but not through a house that it went around
        if (hits(soft) <= hits(f.p)) f.p = soft;
        change();
      }
      if (drawn && key === 'streams') {
        f.p = flowing(untangled(f.p, 1));
        change();
      }
      if (drawn && key === 'bridges' && f.k !== OF_ROPE) {
        // the shaking of the hand is no part of it, as long as it still reaches both banks
        const soft = flowing(f.p, 2);
        if (!fitLine(key, { ...f, p: soft })) f.p = soft;
        change();
      }
      if (drawn && key === 'walls') guardThe(f, st.houses);
      if (drawn) return it.settle();
      // a tap draws nothing, but may be meant for one that is there
      const old = thingAt(q0);
      if (old && [groupOf(tool.name), groupNow()].includes(groupOf(old.tool))) ui.choose(old);
      return false;
    },
    cancel: it.cancel,
  };
}

/** Does this tool take hold of a house that is there already? A wall may well start at one. */
export const grabs = () => tool.name === 'house' || (tool.name === 'tower' && kind() >= FIRST);

/** Start the current tool at a point. Null means the press should turn the camera instead. */
export function begin(q: Hit, ui: Feedback): Action | null {
  const t = tool.name,
    pulled = q.ok ? ui.pull(q.x, q.z, q) : null;
  if (pulled) {
    mark();
    return pulled;
  }
  if (t === 'look') {
    // a tap opens the house, a drag turns the camera
    return null;
  }
  // the parts of a castle are built onto each other
  const piece = t === 'tower' ? PIECES[kind() - FIRST] : undefined,
    onto = piece && q.h && q.spot ? { host: q.h, spot: q.spot } : null,
    onHouse = !onto && grabs() && q.h;
  sorry = (need) => ui.no(LACKS[need]);
  if (!onHouse) ui.select(null);
  if (!onHouse && !q.ok) return null;
  mark();
  if (onHouse) return grab(onHouse, q, ui);
  if (onto) return buildOn(onto.host, onto.spot, piece!, ui);
  switch (t) {
    case 'land':
      return land(q);
    case 'house':
      return drawHouse(q, ui);
    case 'tower':
      return piece ? drawHouse(q, ui, piece) : draw(q, 'walls', ui);
    case 'tree':
      return plant(q);
    case 'lamp':
      return hang(q, ui);
    case 'fun':
    case 'raw':
    case 'craft':
    case 'serve':
    case 'watch':
      return pitch(q, ui);
    case 'erase':
      return erase(q);
    case 'stream':
      return draw(q, 'streams', ui);
    case 'path':
      return draw(q, 'paths', ui);
    case 'farm':
      return draw(q, 'yards', ui);
    case 'bridge':
      return draw(q, 'bridges', ui);
  }
}

export function finish(a: Action, cancelled: boolean) {
  if (cancelled) lay();
  if (cancelled && a.cancel) {
    a.cancel();
    unmark();
  } else if (cancelled) {
    if (undo()) run.dirty = true;
  } else if (a.end()) {
    run.dirty = true;
    run.shadow = 3;
  } else unmark();
}
