import { clamp } from '../core/math';
import type { Matrix4 } from 'three/webgpu';
import type { House } from '../core/types';
import * as D from './details';
import { climbs, panes, perches } from './fittings';
import { P, RY, T, any, begin, clear, faces, ground, mul, now, spot, type Face } from './kit';
import { setBorn } from './parts';
import { edge, offSide, onSide, type Plan, type Side } from './plan';
import { leanRoof, roof } from './roof';
import {
  BAKERY,
  BARN,
  CHAPEL,
  FISHER,
  FLORIST,
  INN,
  JOINER,
  MILL,
  POTTER,
  PUB,
  SHOP,
  SMITHY,
  WEAVER,
} from '../core/uses';
import { alongGallery, annex, broken, floorAt, steps, tavern } from './forms';
import { roofed } from './shape';
import { FH, type Wall } from './style';
import { look } from './looks';
import { crown, stack } from './marks';
import { trade } from './trade';
import { PASS_TOP, storey, type Gaps } from './walls';

interface Window extends D.WindowOptions {
  s: Side;
  f: number;
  u: number;
  y: number;
  w: number;
  h: number;
}

/** What suits each trade, on the ground floor and above it, in every building style */
const FIT: Partial<Record<number, Record<'tale' | 'stone' | 'norse', [low: Wall, high: Wall]>>> = {
  [SHOP]: { tale: ['stone', 'timber'], stone: ['stone', 'plaster'], norse: ['logs', 'planks'] },
  [PUB]: { tale: ['stone', 'timber'], stone: ['stone', 'timber'], norse: ['stone', 'logs'] },
  [BAKERY]: { tale: ['patchy', 'plaster'], stone: ['patchy', 'plaster'], norse: ['stone', 'planks'] },
  [SMITHY]: { tale: ['stone', 'planks'], stone: ['stone', 'stone'], norse: ['stone', 'logs'] },
  [MILL]: { tale: ['stone', 'planks'], stone: ['stone', 'stone'], norse: ['stone', 'planks'] },
  [FISHER]: { tale: ['stone', 'planks'], stone: ['stone', 'planks'], norse: ['planks', 'planks'] },
  [FLORIST]: { tale: ['plaster', 'timber'], stone: ['patchy', 'plaster'], norse: ['planks', 'planks'] },
  [WEAVER]: { tale: ['patchy', 'timber'], stone: ['stone', 'plaster'], norse: ['logs', 'planks'] },
  [POTTER]: { tale: ['patchy', 'plaster'], stone: ['patchy', 'stone'], norse: ['stone', 'planks'] },
  [INN]: { tale: ['stone', 'timber'], stone: ['stone', 'plaster'], norse: ['logs', 'logs'] },
  [JOINER]: { tale: ['planks', 'planks'], stone: ['stone', 'planks'], norse: ['logs', 'planks'] },
};
/** What each floor is made of */
function materials(p: Plan): Wall[] {
  const { style } = now,
    r = spot(1);
  if (p.kind === 'barn' || p.kind === 'shed')
    return Array<Wall>(p.n).fill(style.name === 'stone' && r() < 0.6 ? 'stone' : 'planks');
  // a chapel is built to last
  if (p.use === CHAPEL && style.name !== 'norse') return Array<Wall>(p.n).fill('stone');
  let low = any(style.low, r),
    high = any(style.high, r),
    top = any(style.high, r);
  const fit = FIT[p.use]?.[style.name];
  // a trade in a house of one floor shows what the rest of it would have been, unless there is fire in it
  if (fit)
    [low, high, top] = [
      p.n > 1 || [SMITHY, BAKERY, POTTER, MILL].includes(p.use) ? fit[0] : fit[p.use === FISHER ? 1 : 0],
      fit[1],
      fit[1],
    ];
  else if (p.shape === 'stepped') low = high = top = 'stone';
  else if (p.shape === 'turret' && style.name === 'tale') low = 'stone';
  else if (p.shape === 'gambrel' && style.name === 'tale') [low, high, top] = ['planks', 'planks', 'planks'];
  // it stands on posts, so what is above is light
  else if (p.shape === 'arcade' && style.name === 'stone') high = top = 'plaster';
  else if (p.shape === 'arcade' && style.name === 'tale') [low, high, top] = ['stone', 'timber', 'timber'];
  if (p.pass && style.name !== 'norse') low = 'stone';
  if (p.stilts && low !== 'logs') low = 'planks';
  // the storey under the roof may be of something else
  return Array.from({ length: p.n }, (_, f) => (f === 0 ? low : f === p.n - 1 && p.n > 2 ? top : high));
}

