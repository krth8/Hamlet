import { DAYMODES, dayMode, turnDay, type DayMode } from '../clock';
import {
  SKYMODES,
  YEARMODES,
  season,
  skyMode,
  skyNow,
  turnSky,
  turnYear,
  yearMode,
  type SkyMode,
  type YearMode,
} from '../weather';
import { view } from '../view';
import { mark, canUndo, st, undo } from '../core/village';
import type { House } from '../core/types';
import { plot } from '../core/fun';
import { BARN, HOME, KEEP } from '../core/uses';
import { plans } from '../generators/build';
import { styleOf } from '../generators/plan';
import { SHAPES, shapeOf } from '../generators/shape';
import { STYLES } from '../generators/style';
import { ring } from '../input/ring';
import {
  GROUPS,
  TABS,
  bench,
  type Feedback,
  type Tab,
  type Group,
  type ToolName,
  groupOf,
  tool,
  roofFor,
} from '../input/tools';
import { FX } from '../render/post';
import { U, setLight } from '../render/stage';
import { save } from '../save';
import { suit } from '../world/suit';
import { levels, setLevel } from '../sound';
import { calm, run } from '../state';
import {
  CARET,
  EFFECTS,
  FAMILIES,
  FILM,
  FILM_AUTO,
  FULL,
  HOUSE,
  NO,
  SETTINGS,
  SKIES,
  SNOWS,
  SUMMER,
  AUTUMN,
  type Item,
  SOUND,
  SNOW,
  FAIR,
  TURNS,
  RAIN,
  MUSIC,
  SMALL,
  UNDO,
  YES,
  svg,
  KINDS,
  SHELVES,
} from './icons';
import type { Thing } from '../input/things';
import { HERDS, MADE, OUTLINES, PARTS, WALLS, openTab, shelf, takeUp, uses, type Choice } from './builders';
import { openHouse, openPlace, opened } from '../render/section';
import { ct, lim } from '../input/camera';
import { holdThing, pullLine, startGrips } from './grips';
import { holdHouse, startKnobs } from './knobs';
import { holdInfo } from './info';
import { startAlarms } from './alarms';
import { openStats, startRealm } from './realm';
import { endLesson, teach, teaching, watch } from './lesson';
import { menuOpen, startMenu } from './menu';
import { filmAuto, listenFilm, setFilmAuto, startFilm } from '../film/film';

const LEVELS = [
  ['sound', SOUND],
  ['music', MUSIC],
] as const;

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const button = (e: Event) => (e.target as Element).closest('button');
const press = (b: Element, on: boolean) => b.setAttribute('aria-pressed', String(on));
/** Icons have no visible words, only a name for screen readers and the mouse pointer. */
const named = (name: string) => `aria-label="${name}" title="${name}"`;

let selected: House | null = null,
  chosen: Thing | null = null,
  expanded = false,
  /** which choices are unfolded: what it is made of, or its shape */
  unfolded = '';

/** Groups with something to choose from */
const hasPanel = (g: Group) => g !== 'look' && g !== 'erase',
  /** the tool each group had the last time */
  latest: Partial<Record<Group, ToolName>> = {};

const choice = ({ item: [name, icon], on }: Choice, data: string, size = 48) =>
  `<button ${data} aria-pressed="${on}" ${named(name)}>${svg(icon, size)}</button>`;
/** What something is made of, on one button. The others unfold from it. */
function material(list: Choice[], what = 'made', label = 'Made of') {
  if (!list.length) return '';
  const [name, icon] = (list.find((c) => c.on) ?? list[0]!).item;
  return (
    `<div class="made"><button data-fold="${what}" aria-expanded="${unfolded === what}" ${named(name)}>${svg(icon, 42)}${CARET}</button>` +
    `<div class="fold p" role="group" aria-label="${label}" ${unfolded === what ? '' : 'hidden'}>` +
    list.map((c, k) => choice(c, `data-${what}="${k}"`, 42)).join('') +
    '</div></div>'
  );
}
/** What a house or tower can be made of */
function madeOf(h: House): Choice[] {
  const now = STYLES.indexOf(styleOf(h)),
    castle = !!h.r || h.u === KEEP;
  return MADE.map((item, k) => ({
    item,
    on: castle ? (now === 2) === (k === 2) : now === k,
    pick: () => void (h.k = k),
  })).filter((_, k) => k || !castle);
}

