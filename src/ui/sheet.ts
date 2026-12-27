import { view } from '../view';
import { H, samp } from '../core/grid';
import {
  BOX,
  EIGHT,
  GABLE,
  SPIRE,
  addPart,
  built,
  crownOf,
  growOn,
  highOf,
  isPart,
  onTop,
  outlineOf,
  roofAt,
  spanOfPart,
  raze,
  settle,
  whole,
  type Spot,
} from '../core/castle';
import type { House, Stroke } from '../core/types';
import { HOME } from '../core/uses';
import { mark, st } from '../core/village';
import { plot } from '../core/fun';
import { plans, styleBy } from '../generators/build';
import { styleOf } from '../generators/plan';
import { SHAPES, shapeOf } from '../generators/shape';
import { STYLES } from '../generators/style';
import { ct, lim, pan } from '../input/camera';
import type { Thing } from '../input/things';
import { PLAIN, buildOn, carryPart, roofFor, type Action, type Feedback } from '../input/tools';
import type { Hit } from '../input/pick';
import { realm } from '../life/goods';
import { openHouse } from '../render/section';
import { U, cam } from '../render/stage';
import { run } from '../state';
import { suit } from '../world/suit';
import { about, inCastle, named, useOf } from './about';
import { HERDS, MADE, OUTLINES, WALLS, uses } from './builders';
import { holdThing } from './grips';
import {
  ALONE,
  CLOSE,
  CROWNS,
  DOWN,
  EDIT,
  FORMS,
  GROW,
  HOUSE,
  KINDS,
  OPENINGS,
  SIGNS,
  UP,
  WALKS,
  svg,
  type Item,
} from './icons';
import { holdHouse, project, setSpot, spotNow } from './knobs';
import { closed, opened } from './panels';
import { PASTURES, short } from './words';

/**
 * The sheet about whatever was tapped. It tells what it is and how it goes, and nothing can be changed by mistake: the
 * pencil turns it over to where things are changed, and only then are there handles. What has nothing to tell, like a
 * path or a tree, is there to be changed right away.
 */
type Page = 'read' | 'edit' | 'use' | 'shape' | 'kind' | 'herd';
let house: House | null = null,
  thing: Thing | null = null,
  page: Page = 'read',
  /** all of it is shown */
  more = false,
  /** what is chosen is for this part of the castle alone, and not for all that is like it */
  alone = false,
  due = 0,
  tall = 0,
  after = () => {};
const box = () => document.getElementById('sheet')!,
  part = (name: string) => box().querySelector<HTMLElement>('.' + name);

export const reading = () => !!house || !!thing;
const tells = () => !!house || thing?.seed !== undefined;

/** A part of a castle is being changed, so tapping another one goes on with that */
export const shaping = () => page === 'edit' && !!house && isPart(house);
/** Go on to another part of it, or mark a face to build out from */
export function shape(h: House, spot?: Spot | null) {
  if (h !== house) {
    house = h;
    // moved into sight if it is not, and no further
    aimed = null;
  }
  setSpot(spot ?? null);
  turn('edit');
}
/** The part that is being changed can be taken hold of, and moved to any other face */
export function pullPart(q: Hit): Action | null {
  const h = house;
  if (!shaping() || !h || q.h !== h) return null;
  return carryPart(h, q, () => shape(h, q.spot));
}

/** What it is about now. Nothing: it goes away. */
export function hold(o: { house?: House | null; thing?: Thing | null } | null) {
  house = o?.house ?? null;
  thing = o?.thing ?? null;
  more = false;
  aimed = null;
  if (!reading()) {
    openHouse(null);
    handles(false);
    box().hidden = true;
    return closed('sheet');
  }
  opened('sheet');
  turn(tells() ? 'read' : 'edit');
}
/** The outline is always there, and the handles only while it is changed */
function handles(on: boolean) {
  // they share one outline, so the one that is held comes last
  if (house) {
    holdThing(null);
    holdHouse(house, on);
  } else {
    holdHouse(null);
    holdThing(thing, on);
  }
}
function turn(to: Page) {
  const was = page;
  page = to;
  // a castle is built onto from outside, with all its walls
  openHouse(house && !(isPart(house) && to !== 'read') ? house : null, ct.yaw);
  handles(to === 'edit');
  draw();
  if (to === 'edit' && was === 'read' && shaping()) stepBack(house!);
}