/** How the windows of a side are spread */
function spread(len: number, seed: number) {
  const n = Math.max(1, Math.floor((len - 0.5) / 1.35)),
    r = spot(300, seed),
    how = r();
  if (n === 1) return [{ u: 0, w: len > 2.4 && how < 0.4 ? 0.95 : 0.56 }];
  // wide ones, further apart
  if (how < 0.3 && n > 2)
    return Array.from({ length: n - 1 }, (_, i) => ({ u: ((i + 0.5) / (n - 1) - 0.5) * len, w: 0.95 }));
  // pairs
  if (how < 0.5 && n > 3)
    return Array.from({ length: Math.floor(n / 2) }, (_, i) => {
      const u = ((i + 0.5) / Math.floor(n / 2) - 0.5) * len;
      return [u - 0.42, u + 0.42];
    })
      .flat()
      .map((u) => ({ u, w: 0.56 }));
  return Array.from({ length: n }, (_, i) => ({ u: ((i + 0.5) / n - 0.5) * len, w: 0.56 }));
}

/** `lod` 0 lays every stone and tile, 1 paints them on flat walls and roofs, 2 keeps only the shape and colours. */
export function house(h: House, p: Plan, lod = 0) {
  begin(h, p, lod);
  setBorn(h.born, h.y);
  const { style, m, r } = now,
    { odds } = style,
    { w, d, n } = p,
    barn = p.kind === 'barn',
    walls = materials(p),
    shutters = r() < odds.shutter,
    holy = p.use === CHAPEL,
    flowers = r() < odds.flowers || p.use === FLORIST,
    /** floors reach out over the one below, but not far up */
    grow = (f: number) => (barn || p.shape === 'turret' || p.wing?.tall ? 0 : style.jetty * 2 * Math.min(f, 2)),
    /** the walls of a floor, which may reach out over open ground */
    box = (f: number) => {
      const b = floorAt(p, f);
      return { m: b.m, w: b.w + grow(f), d: b.d + grow(f) };
    },
    passGap = (s: Side) =>
      p.pass && p.pass.axis === s % 2 ? { u: s === 0 || s === 3 ? p.pass.u : -p.pass.u, w: p.pass.w } : null;

  // every opening first, so that walls can be laid around them
  const windows: Window[] = [],
    /** the gable of a porch stands before the window over it */
    hides = p.porch && style.rise[1] > 0.8 ? p.doors[0] : undefined;
  /** where the side of a wing covers the end of the house */
  const covered = (s: Side, u: number) => {
    const q = p.wing;
    if (!q || q.s === s) return false;
    const [x, z] = offSide(s, u, edge(p, s)),
      [a, out] = onSide(q.s, x, z);
    return Math.abs(a - q.u) < q.w / 2 + 0.1 && out > edge(p, q.s) - 1.9;
  };
  for (let s = 0; s < 4; s++)
    for (let f = 0; f < n; f++) {
      const len = s % 2 ? box(f).d : box(f).w;
      if (barn && r() < 0.5) continue;
      let all = spread(len, s * 9 + (f ? 1 : 0));
      // those of a chapel are in the middle between its buttresses
      if (holy && s % 2 === (p.ridge ? 1 : 0)) {
        const bays = Math.max(1, Math.floor((len - 0.5) / 1.35)),
          mid = (u: number) => (clamp(Math.floor((u / len + 0.5) * bays), 0, bays - 1) + 0.5) / bays - 0.5;
        all = [...new Set(all.map((o) => mid(o.u)))].map((u) => ({ u: u * (len - 0.3), w: 0.56 }));
      }
      for (const q of all) {
        if (f === 1 && hides?.[0] === s && Math.abs(hides[1] - q.u) < 0.6) continue;
        const half = q.w / 2 + 0.2,
          hit = (u: number, w: number) => Math.abs(u - q.u) < half + w / 2;
        if (f === 0 && p.doors.some((o) => o[0] === s && hit(o[1], barn ? 1.7 : 1.1))) continue;
        const gap = passGap(s);
        if (f === 0 && gap && hit(gap.u, gap.w + 0.35)) continue;
        if (p.wing?.s === s && hit(p.wing.u, p.wing.w)) continue;
        if (covered(s, q.u)) continue;
        if (p.shut.some((o) => o.s === s && f >= o.from && f <= o.to && Math.abs(o.u - q.u) < o.half + half)) continue;
        if (f === 1 && p.gallery?.s === s && Math.abs(q.u - p.gallery.u) < 0.8 + q.w / 2) continue;
        if (f === 0 && (p.lean === s || p.wheel?.s === s)) continue;
        if (f > 0 && p.oriel?.s === s && hit(p.oriel.u, 1.4)) continue;
        if (f === 1 && p.balcony === s && Math.abs(q.u) < 0.8 + q.w / 2) continue;
        windows.push({
          s,
          f,
          u: q.u,
          y: f * FH + (holy ? 1.02 : 1.1),
          w: holy ? 0.44 : q.w,
          h: holy ? 0.95 : f ? 0.8 : 0.76,
          pointed: holy,
          shutters: shutters && !holy && q.w < 0.7 && len / Math.max(1, Math.floor(len / 1.35)) > 1.3,
          flowers: flowers && !holy && (r() < 0.6 || p.use === FLORIST),
        });
      }
    }
  // an oven or a hearth stands against the wall
  const hot =
    p.stall &&
    (p.use === SMITHY
      ? p.stall.u - 0.75
      : (p.use === BAKERY || p.use === POTTER) && !p.beside
        ? p.stall.u + 1.3
        : null);
  if (hot !== null)
    for (let i = windows.length; i--;) {
      const o = windows[i]!;
      if (!o.f && o.s === p.stall!.s && Math.abs(o.u - hot) < 0.95) windows.splice(i, 1);
    }
  const frame = style.name === 'stone' ? 0.24 : 0.14;
  for (let f = 0; f < n; f++) {
    const gaps: Gaps = {};
    for (const o of windows)
      if (o.f === f)
        (gaps[o.s] ??= []).push({
          u: o.u,
          y: o.y + (holy ? 0.1 : 0),
          w: o.w + frame,
          h: o.h + frame + (holy ? 0.2 : 0),
        });
    if (f === 0) {
      for (const [s, u] of p.doors) (gaps[s] ??= []).push({ u, y: 0.8, w: barn && s === p.front ? 1.9 : 1.12, h: 1.8 });
      for (let s = 0; s < 4; s++) {
        const g = passGap(s);
        if (g)
          (gaps[s] ??= []).push({
            u: g.u,
            y: PASS_TOP / 2 - 0.3,
            w: g.w,
            h: PASS_TOP + 0.6,
            arch: walls[0] === 'stone',
          });
      }
    }
    // the doors out to a balcony, and those along a gallery
    if (f === 1)
      for (const [s, u] of [
        [p.gallery?.s, p.gallery?.u],
        [p.balcony, 0],
      ])
        if (s !== undefined && s >= 0) (gaps[s] ??= []).push({ u: u!, y: FH + 0.8, w: 1.12, h: 1.7 });
    if (f && p.shape === 'gallery')
      for (const o of alongGallery(faces(m, w, d)[p.beside!.s]!.len))
        (gaps[p.beside!.s] ??= []).push(
          o.door ? { u: o.u, y: f * FH + 0.8, w: 1.12, h: 1.7 } : { u: o.u, y: f * FH + 1.05, w: 0.64, h: 0.84 },
        );
    const b = box(f);
    storey(walls[f]!, b.m, b.w, b.d, f * FH, (f + 1) * FH, gaps, {
      foot: f || p.stilts ? 0 : p.base,
      pass: f ? null : p.pass,
      over: grow(f) > grow(f - 1) && f > 0,
    });
  }
  const at = (f: number): Face[] => faces(box(f).m, box(f).w, box(f).d),
    low = at(0),
    high = at(n - 1);
  panes.set(
    h.s,
    windows
      .filter(() => !holy)
      .flatMap((o) => {
        const g = at(o.f)[o.s]!.m;
        if (!clear(g, o.u, o.y, 0.6)) return [];
        const e = mul(g, T(o.u, o.y, 0)).elements;
        return [{ x: e[12]!, y: e[13]!, z: e[14]!, nx: e[8]!, nz: e[10]!, f: o.f, h: o.h, flowers: !!o.flowers }];
      }),
  );
  for (const o of windows) D.windowAt(at(o.f)[o.s]!.m, o.u, o.y, o.w, o.h, o);

  if (p.pass) portal(p, low);
  if (p.stilts) stilts(p, low);
  for (const s of p.decks) {
    const long = low[s]!.len + 0.6,
      door = p.doors.some((q) => q[0] === s);
    if (clear(low[s]!.m, 0, 0.3, 1)) D.deck(low[s]!.m, 0, 0.02, long, 1.5, { posts: true, rail: !door });
  }
  for (const [s, u] of p.doors) {
    const g = low[s]!.m;
    D.doorAt(g, u, 0, !p.decks.includes(s), barn && s === p.front ? 1.6 : 0.82);
  }
  // a way into the cellar where the ground falls away
  if (p.base > 2.3 && !p.stilts) {
    const s = [0, 1, 2, 3]
      .filter((q) => !p.doors.some((o) => o[0] === q))
      .sort((a, b) => ground(low[a]!.m, 0, 0.5) - ground(low[b]!.m, 0, 0.5))[0];
    if (s !== undefined && ground(low[s]!.m, 0, 0.5) < -1.7)
      D.doorAt(low[s]!.m, 0, ground(low[s]!.m, 0, 0.5) + 0.05, false);
  }

  // the main roof
  const own = p.shape === 'gambrel' || p.shape === 'stepped';
  const attic = !p.hip && p.rise > 1.3 && !barn && p.use !== CHAPEL && !own ? p.rise * 0.32 : undefined;
  const under = floorAt(p, n - 1, roofed(p.shape)),
    W = under.w + grow(n - 1),
    K = under.d + grow(n - 1),
    top = n * FH,
    rf = p.ridge ? mul(under.m, RY(Math.PI / 2)) : under.m,
    [along, across] = p.ridge ? [K, W] : [W, K],
    surface =
      p.shape === 'gambrel'
        ? null
        : roof(rf, along, across, top, { rise: p.rise, hip: p.hip, window: attic, end: own ? 0 : undefined }),
    reach = across / 2 + style.eave;
  if (!surface) broken(p, rf, along, across, top, barn);
  if (p.shape === 'stepped') steps(p, rf, along, across, top);
  annex(p, low, walls, top);
  if (p.use === PUB) tavern(p, low[p.wing?.s ?? p.front]!.m, top);
  for (const q of p.dormers) {
    // where the front of the dormer stands on the roof
    const t = Math.min(0.78, (across / 2 - 0.15) / reach),
      g = q.e > 0 ? rf : mul(rf, RY(Math.PI));
    if (surface) D.dormer(g, q.e * q.u, surface(t) + 0.02, t * reach);
    else D.dormer(g, q.e * q.u, top + 0.35, across / 2 + 0.3);
  }
  if (p.chimney && p.shape !== 'oven') {
    const [x, z, y] = p.chimney;
    if (!stack(m, p, x, z, top - 0.1, y))
      D.chimneyAt(m, x, z, top - (style.name === 'stone' && !p.hip ? 0.1 : -0.3), y);
  }
  climbs.delete(h.s);
  perches.delete(h.s);
  if (surface && !barn && !holy) {
    const at3 = (u: number, y: number, v: number): [number, number, number] => {
      const e = mul(rf, T(u, y, v)).elements;
      return [e[12]!, e[13]!, e[14]!];
    };
    const c = p.chimney && p.shape !== 'oven' ? p.chimney : null,
      e = c ? mul(rf.clone().invert(), m, T(c[0], 0, c[1])).elements : null,
      [u, v] = e ? [e[12]!, e[14]!] : [-1, 0];
    if (!p.hip && !p.wing?.tall) {
      const [x, y, z] = at3((u > 0 ? -1 : 1) * (along / 2 - 0.2), surface(0) - 0.02, 0);
      if (clear(rf, (u > 0 ? -1 : 1) * (along / 2 - 0.2), surface(0) + 0.4, 0)) perches.set(h.s, { x, y, z });
    }
    if (c && Math.abs(v) < reach - 0.8 && Math.abs(u) < along / 2 + 0.1)
      for (const q of Math.abs(v) > 0.1 ? [Math.sign(v)] : [1, -1]) {
        const side = q > 0 ? (p.ridge ? 1 : 0) : p.ridge ? 3 : 2,
          out = Math.abs(v) + 0.55,
          uu = Math.max(-along / 2 + 0.3, Math.min(along / 2 - 0.3, u));
        if (
          [p.lean, p.beside?.s, p.wing?.s, p.wheel?.s, p.gallery?.s, p.balcony].includes(side) ||
          p.decks.includes(side)
        )
          continue;
        if (p.dormers.some((o) => o.e === q && Math.abs(q * o.u - uu) < 0.95)) continue;
        const ts = [0.97, 0.7, 0.4, 0].map((k) => out / reach + (0.97 - out / reach) * k).sort((a, b) => b - a),
          path = ts.map((t) => at3(uu, surface(t) + 0.02, q * t * reach));
        if (!ts.every((t) => clear(rf, uu, surface(t) + 0.6, q * t * reach))) continue;
        const o = mul(rf, RY(q > 0 ? 0 : Math.PI)).elements,
          k = mul(m, T(c[0], c[2] + 0.4, c[1])).elements;
        climbs.set(h.s, { path, nx: o[8]!, nz: o[10]!, top: [k[12]!, k[13]!, k[14]!] });
        break;
      }
  }
  crown(p, rf, along, top);
  look(
    p,
    low,
    surface && { rf, along, reach, high: surface },
    lod ? 0 : style.sag * Math.min(1.4, along / 3.5) * (1 - p.hip * 0.7),
  );
  const ends = faces(under.m, W, K);
  if (attic)
    for (const s of p.ridge ? [0, 2] : [1, 3])
      if ((p.shape !== 'loft' || s !== p.beside!.s) && !(p.wing?.s === s && Math.abs(p.wing.u) < p.wing.w / 2 + 0.3))
        gableWindow(ends[s]!.m, top + attic, 0.42, 0.5);
  if (barn) for (const s of p.ridge ? [0, 2] : [1, 3]) hatch(high[s]!.m, top);

  if (p.use > 1) trade(p, low, rf, along, across, top, n > 1 ? at(1) : undefined);
  if (p.wing) wing(p, walls, flowers);
  if (p.lean >= 0) D.leanTo(low[p.lean]!.m, low[p.lean]!.len);
  if (p.oriel) D.orielAt(at(Math.min(1, n - 1))[p.oriel.s]!.m, p.oriel.u, FH);
  if (p.balcony >= 0) balcony(p, at(1)[p.balcony]!);
  if (p.wheel) {
    const g = low[p.wheel.s]!.m,
      size = 1.25;
    // the paddles just reach into the water
    P(g, 'wheel', p.wheel.u, p.wheel.y + size - 0.28, 0.62, size, size, 0.72, '#7a5636');
    P(g, 'box', p.wheel.u, p.wheel.y + size - 0.28, 0.3, 0.22, 0.22, 1.5, style.wood);
  }
  life(p, low, windows);
}

