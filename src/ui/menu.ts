import { FIELDS, MOUNTAINS, VALLEY } from '../core/wild';
import { current, discard, slots } from '../save';
import { photo, settle, visit } from '../travel';
import { LANDS, NO, PLUS, VILLAGE, YES, svg } from './icons';

/** The shelf of villages, and three kinds of empty land to begin another on */
const $ = (id: string) => document.getElementById(id)!;
const named = (name: string) => `aria-label="${name}" title="${name}"`;

/** The village someone is about to throw away */
let doomed = 0,
  arrived = () => {};
export const menuOpen = () => !$('menu').hidden;

function draw() {
  $('shelf').innerHTML = slots()
    .map(({ id, pic }, i) => {
      const here = id === current(),
        name = `Hamlet ${slots().length - i}`,
        art = pic ? `<img alt="" src="${pic}">` : svg(VILLAGE, 44);
      if (id === doomed)
        return `<div class="card doomed">${art}<div class="sure"><button data-gone="${id}" ${named('Yes, throw away ' + name)}>${svg(YES, 26)}</button><button data-keep="${id}" ${named('No, keep it')}>${svg(NO, 26)}</button></div></div>`;
      return `<div class="card"><button data-slot="${id}" ${here ? 'aria-current="true"' : ''} ${named(name)}>${art}</button>${
        here ? '' : `<button class="toss" data-toss="${id}" ${named('Throw away ' + name)}>${svg(NO, 18)}</button>`
      }</div>`;
    })
    .join('');
}
export function closeMenu() {
  if (!menuOpen()) return;
  $('menu').hidden = true;
  $('home').setAttribute('aria-expanded', 'false');
  $('home').focus();
}
function openMenu() {
  photo();
  doomed = 0;
  draw();
  $('menu').hidden = false;
  $('home').setAttribute('aria-expanded', 'true');
  $('shelf').scrollTop = 0;
  $('shelf').querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true });
}
/** The loading picture stands in front while the landscape is made, which keeps the page busy. */
function behindCurtain(work: () => void) {
  const curtain = $('load');
  curtain.classList.remove('done');
  curtain.hidden = false;
  closeMenu();
  setTimeout(() => {
    try {
      work();
      arrived();
    } finally {
      // the first frames of a new place are slow ones
      setTimeout(() => curtain.classList.add('done'), 350);
      setTimeout(() => (curtain.hidden = true), 1100);
    }
  }, 60);
}

/** `after` is called on arrival in another village. */
export function startMenu(before: () => void, after: () => void) {
  arrived = after;
  $('home').innerHTML = svg(VILLAGE, 28);
  const lands: [number, string, string][] = [
    [MOUNTAINS, 'Mountains', LANDS.mountains],
    [VALLEY, 'Valley', LANDS.valley],
    [FIELDS, 'Fields', LANDS.fields],
  ];
  $('lands').innerHTML = lands
    .map(
      ([k, name, art]) =>
        `<button data-land="${k}" ${named('New hamlet: ' + name)}><svg class="view" aria-hidden="true" viewBox="0 0 96 64">${art}</svg><i>${svg(PLUS, 20)}</i></button>`,
    )
    .join('');
  $('home').onclick = () => {
    if (menuOpen()) return closeMenu();
    before();
    openMenu();
  };
  $('menu').onclick = (e) => {
    const on = e.target as Element;
    if (on === $('menu')) return closeMenu();
    const { slot, toss, gone, keep, land } = on.closest('button')?.dataset ?? {};
    if (slot && +slot === current()) closeMenu();
    else if (slot) behindCurtain(() => visit(+slot));
    else if (land) behindCurtain(() => settle(+land));
    else if (toss ?? gone ?? keep) {
      if (gone) discard(+gone);
      doomed = toss ? +toss : 0;
      draw();
      // stay where one was, for those who use the keyboard
      const next = toss ? `[data-keep="${toss}"]` : keep ? `[data-toss="${keep}"]` : '[aria-current]';
      $('shelf').querySelector<HTMLElement>(next)?.focus({ preventScroll: true });
    }
  };
  $('menu').onkeydown = (e) => {
    if (e.key === 'Escape') closeMenu();
    e.stopPropagation();
    if (e.key !== 'Tab') return;
    // the tab key goes round inside the menu
    const all = [...$('menu').querySelectorAll('button')],
      [first, last] = [all[0]!, all[all.length - 1]!],
      out = document.activeElement === (e.shiftKey ? first : last);
    if (!out) return;
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  };
}
