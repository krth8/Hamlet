import { view } from '../view';
import { mark, canUndo, st, undo } from '../core/village';
import type { SculptMode } from '../core/sculpt';
import type { House } from '../core/types';
import { BARN, HOME } from '../core/uses';
import { plans } from '../generators/build';
import { styleOf } from '../generators/plan';
import { STYLES } from '../generators/style';
import { ring } from '../input/ring';
import { GROUPS, type Feedback, type Group, type ToolName, groupOf, kinds, tool, trade } from '../input/tools';
import { FX } from '../render/post';
import { U, setLight } from '../render/stage';
import { save } from '../save';
import { suit } from '../world/suit';
import { levels, setLevel } from '../sound';
import { calm, run } from '../state';
import {
  AUTO,
  BUILDS,
  EFFECTS,
  FAMILIES,
  FULL,
  HOUSE,
  MODES,
  NO,
  SETTINGS,
  SHIELD,
  SKIES,
  SOUND,
  SNOW,
  MUSIC,
  SMALL,
  USES,
  TOOLS,
  UNDO,
  YES,
  svg,
  KINDS,
} from './icons';
import type { Thing } from '../input/things';
import { openHouse, opened } from '../render/section';
import { ct, lim } from '../input/camera';
import { holdThing, pullLine, startGrips } from './grips';
import { holdHouse, startKnobs } from './knobs';
import { endLesson, teach, teaching, watch } from './lesson';
import { startMenu } from './menu';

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
  expanded = false;

