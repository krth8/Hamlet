import fields from '../lands/fields.webp';
import mountains from '../lands/mountains.webp';
import valley from '../lands/valley.webp';
import { FIELDS, MOUNTAINS, VALLEY } from '../core/wild';
import type { Mode } from '../core/needs';
import { turnRealm } from '../life/goods';
import { current, discard, facts, modeOf, rename, setMode, slots, type Slot } from '../save';
import { photo, settle, visit } from '../travel';
import { WANTS, face } from './goods';
import { BIN, DICE, NO, PEN, VILLAGE, svg } from './icons';
import { freshName, nameOf, since } from './names';

/** The shelf of hamlets, and three kinds of empty land to begin another on */
const $ = (id: string) => document.getElementById(id)!;
/** Names are written by the player, so nothing in them may be taken for markup */
const plain = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const LANDS: Record<number, { name: string; art: string; tale: string }> = {
  [MOUNTAINS]: {
    name: 'Mountains',
    art: mountains,
    tale: 'High cliffs around a quiet tarn. Little ground is level, but every window has a view.',
  },
  [VALLEY]: {
    name: 'Valley',
    art: valley,
    tale: 'A broad river winds through soft meadows, with a great waterfall at its head.',
  },
  [FIELDS]: {
    name: 'Fields',
    art: fields,
    tale: 'Wide and gentle country, with room for farms, long roads and a market town.',
  },
};

/** The ways to play, see core/needs */
const WAYS: Record<Mode, { name: string; icon: string; tale: string }> = {
  cosy: {
    name: 'Cosy',
    icon: WANTS.drink[1],
    tale: 'Build in peace and watch. Whatever is missing, nobody minds.',
  },
  life: {
    name: 'Life',
    icon: face(1)[1],
    tale: 'They need food, warmth and good company, and pay you tax. Unhappy people move away.',
  },
};
const ways = (now: Mode) =>
  `<div class="ways" role="group" aria-label="How to play">${(Object.entries(WAYS) as [Mode, (typeof WAYS)[Mode]][])
    .map(
      ([k, { name, icon, tale }]) =>
        `<button type="button" data-way="${k}" aria-pressed="${k === now}">${svg(icon, 34)}<span><b>${name}</b>${tale}</span></button>`,
    )
    .join('')}</div>`;

let /** the hamlet someone is about to throw away */
  doomed = 0,
  /** the one that is being given a new name */
  naming = 0,
  /** the kind of land chosen for a new one */
  chosen = 0,
  /** and the way it is going to be played */
  way: Mode = 'cosy',
  arrived = () => {};
export const menuOpen = () => !$('menu').hidden;
const called = (s: Slot) => s.name ?? nameOf(s.id);
const field = (name: string, label: string) =>
  `<input type="text" value="${plain(name)}" maxlength="22" aria-label="${label}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done">`;

function card(s: Slot) {
  const here = s.id === current(),
    name = plain(called(s)),
    { land, houses } = facts(s),
    art = s.pic ? `<img alt="" src="${s.pic}">` : svg(VILLAGE, 44);
  if (s.id === doomed)
    return `<article class="card doomed"><div class="art">${s.pic ? art : ''}<p>Remove ${name} for good?</p></div><div class="row"><button class="word" data-keep="${s.id}">Keep</button><button class="word red" data-gone="${s.id}">Remove</button></div></article>`;
  return `<article class="card${here ? ' here' : ''}"><button class="art" data-slot="${s.id}" ${here ? 'aria-current="true"' : ''} aria-label="${here ? 'Return to' : 'Open'} ${name}">${art}</button>${
    here
      ? '<em>Here now</em>'
      : `<button class="toss" data-toss="${s.id}" aria-label="Remove ${name}" title="Remove">${svg(BIN, 20)}</button>`
  }<div class="row">${
    s.id === naming
      ? field(called(s), 'Name')
      : `<h3>${name}</h3><button data-name="${s.id}" aria-label="Rename ${name}" title="Rename">${svg(PEN, 20)}</button>`
  }</div><p>${[LANDS[land]?.name, s.mode === 'life' && WAYS.life.name, houses === 1 ? '1 house' : houses ? `${houses} houses` : 'No houses yet', !here && s.seen && since(s.seen)].filter(Boolean).join(' · ')}</p></article>`;
}
function draw() {
  const l = LANDS[chosen];
  $('choose').hidden = !!l;
  $('found').hidden = !l;
  if (l) {
    $('found').innerHTML =
      `<img alt="" src="${l.art}"><form><h2>${l.name}</h2><p>${l.tale}</p><label>Name your hamlet<span class="row">${field(freshName(slots().map(called)), 'Name')}<button type="button" data-dice aria-label="Another name" title="Another name">${svg(DICE, 28)}</button></span></label>${ways(way)}<div class="row"><button type="button" class="word" data-back>Back</button><button class="word gold">Begin</button></div></form>`;
    $('found').querySelector('form')!.onsubmit = (e) => {
      e.preventDefault();
      const kind = chosen,
        name = $('found').querySelector('input')!.value.trim() || freshName(slots().map(called));
      behindCurtain(() => settle(kind, name, way));
    };
  } else {
    $('shelf').innerHTML = slots().map(card).join('');
    $('way').innerHTML = ways(modeOf());
  }
}
export function closeMenu() {
  if (!menuOpen()) return;
  $('menu').hidden = true;
  $('home').setAttribute('aria-expanded', 'false');
  $('home').focus();
}
function openMenu() {
  photo();
  doomed = naming = chosen = 0;
  draw();
  $('menu').hidden = false;
  $('home').setAttribute('aria-expanded', 'true');
  $('menu').querySelector('.book')!.scrollTop = 0;
  focus('[aria-current]');
}
const focus = (what: string) => $('menu').querySelector<HTMLElement>(what)?.focus({ preventScroll: true });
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
/** Write down the new name, or leave it as it was */
function named(keep = true) {
  const id = naming,
    text = $('shelf').querySelector('input')?.value;
  if (!id) return;
  naming = 0;
  if (keep && text) rename(id, text);
  draw();
}

