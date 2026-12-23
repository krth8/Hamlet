import * as T from 'three/webgpu';
import { CELLS, N, SIDE, TILES, W, at, flow, opened } from '../core/grid';
import './fields';
import { askew, cob, drops, hAt, mAt, open, vn, wAt } from './glsl';
import { U, scene } from './stage';
import {
  type Bit,
  Discard,
  Fn,
  If,
  abs,
  attribute,
  cameraPosition,
  clamp,
  cross,
  dFdx,
  dFdy,
  dot,
  float,
  floor,
  fract,
  fwidth,
  length,
  max,
  min,
  mix,
  normalize,
  positionWorld,
  pow,
  reflect,
  select,
  sin,
  smoothstep,
  ss,
  step,
  vec2,
  vec3,
  vec4,
  func,
} from './tsl';
/** Large and small swirls that wind in and out of each other */
const froth: Bit = func('froth', 'float', { p: 'vec2' }, (p) => {
  const q = askew(p, 4.6).toVar();
  q.addAssign(sin(q.yx.mul(1.3).add(vec2(0, 2))).mul(0.45));
  const fine = askew(q, 2.3).toVar();
  return vn(q)
    .mul(0.62)
    .add(vn(fine).mul(0.26))
    .add(vn(askew(fine, 2.1)).mul(0.12))
    .sub(0.5)
    .mul(1.25)
    .add(0.5);
});
/** Waves: drifting noise on still water, and noise carried along by a stream */
const wv = Fn(([p, f]: Bit[]) => {
  const l = length(f).toVar(),
    w = float(0).toVar();
  If(l.lessThan(0.05), () => {
    w.assign(
      vn(askew(p, 2.3).add(U.t.mul(0.3)))
        .mul(0.6)
        .add(vn(askew(askew(p, 5.1)).sub(U.t.mul(0.45))).mul(0.4)),
    );
  }).Else(() => {
    const a = fract(U.t.mul(0.45)).toVar(),
      b = fract(U.t.mul(0.45).add(0.5)),
      g = f.mul(2.4).toVar();
    w.assign(mix(froth(p.sub(g.mul(a))), froth(p.sub(g.mul(b)).add(17)), abs(a.mul(2).sub(1))));
  });
  return w;
});
function water(creek: boolean) {
  const m = new T.NodeMaterial();
  Object.assign(m, { transparent: true, fog: false, lights: false });
  m.fragmentNode = Fn(() => {
    const at = positionWorld,
      p = at.xz.toVar(),
      f: Bit = attribute('aF', 'vec2'),
      { hor, top, night: ng } = U,
      fine = open(p).toVar(),
      g = cross(dFdy(at), dFdx(at)).toVar();
    if (creek) If(at.y.lessThan(0.02), () => void Discard());
    else If(fine.and(mAt(p).a.lessThan(0.5)), () => void Discard());
    const cr = step(0.05, length(f)).toVar(),
      far = ss(700, 750, max(abs(p.x), abs(p.y))),
      d = select(fine, at.y.sub(hAt(p)), mix(at.y.sub(wAt(p)), 1.8, far)).toVar(),
      e = 0.06,
      w = wv(p, f).toVar();
    g.assign(select(dot(g, g).greaterThan(1e-12), normalize(g), vec3(0, 1, 0)));
    const n = normalize(
        vec3(w.sub(wv(p.add(vec2(e, 0)), f)).mul(0.55), 1, w.sub(wv(p.add(vec2(0, e)), f)).mul(0.55)),
      ).toVar(),
      v = normalize(cameraPosition.sub(at)).toVar(),
      fr = pow(max(dot(n, v), 0).oneMinus().max(1e-4), 4),
      c = mix(vec3(0.16, 0.42, 0.38), vec3(0.03, 0.17, 0.22), ss(0, 2.2, d))
        .mul(mix(1, 0.35, ng.mul(ng)))
        .toVar();
    c.assign(mix(c, mix(hor, top, 0.35), clamp(fr.mul(0.8).add(0.12), 0, 0.8)));
    c.addAssign(U.sunC.mul(pow(max(dot(reflect(U.sun.negate(), n), v), 1e-4), 140)).mul(0.9));
    // how fast it runs is told by how long the flow is: white in rapids, and in long threads where it falls
    const rush = clamp(length(f).sub(1), 0, 1).toVar(),
      way = normalize(f.add(1e-4)).toVar(),
      steep = ss(0.86, 0.6, abs(g.y)).mul(cr).toVar(),
      across = p.x.mul(way.y).sub(p.y.mul(way.x)).toVar(),
      down = at.y.add(U.t.mul(3.2)).toVar(),
      threads = vn(vec2(across.mul(5.5), down.mul(0.55)))
        .mul(0.6)
        .add(vn(vec2(across.mul(13), down.mul(1.3).add(9))).mul(0.4))
        .toVar();
    c.assign(mix(c, mix(vec3(0.5, 0.68, 0.7), vec3(0.06, 0.12, 0.22), ng.mul(ng)), steep.mul(0.75)));
    // the crests of small waves are drawn with a fine brush, some here and some there, and lost in the distance
    const away = length(cameraPosition.sub(at)).toVar(),
      // long across the wind and narrow along it, and only the side that the wind is on
      lying = askew(p)
        .mul(vec2(0.85, 3.1))
        .add(vec2(sin(p.x.mul(1.7).add(p.y.mul(0.9))).mul(0.3), U.t.mul(-0.32)))
        .toVar(),
      swell = vn(lying).toVar(),
      brush = max(fwidth(swell), 0.02).toVar(),
      crest = ss(brush.mul(1.7), brush.mul(0.5), abs(swell.sub(0.64)))
        .mul(ss(0.06, 0.16, vn(lying.add(vec2(0, 0.22))).sub(swell)))
        .mul(ss(0.42, 0.62, vn(askew(p, 0.42).add(U.t.mul(0.05)))))
        .mul(ss(80, 30, away))
        .mul(cr.oneMinus())
        .toVar(),
      trough = ss(0.44, 0.38, w).mul(ss(80, 25, away));
    // still water freezes from the shore outwards
    const ice = float(0).toVar();
    If(U.snow.greaterThan(0).and(cr.lessThan(0.5)), () => {
      const q = vn(askew(p, 0.5))
        .mul(0.6)
        .add(vn(askew(p, 1.7)).mul(0.4))
        .toVar();
      ice.assign(ss(0, 0.15, U.snow.mul(4).sub(min(d, 3)).sub(q.sub(0.5).mul(1.4))));
      crest.mulAssign(ice.oneMinus());
      // large plates with fine cracks between them, and smaller ones within some of those
      const thin = max(away.mul(0.0011), 0.016).toVar(),
        bent = p
          .add(
            vec2(vn(p.mul(0.9)), vn(p.mul(0.9).add(31)))
              .sub(0.5)
              .mul(0.9),
          )
          .toVar(),
        big = cob(bent.mul(0.24)).toVar(),
        small = cob(askew(bent, 0.72)).toVar(),
        crack = ss(thin.mul(0.5), thin.mul(0.12), big.x)
          .add(ss(thin.mul(1.1), thin.mul(0.3), small.x).mul(step(0.45, big.y)).mul(0.55))
          .min(1)
          .mul(ss(150, 50, away))
          .toVar(),
        // light that is caught along a crack
        halo = ss(0.13, 0, big.x).mul(0.3),
        clear = mix(vec3(0.2, 0.42, 0.56), vec3(0.08, 0.24, 0.4), ss(0.1, 2, d)).mul(big.y.mul(0.22).add(0.89)),
        swept = float(0).toVar(),
        marks = float(0).toVar();
      for (const rink of U.rinks) {
        const o = p.sub(rink.xy).toVar(),
          far = length(o).toVar(),
          on = ss(0.7, -0.1, far.sub(rink.z).add(q.sub(0.5).mul(1.4)))
            .mul(step(0.1, rink.z))
            .toVar(),
          // the skates leave arcs that cross each other, long since broken off
          arcs = (cx: number, cy: number, k: number) => {
            const e = o.sub(vec2(cx, cy).mul(rink.z)).toVar(),
              lane = length(e)
                .add(vn(e.mul(0.4).add(k * 9)).mul(1.8))
                .mul(k)
                .toVar();
            return ss(thin.mul(3.2), thin, abs(fract(lane).sub(0.5))).mul(
              ss(0.66, 0.82, vn(vec2(floor(lane).mul(7.3), e.x.sub(e.y).mul(0.5)))),
            );
          };
        swept.assign(max(swept, on));
        marks.addAssign(
          arcs(0.3, 0.2, 2.3)
            .add(arcs(-0.5, -0.4, 1.7))
            .mul(on),
        );
      }
      const dust = ss(0.4, 0.66, q.mul(0.55).add(vn(askew(p, 0.16)).mul(0.55)))
        .max(ss(0.35, 0.05, d))
        .mul(swept.mul(0.94).oneMinus())
        .toVar();
      const sheet = mix(
        clear,
        vec3(0.8, 0.9, 0.95),
        max(crack, halo).add(marks.mul(0.26)).min(1).mul(dust.mul(0.6).oneMinus()),
      ).toVar();
      sheet.assign(mix(sheet, vec3(0.8, 0.86, 0.92), dust.mul(0.85)));
      sheet.mulAssign(mix(vec3(1), vec3(0.16, 0.25, 0.46), ng.mul(ng)));
      sheet.addAssign(U.sunC.mul(pow(max(dot(reflect(U.sun.negate(), vec3(0, 1, 0)), v), 1e-4), 60)).mul(0.35));
      c.assign(mix(c, mix(sheet, hor, fr.mul(0.35)), ice));
    });
    c.mulAssign(trough.mul(ice.oneMinus()).mul(-0.13).add(1));
    const rings = float(0).toVar();
    If(U.rain.greaterThan(0), () =>
      rings.assign(
        max(drops(p.mul(1.9)), drops(askew(p, 2.7)))
          .mul(U.rain)
          .mul(U.snow.oneMinus())
          .mul(ss(75, 25, away))
          .mul(steep.oneMinus()),
      ),
    );
    const edge = ss(0.13, 0.05, d.add(w.sub(0.5).mul(0.16))),
      fall = max(
        steep.mul(ss(0.3, 0.62, threads)),
        rush.mul(ss(rush.mul(-0.62).add(0.8), rush.mul(-0.5).add(0.92), w)).mul(steep.oneMinus()),
      ),
      ring = ss(0.035, 0.012, abs(d.sub(0.32).sub(sin(U.t.mul(0.8).add(vn(p.mul(0.9)).mul(6))).mul(0.1))).sub(0.015))
        .mul(ss(0.5, 0.7, vn(p.mul(2.8).add(U.t.mul(0.12)))))
        .mul(cr.oneMinus()),
      foam = clamp(
        edge
          .mul(0.75)
          .add(fall)
          .add(ring.mul(0.5))
          .add(cr.mul(ss(0.7, 0.78, w)).mul(0.5))
          .add(crest.mul(0.55))
          .add(rings.mul(0.6)),
        0,
        1,
      )
        .mul(ice.negate().add(1))
        .toVar();
    // moonlit foam is blue
    c.assign(mix(c, mix(vec3(0.88, 0.93, 0.9), vec3(0.13, 0.22, 0.36), ng.mul(ng)), foam));
    const al = max(max(ice.mul(0.97), max(mix(0.62, 0.95, ss(0, 1.6, d)), steep.mul(0.92))), foam),
      fg = smoothstep(U.fog.x, U.fog.y, length(cameraPosition.sub(at))).toVar();
    return vec4(mix(c, hor, fg), max(al, fg));
  })();
  return m;
}
const sG = new T.PlaneGeometry(2600, 2600);
sG.rotateX(-Math.PI / 2);
sG.setAttribute('aF', new T.BufferAttribute(new Float32Array(8), 2));
const sea = new T.Mesh(sG, water(false));
scene.add(sea);
const cM = water(true);
const L = CELLS + 1,
  creeks: (T.Mesh | undefined)[] = Array(TILES);