function portal(p: Plan, low: Face[]) {
  const { style, lod } = now;
  for (const s of p.pass!.axis ? [1, 3] : [0, 2]) {
    const g = low[s]!.m,
      u = s === 0 || s === 3 ? p.pass!.u : -p.pass!.u,
      half = p.pass!.w / 2;
    if (style.name === 'norse') {
      for (const e of [-1, 1]) {
        P(g, 'stone', u + e * half, 0.8, 0.05, 0.2, 1.9, 0.26, style.trim);
        P(g, 'stone', u + e * (half - 0.25), PASS_TOP - 0.25, 0.05, 0.72, 0.12, 0.16, style.wood, 0, 0, e * 0.8);
      }
      P(g, 'stone', u, PASS_TOP + 0.05, 0.05, p.pass!.w + 0.5, 0.24, 0.28, style.trim);
      continue;
    }
    if (lod) {
      P(g, 'box', u, PASS_TOP + 0.02, 0.08, p.pass!.w + 0.4, 0.2, 0.2, style.stone[2]!);
      continue;
    }
    const r = spot(310 + s),
      n = 11,
      y = PASS_TOP - half;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * (i + 0.5)) / n;
      P(
        g,
        'block',
        u + Math.cos(a) * (half + 0.1),
        y + Math.sin(a) * (half + 0.1),
        0.06,
        0.3,
        0.25,
        0.32,
        any(style.stone, r),
        0,
        0,
        a,
        1.08,
      );
    }
    for (const e of [-1, 1])
      for (let i = 0; i < Math.floor(y / 0.27) + 1; i++)
        P(
          g,
          'block',
          u + e * (half + 0.1),
          y - 0.14 - i * 0.27,
          0.06,
          i % 2 ? 0.26 : 0.36,
          0.25,
          0.3,
          any(style.stone, r),
          0,
          0,
          0,
          1.05,
        );
  }
}

