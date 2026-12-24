/**
 * A panel for trying numbers by hand, only where the address ends in `#dev`. It is for working on the game, so it has
 * words in it, unlike the rest. What is set is kept, and can be copied to be put in the code.
 */
export interface Knob {
  name: string;
  min: number;
  max: number;
  step: number;
  get(): number;
  set(v: number): void;
}
const KEY = 'lysningen-dev';
/** What was set by hand, each with the default it was set against. Older ones are the number alone. */
const kept = (): Record<string, Record<string, number | [number, number]>> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
};

export function devPanel(groups: Record<string, Knob[]>) {
  const saved = kept(),
    first: Record<string, Record<string, number>> = {};
  for (const [g, knobs] of Object.entries(groups)) {
    first[g] = {};
    for (const k of knobs) {
      first[g]![k.name] = k.get();
      const v = saved[g]?.[k.name];
      // a number set against an older default is dropped, so a new default is seen
      if (typeof v === 'number') k.set(v);
      else if (v && v[1] === k.get()) k.set(v[0]);
    }
  }
  const box = document.createElement('div');
  box.style.cssText =
    'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:50;background:#f3e9d2ee;color:#3b2a1a;' +
    'font:12px/1.3 system-ui,sans-serif;border:1px solid #8a6a43;border-radius:8px;padding:6px 8px;' +
    'max-height:80vh;overflow:auto;min-width:260px;box-shadow:0 2px 8px #0004';
  const head = document.createElement('div'),
    pick = document.createElement('select'),
    open = document.createElement('button'),
    reset = document.createElement('button'),
    copy = document.createElement('button'),
    body = document.createElement('div');
  head.style.cssText = 'display:flex;gap:6px;align-items:center';
  pick.innerHTML = Object.keys(groups)
    .map((g) => `<option>${g}</option>`)
    .join('');
  open.textContent = '▾';
  reset.textContent = 'reset';
  copy.textContent = 'copy';
  head.append(open, pick, reset, copy);
  box.append(head, body);
  document.body.append(box);
  const store = () => {
    const all = kept();
    for (const [g, knobs] of Object.entries(groups))
      all[g] = Object.fromEntries(
        knobs.filter((k) => k.get() !== first[g]![k.name]).map((k) => [k.name, [k.get(), first[g]![k.name]!]]),
      );
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch {
      /* not kept */
    }
  };
  const show = () => {
    body.innerHTML = '';
    for (const k of groups[pick.value] ?? []) {
      const row = document.createElement('label'),
        name = document.createElement('span'),
        input = document.createElement('input'),
        value = document.createElement('span');
      row.style.cssText = 'display:grid;grid-template-columns:70px 1fr 52px;gap:6px;align-items:center;margin-top:4px';
      name.textContent = k.name;
      Object.assign(input, { type: 'range', min: k.min, max: k.max, step: k.step, value: k.get() });
      const say = () => (value.textContent = String(+k.get().toFixed(4)));
      say();
      input.oninput = () => {
        k.set(+input.value);
        say();
        store();
      };
      row.append(name, input, value);
      body.append(row);
    }
  };
  pick.onchange = show;
  open.onclick = () => {
    body.hidden = !body.hidden;
    open.textContent = body.hidden ? '▸' : '▾';
  };
  reset.onclick = () => {
    for (const k of groups[pick.value] ?? []) k.set(first[pick.value]![k.name]!);
    store();
    show();
  };
  copy.onclick = () => {
    const text = JSON.stringify(
      Object.fromEntries((groups[pick.value] ?? []).map((k) => [k.name, +k.get().toFixed(4)])),
    );
    void navigator.clipboard?.writeText(text).catch(() => {});
    copy.textContent = 'copied';
    setTimeout(() => (copy.textContent = 'copy'), 1200);
  };
  // keys and clicks here are not the game's
  for (const e of ['pointerdown', 'wheel', 'keydown'])
    box.addEventListener(e, (ev) => ev.stopPropagation(), { passive: true });
  show();
}
