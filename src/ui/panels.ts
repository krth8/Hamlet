/**
 * Only one thing is unfolded at a time. Whatever opens tells it here, and the others fold away. Nothing in here knows
 * what the panels are, so that they need not know each other.
 */
export type Panel = 'sheet' | 'shelf' | 'village' | 'dials' | 'settings';
const folds = new Map<Panel, () => void>();
let now: Panel | null = null;

/** How a panel is put away. It has to do no harm when it is already. */
export const folding = (p: Panel, fold: () => void) => void folds.set(p, fold);
export function opened(p: Panel) {
  const was = now;
  now = p;
  if (was && was !== p) folds.get(was)?.();
}
/** It went away by itself */
export function closed(p: Panel) {
  if (now === p) now = null;
}
export const openNow = () => now;
/** Puts away what is open, unless it is this one. False when there was nothing. */
export function foldAll(but?: Panel) {
  const was = now;
  if (!was || was === but) return false;
  now = null;
  folds.get(was)?.();
  return true;
}