/** How a home can be put together. Everything else has a shape that goes with its use. */
function shapesOf(h: House): Choice[] {
  if (h.u === KEEP && !h.r)
    return PARTS(STYLES.indexOf(styleOf(h)) === 2).map((item, k) => ({
      item,
      on: (h.f ?? 0) === k,
      pick: () => void (h.f = k),
    }));
  const p = plans.get(h.s),
    now = p ? shapeOf(h, p.use, STYLES.indexOf(styleOf(h)), p.kind) : 'plain';
  return !p || h.r || (h.u ?? p.use) || p.kind === 'shed' || p.kind === 'barn'
    ? []
    : OUTLINES.map((item, k) => ({ item, on: SHAPES[k] === now, pick: () => void (h.f = k) }));
}

/** The sheet above the toolbar, pointing at the tool it belongs to */
function placePopup() {
  const pop = $('pop'),
    from = document.querySelector('#tools [aria-pressed=true]');
  if (pop.hidden || !from) return;
  const b = from.getBoundingClientRect(),
    x = b.left + b.width / 2,
    w = pop.offsetWidth,
    left = Math.max(8, Math.min(view.w - w - 8, x - w / 2));
  // the dock has 8 pixels of space at its sides
  pop.style.setProperty('--left', left - 8 + 'px');
  pop.style.setProperty('--tip', Math.max(20, Math.min(w - 20, x - left)) - 2 + 'px');
}
function showPopup() {
  const h = selected;
  if (h || chosen) openStats(false);
  $('sel').hidden = !h;
  $('thing').hidden = !chosen;
  $('sub').hidden = !!h || !!chosen || !expanded || !hasPanel(groupOf(tool.name));
  $('pop').hidden = $('sel').hidden && $('thing').hidden && $('sub').hidden && !teaching();
  document
    .querySelectorAll<HTMLElement>('[data-g]')
    .forEach(
      (b) =>
        hasPanel(b.dataset.g as Group) &&
        b.setAttribute('aria-expanded', String(b.dataset.g === groupOf(tool.name) && !$('sub').hidden)),
    );
  if (chosen) {
    const { tool: t, kinds: list, now, herd, made } = chosen,
      kinds = list.map((k): Choice => ({ item: KINDS[t]![k]!, on: k === now(), pick() {} }));
    $('thing').innerHTML =
      // who lives there comes first, and what the fence is made of unfolds
      (herd
        ? HERDS.map((item, f) => choice({ item, on: f === herd.now(), pick() {} }, `data-herd="${f}"`, 44)).join('') +
          material(kinds, 'kind', 'Fence')
        : kinds.map((c, i) => choice(c, `data-kind="${list[i]}"`, 44)).join('')) +
      material(made ? WALLS.map((item, k) => ({ item, on: k === made.now(), pick() {} })) : []) +
      (chosen.remove ? `<hr><button data-kind="del" ${named(HOUSE.del[0])}>${svg(HOUSE.del[1])}</button>` : '');
  }
  if (h) {
    const style = styleOf(h);
    $('sel')
      .querySelectorAll<HTMLElement>('[data-c]')
      .forEach((b) => {
        press(b, +b.dataset.c! === h.c % 4);
        b.querySelector('i')!.style.background = style.roofs[+b.dataset.c!]![0]!;
      });
    $('of').innerHTML = material(shapesOf(h), 'shape', 'Shape') + material(madeOf(h));
    const use = h.u ?? (plans.get(h.s)?.kind === 'barn' ? BARN : plans.get(h.s)?.use || HOME);
    $('uses').hidden = !!h.r || use === KEEP;
    $('uses').innerHTML = uses(STYLES.indexOf(style), use)
      .map(([u, item]) => choice({ item, on: u === use, pick() {} }, `data-u="${u}"`, 40))
      .join('');
  }
  placePopup();
}
/** The chosen house has its front taken off, so that one sees who is home, and handles to change its size */
function pick(h: House | null) {
  unfolded = '';
  selected = h;
  chosen = null;
  openHouse(h, ct.yaw);
  holdThing(null);
  holdHouse(h);
  holdInfo(h);
  showPopup();
  settle($('uses'));
}
/** Pan a row to what is chosen in it */
function settle(row: HTMLElement) {
  const on = row.querySelector<HTMLElement>('[aria-pressed=true]');
  if (on) row.scrollLeft = on.offsetLeft + on.offsetWidth / 2 - row.clientWidth / 2;
  fade(row);
}
/** Fade the ends of a row where there is more to see */
function fade(t: HTMLElement) {
  const rest = t.scrollWidth - t.clientWidth - t.scrollLeft;
  t.style.setProperty('--before', Math.min(28, Math.max(0, t.scrollLeft)) + 'px');
  t.style.setProperty('--after', Math.min(28, Math.max(0, rest)) + 'px');
}
function fadeBar() {
  fade($('tools'));
  placePopup();
}

