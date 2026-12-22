/**
 * The part of the page that is on the screen. It is all of it, except in a browser on a phone that asks for the desktop
 * site: that makes the page as wide as on a computer and shows its corner.
 */
export const view = { w: innerWidth, h: innerHeight };
/** The whole page is seen after all, only smaller */
let whole = false;
const PHONE = 600,
  root = document.documentElement;

function measure() {
  let w = innerWidth,
    h = innerHeight;
  const sides = [screen.width, screen.height].sort((a, b) => a - b) as [number, number],
    [wide, tall] = w > h ? [sides[1], sides[0]] : sides,
    cropped = !whole && sides[0] > 0 && sides[0] < PHONE && w > wide * 1.15;
  if (cropped) {
    if (h > tall) h = Math.round((h * wide) / w);
    w = wide;
  }
  view.w = w;
  view.h = h;
  root.classList.toggle('cropped', cropped);
  root.classList.toggle('slim', w <= 480);
  root.classList.toggle('slimmer', w <= 430);
  root.style.setProperty('--w', w + 'px');
  root.style.setProperty('--h', h + 'px');
}
measure();
// before anyone else hears of it
addEventListener('resize', measure, true);

// a finger moves as far on the page as on the screen, unless the page is shown smaller than it is
let from: PointerEvent | null = null;
addEventListener('pointerdown', (e) => void (from = e.isPrimary && e.pointerType === 'touch' ? e : null), true);
addEventListener(
  'pointermove',
  (e) => {
    if (!from || whole || e.pointerId !== from.pointerId || !root.classList.contains('cropped')) return;
    const page = Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY);
    if (page < 40) return;
    whole = Math.hypot(e.screenX - from.screenX, e.screenY - from.screenY) / page < 0.8;
    from = null;
    if (whole) dispatchEvent(new Event('resize'));
  },
  true,
);
