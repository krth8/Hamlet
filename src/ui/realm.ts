import { MOST_TAX } from '../core/needs';
import { budget, mood, people, realm } from '../life/goods';
import { fair, makerOf, missing, needsNow, remedies, shortages, work } from '../life/troubles';
import { filming } from '../film/film';
import { saveBooks } from '../save';
import { count, named, percent, signOf, tile } from './about';
import { COIN, GOODS, PERSON, TAX, WANTS, face } from './goods';
import { TOOLS, svg } from './icons';

/**
 * How everybody is, on a button that opens all there is to know about the village: what they need, and what could be
 * built for it, what the workshops wait for, what comes in and goes out of the purse, and the tax. Only where it counts.
 */
const $ = (id: string) => document.getElementById(id)!;
let due = 0,
  shown = '',
  told = '';
/** what to do when something is chosen to be built */
type Build = (id: number) => void;
const builds = (ids: number[]) =>
  ids
    .map((id) => {
      const [name, icon] = signOf(id);
      return `<button data-build="${id}" aria-label="Build: ${name}" title="Build: ${name}">${svg(icon, 32)}</button>`;
    })
    .join('');
/** The needs, the worst first. A bar is as long as the need matters, and as full as it is met. */
function stats() {
  const { jobs, staff } = work(),
    { comes, goes } = budget(),
    lacks = shortages().slice(0, 6),
    net = Math.round(comes - goes);
  return (
    `<div class="line">${count(PERSON, people())}${count([`${TOOLS.craft[0]}: at work, of all there is work for`, GOODS.tools[1]], `${staff}/${jobs}`)}` +
    `${count([`In a day: ${Math.round(comes)} in tax, ${Math.round(goes)} in wages`, COIN[1]], (net > 0 ? '+' : '') + net)}</div>` +
    '<div class="needs">' +
    needsNow()
      .map(({ need, met, much }) => {
        const [name, icon] = WANTS[need],
          low = met < 0.7 && much > 0.25,
          full = percent(met);
        return (
          `<div ${named(`${name}, ${full} %`)}>${svg(icon, 28)}` +
          `<i class="${met < 0.45 ? 'low' : ''}" style="--n:${full}%;--much:${much.toFixed(2)}"></i></div>` +
          `<div class="for">${low ? builds(remedies(need)) : ''}</div>`
        );
      })
      .join('') +
    '</div>' +
    (lacks.length
      ? `<div class="line lacks">${lacks.map(({ good, n }) => `<span>${tile([`${GOODS[good][0]}, at ${n}`, GOODS[good][1]], undefined, true, 28)}${builds([makerOf(good)])}</span>`).join('')}</div>`
      : '')
  );
}
export function openStats(open = $('stats').hidden) {
  $('stats').hidden = !open;
  $('state').setAttribute('aria-expanded', String(open));
  due = 0;
}
export function startRealm(build: Build) {
  $('tax').innerHTML =
    `<label title="${TAX[0]}">${svg(TAX[1], 32)}<input id="rate" aria-label="${TAX[0]}" type="range" min="0" max="${MOST_TAX * 100}" step="1"><b></b></label>`;
  const rate = $('rate') as HTMLInputElement;
  rate.oninput = () => {
    realm.tax = +rate.value / 100;
    due = 0;
  };
  rate.onchange = saveBooks;
  $('state').onclick = () => openStats();
  $('facts').onclick = (e) => {
    const id = (e.target as Element).closest<HTMLElement>('[data-build]')?.dataset.build;
    if (id === undefined) return;
    openStats(false);
    build(+id);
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
  const all = stats();
  if (all !== told) $('facts').innerHTML = told = all;
  const rate = $('rate') as HTMLInputElement,
    now = Math.round(realm.tax * 100);
  if (+rate.value !== now) rate.value = String(now);
  // green for as much as they do not mind
  rate.style.setProperty('--fair', Math.min(100, (fair() / MOST_TAX) * 100).toFixed(0) + '%');
  $('tax').querySelector('b')!.textContent = now + ' %';
}