export const ui: Feedback = {
  // also called when something is begun in the landscape, so the brush folds away
  select(h) {
    expanded = false;
    pick(h);
  },
  peek(h) {
    if (h && h === opened()) h = null;
    pick(h);
    if (!h) return;
    endLesson();
    // step up to the window
    ct.x = h.x;
    ct.z = h.z;
    ct.d = Math.min(ct.d, 13 + h.n * 2.2 + Math.max(h.w, h.d, h.r ?? 0));
    ct.pit = Math.min(ct.pit, 0.48);
    lim();
  },
  choose(t) {
    // a second tap closes it again, like that of a house
    const f = t.place && t.place !== opened() ? t.place : null;
    if (t.place && !f) return pick(null);
    if (!f) pick(null);
    else {
      selected = null;
      holdHouse(null);
      openHouse(null);
      openPlace(f, ct.yaw);
      if (opened()) {
        const { x, z, w, d, r = 0 } = plot(f);
        ct.x = x;
        ct.z = z;
        ct.d = Math.min(ct.d, 15 + Math.max(w, d, r * 2));
        ct.pit = Math.min(ct.pit, 0.55);
        lim();
      }
    }
    unfolded = '';
    expanded = false;
    chosen = t;
    holdThing(t);
    holdInfo(t.seed === undefined ? null : (t as Thing & { seed: number }));
    // teaching is over once something is held
    endLesson();
  },
  pull: pullLine,
  no(reason) {
    $('say').textContent = reason;
    const b = document.querySelector<HTMLElement>('#tools [aria-pressed=true]');
    b?.classList.add('no');
    setTimeout(() => b?.classList.remove('no'), 450);
  },
};
export const panelOpen = () => !$('look').hidden;
export const showSpeed = (text: string) => void ($('fps').textContent = text);

/** After any change to the village */
export function changed() {
  $<HTMLButtonElement>('undo').disabled = !canUndo();
  endLesson();
  save();
}