function stilts(p: Plan, low: Face[]) {
  const { style, lod } = now;
  P(now.m, 'box', 0, -0.12, 0, p.w + 0.3, 0.22, p.d + 0.3, style.wood);
  for (const f of low) {
    const k = Math.max(1, Math.round(f.len / (lod ? 2.6 : 1.3)));
    for (let i = 0; i < k; i++) {
      const u = (i / k - 0.5) * (f.len - 0.2),
        g = Math.min(-0.3, ground(f.m, u, -0.1));
      P(f.m, 'trunk', u, g / 2 - 0.15, -0.1, 0.27, -g + 0.3, 0.27, style.wood);
      if (!lod) P(f.m, 'stone', u + 0.35, -0.5, -0.1, 0.1, 0.8, 0.1, style.wood, 0, 0, -0.85);
    }
  }
}

/** A loading door under the ridge of a barn, with its hoist */
function hatch(g: Matrix4, top: number) {
  const { style } = now;
  if (!clear(g, 0, top + 0.6, 0.2)) return;
  P(g, 'box', 0, top + 0.62, 0.06, 0.92, 1, 0.1, now.door);
  for (const e of [-1, 1]) P(g, 'box', 0, top + 0.62, 0.12, 1.24, 0.08, 0.03, style.trim, 0, 0, e * 0.82);
  P(g, 'stone', 0, top + 1.3, 0.35, 0.12, 0.14, 0.9, style.wood);
}