/* ---- drawing it ---- */
const icon = (item: Item, data: string, on = false, size = 30) =>
    `<button class="key" ${data} aria-pressed="${on}" ${named(item[0])}>${svg(item[1], size)}</button>`,
  /** a button with a word on it */
  word = (name: string, picture: string, data: string, kind = '', then = '') =>
    `<button class="key say${kind}" ${data}>${picture && svg(picture, 26)}<span>${name}</span>${then && svg(then, 18)}</button>`,
  row = (label: string, html: string) => (html ? `<h3>${label}</h3><div class="keys-of">${html}</div>` : '');
function head(name: string, picture: string, text: string, pencil: boolean) {
  return (
    `${picture ? svg(picture, 46) : ''}<div><h2>${name}</h2>${text ? `<p>${text}</p>` : ''}</div><div class="keys-of">` +
    (pencil ? icon(['Change it', EDIT], 'data-to="edit"', false, 26) : '') +
    icon([page === 'read' || page === 'edit' ? 'Close' : 'Back', CLOSE], 'data-do="close"', false, 24) +
    '</div>'
  );
}
/** One to choose out of many, with their names */
const grid = (list: { item: Item; on: boolean; data: string }[]) =>
  `<div class="grid">${list
    .map(
      ({ item: [name, art], on, data }) =>
        `<button ${data} aria-pressed="${on}" title="${name}">${svg(art, 40)}<span>${short(name)}</span></button>`,
    )
    .join('')}</div>`;

const styleNow = (h: House) => STYLES.indexOf(styleOf(h));
/** How a home can be put together, or what a part of a castle is. Everything else has a shape that goes with its use. */
function shapes(h: House): { item: Item; on: boolean }[] {
  const p = plans.get(h.s),
    now = p ? shapeOf(h, p.use, styleNow(h), p.kind) : 'plain';
  return !p || h.r || ![0, HOME].includes(h.u ?? p.use) || p.kind === 'shed' || p.kind === 'barn'
    ? []
    : OUTLINES.map((item, k) => ({ item, on: SHAPES[k] === now }));
}
/** The colours a roof can have */
const dabs = (style: number, now: number) =>
  STYLES[style]!.roofs.map(
    (c, k) =>
      `<button class="dab" data-roof="${k}" aria-pressed="${k === now % 4}" ${named(`Roof ${k + 1}`)}><i style="background:${c[0]}"></i></button>`,
  )
    .slice(0, 4)
    .join('');
