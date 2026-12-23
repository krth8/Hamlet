import { SKYMODES, sky, skyMode, turnSky, type SkyMode } from '../weather';
import { view } from '../view';
import { mark, canUndo, st, undo } from '../core/village';
import type { House } from '../core/types';
import { BARN, HOME, KEEP } from '../core/uses';
import { plans } from '../generators/build';
import { styleOf } from '../generators/plan';
import { STYLES } from '../generators/style';
import { ring } from '../input/ring';
import { GROUPS, type Feedback, type Group, type ToolName, groupOf, tool } from '../input/tools';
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
  FULL,
  HOUSE,
  NO,
  SETTINGS,
  SKIES,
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
} from './icons';
import type { Thing } from '../input/things';
import { MADE, shelf, uses, type Choice } from './builders';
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
  expanded = false,
  /** the materials are unfolded */
  unfolded = false;

/** Groups with something to choose from */
const hasPanel = (g: Group) => g !== 'look' && g !== 'erase',
  /** the tool each group had the last time */
  latest: Partial<Record<Group, ToolName>> = {};

const choice = ({ item: [name, icon], on }: Choice, data: string, size = 48) =>
  `<button ${data} aria-pressed="${on}" ${named(name)}>${svg(icon, size)}</button>`;
/** What something is made of, on one button. The others unfold from it. */
function material(list: Choice[]) {
  if (!list.length) return '';
  const [name, icon] = (list.find((c) => c.on) ?? list[0]!).item;
  return (
    `<div class="made"><button data-fold aria-expanded="${unfolded}" ${named(name)}>${svg(icon, 42)}${CARET}</button>` +
    `<div class="fold p" role="group" aria-label="Made of" ${unfolded ? '' : 'hidden'}>` +
    list.map((c, k) => choice(c, `data-made="${k}"`, 42)).join('') +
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
    $('of').innerHTML = material(madeOf(h));
    const use = h.u ?? (plans.get(h.s)?.kind === 'barn' ? BARN : plans.get(h.s)?.use || HOME);
    $('uses').hidden = !!h.r || use === KEEP;
    $('uses').innerHTML = uses(STYLES.indexOf(style))
      .map(([u, item]) => choice({ item, on: u === use, pick() {} }, `data-u="${u}"`, 40))
      .join('');
  }
  placePopup();
}
/** The chosen house has its front taken off, so that one sees who is home, and handles to change its size */
function pick(h: House | null) {
  unfolded = false;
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

const SKY: Record<SkyMode, [string, string]> = {
  auto: ['Weather comes and goes', TURNS],
  fair: ['Fair weather', FAIR],
  rain: ['Rain', RAIN],
  snow: ['Winter', SNOW],
};
/** The coin lies on what the player chose. When that is to let it come and go, a dot shows what it is right now. */
export function showSky() {
  const now = skyMode(),
    box = $('sky');
  box.dataset.now = sky();
  box.style.setProperty('--at', String(SKYMODES.indexOf(now)));
  box.querySelectorAll<HTMLElement>('[data-k]').forEach((b) => {
    press(b, b.dataset.k === now);
    b.classList.toggle('now', now === 'auto' && b.dataset.k === sky());
  });
}
function refresh() {
  const t = tool.name,
    group = groupOf(t),
    { things, made } = shelf(group);
  latest[group] = t;
  document.querySelectorAll<HTMLElement>('[data-g]').forEach((b) => press(b, b.dataset.g === group));
  document.querySelectorAll<HTMLElement>('[data-l]').forEach((b) => press(b, +b.dataset.l! === run.light));
  showSky();
  $('light').dataset.at = String(run.light);
  $('light').style.setProperty('--at', String(run.light));
  $('pop').dataset.of = group;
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
  $('light').innerHTML = SKIES.map(([n, i], k) => `<button data-l="${k}" ${named(n)}>${svg(i, 24)}</button>`).join('');
  $('tools').innerHTML = Object.entries(FAMILIES)
    .map(([k, [n, i]]) => `<button data-g="${k}" ${named(n)}>${svg(i, 38)}</button>`)
    .join('');
  const dot = (d: number) => `<i class="dot" style="width:${d}px;height:${d}px"></i>`;
  $('sub').innerHTML =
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
      { thing, made } = b?.dataset ?? {},
      now = shelf(groupOf(tool.name)),
      before = tool.name;
    if (!b) return;
    unfolded = 'fold' in b.dataset && !unfolded;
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
  $('fx').onclick = () => openPanel(!panelOpen());
  // held down, it also shows the speed in numbers
  let hold: ReturnType<typeof setTimeout> | undefined;
  $('fx').onpointerdown = () => (hold = setTimeout(() => ($('fps').hidden = !$('fps').hidden), 700));
  $('fx').onpointerup = $('fx').onpointerleave = () => clearTimeout(hold);
  $('fx').oncontextmenu = (e) => e.preventDefault();
  $('sky').innerHTML = SKYMODES.map(
    (k) => `<button data-k="${k}" ${named(SKY[k][0])}>${svg(SKY[k][1], 24)}</button>`,
  ).join('');
  $('sky').onclick = (e) => {
    const k = button(e)?.dataset.k as SkyMode | undefined;
    if (!k) return;
    turnSky(k);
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
    const b = button(e),
      { a, c, made, u } = b?.dataset ?? {},
      h = selected;
    if (!b || !h) return;
    unfolded = 'fold' in b.dataset && !unfolded;
    if (!a && !c && !made && u === undefined) return showPopup();
    mark();
    if (a === 'luck') {
      h.s = Math.floor(Math.random() * 1e6);
      h.t = suit(h);
      h.born = U.t.value;
    } else if (a === 'del') {
      st.houses = st.houses.filter((x) => x !== h);
      pick(null);
    } else if (made) {
      madeOf(h)[+made]!.pick();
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