/** A window under a ridge, in front of the boards and beams there */
const gableWindow = (m: Matrix4, y: number, w: number, h: number) =>
  D.windowAt(now.lod ? m : mul(m, T(0, 0, now.style.name === 'stone' ? 0 : 0.06)), 0, y, w, h);

function wing(p: Plan, walls: Wall[], flowers: boolean) {
  // a little narrower than planned, or its side would lie in the end of the house and flicker
  const q = { ...p.wing!, w: p.wing!.w - 0.05 },
    { style } = now,
    f = faces(now.m, p.w, p.d)[q.s]!,
    /** the wing reaches a little into the house, so its roof meets the main one */
    deep = 1.4,
    ext = q.out + deep,
    // and its logs are never quite level with those of the house
    g = mul(f.m, T(q.u, 0.008, q.out - ext / 2)),
    n = p.n + (q.tall ? 1 : 0),
    grow = (i: number) => (q.tall ? 0 : style.jetty * 2 * Math.min(i, 2)),
    // the part that is higher than the house goes all the way through it
    through = q.s % 2 ? p.w : p.d,
    wide = q.w > 2.4 ? 1.1 : 0.9;
  for (let i = 0; i < n; i++) {
    const y = i * FH + 1.1;
    if (i === p.n) {
      const long = through + q.out,
        t = mul(f.m, T(q.u, 0.008, q.out - long / 2)),
        rise = Math.min(2.4, q.w * 0.9),
        // the outer side, where there is no roof against it
        side = q.u > 0 ? 1 : 3,
        // no window there when that is in the gable of the house
        lit = p.hip || p.ridge !== (q.s % 2 ? 1 : 0) || Math.abs(q.u) + q.w / 2 < f.len / 2 - 0.3;
      storey(walls[i - 1]!, t, q.w, long, i * FH, (i + 1) * FH, {
        0: [{ u: 0, y, w: wide + 0.24, h: 1 }],
        ...(lit && { [side]: [{ u: 0, y, w: 0.76, h: 1 }] }),
      });
      for (const [s, k] of [
        [0, wide],
        [side, lit ? 0.56 : 0],
      ] as const)
        if (k) D.windowAt(faces(t, q.w, long)[s]!.m, 0, y, k, 0.84, { flowers });
      roof(mul(t, RY(-Math.PI / 2)), long, q.w, n * FH, { rise, window: rise * 0.34 });
      gableWindow(faces(t, q.w, long)[0]!.m, n * FH + rise * 0.34, 0.4, 0.48);
      return;
    }
    storey(
      walls[i]!,
      g,
      q.w + grow(i),
      ext + grow(i),
      i * FH,
      (i + 1) * FH,
      { 0: [{ u: 0, y, w: wide + 0.24, h: 1 }] },
      { foot: i ? 0 : p.base, over: i > 0 && grow(i) > grow(i - 1) },
    );
    D.windowAt(faces(g, q.w + grow(i), ext + grow(i))[0]!.m, 0, y, wide, 0.84, { flowers: flowers && i === n - 1 });
  }
  const W = q.w + grow(n - 1),
    E = ext + grow(n - 1),
    rise = Math.min(p.rise * 0.94, W * (style.rise[0] + style.rise[1]) * 0.52),
    // long enough for its ridge to run into the main roof
    span = p.ridge === (q.s % 2 ? 1 : 0) ? (q.s % 2 ? p.w : p.d) : 3,
    back = Math.min(span / 2 + q.out - 0.1, E + 1.6);
  roof(mul(g, T(0, 0, E / 2 - back / 2), RY(-Math.PI / 2)), back, W, n * FH - 0.04, {
    rise,
    one: true,
    sag: 0.02,
    window: rise * 0.34,
  });
  gableWindow(faces(g, W, E)[0]!.m, n * FH + rise * 0.34, 0.4, 0.48);
}