const kindNow = (t: Thing): Item => KINDS[t.tool]![t.now()] ?? KINDS[t.tool]![0]!;
/** What it is called, and what is said under that */
function told() {
  if (thing && !tells()) {
    const [name, art] = kindNow(thing);
    return { name: name.replace(/ that suits.*/, ''), icon: art, does: '', now: '', wrong: false, more: '' };
  }
  const o = about(house ? house.s : thing!.seed!);
  if (o && thing?.herd) {
    const k = thing.herd.now();
    [o.name, o.icon] = HERDS[k]!;
    o.does = PASTURES[k]!;
  }
  return o;
}
/** How it is changed by hand */
function howTo() {
  const kinds = new Set(house ? ['side'] : thing!.grips().map((g) => g.kind));
  if (house && isPart(house)) return spotNow() ? 'Drag the gold arrow out' : 'Tap a wall or a roof to build on it';
  return kinds.has('bend')
    ? 'Drag the beads to bend it'
    : kinds.has('side')
      ? 'Drag the arrows to resize it'
      : kinds.has('top')
        ? 'Drag it, or pull at its top'
        : kinds.has('move')
          ? 'Drag it to where it should be'
          : '';
}
/** All there is to choose for a part of a castle */
function castleRows(h: House) {
  const form = outlineOf(h),
    top = crownOf(h),
    wood = styleNow(h) === 2,
    list = (items: Item[], name: string, now: number, but?: number) =>
      items.map((item, k) => (k === but ? '' : icon(item, `data-${name}="${k}"`, k === now))).join('');
  return (
    (spotNow() ? row('Add here', list(FORMS, 'out', -1)) : '') +
    row('Shape', list(FORMS, 'form', form)) +
    // what carries another part is flat
    (onTop(h).length ? '' : row('On top', list(CROWNS, 'top', top, form === BOX ? undefined : GABLE))) +
    row('Walls', list(OPENINGS, 'open', h.open ?? 0)) +
    row(
      'Built of',
      [1, 2].map((k) => icon(MADE[k]!, `data-made="${k}"`, wood === (k === 2))).join('') +
        icon(ALONE, 'data-do="alone"', alone),
    )
  );
}
/** What the towers of a wall are like, and its walk */
function fortRows(f: Stroke) {
  const list = (items: Item[], name: string, now: number) =>
    items.map((item, k) => icon(item, `data-${name}="${k}"`, k === now)).join('');
  return (
    row('Towers', list(FORMS, 'towers', f.form ?? 0)) +
    row('On top', list(CROWNS.slice(0, GABLE), 'crown', f.top ?? 0)) +
    row('Walk', list(WALKS, 'walk', f.roof ?? 0)) +
    (f.top || f.roof ? row('Roof', dabs(styleBy(f, 10) === 0 ? 0 : 1, f.c ?? 0)) : '')
  );
}
/** Changes the wall. False when it was something else that was pressed. */
function fortify(f: Stroke, d: DOMStringMap): boolean {
  const put = (key: 'form' | 'top' | 'roof' | 'c', to: string) => {
    if ((f[key] ?? 0) === +to) return turn('edit');
    mark();
    if (+to) f[key] = +to as 1;
    else delete f[key];
    did('edit');
  };
  if (d.towers) put('form', d.towers);
  else if (d.crown) put('top', d.crown);
  else if (d.walk) put('roof', d.walk);
  else if (d.roof) put('c', d.roof);
  else return false;
  return true;
}
function changes() {
  const done = word('Done', '', 'data-do="done"', ' gold');
  if (house) {
    const h = house,
      style = styleNow(h),
      castle = inCastle(h),
      form = shapes(h),
      shape = form.find((o) => o.on)?.item ?? form[0]?.item,
      use = useOf(h),
      now = uses(style, use).find(([u]) => u === use)?.[1] ?? SIGNS[use]!;
    return (
      `<div class="set${castle ? ' many' : ''}">` +
      (castle
        ? castleRows(h)
        : row(
            'Is a',
            // what it is, and for a home its shape beside that
            word(now[0], now[1], 'data-to="use"', ' wide', DOWN) +
              (shape ? word(short(shape[0]), '', 'data-to="shape" title="Shape"', ' wide', DOWN) : ''),
          ) + row('Built of', MADE.map((item, k) => icon(item, `data-made="${k}"`, style === k)).join(''))) +
      row('Roof', dabs(style, h.c)) +
      `</div><div class="foot">${word('Tear down', HOUSE.del[1], 'data-do="del"')}${icon(castle ? GROW : HOUSE.luck, castle ? 'data-do="grow"' : 'data-do="luck"')}${done}</div>`
    );
  }
  const t = thing!,
    list = t.kinds.map((k) => ({ item: KINDS[t.tool]![k]!, k })),
    now = kindNow(t),
    herd = t.herd && HERDS[t.herd.now()]!,
    many = list.length > 4 || !!t.place;
  return (
    `<div class="set${t.fort ? ' many' : ''}">` +
    (herd ? row('Is a', word(short(herd[0]), herd[1], 'data-to="herd"', ' wide', DOWN)) : '') +
    (list.length < 2
      ? ''
      : many
        ? row('Is a', word(short(now[0]), now[1], 'data-to="kind"', ' wide', DOWN))
        : row(
            herd ? 'Fence' : 'Is a',
            list.map(({ item, k }) => icon(item, `data-kind="${k}"`, k === t.now(), 34)).join(''),
          )) +
    (t.fort ? fortRows(t.fort) : '') +
    (t.made
      ? row('Built of', WALLS.map((item, k) => icon(item, `data-walls="${k}"`, k === t.made!.now())).join(''))
      : '') +
    `</div><div class="foot">${t.remove ? word(t.place ? 'Tear down' : 'Remove', HOUSE.del[1], 'data-do="del"') : '<span></span>'}${done}</div>`
  );
}
function choices() {
  if (page === 'use') {
    const h = house!,
      now = useOf(h);
    return grid(uses(styleNow(h), now).map(([u, item]) => ({ item, on: u === now, data: `data-use="${u}"` })));
  }
  if (page === 'shape') return grid(shapes(house!).map((o, k) => ({ ...o, data: `data-shape="${k}"` })));
  const t = thing!;
  return page === 'herd'
    ? grid(HERDS.map((item, k) => ({ item, on: k === t.herd!.now(), data: `data-herd="${k}"` })))
    : grid(t.kinds.map((k) => ({ item: KINDS[t.tool]![k]!, on: k === t.now(), data: `data-kind="${k}"` })));
}
let shown = new WeakMap<Element, string>();
const bare = (html: string) => html.replace(/--n:\d+%|aria-label="\d+ %"/g, '');
/** Most of the time only the bars have moved, and then the drawings are left alone */
export function write(e: HTMLElement, html: string) {
  const was = shown.get(e);
  if (was === html) return;
  shown.set(e, html);
  if (was === undefined || bare(was) !== bare(html)) return void (e.innerHTML = html);
  const t = document.createElement('template');
  t.innerHTML = html;
  const all = t.content.querySelectorAll('i[style]');
  e.querySelectorAll('i[style]').forEach((o, i) => {
    for (const k of ['style', 'aria-label']) if (all[i]?.hasAttribute(k)) o.setAttribute(k, all[i]!.getAttribute(k)!);
  });
}
function draw() {
  const read = page === 'read';
  shown = new WeakMap();
  box().dataset.page = page;
  box().innerHTML =
    '<div class="head"></div>' +
    (read
      ? '<div class="now" role="status"></div><div class="all"></div><button class="more" data-do="more"></button>'
      : `<div class="turned">${page === 'edit' ? changes() : choices()}</div>`);
  // three rows or more go two and two
  box().toggleAttribute('data-wide', page === 'edit' && box().querySelectorAll('.set > h3').length > 2);
  if (!tell()) return hold(null);
  box().scrollTop = 0;
  box().hidden = false;
  frame();
}
/** Whatever changes by itself. False when there is nothing left to tell about. */
function tell() {
  due = 0.5;
  const o = told();
  if (!o) return false;
  const choosing = page !== 'read' && page !== 'edit';
  write(
    part('head')!,
    choosing
      ? head(page === 'shape' ? 'Choose a shape' : 'Change to', '', '', false)
      : head(o.name, o.icon, page === 'edit' ? howTo() : o.does, page === 'read'),
  );
  if (page !== 'read') return true;
  const now = part('now')!,
    all = part('all')!,
    button = part('more')!;
  now.hidden = !o.now;
  // where nothing can go wrong it is only told, and does not warn
  now.classList.toggle('bad', o.wrong && realm.mode === 'life');
  write(now, o.now);
  all.hidden = !more || !o.more;
  button.hidden = !o.more;
  if (!all.hidden) write(all, o.more);
  write(button, more ? `Less${svg(UP, 18)}` : `More${svg(DOWN, 18)}`);
  button.setAttribute('aria-expanded', String(more));
  return true;
}
/** Told again now and then, while it lies there */
export function stepSheet(dt: number) {
  if (!reading() || box().hidden) return;
  if ((due -= dt) <= 0 && !tell()) return hold(null);
  if (box().offsetHeight !== tall) frame();
}