/** The surface of the streams in one tile, only where there is water */
export function shapeCreek(t: number) {
  const old = creeks[t];
  if (old) {
    scene.remove(old);
    old.geometry.dispose();
    creeks[t] = undefined;
  }
  if (!opened[t]) return;
  const i0 = (t % SIDE) * CELLS,
    j0 = Math.floor(t / SIDE) * CELLS,
    id = new Map<number, number>(),
    pos: number[] = [],
    dir: number[] = [],
    idx: number[] = [];
  const add = (c: number) => {
    let k = id.get(c);
    if (k === undefined) {
      id.set(c, (k = id.size));
      pos.push(at(c % N), W[c]!, at(Math.floor(c / N)));
      dir.push(flow[c * 2]!, flow[c * 2 + 1]!);
    }
    return k;
  };
  for (let j = 0; j < L - 1; j++)
    for (let i = 0; i < L - 1; i++) {
      const c = (j0 + j) * N + i0 + i;
      if (!(W[c]! + W[c + 1]! + W[c + N]! + W[c + N + 1]!)) continue;
      idx.push(add(c), add(c + N), add(c + 1), add(c + 1), add(c + N), add(c + N + 1));
    }
  if (!idx.length) return;
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('aF', new T.Float32BufferAttribute(dir, 2));
  g.setIndex(idx);
  const m = (creeks[t] = new T.Mesh(g, cM));
  m.renderOrder = 1;
  scene.add(m);
}