function balcony(p: Plan, f: Face) {
  const { style } = now,
    gallery = style.name === 'norse',
    w = gallery ? f.len : Math.min(2.6, f.len - 0.3);
  if (!clear(f.m, 0, FH + 0.4, 0.8)) return;
  // a door out to it
  D.doorAt(f.m, 0, FH + 0.05, false);
  D.deck(f.m, 0, FH + 0.05, w, 0.95, { rail: true, braces: true });
  if (!gallery) return;
  for (const e of [-1, 0, 1]) P(f.m, 'stone', e * (w / 2 - 0.07), FH + 1, 0.92, 0.12, 1.85, 0.12, style.wood);
  if (p.n > 2 || (p.ridge ? p.balcony % 2 === 0 : p.balcony % 2 === 1))
    leanRoof(f.m, w + 0.3, 0.95, FH * 2 + 0.12, FH * 2 - 0.18);
}

/** What people have put around the house. It depends on whether it stands in a crowd or on its own. */
function life(p: Plan, low: Face[], windows: Window[]) {
  const { style, lod, h } = now,
    { odds } = style,
    r = spot(400),
    [ds, du] = p.doors[0] ?? [-1, 0],
    front = low[Math.max(0, ds)]!;
  const passing = p.pass?.axis === ds % 2;
  if (
    ds >= 0 &&
    p.porch &&
    !p.decks.includes(ds) &&
    !p.wing &&
    p.balcony !== ds &&
    !passing &&
    p.kind !== 'barn' &&
    clear(front.m, du, 1, 1.2)
  )
    D.porch(front.m, du);
  if (p.garden >= 0) D.garden(low[p.garden]!.m, low[p.garden]!.len);
  if (r() < odds.ivy + (p.mossy ? 0.3 : 0)) {
    const s = Math.floor(r() * 4),
      f = low[s]!,
      u = (r() < 0.5 ? -1 : 1) * (f.len / 2 - 0.55),
      free =
        !p.doors.some((o) => o[0] === s && Math.abs(o[1] - u) < 1.1) &&
        !(p.pass?.axis === s % 2) &&
        s !== p.lean &&
        s !== p.wheel?.s &&
        s !== p.wing?.s;
    if (free && !p.stilts)
      D.ivy(f.m, u, 0, 1.1, style.jetty ? 1.8 : Math.min(p.n * FH, 1.8 + r() * 2), style.name === 'stone' || r() < 0.4);
  }
  if (lod || p.stilts) return;
  const free = (s: Side, u: number, half = 0.4) =>
    !p.doors.some((o) => o[0] === s && Math.abs(o[1] - u) < half + 0.75) &&
    !(p.pass?.axis === s % 2) &&
    ![p.lean, p.garden, p.stall?.s, p.wheel?.s, p.wing?.s, ...p.decks].includes(s) &&
    clear(low[s]!.m, u, 0.4, 0.6) &&
    Math.abs(ground(low[s]!.m, u, 0.6)) < 0.35;
  if (p.busy && !p.use && ds >= 0 && !passing) {
    const e = du > 0 ? -1 : 1;
    if (r() < 0.6 && p.n > 1) D.sign(front.m, du + e * 0.95);
    D.wallLamp(front.m, du - e * 0.72, 1.45);
    const shop = windows.find((o) => o.s === ds && o.f === 0);
    if (shop && r() < 0.5) D.awning(front.m, shop.u, shop.w + 0.5);
  }
  for (let s = 0; s < 4; s++) {
    const f = low[s]!,
      u = (r() < 0.5 ? 1 : -1) * (f.len / 2 - 0.65),
      what = r();
    if (!free(s, u)) continue;
    if (what < 0.25) D.barrel(f.m, u, 0.45);
    else if (what < 0.5 && !p.busy) D.woodpile(f.m, u);
    else if (what < 0.85) D.bush(f.m, u, 0.4, h.s % 2 === 0);
  }
}
