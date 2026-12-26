import { MOST_TAX } from '../core/needs';
import { idOf } from '../core/catalog';
import { HOME } from '../core/uses';
import { budget, idle, mood, people, realm } from '../life/goods';
import { fair, makerOf, missing, needsNow, remedies, shortages, work } from '../life/troubles';
import { filming } from '../film/film';
import { saveBooks } from '../save';
import { bar, signOf } from './about';
import { COIN, GOODS, PERSON, TAX, WANTS, face } from './goods';
import { CLOSE, DOWN, UP, svg } from './icons';
import { closed, opened } from './panels';
import { write } from './sheet';
import { NEEDS_ARE, a, coins, short } from './words';

/**
 * How everybody is, on a button that opens the sheet about the village: first what they miss and what could be built
 * for it, then what the workshops wait for, and the rest only for those who ask. Only where it counts.
 */
const $ = (id: string) => document.getElementById(id)!;
let due = 0,
  /** all the needs and the tax are shown too */
  whole = false,
  shown = '';
/** what to do when something is chosen to be built */
type Build = (id: number) => void;
const LOW = 0.7;
const builds = (id: number, text: (name: string) => string) => {
  const [name, icon] = signOf(id);
  return `<button class="key say" data-build="${id}" title="Build ${a(name)}">${svg(icon, 26)}<span>${text(name)}</span></button>`;
};
/** What is wrong, the worst first, each with what helps */
function facts() {
  const all = needsNow(),
    low = all.filter((o) => o.met < LOW && o.much > 0.25).slice(0, 3),
    well = all.filter((o) => o.met >= LOW),
    lacks = shortages().slice(0, 4),
    { jobs, staff } = work(),
    open = jobs - staff;
  return (
    // with nobody left to take a job, the next thing is somewhere to live
    (open && !idle
      ? `<section><h3>Everybody has work</h3><div class="need">${svg(PERSON[1], 27)}<span>${open} ${open === 1 ? 'job' : 'jobs'} nobody has</span>${builds(HOME, short)}</div></section>`
      : '') +
    (low.length
      ? `<section><h3>They miss</h3>${low
          .map(
            ({ need, met, much }) =>
              bar(WANTS[need][0], WANTS[need][1], met, met < 0.45, much) +
              `<div class="keys-of">${remedies(need)
                .slice(0, 2)
                .map((id, k) => builds(id, (n) => (k ? short(n) : `Build ${a(n === 'Doctor' ? "Doctor's house" : n)}`)))
                .join('')}</div>`,
          )
          .join('')}</section>`
      : '') +
    (lacks.length
      ? `<section><h3>Running out</h3>${lacks
          .map(
            ({ good }) =>
              `<div class="need">${svg(GOODS[good][1], 27)}<span>${GOODS[good][0]}</span>${builds(makerOf(good), short)}</div>`,
          )
          .join('')}</section>`
      : '') +
    (well.length
      ? `<section><div class="say well">${well
          .slice(0, 5)
          .map(({ need }) => svg(WANTS[need][1], 24))
          .join('')}<span>${low.length || lacks.length ? 'All else is well' : 'All is well'}</span></div></section>`
      : '')
  );
}
/** All they need, and how the work and the money go */
function rest() {
  const { jobs, staff } = work(),
    { comes, goes } = budget();
  return (
    `<section><h3>All they need</h3>${needsNow()
      .map(({ need, met, much }) => bar(NEEDS_ARE[need], WANTS[need][1], met, met < 0.45, much))
      .join('')}</section>` +
    `<section><h3>Work and money</h3><div class="need">${svg(GOODS.tools[1], 27)}<span>${staff} of ${jobs} jobs are taken</span></div>` +
    `<div class="need">${svg(COIN[1], 27)}<span>${Math.round(comes)} in tax and ${Math.round(goes)} in wages a day</span></div></section>`
  );
}
export function openStats(open = $('stats').hidden) {
  $('stats').hidden = !open;
  $('state').setAttribute('aria-expanded', String(open));
  if (open) whole = false;
  (open ? opened : closed)('village');
  due = 0;
}
export function startRealm(build: Build) {
  $('how').innerHTML =
    `<div class="say"></div><div class="keys-of"><button class="key" aria-label="Close" title="Close">${svg(CLOSE, 24)}</button></div>`;
  $('how').querySelector('button')!.onclick = () => openStats(false);
  $('tax').innerHTML =
    `<h3>${TAX[0]}</h3><label>${svg(TAX[1], 30)}<input id="rate" aria-label="${TAX[0]}" type="range" min="0" max="${MOST_TAX * 100}" step="1"><b></b></label>`;
  const rate = $('rate') as HTMLInputElement;
  rate.oninput = () => {
    realm.tax = +rate.value / 100;
    due = 0;
  };
  rate.onchange = saveBooks;
  $('state').onclick = () => openStats();
  $('rest').onclick = () => {
    whole = !whole;
    due = 0;
  };
  $('facts').onclick = (e) => {
    const id = (e.target as Element).closest<HTMLElement>('[data-build]')?.dataset.build;
    if (id !== undefined) build(+id);
  };
}
export function showRealm(dt: number) {
  const off = realm.mode !== 'life' || filming();
  if ($('realm').hidden !== off) $('realm').hidden = off;
  if (off || (due -= dt) > 0) return;
  due = 0.5;
  const n = people(),
    [how, icon] = face(mood()),
    lack = missing(),
    html =
      svg(icon, 28) +
      `${svg(PERSON[1], 22)}<b>${n}</b>${svg(COIN[1], 22)}<b>${Math.floor(realm.purse)}</b>` +
      (lack.length ? `<hr>${lack.map((k) => svg(WANTS[k][1], 24)).join('')}` : ''),
    says = `${how}. ${PERSON[0]}: ${n}. ${COIN[0]}: ${Math.floor(realm.purse)}.${lack.length ? ` They miss: ${lack.map((k) => WANTS[k][0].toLowerCase()).join(', ')}.` : ''}`;
  if (html !== shown) {
    $('state').innerHTML = shown = html;
    $('state').title = $('state').ariaLabel = says;
  }
  if ($('stats').hidden) return;
  const { comes, goes } = budget(),
    net = Math.round(comes - goes);
  write(
    $('how').querySelector<HTMLElement>('.say')!,
    `${svg(icon, 46)}<div><h2>${how}</h2><p>${n} people${idle ? `, ${idle} without work` : ''} · ${coins(Math.floor(realm.purse))}, ${net < 0 ? '−' : '+'}${Math.abs(net)} a day</p></div>`,
  );
  write($('facts'), facts());
  write($('rest'), whole ? `Less${svg(UP, 18)}` : `All needs, and the tax${svg(DOWN, 18)}`);
  $('rest').setAttribute('aria-expanded', String(whole));
  $('every').hidden = !whole;
  if (!whole) return;
  write($('needed'), rest());
  const rate = $('rate') as HTMLInputElement,
    now = Math.round(realm.tax * 100);
  if (+rate.value !== now) rate.value = String(now);
  // green for as much as they do not mind
  rate.style.setProperty('--fair', Math.min(100, (fair() / MOST_TAX) * 100).toFixed(0) + '%');
  $('tax').querySelector('b')!.textContent = now + ' %';
}
