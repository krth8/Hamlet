import { DAYMODES, dayMode, turnDay, type DayMode } from '../clock';
import {
  SKYMODES,
  SEASONS,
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
import { isAloft, isPart } from '../core/castle';
import { H, samp } from '../core/grid';
import { canUndo, undo } from '../core/village';
import { ring } from '../input/ring';
import { GROUPS, TABS, bench, type Feedback, type Tab, type Group, type ToolName, groupOf, tool } from '../input/tools';
import type { Thing } from '../input/things';
import { FX } from '../render/post';
import { setLight } from '../render/stage';
import { save } from '../save';
import { levels, setLevel } from '../sound';
import { grader, regrade, whenFine } from '../quality';
import { calm, run } from '../state';
import {
  EFFECTS,
  FAMILIES,
  FILM,
  FILM_AUTO,
  FULL,
  GRADES,
  NO,
  SETTINGS,
  SKIES,
  SNOWS,
  SPRING,
  SUMMER,
  AUTUMN,
  type Item,
  SOUND,
  SNOW,
  FAIR,
  TURNS,
  UP,
  RAIN,
  MUSIC,
  SMALL,
  UNDO,
  YES,
  svg,
  SHELVES,
} from './icons';
import { openTab, shelf, takeUp, type Choice } from './builders';
import { openPlace, opened as inside } from '../render/section';
import { ct } from '../input/camera';
import { pullLine, startGrips } from './grips';
import { startKnobs } from './knobs';
import { closed, foldAll, folding, opened, openNow } from './panels';
import { approach, back, hold, pullPart, shape, shaping, startSheet } from './sheet';
import { short } from './words';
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

/** the shelf of the chosen builder is out */
let expanded = false,
  /** something is chosen from it, and it is only a card with that, so that there is land to be seen */
  tucked = false;

/** Groups with something to choose from */
const hasPanel = (g: Group) => g !== 'look' && g !== 'erase',
  /** the tool each group had the last time */
  latest: Partial<Record<Group, ToolName>> = {};

const choice = ({ item: [name, icon], on }: Choice, data: string) =>
    `<button ${data} aria-pressed="${on}" title="${name}">${svg(icon, 42)}<span>${short(name)}</span></button>`,
  /** what it is made of has its pictures in one row */
  small = ({ item: [name, icon], on }: Choice, k: number) =>
    `<button class="key" data-made="${k}" aria-pressed="${on}" ${named(name)}>${svg(icon, 30)}</button>`,
  MATTER: Partial<Record<ToolName, string>> = {
    path: 'Made of',
    lamp: 'Kind',
    stream: 'Kind',
    tree: 'Kind',
    farm: 'Made of',
  };
/** How what is chosen comes to stand there */
const HOW: Partial<Record<ToolName, string>> = {
  house: 'Drag out how large it should be',
  tower: 'Draw it on the ground',
  farm: 'Draw around it on the ground',
};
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
  const out = expanded && hasPanel(groupOf(tool.name));
  $('sub').hidden = !out || tucked;
  $('held').hidden = !out || !tucked;
  if (out && tucked) {
    const [name, icon] = (shelf(groupOf(tool.name)).things.find((c) => c.on) ?? shelf('build').things[0]!).item;
    $('held').innerHTML =
      `${svg(icon, 42)}<span><b>${name}</b>${HOW[tool.name] ?? 'Tap where it should stand'}</span>${svg(UP, 20)}`;
  }
  $('pop').hidden = !out && !teaching();
  if (out) opened('shelf');
  else closed('shelf');
  document
    .querySelectorAll<HTMLElement>('[data-g]')
    .forEach(
      (b) =>
        hasPanel(b.dataset.g as Group) &&
        b.setAttribute('aria-expanded', String(b.dataset.g === groupOf(tool.name) && out)),
    );
  placePopup();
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
  // also called when something is begun in the landscape, so whatever is open folds away
  select(h) {
    if (h) hold({ house: h });
    else foldAll();
  },
  peek(h, spot) {
    // a castle is built onto by tapping its walls
    if (h && shaping() && isPart(h)) return shape(h, spot);
    if (!h || h === inside()) return void foldAll();
    hold({ house: h });
    endLesson();
    // step up to the window
    approach(13 + h.n * 2.2 + (isAloft(h) ? (h.y - samp(H, h.x, h.z)) * 1.3 : 0));
  },
  choose(t) {
    // a second tap closes it again, like that of a house
    if (t.place && t.place === inside()) return void foldAll();
    hold({ thing: t });
    // teaching is over once something is held
    endLesson();
    if (!t.place) return;
    openPlace(t.place, ct.yaw);
    if (inside()) approach(15);
  },
  pull: (x, z, q) => pullPart(q) ?? pullLine(x, z),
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
    modes: ['auto', ...SEASONS],
    items: () => [
      ['The seasons go by', TURNS],
      ['Spring', SPRING],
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
  (open ? opened : closed)('dials');
}
function refresh() {
  const t = tool.name,
    group = groupOf(t),
    { things, made } = shelf(group);
  latest[group] = t;
  document.querySelectorAll<HTMLElement>('[data-g]').forEach((b) => press(b, b.dataset.g === group));
  showSky();
  $('pop').dataset.of = group;
  $('pop').dataset.tab = group === 'build' ? bench.tab : '';
  $('tabs').hidden = group !== 'build';
  $('tabs')
    .querySelectorAll<HTMLElement>('button')
    .forEach((b) => press(b, b.dataset.tab === bench.tab));
  $('things').style.setProperty('--n', String(Math.min(things.length, 8)));
  $('things').innerHTML = things.map((c, k) => choice(c, `data-thing="${k}"`)).join('');
  $('made').hidden = !made.length;
  $('made').innerHTML = `<h3>${MATTER[t] ?? 'Built of'}</h3><div class="keys-of">${made.map(small).join('')}</div>`;
  $('brush').hidden = t !== 'land';
  showPopup();
}
function stepBack() {
  if (!undo()) return;
  run.dirty = true;
  hold(null);
  changed();
}
function openPanel(open: boolean) {
  $('look').hidden = !open;
  $('fx').setAttribute('aria-expanded', String(open));
  (open ? opened : closed)('settings');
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
    `<div id="tabs" role="group" aria-label="What it is for">${TABS.map((k) => `<button data-tab="${k}" title="${SHELVES[k][0]}">${svg(SHELVES[k][1], 34)}<span>${short(SHELVES[k][0])}</span></button>`).join('')}</div>` +
    '<div class="shelf"><div id="things" role="group" aria-label="What to build"></div><div id="made" class="set"></div></div>' +
    `<div id="brush"><label title="Brush size">${dot(9)}<input id="size" aria-label="Brush size" type="range" min="0" max="1" step=".01">${dot(22)}</label></div>`;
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
    `<div id="grade" role="group" aria-label="How finely it is drawn">${GRADES.map(([n, i], k) => `<button data-grade="${k - 1}" ${named(n)}>${svg(i, 34)}</button>`).join('')}</div>` +
    `<div id="reel"><button id="roll" ${named('Watch the village by itself')}>${svg(FILM, 32)}</button>` +
    `<button id="alone" ${named('Watch by itself when left alone')} aria-pressed="${filmAuto()}">${svg(FILM_AUTO, 32)}</button></div>` +
    '<div id="fps" hidden></div>';

  $('tools').onclick = (e) => {
    const name = button(e)?.dataset.g as Group | undefined;
    if (!name) return;
    const again = name === groupOf(tool.name);
    expanded = hasPanel(name) && !(again && expanded);
    tucked = false;
    if (!again) tool.name = latest[name] ?? GROUPS[name][0]!;
    hold(null);
    ring.visible = false;
    refresh();
    $('tools')
      .querySelector('[aria-pressed=true]')!
      .scrollIntoView({ behavior: calm ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
    teach(tool.name, again && !hasPanel(name));
  };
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
    if (tab) openTab(tab as Tab);
    if (thing) {
      now.things[+thing]!.pick();
      // the shelves of buildings are large, and a phone is not
      tucked = view.w <= 480 && ['build', 'castle', 'fun'].includes(groupOf(tool.name));
    }
    if (made) now.made[+made]!.pick();
    refresh();
    if (tool.name !== before) teach(tool.name);
  };
  $('held').onclick = () => {
    tucked = false;
    showPopup();
  };
  const size = $<HTMLInputElement>('size');
  // finer for the small ones, which one sees the difference of
  const [least, most] = [1.2, 18];
  size.value = String(Math.sqrt((tool.size - least) / (most - least)));
  size.oninput = () => (tool.size = least + (most - least) * Number(size.value) ** 2);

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
  $('grade').onclick = (e) => {
    const g = button(e)?.dataset.grade;
    if (g === undefined) return;
    grader.choose(+g);
    regrade();
  };
  whenFine(() => {
    for (const b of $('grade').children) {
      const g = +(b as HTMLElement).dataset.grade!;
      press(b, g === grader.kept.pick);
      // what the game has found by itself
      b.classList.toggle('found', grader.kept.pick < 0 && g === grader.grade);
    }
  });
  $('roll').onclick = startFilm;
  $('alone').onclick = () => {
    setFilmAuto(!filmAuto());
    press($('alone'), filmAuto());
  };
  listenFilm({
    before() {
      foldAll();
      ring.visible = false;
      (document.activeElement as HTMLElement | null)?.blur();
    },
    ready: () => !openNow() && !menuOpen() && $('load').hidden,
  });
  $('fx').onclick = () => openPanel(!panelOpen());
  // held down, it also shows the speed in numbers
  let held: ReturnType<typeof setTimeout> | undefined;
  $('fx').onpointerdown = () => (held = setTimeout(() => ($('fps').hidden = !$('fps').hidden), 700));
  $('fx').onpointerup = $('fx').onpointerleave = () => clearTimeout(held);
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

  folding('sheet', () => hold(null));
  folding('shelf', () => {
    expanded = false;
    showPopup();
  });
  folding('village', () => openStats(false));
  folding('dials', () => openDials(false));
  folding('settings', () => openPanel(false));
  startSheet(changed, ui);
  startKnobs(changed, ui, (h) => {
    shape(h);
    changed();
  });
  startGrips(changed);
  startRealm((id) => {
    takeUp(id);
    // it is chosen already
    expanded = tucked = true;
    refresh();
    teach(tool.name);
  });
  startAlarms(
    (o) => ('w' in o && 'n' in o ? ui.peek(o) : ui.choose(o as Thing)),
    () => openStats(true),
  );
  $('undo').onclick = stepBack;
  startMenu(
    () => {
      foldAll();
      endLesson();
    },
    () => {
      changed();
      refresh();
    },
  );
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      e.preventDefault();
      stepBack();
    } else if (e.key === 'Escape' && !menuOpen()) {
      if (openNow() === 'sheet') back();
      else foldAll();
    } else if (/^[0-9]$/.test(e.key)) document.querySelectorAll<HTMLElement>('[data-g]')[(+e.key + 9) % 10]?.click();
  });
  expanded = true;
  changed();
  refresh();
  teach(tool.name);
}