/** The three dials: what each can be set to, what it is set to, and what that comes to right now */
interface Dial {
  id: string;
  modes: readonly string[];
  items: () => Item[];
  mode(): string;
  now(): string;
  turn(to: string): void;
}
const DIALS: Dial[] = [
  {
    id: 'day',
    modes: DAYMODES,
    items: () => [['The day goes by', TURNS], ...SKIES],
    mode: dayMode,
    now: () => DAYMODES[run.light + 1]!,
    turn(to) {
      turnDay(to as DayMode);
      setLight();
    },
  },
  {
    id: 'year',
    modes: YEARMODES,
    items: () => [
      ['The seasons go by', TURNS],
      ['Summer', SUMMER],
      ['Autumn', AUTUMN],
      ['Winter', SNOW],
    ],
    mode: yearMode,
    now: season,
    turn: (to) => turnYear(to as YearMode),
  },
  {
    id: 'sky',
    modes: SKYMODES,
    items: () => [
      ['Weather comes and goes', TURNS],
      ['Fair weather', FAIR],
      run.winter ? ['Snowfall', SNOWS] : ['Rain', RAIN],
    ],
    mode: skyMode,
    now: skyNow,
    turn: (to) => turnSky(to as SkyMode),
  },
];
/** The coin lies on what the player chose. When that is to let it come and go, a dot shows what it is right now. */
export function showSky() {
  for (const d of DIALS) {
    const box = $(d.id),
      [mode, now] = [d.mode(), d.now()];
    box.dataset.now = now;
    box.style.setProperty('--at', String(d.modes.indexOf(mode)));
    d.items().forEach(([name, icon], k) => {
      const b = box.children[k] as HTMLElement;
      if (b.title !== name) {
        b.title = b.ariaLabel = name;
        b.innerHTML = svg(icon, 24);
      }
      press(b, d.modes[k] === mode);
      b.classList.toggle('now', mode === 'auto' && d.modes[k] === now);
    });
  }
  // on the button that holds them: the time, and the weather if there is any, or else the season
  const [, year, sky] = DIALS as [Dial, Dial, Dial],
    small = sky.now() === 'rain' ? sky : year,
    b = $('now');
  b.dataset.light = String(run.light);
  b.innerHTML =
    svg(SKIES[run.light]![1], 28) + `<i>${svg(small.items()[small.modes.indexOf(small.now())]![1], 17)}</i>`;
}
export function openDials(open: boolean) {
  $('dials').hidden = !open;
  $('now').setAttribute('aria-expanded', String(open));
}
function refresh() {
  const t = tool.name,
    group = groupOf(t),
    { things, made } = shelf(group);
  latest[group] = t;
  document.querySelectorAll<HTMLElement>('[data-g]').forEach((b) => press(b, b.dataset.g === group));
  showSky();
  $('pop').dataset.of = group;
  $('pop').dataset.tab = bench.tab;
  $('tabs').hidden = group !== 'build';
  $('tabs')
    .querySelectorAll<HTMLElement>('button')
    .forEach((b) => press(b, b.dataset.tab === bench.tab));
  $('things').style.setProperty('--n', String(Math.min(things.length, 7)));
  $('things').style.setProperty('--few', String(things.length > 7 ? 5 : Math.min(things.length, 4)));
  $('things').innerHTML = things.map((c, k) => choice(c, `data-thing="${k}"`)).join('');
  $('made').innerHTML = material(made);
  $('brush').hidden = t !== 'land';
  showPopup();
}
function stepBack() {
  if (!undo()) return;
  run.dirty = true;
  pick(null);
  changed();
}
function openPanel(open: boolean) {
  $('look').hidden = !open;
  $('fx').setAttribute('aria-expanded', String(open));
}

