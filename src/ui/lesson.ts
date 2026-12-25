import type { ToolName } from '../input/tools';
import { touch } from '../state';
import { HAND, TOOLS, svg } from './icons';

/** A short wordless show of how a tool is used: a hand does it, and the result appears. */
const hand = (how: string) => svg(HAND, 34, `class="hand ${how}"`),
  thing = (icon: string, x: number, y: number, size: number, how = 'pop') =>
    `<i style="left:${x}px;top:${y}px">${svg(icon, size, `class="${how}"`)}</i>`,
  scene = (body: string) => `<div class="scene">${body}</div>`,
  line = (color: string, width: number) =>
    `<svg class="line" viewBox="0 0 150 90"><path pathLength="160" d="M22 58C52 28 88 78 128 38" style="stroke-width:${width + 4}"/><path pathLength="160" d="M22 58C52 28 88 78 128 38" style="stroke:${color};stroke-width:${width}"/></svg>`;
const icon = (t: ToolName) => TOOLS[t][1];
const dots = (n: number, how: string) => `<div class="dots ${how}">${'<b></b>'.repeat(n)}</div>`;
const mouse = (part: string) =>
  svg(
    '<path d="M8 13a8 8 0 0 1 16 0v7a8 8 0 0 1-16 0Z" fill="#f7edd3"/><path d="M16 5v8M8 13h16" fill="none"/>' + part,
    46,
  );
const arrows = (d: string) => svg(`<path fill="none" d="${d}"/>`, 34);

const SCENES: Record<ToolName, string> = {
  // turn, zoom and travel, tilt
  look: touch
    ? scene(dots(1, 'swipe') + arrows('M4 16h24M9 11l-5 5 5 5M23 11l5 5-5 5')) +
      scene(dots(2, 'spread') + arrows('M4 28 13 19M4 21v7h7M28 4l-9 9M21 4h7v7')) +
      scene(dots(3, 'lift') + arrows('M16 4v24M11 9l5-5 5 5M11 23l5 5 5-5'))
    : scene(
        mouse('<path d="M8 13a8 8 0 0 1 8-8v8Z" fill="#b5432f"/>') + arrows('M4 16h24M9 11l-5 5 5 5M23 11l5 5-5 5'),
      ) +
      scene(
        mouse('<path d="M16 7v5" stroke="#b5432f" stroke-width="4"/>') + arrows('M16 4v24M11 9l5-5 5 5M11 23l5 5 5-5'),
      ) +
      scene(
        `<div class="keys">${'<b></b>'.repeat(4)}</div>` +
          arrows('M16 3v26M3 16h26M13 6l3-3 3 3M13 26l3 3 3-3M6 13l-3 3 3 3M26 13l3 3-3 3'),
      ),
  land: scene(thing(icon('land'), 41, 8, 68, 'grow') + hand('hold')),
  stream: scene(line('#6fa3b5', 12) + hand('trace')),
  path: scene(line('#dda63f', 10) + hand('trace')),
  bridge: scene(
    `<svg class="water" viewBox="0 0 150 90"><path d="M66 0c-10 30 14 50 2 90h24c10-40-10-56 0-90Z" fill="#6fa3b5"/></svg>` +
      thing(icon('bridge'), 42, 12, 68, 'open') +
      hand('across'),
  ),
  house: scene(thing(icon('house'), 38, 4, 72, 'grow') + hand('drag')),
  tower: scene(line('#b9ad97', 10) + thing(icon('tower'), 54, 20, 44, 'pop c') + hand('trace')),
  farm: scene(
    `<svg class="line" viewBox="0 0 150 90"><path pathLength="160" d="M75 12C30 8 14 40 34 64s82 20 92-10S112 14 78 12" style="stroke-width:12"/><path pathLength="160" d="M75 12C30 8 14 40 34 64s82 20 92-10S112 14 78 12" style="stroke:#f7edd3;stroke-width:8"/></svg>` +
      thing(icon('farm'), 54, 20, 44, 'pop c'),
  ),
  tree: scene(
    thing(icon('tree'), 14, 16, 42) +
      thing(icon('tree'), 54, 10, 42, 'pop b') +
      thing(icon('tree'), 94, 16, 42, 'pop c') +
      hand('across'),
  ),
  raw: scene(thing(icon('raw'), 45, 4, 60) + hand('tap')),
  craft: scene(thing(icon('craft'), 45, 4, 60) + hand('tap')),
  serve: scene(thing(icon('serve'), 45, 4, 60) + hand('tap')),
  watch: scene(thing(icon('watch'), 45, 4, 60) + hand('tap')),
  fun: scene(thing(icon('fun'), 45, 4, 60) + hand('tap')),
  lamp: scene(thing(icon('lamp'), 45, 4, 60) + hand('tap')),
  erase: scene(
    thing(icon('tree'), 14, 16, 42, 'go') +
      thing(icon('house'), 54, 14, 42, 'go b') +
      thing(icon('tree'), 94, 16, 42, 'go c') +
      hand('across'),
  ),
};

const KEY = 'lysningen-learned';
let learned: string[] = [];
try {
  learned = JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[];
} catch {
  /* start over */
}
let timer: ReturnType<typeof setTimeout> | undefined;
const box = () => document.getElementById('lesson')!;
/** Shown the first time a tool is chosen, or when it is pressed again. */
/** Called when the lesson comes or goes */
export const watch = { change: () => {} };
export const teaching = () => !box().hidden;
export function teach(t: ToolName, again = false) {
  endLesson();
  if (!again && learned.includes(t)) return;
  box().innerHTML = SCENES[t];
  box().hidden = false;
  watch.change();
  timer = setTimeout(endLesson, 9000);
  if (learned.includes(t)) return;
  learned.push(t);
  try {
    localStorage.setItem(KEY, JSON.stringify(learned));
  } catch {
    /* shown again next time */
  }
}
export function endLesson() {
  clearTimeout(timer);
  box().hidden = true;
  box().innerHTML = '';
  watch.change();
}