/* ---- keeping what it is about in sight ---- */
/** where the camera was sent, until the player takes it somewhere else */
let aimed: { x: number; z: number } | null = null;
/** What is left of the screen over the sheet, and under the buttons */
function free() {
  const top = realm.mode === 'life' ? 122 : 70,
    b = box(),
    low = view.h - 84;
  return { x0: 0, x1: view.w, y0: top, y1: Math.min(low, b.offsetTop) };
}
function frame() {
  tall = box().offsetHeight;
  const o = house ?? thing?.place;
  if (!aimed) return clear();
  if (!o || Math.hypot(ct.x - aimed.x, ct.z - aimed.z) > 0.01) return;
  center(o);
}
function center(o: { x: number; z: number }) {
  const { x0, x1, y0, y1 } = free();
  ct.x = o.x;
  ct.z = o.z;
  // a little below the middle: it stands up from there. A castle is seen whole.
  const part = page === 'edit' && house && isPart(house) ? house : null,
    up = part
      ? ((midOf(part) * view.h) / (2 * ct.d * Math.tan((cam.fov * Math.PI) / 360))) * Math.cos(ct.pit)
      : (y1 - y0) * 0.1;
  pan((x0 + x1 - view.w) / 2, (y0 + y1 - view.h) / 2 + up);
  aimed = { x: ct.x, z: ct.z };
}
/** How far over the ground the middle of a part of a castle is */
const midOf = (h: House) => h.y + highOf(h) / 2 - Math.max(0, samp(H, h.x, h.z));
/** Step back from a castle, to have room to build on it */
function stepBack(h: House, all: House[] = [h]) {
  const { x0, x1, y0, y1 } = free(),
    wide = Math.max(...all.map((o) => Math.max(...spanOfPart(o)) + 2 * Math.hypot(o.x - h.x, o.z - h.z))) + 4,
    high = Math.max(...all.map(roofAt)) - Math.min(...all.map((o) => o.y)),
    /** how large a metre may be on the screen for it to be seen whole */
    metre = Math.min((y1 - y0) / (high * Math.cos(ct.pit) + 3 + wide * Math.sin(ct.pit) * 0.6), (x1 - x0) / wide);
  ct.d = Math.max(ct.d, view.h / (2 * Math.max(6, metre) * Math.tan((cam.fov * Math.PI) / 360)));
  lim();
  center(h);
}
/** Step up to a house or a place that is looked into, as close as there is room for */
export function approach(high: number) {
  const o = house ?? (thing?.place && { ...plot(thing.place), x: thing.place.x, z: thing.place.z });
  if (!o) return;
  const { y0, y1 } = free(),
    tight = Math.max(1, Math.min(1.35, (0.8 * view.h) / Math.max(80, y1 - y0)));
  ct.d = Math.min(ct.d, (high + Math.max(o.w, o.d, (o.r ?? 0) * 2)) * tight);
  ct.pit = Math.min(ct.pit, 0.5 + (tight - 1) * 0.8);
  lim();
  center(o);
}
/** A path or a tree is left where it is, unless the sheet lies over it */
function clear() {
  const part = house && isPart(house) ? house : null;
  // a castle is looked at from wherever one likes while it is built
  aimed = part ? { x: Infinity, z: Infinity } : { x: NaN, z: NaN };
  const l = house ? [[house.x, house.z] as const] : (thing?.mark ?? []),
    n = l.length;
  if (!n) return;
  const x = l.reduce((s, p) => s + p[0], 0) / n,
    z = l.reduce((s, p) => s + p[1], 0) / n,
    p = project(x, part ? part.y + highOf(part) * 0.6 : samp(H, x, z), z),
    { x0, x1, y0, y1 } = free();
  if (!p) return;
  const within = (v: number, a: number, b: number) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v))) - v;
  pan(within(p[0], x0 + 70, x1 - 70), within(p[1], y0 + 50, y1 - 70));
}