/** Groups with something to choose from */
const hasPanel = (g: Group) => GROUPS[g].length > 1 || !!KINDS[GROUPS[g][0]!],
  /** the tool each group had the last time */
  latest: Partial<Record<Group, ToolName>> = {},
  /** the picture of what a tool will make now */
  shown = (t: ToolName) => (t === 'land' ? MODES[tool.mode] : (KINDS[t]?.[kinds[t] ?? 0] ?? TOOLS[t]))[1];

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
    const { tool: t, kinds: list, now } = chosen;
    $('thing').innerHTML =
      list
        .map((k) => {
          const [n, i] = KINDS[t]![k]!;
          return `<button data-kind="${k}" aria-pressed="${k === now()}" ${named(n)}>${svg(i, 44)}</button>`;
        })
        .join('') +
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
    $('sel')
      .querySelectorAll<HTMLElement>('[data-k]')
      .forEach((b) => press(b, STYLES[+b.dataset.k!] === style));
    const use = h.u ?? (plans.get(h.s)?.kind === 'barn' ? BARN : plans.get(h.s)?.use || HOME);
    $('uses').hidden = !!h.r;
    $('uses')
      .querySelectorAll<HTMLElement>('[data-u]')
      .forEach((b) => press(b, +b.dataset.u! === use));
  }
  placePopup();
}
/** The chosen house has its front taken off, so that one sees who is home, and handles to change its size */
function pick(h: House | null) {
  selected = h;
  chosen = null;
  openHouse(h, ct.yaw);
  holdThing(null);
  holdHouse(h);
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
    pick(null);
    expanded = false;
    chosen = t;
    holdThing(t);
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

function refresh() {
  const t = tool.name,
    group = groupOf(t),
    list = KINDS[t];
  latest[group] = t;
  document.querySelectorAll<HTMLElement>('[data-g]').forEach((b) => press(b, b.dataset.g === group));
  document.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => press(b, b.dataset.m === tool.mode));
  document.querySelectorAll<HTMLElement>('[data-l]').forEach((b) => press(b, +b.dataset.l! === run.light));
  press($('season'), run.winter);
  $('light').dataset.at = String(run.light);
  $('light').style.setProperty('--at', String(run.light));
  const family: ToolName[] = GROUPS[group];
  $('tabs').hidden = family.length < 2;
  $('tabs').innerHTML = family
    .map(
      (k) => `<button data-t="${k}" aria-pressed="${k === t}" ${named(TOOLS[k][0])}>${svg(TOOLS[k][1], 36)}</button>`,
    )
    .join('');
  if (list)
    $('kinds').innerHTML = list
      .map(
        ([n, i], k) =>
          `<button data-kind="${k}" aria-pressed="${k === (kinds[t] ?? 0)}" ${named(n)}>${svg(i, 44)}</button>`,
      )
      .join('');
  $('kinds').hidden = !list;
  $('brush').hidden = t !== 'land';
  $('trades').hidden = t !== 'house';
  $('trades')
    .querySelectorAll<HTMLElement>('[data-u]')
    .forEach((b) => press(b, b.dataset.u === String(trade.use ?? '')));
  // the chosen one wears the picture of what it will make, the others that of all they hold
  for (const b of document.querySelectorAll<HTMLElement>('[data-g]')) {
    const name = b.dataset.g as Group,
      worn = trade.use === undefined ? shown(t) : USES.find(([u]) => u === trade.use)![2],
      icon = name === group ? (t === 'house' && !kinds.house ? worn : shown(t)) : FAMILIES[name][1];
    if (b.dataset.shows === icon) continue;
    b.dataset.shows = icon;
    b.lastElementChild!.outerHTML = svg(icon, 36, t === 'land' && name === group ? 'class="mode"' : '');
  }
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
  $('light').innerHTML = SKIES.map(([n, i], k) => `<button data-l="${k}" ${named(n)}>${svg(i, 24)}</button>`).join('');
  $('tools').innerHTML = Object.entries(FAMILIES)
    .map(([k, [n, i]]) => `<button data-g="${k}" ${named(n)}>${SHIELD}${svg(i, 36)}</button>`)
    .join('');
  const dot = (d: number) => `<i class="dot" style="width:${d}px;height:${d}px"></i>`;
  $('sub').innerHTML =
    '<div id="tabs" role="group" aria-label="Builders"></div>' +
    `<div id="trades" class="row" role="group" aria-label="Used for"><button data-u="" ${named('Whatever suits the place')}>${svg(AUTO(TOOLS.house[1]), 38)}</button>` +
    USES.filter(([u]) => u !== BARN)
      .map(([u, n, i]) => `<button data-u="${u}" ${named(n)}>${svg(i, 38)}</button>`)
      .join('') +
    '</div><div id="kinds" role="group" aria-label="Kind"></div><div id="brush">' +
    Object.entries(MODES)
      .map(([k, [n, i]]) => `<button data-m="${k}" ${named(n)}>${svg(i)}</button>`)
      .join('') +
    `<label title="Brush size">${dot(9)}<input id="size" aria-label="Brush size" type="range" min="1.2" max="7" step=".1" value="3.2">${dot(22)}</label></div>`;
  $('sel').innerHTML =
    `<div id="uses" class="row">${USES.map(([u, n, i]) => `<button data-u="${u}" ${named(n)}>${svg(i, 38)}</button>`).join('')}</div>` +
    BUILDS.map(([n, i], k) => `<button data-k="${k}" ${named(n)}>${svg(i, 38)}</button>`).join('') +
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
    settle($('trades'));
    $('tools')
      .querySelector('[aria-pressed=true]')!
      .scrollIntoView({ behavior: calm ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
    teach(tool.name, again && !hasPanel(name));
  };
  for (const row of [$('uses'), $('trades')]) row.onscroll = () => fade(row);
  const bar = $('tools');
  bar.onscroll = fadeBar;
  // a mouse wheel pans the row too
  bar.addEventListener('wheel', (e) => void (bar.scrollLeft += e.deltaX || e.deltaY), { passive: true });
  new ResizeObserver(fadeBar).observe(bar);
  new ResizeObserver(placePopup).observe($('pop'));
  watch.change = showPopup;
  $('sub').onclick = (e) => {
    const { m, kind, t, u } = button(e)?.dataset ?? {};
    if (m) tool.mode = m as SculptMode;
    if (kind) kinds[tool.name] = +kind;
    if (u) trade.use = +u;
    else if (u === '') delete trade.use;
    if (t) tool.name = t as ToolName;
    refresh();
    if (t) teach(tool.name);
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
  $('fx').onclick = () => openPanel(!panelOpen());
  // held down, it also shows the speed in numbers
  let hold: ReturnType<typeof setTimeout> | undefined;
  $('fx').onpointerdown = () => (hold = setTimeout(() => ($('fps').hidden = !$('fps').hidden), 700));
  $('fx').onpointerup = $('fx').onpointerleave = () => clearTimeout(hold);
  $('fx').oncontextmenu = (e) => e.preventDefault();
  $('season').innerHTML = svg(SNOW);
  $('season').onclick = () => {
    run.winter = !run.winter;
    // some animals come and go with it
    run.dirty = true;
    refresh();
    save();
  };
  $('light').onclick = (e) => {
    const pressed = button(e)?.dataset.l;
    if (!pressed) return;
    // straight to the one pressed, or on to the next from the one already there
    run.light = +pressed === run.light ? (run.light + 1) % SKIES.length : +pressed;
    setLight();
    refresh();
    save();
  };

  startKnobs(changed);
  startGrips(changed);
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
    const k = button(e)?.dataset.kind,
      t = chosen;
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
    const { a, c, k, u } = button(e)?.dataset ?? {},
      h = selected;
    if ((!a && !c && !k && u === undefined) || !h) return;
    mark();
    if (a === 'luck') {
      h.s = Math.floor(Math.random() * 1e6);
      h.t = suit(h);
      h.born = U.t.value;
    } else if (a === 'del') {
      st.houses = st.houses.filter((x) => x !== h);
      pick(null);
    } else if (k) {
      h.k = +k;
      h.born = U.t.value;
    } else if (u !== undefined) {
      // the one it already was told to be: back to what suits it
      if (h.u === +u) delete h.u;
      else h.u = +u;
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