export function startUi() {
  $('undo').innerHTML = svg(UNDO, 26);
  $('fx').innerHTML = svg(SETTINGS, 26);
  // some phones only let films fill the screen, and then there is no button
  if (document.fullscreenEnabled) {
    const full = $('full'),
      show = () => {
        const on = !!document.fullscreenElement;
        full.innerHTML = svg(on ? SMALL : FULL, 26);
        full.setAttribute('aria-pressed', String(on));
      };
    full.hidden = false;
    full.onclick = () =>
      void (
        document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      ).catch(() => (full.hidden = true));
    document.addEventListener('fullscreenchange', show);
    show();
  }
  $('tools').innerHTML = Object.entries(FAMILIES)
    .map(([k, [n, i]]) => `<button data-g="${k}" ${named(n)}>${svg(i, 38)}</button>`)
    .join('');
  const dot = (d: number) => `<i class="dot" style="width:${d}px;height:${d}px"></i>`;
  $('sub').innerHTML =
    `<div id="tabs" role="group" aria-label="What it is for">${TABS.map((k) => `<button data-tab="${k}" ${named(SHELVES[k][0])}>${svg(SHELVES[k][1], 38)}</button>`).join('')}</div>` +
    '<div class="shelf"><div id="things" role="group" aria-label="What to build"></div><div id="made"></div></div>' +
    `<div id="brush"><label title="Brush size">${dot(9)}<input id="size" aria-label="Brush size" type="range" min="1.2" max="7" step=".1" value="3.2">${dot(22)}</label></div>`;
  $('sel').innerHTML =
    '<div id="uses" class="row" role="group" aria-label="Used for"></div><div id="of"></div>' +
    '<hr>' +
    Object.entries(HOUSE)
      .map(([k, [n, i]]) => `<button data-a="${k}" ${named(n)}>${svg(i)}</button>`)
      .join('') +
    `<div id="roofs">${[0, 1, 2, 3].map((k) => `<button data-c="${k}" ${named('Roof ' + (k + 1))}><i></i></button>`).join('')}</div>`;
  const effects = Object.entries(EFFECTS) as [keyof typeof EFFECTS, [string, string]][];
  $('look').innerHTML =
    LEVELS.map(
      ([k, [name, icon]]) =>
        `<label title="${name}">${svg(icon, 32)}<input data-level="${k}" aria-label="${name}" type="range" min="0" max="1" step=".01"></label>`,
    ).join('') +
    effects
      .map(
        ([k, [n, i]]) =>
          `<label title="${n}">${svg(i, 32)}<input id="fx-${k}" aria-label="${n}" type="range" min="0" max="1" step=".01"></label>`,
      )
      .join('') +
    `<div id="reel"><button id="roll" ${named('Watch the village by itself')}>${svg(FILM, 32)}</button>` +
    `<button id="alone" ${named('Watch by itself when left alone')} aria-pressed="${filmAuto()}">${svg(FILM_AUTO, 32)}</button></div>` +
    '<div id="fps" hidden></div>';

  $('tools').onclick = (e) => {
    const name = button(e)?.dataset.g as Group | undefined;
    if (!name) return;
    const again = name === groupOf(tool.name);
    expanded = hasPanel(name) && !(again && expanded);
    if (!again) tool.name = latest[name] ?? GROUPS[name][0]!;
    pick(null);
    ring.visible = false;
    refresh();
    $('tools')
      .querySelector('[aria-pressed=true]')!
      .scrollIntoView({ behavior: calm ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
    teach(tool.name, again && !hasPanel(name));
  };
  $('uses').onscroll = () => fade($('uses'));
  const bar = $('tools');
  bar.onscroll = fadeBar;
  // a mouse wheel pans the row too
  bar.addEventListener('wheel', (e) => void (bar.scrollLeft += e.deltaX || e.deltaY), { passive: true });
  new ResizeObserver(fadeBar).observe(bar);
  new ResizeObserver(placePopup).observe($('pop'));
  watch.change = showPopup;
  $('sub').onclick = (e) => {
    const b = button(e),
      { thing, made, tab } = b?.dataset ?? {},
      now = shelf(groupOf(tool.name)),
      before = tool.name;
    if (!b) return;
    unfolded = b.dataset.fold === unfolded ? '' : (b.dataset.fold ?? '');
    if (tab) openTab(tab as Tab);
    if (thing) now.things[+thing]!.pick();
    if (made) now.made[+made]!.pick();
    refresh();
    if (tool.name !== before) teach(tool.name);
  };
  const size = $<HTMLInputElement>('size');
  size.oninput = () => (tool.size = +size.value);

  for (const [k] of effects) {
    const input = $<HTMLInputElement>('fx-' + k);
    input.value = String(FX[k]);
    input.oninput = () => {
      FX[k] = +input.value;
      try {
        localStorage.setItem('lysningen-fx', JSON.stringify(FX));
      } catch {
        /* not saved */
      }
    };
  }
  for (const [k] of LEVELS) {
    const loud = document.querySelector<HTMLInputElement>(`[data-level=${k}]`)!;
    loud.value = String(levels[k]);
    loud.oninput = () => setLevel(k, +loud.value);
  }
  $('roll').onclick = startFilm;
  $('alone').onclick = () => {
    setFilmAuto(!filmAuto());
    press($('alone'), filmAuto());
  };
  listenFilm({
    before() {
      openPanel(false);
      openDials(false);
      ui.select(null);
      ring.visible = false;
      (document.activeElement as HTMLElement | null)?.blur();
    },
    ready: () => !panelOpen() && !menuOpen() && $('dials').hidden && $('load').hidden,
  });
  $('fx').onclick = () => openPanel(!panelOpen());
  // held down, it also shows the speed in numbers
  let hold: ReturnType<typeof setTimeout> | undefined;
  $('fx').onpointerdown = () => (hold = setTimeout(() => ($('fps').hidden = !$('fps').hidden), 700));
  $('fx').onpointerup = $('fx').onpointerleave = () => clearTimeout(hold);
  $('fx').oncontextmenu = (e) => e.preventDefault();
  for (const d of DIALS) {
    $(d.id).innerHTML = d.modes.map((k) => `<button data-k="${k}"></button>`).join('');
    $(d.id).onclick = (e) => {
      const k = button(e)?.dataset.k;
      if (!k) return;
      d.turn(k);
      // some animals come and go with it
      run.dirty = true;
      refresh();
      save();
    };
  }
  $('now').onclick = () => openDials($('dials').hidden);
  // they fold away once something else is touched
  addEventListener(
    'pointerdown',
    (e) => {
      if (!$('dials').hidden && !(e.target as Element).closest?.('#heaven')) openDials(false);
    },
    { capture: true },
  );

  startKnobs(changed);
  startGrips(changed);
  startRealm((id) => {
    takeUp(id);
    pick(null);
    expanded = true;
    refresh();
    teach(tool.name);
  });
  startAlarms(
    (o) => ('w' in o && 'n' in o ? ui.peek(o) : ui.choose(o as Thing)),
    () => {
      ui.select(null);
      openStats(true);
    },
  );
  $('undo').onclick = stepBack;
  startMenu(
    () => {
      openPanel(false);
      endLesson();
      ui.select(null);
    },
    () => {
      changed();
      refresh();
    },
  );
  $('thing').onclick = (e) => {
    const { kind: k, herd, fold, made } = button(e)?.dataset ?? {},
      t = chosen;
    if (fold) {
      unfolded = unfolded === fold ? '' : fold;
      return showPopup();
    }
    unfolded = '';
    if (herd && t?.herd) {
      if (+herd === t.herd.now()) return showPopup();
      mark();
      t.herd.set(+herd);
      showPopup();
      run.dirty = true;
      return changed();
    }
    if (made && t?.made) {
      if (+made === t.made.now()) return showPopup();
      mark();
      t.made.set(+made);
      showPopup();
      run.dirty = true;
      run.shadow = 2;
      return changed();
    }
    if (!k || !t || +k === t.now()) return;
    mark();
    if (k === 'del') {
      t.remove?.();
      pick(null);
    } else {
      t.set(+k, U.t.value);
      holdThing(t);
    }
    showPopup();
    run.dirty = true;
    run.shadow = 2;
    changed();
  };
  $('sel').onclick = (e) => {
    const b = button(e),
      { a, c, made, shape, u } = b?.dataset ?? {},
      h = selected;
    if (!b || !h) return;
    unfolded = b.dataset.fold === unfolded ? '' : (b.dataset.fold ?? '');
    if (!a && !c && !made && !shape && u === undefined) return showPopup();
    mark();
    if (a === 'luck') {
      h.s = Math.floor(Math.random() * 1e6);
      h.t = suit(h);
      if (h.u !== KEEP) delete h.f;
      h.c = roofFor(h) ?? h.c;
      h.born = U.t.value;
    } else if (a === 'del') {
      st.houses = st.houses.filter((x) => x !== h);
      pick(null);
    } else if (shape) {
      shapesOf(h)[+shape]?.pick();
      h.born = U.t.value;
    } else if (made) {
      madeOf(h)[+made]!.pick();
      h.born = U.t.value;
    } else if (u !== undefined) {
      // the one it already was told to be: back to what suits it
      if (h.u === +u) delete h.u;
      else h.u = +u;
      h.c = roofFor(h) ?? h.c;
      h.born = U.t.value;
    } else if (c) h.c = +c;
    showPopup();
    run.dirty = true;
    run.shadow = 2;
    changed();
  };
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      e.preventDefault();
      stepBack();
    } else if (/^[0-9]$/.test(e.key)) document.querySelectorAll<HTMLElement>('[data-g]')[(+e.key + 9) % 10]?.click();
  });
  expanded = true;
  changed();
  refresh();
  teach(tool.name);
}