/* ---- changing it ---- */
/** After something was done to it */
function did(to: Page = page) {
  run.dirty = true;
  run.shadow = 2;
  if (reading()) turn(to);
  after();
}
/** One step back: out of a list, and then away with it */
export function back() {
  if (page === 'read' || page === 'edit') hold(null);
  else turn('edit');
}
let words: Feedback | null = null;
/** Changes a part of a castle. False when it was something else that was pressed. */
function shapePart(h: House, d: DOMStringMap): boolean {
  const now = U.t.value,
    spot = spotNow(),
    host = spot && built().find((o) => o.s === spot.on),
    /** all that look the same way as this one */
    like = (key: 'k' | 'c' | 'open') =>
      alone
        ? [h]
        : whole(h).filter((o) => (o[key] ?? 0) === (h[key] ?? 0) || (key === 'k' && (o.k === 2) === (h.k === 2)));
  if (d.do === 'alone') {
    alone = !alone;
    turn('edit');
    return true;
  }
  if (d.out && host && spot) {
    mark();
    const act = buildOn(host, spot, PLAIN[+d.out]!, words!);
    if (act.end()) {
      settle();
      shape(act.part);
    }
  } else if (d.do === 'grow') {
    mark();
    const part = growOn(h, Math.random, () => Math.floor(Math.random() * 1e6));
    if (!part) return true;
    part.born = now;
    addPart(part);
    did('edit');
    stepBack(h, whole(h));
    return true;
  } else if (d.form) {
    if (outlineOf(h) === +d.form) return true;
    mark();
    const size = h.r ? h.r * 2 : Math.min(h.w, h.d);
    if (+d.form === BOX) {
      Object.assign(h, { w: size, d: size });
      delete h.r;
      delete h.e;
    } else {
      Object.assign(h, { w: 0, d: 0, r: Math.max(0.8, size / 2) });
      if (+d.form === EIGHT) h.e = 1;
      else delete h.e;
      if (h.top === GABLE) h.top = SPIRE;
    }
    // it stands on the ground still, but not in the same corner
    settle();
    h.born = now;
  } else if (d.top) {
    mark();
    h.top = +d.top;
    h.born = now;
  } else if (d.open) {
    mark();
    for (const o of like('open')) o.open = +d.open;
  } else if (d.made) {
    mark();
    for (const o of like('k')) o.k = +d.made;
  } else if (d.roof) {
    mark();
    for (const o of like('c')) o.c = +d.roof;
  } else return false;
  did('edit');
  return true;
}
function press(d: DOMStringMap) {
  const h = house,
    t = thing,
    now = U.t.value;
  if (d.to) return turn(d.to as Page);
  if (d.do === 'close') return back();
  if (d.do === 'done') return tells() ? turn('read') : hold(null);
  if (d.do === 'more') {
    more = !more;
    if (!tell()) hold(null);
    return frame();
  }
  if (d.do === 'del') {
    mark();
    if (h) raze(h);
    else t?.remove?.();
    hold(null);
    return did();
  }
  if (h && isPart(h) && shapePart(h, d)) return;
  if (h) {
    if (d.do === 'luck') {
      mark();
      h.s = Math.floor(Math.random() * 1e6);
      h.t = suit(h);
      delete h.f;
      h.c = roofFor(h) ?? h.c;
    } else if (d.use) {
      if (useOf(h) === +d.use) return turn('edit');
      mark();
      h.u = +d.use;
      h.c = roofFor(h) ?? h.c;
    } else if (d.shape) {
      mark();
      h.f = +d.shape;
    } else if (d.made) {
      mark();
      h.k = +d.made;
    } else if (d.roof) {
      mark();
      h.c = +d.roof;
      return did();
    } else return;
    h.born = now;
    return did('edit');
  }
  if (!t || (t.fort && fortify(t.fort, d))) return;
  const to = d.herd ?? d.walls ?? d.kind,
    what = d.herd ? t.herd : d.walls ? t.made : d.kind ? { now: t.now, set: (k: number) => t.set(k, now) } : undefined;
  if (!what || to === undefined) return;
  if (what.now() === +to) return turn('edit');
  mark();
  what.set(+to);
  did('edit');
}
export function startSheet(changed: () => void, ui: Feedback) {
  after = changed;
  words = ui;
  box().onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (b) press(b.dataset);
  };
}
