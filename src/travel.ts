import { view } from './view';
import { unpackDay } from './clock';
import { unpackSky } from './weather';
import { clearest } from './core/outlook';
import { newLand } from './core/scenes';
import { st, unpack } from './core/village';
import { NEWER, VALLEY, land } from './core/wild';
import { forgetChunks } from './generators/build';
import { cs, ct, lim } from './input/camera';
import { forgetBeings } from './life/life';
import { lookAway } from './world/works';
import { renewBackdrop } from './render/backdrop';
import { draw } from './render/post';
import { forgetFields } from './render/fields';
import { forgetRocks } from './render/rocks';
import { cv, setLight, turnRain, turnSeason } from './render/stage';
import { modeOf, newSlot, picture, readBooks, readSave, saveNow, turnTo } from './save';
import { unpackGoods } from './life/goods';
import type { Mode } from './core/needs';
import { grader, regrade } from './quality';
import { calm, run } from './state';

/** A small picture of what is in view, for the menu */
export function photo() {
  const c = document.createElement('canvas'),
    [w, h] = [264, 176];
  c.width = w;
  c.height = h;
  // the picture is gone from the canvas once the browser has shown it, so draw it again
  draw(0);
  const k = Math.min(cv.width / w, cv.height / h);
  c.getContext('2d')!.drawImage(cv, (cv.width - w * k) / 2, (cv.height - h * k) / 2, w * k, h * k, 0, 0, w, h);
  picture(c.toDataURL('image/jpeg', 0.75));
}

/** Where to stand for a first look */
export function overlook() {
  const { houses } = st,
    mid = (k: 'x' | 'z') => (houses.length ? houses.reduce((s, h) => s + h[k], 0) / houses.length : 0),
    tall = view.w < view.h;
  Object.assign(ct, { x: mid('x'), z: mid('z') + 1, yaw: 0.55, pit: tall ? 0.7 : 0.6, d: tall ? 54 : 40 });
  if (!houses.length) Object.assign(ct, clearest((tall ? 0.24 : 0.2) * (land[0] === VALLEY ? 0.6 : 1), tall ? 60 : 66));
  lim();
  Object.assign(cs, ct);
}

/** Everything that was worked out from the old landscape is done over. */
function arrive() {
  grader.open();
  regrade();
  renewBackdrop();
  forgetRocks();
  forgetFields();
  forgetChunks();
  forgetBeings();
  lookAway();
  overlook();
  // glide the last bit in
  if (!calm) cs.d *= 1.35;
  setLight(true);
  turnSeason(Infinity);
  turnRain(Infinity);
  run.dirty = true;
  run.shadow = 3;
}
/** Leave this village on the shelf and go to another */
export function visit(id: number): boolean {
  const saved = readSave(id);
  if (!saved) return false;
  saveNow();
  turnTo(id);
  unpack(saved);
  unpackDay(saved.c?.day, saved.l);
  unpackSky(saved.c?.sky, saved.n, saved.k);
  arrive();
  unpackGoods(modeOf(id), readBooks(id));
  return true;
}
/** Leave this village on the shelf and start on empty land. No two are quite alike. */
export function settle(kind: number = VALLEY, name?: string, mode?: Mode) {
  saveNow();
  newSlot(name, mode);
  newLand([kind, NEWER + 1 + Math.floor(Math.random() * 1e5)]);
  unpackDay();
  unpackSky();
  arrive();
  unpackGoods(modeOf());
  saveNow();
}
