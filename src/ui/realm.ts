import { MOST_TAX } from '../core/needs';
import { mood, people, realm } from '../life/goods';
import { fair, missing } from '../life/troubles';
import { filming } from '../film/film';
import { saveBooks } from '../save';
import { COIN, PERSON, TAX, WANTS, face } from './goods';
import { svg } from './icons';

/** How they are, how many they are and what is in the purse, with the tax behind it. Only where that counts. */
const $ = (id: string) => document.getElementById(id)!;
let due = 0,
  shown = '';
/** The purse is closed when something else is looked at */
export function foldTax() {
  $('tax').hidden = true;
  $('state').setAttribute('aria-expanded', 'false');
}
export function startRealm() {
  $('tax').innerHTML =
    `<label title="${TAX[0]}">${svg(TAX[1], 32)}<input id="rate" aria-label="${TAX[0]}" type="range" min="0" max="${MOST_TAX * 100}" step="1"><b></b></label>`;
  const rate = $('rate') as HTMLInputElement;
  rate.oninput = () => {
    realm.tax = +rate.value / 100;
    due = 0;
  };
  rate.onchange = saveBooks;
  $('state').onclick = () => {
    $('tax').hidden = !$('tax').hidden;
    $('state').setAttribute('aria-expanded', String(!$('tax').hidden));
    due = 0;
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
    told = `${how}. ${PERSON[0]}: ${n}. ${COIN[0]}: ${Math.floor(realm.purse)}.${lack.length ? ` They miss: ${lack.map((k) => WANTS[k][0].toLowerCase()).join(', ')}.` : ''}`;
  if (html !== shown) {
    $('state').innerHTML = shown = html;
    $('state').title = $('state').ariaLabel = told;
  }
  if ($('tax').hidden) return;
  const rate = $('rate') as HTMLInputElement,
    now = Math.round(realm.tax * 100);
  if (document.activeElement !== rate || +rate.value !== now) rate.value = String(now);
  // green for as much as they do not mind
  rate.style.setProperty('--fair', Math.min(100, (fair() / MOST_TAX) * 100).toFixed(0) + '%');
  $('tax').querySelector('b')!.textContent = now + ' %';
}