/** `after` is called on arrival in another village. */
export function startMenu(before: () => void, after: () => void) {
  arrived = after;
  $('home').innerHTML = svg(VILLAGE, 28);
  // the same sign as on the way in, with a light in every window
  $('sign').innerHTML = $('load').querySelector('svg')!.outerHTML;
  $('leave').innerHTML = svg(NO, 24);
  $('lands').innerHTML = Object.entries(LANDS)
    .map(
      ([k, { name, art, tale }]) =>
        `<button data-land="${k}"><img alt="" src="${art}"><h3>${name}</h3><p>${tale}</p></button>`,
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
    const b = on.closest('button'),
      { slot, toss, gone, keep, land, name, back, dice, way: to } = b?.dataset ?? {};
    if (!b) return;
    if (b === $('leave')) closeMenu();
    else if (slot && +slot === current()) closeMenu();
    else if (slot) behindCurtain(() => visit(+slot));
    else if (to) {
      if (chosen) way = to as Mode;
      else {
        setMode(to as Mode);
        turnRealm(to as Mode);
      }
      // what is written in the form stays as it is
      $('menu')
        .querySelectorAll('[data-way]')
        .forEach((o) => o.setAttribute('aria-pressed', String((o as HTMLElement).dataset.way === to)));
      if (!chosen) $('shelf').innerHTML = slots().map(card).join('');
    } else if (dice !== undefined) $('found').querySelector('input')!.value = freshName(slots().map(called));
    else if (land || back !== undefined) {
      const was = chosen;
      chosen = +(land ?? 0);
      draw();
      $('menu').querySelector('.book')!.scrollTop = 0;
      focus(land ? '.gold' : `[data-land="${was}"]`);
    } else if (name) {
      naming = +name;
      draw();
      const input = $('shelf').querySelector('input')!;
      input.onblur = () => named();
      input.focus();
      input.select();
    } else if (toss ?? gone ?? keep) {
      if (gone) discard(+gone);
      doomed = toss ? +toss : 0;
      draw();
      // stay where one was, for those who use the keyboard
      focus(toss ? `[data-keep="${toss}"]` : keep ? `[data-toss="${keep}"]` : '[aria-current]');
    }
  };
  $('menu').onkeydown = (e) => {
    e.stopPropagation();
    if (naming && (e.key === 'Enter' || e.key === 'Escape')) {
      const id = naming;
      e.preventDefault();
      named(e.key === 'Enter');
      return focus(`[data-name="${id}"]`);
    }
    if (e.key === 'Escape') closeMenu();
    if (e.key !== 'Tab') return;
    // the tab key goes round inside the menu
    const all = [...$('menu').querySelectorAll<HTMLElement>('button, input')].filter((b) => b.offsetParent),
      [first, last] = [all[0]!, all[all.length - 1]!],
      out = document.activeElement === (e.shiftKey ? first : last);
    if (!out) return;
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  };
}
