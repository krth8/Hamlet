import { mark, clearVillage, canUndo, st, undo } from '../core/village';
import { startLand } from '../core/scenes';
import type { SculptMode } from '../core/sculpt';
import type { House } from '../core/types';
import { ring } from '../input/ring';
import { tool, type Feedback, type ToolName } from '../input/tools';
import { FX } from '../render/post';
import { LIGHTS, U, setLight } from '../render/stage';
import { save } from '../save';
import { run } from '../state';
import { TOOLS } from './toolbar';

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const button = (e: Event) => (e.target as Element).closest('button');

let selected: House | null = null;
let hintTimer: ReturnType<typeof setTimeout> | undefined;

export const ui: Feedback = {
  select(h) {
    selected = h;
    $('sel').hidden = !h;
  },
  hint(text) {
    $('hint').textContent = text;
    $('hint').hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => ($('hint').hidden = true), 5000);
  },
};
export const panelOpen = () => !$('look').hidden;
export const showSpeed = (text: string) => void ($('fps').textContent = text);

/** After any change to the village */
export function changed() {
  $<HTMLButtonElement>('undo').disabled = !canUndo();
  save();
}

function refresh() {
  const press = (b: HTMLElement, on: boolean) => b.setAttribute('aria-pressed', String(on));
  document.querySelectorAll<HTMLElement>('[data-t]').forEach((b) => press(b, b.dataset.t === tool.name));
  document.querySelectorAll<HTMLElement>('[data-m]').forEach((b) => press(b, b.dataset.m === tool.mode));
  $('sub').hidden = tool.name !== 'land';
}
function stepBack() {
  if (!undo()) return;
  run.dirty = run.shaped = true;
  ui.select(null);
  changed();
}

const MODES: [SculptMode, string][] = [
  ['up', 'Hev'],
  ['down', 'Senk'],
  ['flat', 'Jevn ut'],
  ['soft', 'Glatt'],
];
const EFFECTS: [keyof typeof FX, string][] = [
  ['ink', 'Tegnet'],
  ['line', 'Strek'],
  ['ao', 'Skygge (AO)'],
  ['dof', 'Miniatyr'],
  ['glow', 'Glød'],
  ['mist', 'Dis'],
  ['lens', 'Linsefeil'],
];

export function startUi() {
  $('tools').innerHTML = TOOLS.map(
    (t) => `<button data-t="${t.name}"><svg viewBox="0 0 24 24">${t.icon}</svg>${t.label}</button>`,
  ).join('');
  $('sub').innerHTML =
    MODES.map(([m, label]) => `<button data-m="${m}">${label}</button>`).join('') +
    '<label>Pensel <input id="size" type="range" min="1.2" max="7" step=".1" value="3.2"></label>';
  $('look').innerHTML =
    EFFECTS.map(
      ([k, label]) => `<label>${label}<input id="fx-${k}" type="range" min="0" max="1" step=".01"></label>`,
    ).join('') + '<div id="fps"></div>';

  $('tools').onclick = (e) => {
    const name = button(e)?.dataset.t as ToolName | undefined;
    if (!name) return;
    tool.name = name;
    ui.select(null);
    ring.visible = false;
    refresh();
    ui.hint(TOOLS.find((t) => t.name === name)!.hint);
  };
  $('sub').onclick = (e) => {
    const m = button(e)?.dataset.m as SculptMode | undefined;
    if (m) tool.mode = m;
    refresh();
  };
  const size = $<HTMLInputElement>('size');
  size.oninput = () => (tool.size = +size.value);

  for (const [k] of EFFECTS) {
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
  $('fx').onclick = () => {
    $('look').hidden = !$('look').hidden;
    $('fx').setAttribute('aria-expanded', String(panelOpen()));
  };
  $('light').onclick = () => {
    run.light = (run.light + 1) % LIGHTS.length;
    setLight();
    ui.hint(LIGHTS[run.light]!.n);
    save();
  };

  $('undo').onclick = stepBack;
  $('fresh').onclick = () => ($('ask').hidden = false);
  $('no').onclick = () => ($('ask').hidden = true);
  $('yes').onclick = () => {
    $('ask').hidden = true;
    mark();
    startLand(false);
    clearVillage();
    run.dirty = run.shaped = true;
    ui.select(null);
    changed();
  };
  $('sel').onclick = (e) => {
    const a = button(e)?.dataset.a,
      h = selected;
    if (!a || !h) return;
    mark();
    if (a === 'up') {
      h.n = Math.min(5, h.n + 1);
      h.born = U.t.value - 0.35;
    } else if (a === 'down') h.n = Math.max(1, h.n - 1);
    else if (a === 'roof') h.c = (h.c + 1) % 4;
    else if (a === 'turn') h.a += Math.PI / 12;
    else if (a === 'del') {
      st.houses = st.houses.filter((x) => x !== h);
      ui.select(null);
    }
    run.dirty = true;
    run.shadow = 2;
    changed();
  };
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      e.preventDefault();
      stepBack();
    } else if (/^[0-9]$/.test(e.key)) document.querySelectorAll<HTMLElement>('[data-t]')[(+e.key + 9) % 10]?.click();
  });
  changed();
  refresh();
  ui.hint(TOOLS.find((t) => t.name === tool.name)!.hint);
}
