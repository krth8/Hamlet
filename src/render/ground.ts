import * as T from 'three/webgpu';
import { C, CELLS, H, N, S, SIDE, TILE, TILES, mask, middle, opened } from '../core/grid';
import { strips, wrap } from '../core/strips';
import { touch } from '../state';
import { sendLanes, sendTile } from './fields';
import { afar, askew, cob, drop, drops, fb, grassC, h21, hAt, lawn, mAt, node, run, swept, vn } from './glsl';
import { grain } from './grain';
import { wither } from './fall';
import { gloss, own, patch, shine, tilt } from './patch';
import { SNOW, bare, charted } from './snow';
import { shovelled, takeShovelled } from '../life/shovel';
import { R3, U, cam, scene } from './stage';
import {
  type Bit,
  Fn,
  If,
  attribute,
  cameraViewMatrix,
  clamp,
  cos,
  float,
  floor,
  fract,
  fwidth,
  length,
  max,
  mix,
  mrt,
  normalGeometry,
  normalLocal,
  normalViewGeometry,
  normalWorldGeometry,
  normalize,
  positionGeometry,
  positionWorld,
  property,
  screenUV,
  select,
  shared,
  sin,
  sqrt,
  ss,
  step,
  texture,
  varying,
  vec2,
  vec3,
  vec4,
} from './tsl';

/** The tile being drawn */
const which: Bit = attribute('aTile', 'float');
/** Lifts a flat tile to the shape of the land */
function raised() {
  const p = positionGeometry,
    i = p.xz,
    s = drop(which, i).toVar(),
    from = vec2(which.mod(SIDE), floor(which.div(SIDE)))
      .mul(TILE)
      .sub(S / 2),
    w = i.mul(C).add(from).toVar();
  normalLocal.assign(normalize(vec3(s.x, 2 * C, s.y)));
  return vec3(w.x, node(which, i).add(p.y), w.y);
}
const many = (x: Bit, k: number): Bit => fract(x.mul(k));

/**
 * The land around the camera is painted into four pictures that wrap around, so that each frame only looks it up. As
 * the camera goes only the strips that come into view are painted, a share each frame, and what is not painted yet, or
 * has just been changed, works itself out as before. On a tablet that took a fifth of the time of a frame.
 */
const PAINT = !(import.meta.env.DEV && localStorage.getItem('probe-paint') === '0'),
  PR = touch ? 1536 : 2048,
  TX = TILE / PR,
  sheet = new T.RenderTarget(PR, PR, { depthBuffer: false, count: 4 }),
  /** The corner of the land in the pictures, counted in their pixels */
  corner = shared(new T.Vector2(1e6, 1e6)),
  /** Where they may be looked up, and four places where they are not right */
  inside = shared(new T.Vector4(1e9, 1e9, -1e9, -1e9)),
  wrong = [0, 1, 2, 3].map(() => shared(new T.Vector4(1e9, 1e9, 1e9, 1e9))),
  plan = strips(PR, Math.round((PR * PR) / 10)),
  bodies: { body: (at: Bit, n: Bit, smooth?: boolean) => Body; dome: Bit }[] = [];
sheet.textures.forEach((t, i) => {
  t.name = ['output', 'look', 'glint', 'wet'][i]!;
  t.wrapS = t.wrapT = T.RepeatWrapping;
});
interface Body {
  col: Bit;
  /** How each paving stone lies, and the grass is combed */
  lie: Bit;
  bald: Bit;
  stone: Bit;
  /** The colour as if there were no puddles, which have rain falling in them and the sky in them */
  dry: Bit;
  puddle: Bit;
  /** How much darker it is at the end, by wear and under water */
  dark: Bit;
}
/** How much the ground glistens, of what each thing on it would by itself */
const GLINT = 0.5;

/**
 * One painted ground for all land. `start` reads paths and wear from the village, `wild` works out its colours per pixel
 * and `far` per corner, which is enough at a distance.
 */
export function groundMaterial(kind: 'start' | 'wild' | 'far') {
  const dome: Bit = property('vec3', 'dome'),
    start = kind === 'start';
  /** Everything about the ground at a place: its colour, and how it glints and how far that is tilted */
  const body = (at: Bit, n0: Bit, smooth = false): Body => {
    const p = at.xz.toVar(),
      n = normalize(n0).toVar(),
      m = (start ? mAt(p) : vec4(0)).toVar(),
      bk = vec4(0).toVar();
    if (start) {
      bk.assign(lawn(p));
    } else if (kind === 'far')
      bk.assign(varying(vec4(sqrt(grassC(positionGeometry.xz)), vn(positionGeometry.xz.mul(0.6)))));
    else bk.assign(afar(p));
    const q = bk.a.toVar(),
      wob = q.sub(0.5).toVar(),
      fine = vn(p.mul(9)).toVar(),
      col = wither(bk.rgb.mul(bk.rgb)).toVar(),
      up = at.y,
      // twice, turned and at sizes that do not fit together, so that it never seems to repeat
      close =
        kind === 'far' || smooth
          ? vec4(0)
          : grain(p.mul(0.41))
              .add(grain(vec2(p.x.mul(0.6).sub(p.y.mul(0.8)), p.x.mul(0.8).add(p.y.mul(0.6))).mul(0.173)).mul(0.75))
              .toVar();
    dome.assign(vec3(0));
    // blades catch the light one by one
    col.mulAssign(close.z.mul(0.72).add(close.w.mul(0.1)).add(1.04).max(0.35));
    // a few small flowers
    const cell = floor(p.mul(4.5)).toVar(),
      fl = step(0.965, h21(cell))
        .mul(ss(0.16, 0.08, length(fract(p.mul(4.5)).sub(0.5))))
        .mul(ss(0.45, 0.6, vn(p.mul(0.35).add(60))))
        .toVar();
    col.assign(mix(col, select(h21(cell.add(9)).greaterThan(0.5), vec3(0.9, 0.85, 0.7), vec3(0.85, 0.4, 0.35)), fl));
    const rk = ss(0.8, 0.68, n.y.add(wob.mul(0.18))).toVar();
    If(rk.greaterThan(0.01), () => {
      const strata = vn(vec2(up.mul(3.2).add(q.mul(1.6)), p.x.add(p.y).mul(0.25))),
        rock = mix(vec3(0.2, 0.185, 0.165), vec3(0.46, 0.42, 0.36), strata.mul(0.65).add(fine.mul(0.25)));
      col.assign(mix(col, mix(rock, vec3(0.17, 0.23, 0.07), ss(0.55, 0.75, fb(p.mul(0.9).add(4))).mul(0.6)), rk));
    });
    const hi = ss(30, 50, up.add(wob.mul(14))).toVar(),
      snow = ss(0.45, 0.7, n.y).toVar();
    col.assign(mix(col, mix(vec3(0.3, 0.29, 0.25), vec3(0.44, 0.42, 0.37), q), hi.mul(0.85)));
    col.assign(mix(col, vec3(0.86, 0.89, 0.93), ss(54, 64, up.add(vn(p.mul(0.11)).sub(0.5).mul(16))).mul(snow)));
    snow.mulAssign(ss(54, 64, up));
    const beach = ss(0.55, 0.2, up.add(wob.mul(0.5))).toVar();
    col.assign(mix(col, mix(vec3(0.52, 0.42, 0.26), vec3(0.68, 0.58, 0.39), fine.add(q).mul(0.5)), beach));
    const mud = ss(0.55, 0.9, m.b).toVar();
    if (start)
      col.assign(
        mix(col, mix(vec3(0.17, 0.14, 0.09), vec3(0.33, 0.29, 0.2), fine), ss(0.55, 0.9, m.b.add(wob.mul(0.4)))),
      );
    // a path is earth and pebbles out in the grass, and the closer to a house the more of it is paved
    const pa = ss(0.4, 0.55, m.r.add(wob.mul(0.65)).add(fine.sub(0.5).mul(0.24))).toVar(),
      cb = vec4(0).toVar(),
      stone = float(0).toVar();
    if (start)
      If(m.r.greaterThan(0.1), () => {
        const laid = clamp(m.a.oneMinus().mul(2.7), 0, 1).toVar(),
          dirt = mix(
            vec3(0.34, 0.255, 0.155),
            vec3(0.55, 0.45, 0.295),
            q
              .mul(0.5)
              .add(fine.mul(0.2))
              .add(ss(0.55, 1, m.r).mul(0.35)),
          ).toVar(),
          pb = cob(p.mul(6.5)).toVar(),
          small = ss(0.06, 0.16, pb.x)
            .mul(step(0.66, pb.y))
            .mul(ss(0.42, 0.3, length(pb.zw)))
            .toVar();
        dirt.assign(mix(dirt, mix(vec3(0.5, 0.45, 0.37), vec3(0.66, 0.61, 0.52), many(pb.y, 7)), small.mul(0.85)));
        // stones are not quite in rows, and one at the side is there or is not: none is cut off by the edge of the path
        cb.assign(cob(p.mul(2.5).add(run(p.mul(1.4)).mul(1.3))));
        const under = mAt(p.sub(cb.zw.div(2.5))).r.add(many(cb.y, 13).sub(0.5).mul(0.42));
        stone.assign(
          ss(0.05, 0.13, cb.x)
            .mul(step(cb.y, laid.mul(1.25).sub(0.12)))
            .mul(step(0.45, under)),
        );
        const slab = mix(vec3(0.47, 0.45, 0.42), vec3(0.66, 0.59, 0.48), many(cb.y, 9)).mul(
            many(cb.y, 23).mul(0.28).add(0.86),
          ),
          joint = mix(dirt.mul(0.8), vec3(0.2, 0.27, 0.1), ss(0.45, 0.65, q).mul(0.6));
        col.assign(mix(col, mix(dirt, joint, laid), pa));
        col.assign(mix(col, slab.mul(fine.mul(0.14).add(0.93)), stone));
        const d = mix(pb.zw.mul(small).mul(1.1).mul(pa), cb.zw.mul(ss(0.2, 0.5, length(cb.zw))).mul(0.75), stone);
        dome.assign(vec3(d.x, 0, d.y));
      });
    const bald = max(max(rk, max(pa, stone)), max(beach, mud)).toVar();
    // no blades where there is no grass, only grit
    if (kind !== 'far') {
      col.mulAssign(mix(1, close.z.mul(-0.6).add(close.w.mul(0.3)).add(1), bald));
      const rough = close.xy.mul(mix(0.85, 0.45, bald)).mul(stone.mul(-0.6).add(1));
      // moonlight comes in low, and every blade would be black or white
      dome.addAssign(vec3(rough.x, 0, rough.y).mul(U.night.mul(-0.6).add(1)));
    }
    // autumn: leaves lie in drifts, on paths as well
    if (kind !== 'far')
      If(U.fall.greaterThan(0), () => {
        const lp = p
            .mul(3.6)
            .add(run(p.mul(2.2)).mul(0.9))
            .toVar(),
          at = floor(lp).toVar(),
          luck = h21(at.add(33)).toVar(),
          turn = luck.mul(40),
          d = fract(lp)
            .sub(0.5)
            .add(
              vec2(h21(at.add(5)), h21(at.add(7)))
                .sub(0.5)
                .mul(0.45),
            )
            .toVar(),
          e = vec2(
            d.x.mul(cos(turn)).sub(d.y.mul(sin(turn))),
            d.x
              .mul(sin(turn))
              .add(d.y.mul(cos(turn)))
              .mul(1.8),
          ),
          leaf = ss(0.24, 0.16, length(e))
            .mul(
              step(
                h21(at),
                ss(0.35, 0.75, vn(p.mul(0.23).add(9)))
                  .mul(0.6)
                  .add(0.06)
                  .mul(U.fall),
              ),
            )
            .mul(max(rk, beach).oneMinus())
            .mul(mud.oneMinus());
        col.assign(
          mix(
            col,
            mix(
              mix(vec3(0.62, 0.36, 0.06), vec3(0.5, 0.17, 0.045), step(0.45, luck)),
              vec3(0.27, 0.14, 0.06),
              step(0.72, luck),
            ),
            leaf.mul(0.9),
          ),
        );
      });
    // winter: thin where people walk and where it is steep, and none by the water's edge
    const white = float(0).toVar();
    If(U.snow.greaterThan(0), () => {
      // streets are trodden, and bare only where somebody has cleared them. What they threw aside lies along the edge.
      const street = ss(0.5, 1, m.r.add(wob.mul(0.5))).toVar(),
        dug = (start ? ss(0.25, 0.75, swept(p).add(wob.mul(0.3))) : float(0)).toVar(),
        bank = ss(0.03, 0.2, m.r)
          .mul(ss(0.62, 0.35, m.r.add(wob.mul(0.3))))
          .mul(dug)
          .toVar();
      white.assign(
        ss(0.52, 0.74, n.y.add(wob.mul(0.25)))
          .mul(ss(0.12, 0.4, up.add(wob.mul(0.5))))
          .mul(street.mul(mix(0.24, 0.93, dug)).oneMinus())
          .mul(mud.oneMinus())
          .mul(bare(at))
          .mul(ss(0, 0.6, U.snow.mul(1.6).sub(q))),
      );
      const drift = mix(
        SNOW.mul(vec3(0.76, 0.83, 0.93)),
        SNOW.mul(1.05),
        ss(0.36, 0.62, q.mul(0.4).add(vn(askew(p, 0.24)).mul(0.6))).max(bank),
      ).toVar();
      // feet leave it grey and blue
      drift.mulAssign(mix(vec3(1), vec3(0.8, 0.85, 0.92), street.mul(q.mul(0.6).add(0.4))));
      // what still shows of the grass has withered
      col.assign(
        mix(
          col,
          mix(vec3(0.2, 0.185, 0.1), vec3(0.36, 0.32, 0.18), q),
          max(pa, max(rk, beach)).oneMinus().mul(U.snow).mul(0.8),
        ),
      );
      col.assign(mix(col, drift, white));
      dome.mulAssign(white.mul(-0.7).add(1));
    });
    // rain: everything is darker, bare earth most of all, and puddles stand where it is level
    const damp = float(0).toVar(),
      puddle = float(0).toVar(),
      dry = col.toVar();
    If(U.wet.greaterThan(0), () => {
      damp.assign(U.wet.mul(bare(at)));
      col.mulAssign(mix(1, mix(0.8, 0.62, bald), damp));
      dry.assign(col);
      if (start)
        If(max(pa, mud).greaterThan(0.1), () => {
          puddle.assign(
            ss(0.6, 0.66, vn(askew(p, 0.62)).mul(0.75).add(q.mul(0.25)).add(damp.sub(1).mul(0.3)))
              .mul(ss(0.5, 0.95, max(pa, mud)))
              .mul(stone.oneMinus())
              .mul(ss(0.965, 0.985, n.y))
              .mul(step(0.01, damp)),
          );
          const above = mix(U.hor, U.top, 0.45).toVar();
          col.assign(
            mix(
              col,
              mix(col.mul(0.6), above.mul(0.8), 0.6).add(
                above
                  .mul(drops(p.mul(3.4)))
                  .mul(U.rain)
                  .mul(0.45),
              ),
              puddle.mul(0.9),
            ),
          );
          dome.mulAssign(puddle.oneMinus());
        });
    });
    const dark = m.g
      .mul(-0.45)
      .add(1)
      .mul(mix(1, 0.45, ss(0, -1.6, up)))
      .toVar();
    col.mulAssign(dark);
    // grass has a faint sheen. Wet sand, banks and rock glisten, each paving stone lies at its own angle, and snow glitters.
    const wet = max(ss(0.42, 0.12, up.add(wob.mul(0.3))), ss(0.6, 0.95, m.b).mul(0.8))
        .mul(step(-0.05, up))
        .toVar(),
      open = max(max(pa, stone), max(beach, mud));
    gloss.assign(
      q
        .mul(0.16)
        .add(0.2)
        .mul(close.z.mul(U.night.mul(-1.2).add(1.6)).add(1).max(0.2))
        // a steep bank turned to the moon would be white with it
        .mul(ss(0.55, 0.95, n.y).mul(0.75).add(0.25)),
    );
    shine.assign(13);
    own.assign(open.oneMinus().mul(0.8));
    for (const [g, s, k] of [
      [fine.add(0.4).mul(0.24), 18, rk],
      [close.w.mul(0.5).add(0.14).max(0), 15, pa],
      [cb.y.mul(0.2).add(0.34), 30, stone],
      [fine.add(0.45).mul(0.55), 46, wet],
      [
        step(0.985, h21(floor(p.mul(7))))
          .mul(0.9)
          .add(0.12),
        18,
        snow,
      ],
    ] as Bit[]) {
      gloss.assign(mix(gloss, g, k));
      shine.assign(mix(shine, s, k));
    }
    gloss.mulAssign(fl.oneMinus());
    gloss.assign(mix(mix(gloss, gloss.mul(1.35).add(U.night.mul(-0.09).add(0.12)), damp), 0.8, puddle));
    shine.assign(mix(mix(shine, shine.mul(1.5), damp), 60, puddle));
    own.mulAssign(white.oneMinus());
    gloss.assign(
      mix(
        gloss,
        step(0.985, h21(floor(p.mul(19))))
          .mul(0.6)
          .add(0.06),
        white,
      ),
    );
    const soft = askew(p, 2.3).add(q.mul(1.6)).toVar(),
      lie = vec2(vn(soft), vn(askew(soft).add(40)))
        .sub(0.5)
        .mul(mix(0.22, 0.1, wet))
        .add(vec2(many(cb.y, 37), many(cb.y, 61)).sub(0.5).mul(stone).mul(0.3))
        .toVar();
    return { col, lie, bald, stone, dry: dry.mul(dark), puddle, dark };
  };
  const live = () => {
    const { col, lie } = body(positionWorld, start ? normalWorldGeometry : varying(normalGeometry));
    tilt.assign(cameraViewMatrix.mul(vec4(lie.x, 0, lie.y, 0)).xyz);
    return col;
  };
  if (start) bodies.push({ body, dome });
  const color = !(start && PAINT)
    ? live
    : () => {
        const w = positionWorld.xz.toVar(),
          foot = max(fwidth(w.x), fwidth(w.y)).toVar(),
          out = vec3(0).toVar(),
          within = (r: Bit) =>
            w.x.greaterThan(r.x).and(w.y.greaterThan(r.y)).and(w.x.lessThan(r.z)).and(w.y.lessThan(r.w)),
          ok = within(inside).toVar();
        for (const r of wrong) ok.assign(ok.and(within(r).not()));
        // up close the joints between paving stones are finer than the painting
        If(foot.lessThan(TX * 1.2), () => ok.assign(ok.and(mAt(w).r.lessThan(0.1))));
        If(ok, () => {
          const u = w.div(TILE),
            [a, b, c, d] = sheet.textures.map((t) => texture(t, u).level(0).toVar()) as [Bit, Bit, Bit, Bit];
          // the strokes of the grain are finer than the painting, so they are laid on here
          const close = grain(w.mul(0.41))
              .add(grain(vec2(w.x.mul(0.6).sub(w.y.mul(0.8)), w.x.mul(0.8).add(w.y.mul(0.6))).mul(0.173)).mul(0.75))
              .toVar(),
            bald = c.b,
            grassy = bald.oneMinus(),
            rough = close.xy.mul(mix(0.85, 0.45, bald)).mul(c.a.mul(-0.6).add(1));
          out.assign(
            a.rgb
              .mul(a.rgb)
              .mul(1.6)
              .mul(mix(1, close.z.mul(0.72).add(close.w.mul(0.1)).add(1.04).max(0.35).div(1.04), grassy))
              .mul(mix(1, close.z.mul(-0.6).add(close.w.mul(0.3)).add(1), bald)),
          );
          // puddles have the sky in them as it is now, and rings where the rain falls
          If(d.r.greaterThan(0.004), () => {
            const above = mix(U.hor, U.top, 0.45);
            out.assign(
              mix(
                out,
                out.mul(0.24).add(above.mul(d.g).mul(drops(w.mul(3.4)).mul(U.rain).mul(0.45).add(0.48))),
                d.r.mul(0.9),
              ),
            );
          });
          gloss.assign(a.a.mul(2).mul(mix(1, close.z.mul(U.night.mul(-1.2).add(1.6)).add(1).max(0.2), grassy)));
          dome.assign(
            vec3(b.r.sub(0.5).mul(4), 0, b.g.sub(0.5).mul(4)).add(
              vec3(rough.x, 0, rough.y).mul(U.night.mul(-0.6).add(1)),
            ),
          );
          tilt.assign(cameraViewMatrix.mul(vec4(b.b.sub(0.5), 0, b.a.sub(0.5), 0)).xyz);
          shine.assign(c.r.mul(100));
          own.assign(c.g);
        }).Else(() => out.assign(live()));
        return out;
      };
  return patch({
    snow: false,
    gloss: [0.05, 10],
    color: () => {
      const c = color();
      gloss.mulAssign(GLINT);
      return c;
    },
    at: start ? raised : undefined,
    normal:
      kind !== 'far' ? () => normalize(normalViewGeometry.add(cameraViewMatrix.mul(vec4(dome, 0)).xyz)) : undefined,
  });
}
const L = CELLS + 1,
  material = groundMaterial('start'),
  /** Paints all four pictures at once, each pixel with the place it has nearest the camera */
  paint = (() => {
    const m = new T.NodeMaterial(),
      look = property('vec4', 'sheetLook'),
      glint = property('vec4', 'sheetGlint'),
      wet = property('vec4', 'sheetWet');
    Object.assign(m, { depthTest: false, depthWrite: false, fog: false, lights: false });
    const first = Fn(() => {
      const c = floor(screenUV.mul(PR)),
        p = corner
          .add(floor(fract(c.sub(corner).add(0.5).div(PR)).mul(PR)))
          .add(0.5)
          .mul(TX)
          .toVar(),
        h = (x: number, z: number) => hAt(p.add(vec2(x, z))),
        n = vec3(h(-C, 0).sub(h(C, 0)), 2 * C, h(0, -C).sub(h(0, C))),
        { body, dome } = bodies[0]!,
        o = body(vec3(p.x, hAt(p), p.y), n, true);
      look.assign(vec4(dome.x.div(4).add(0.5), dome.z.div(4).add(0.5), o.lie.add(0.5)));
      glint.assign(vec4(shine.div(100), own, o.bald, o.stone));
      wet.assign(vec4(o.puddle, o.dark, 0, 1));
      return vec4(sqrt(clamp(o.dry.div(1.6), 0, 1)), clamp(gloss.div(2), 0, 1));
    })();
    m.fragmentNode = mrt({ output: first, look, glint, wet });
    return new T.QuadMesh(m);
  })();
/** Tiles whose paths, wear or heights changed since they were last painted */
const dirty = new Set<number>();
let frame = 0,
  /** the number the shovelled streets had when they were last painted */
  dug = 0,
  weather = '',
  ready = false;
/** Paint what came into view, what was changed a while ago, or all of it slowly when the season or weather has moved on */
export function keepGround() {
  const news = dug !== shovelled;
  if (news) sendLanes();
  dug = shovelled;
  if (!PAINT) return;
  const g = U.gc.value;
  if (g.x > 1e5) return;
  frame++;
  plan.move(Math.round((g.x - TILE / 2) / TX), Math.round((g.y - TILE / 2) / TX));
  const win = plan.window!;
  corner.value.set(win[0], win[1]);
  inside.value.set((win[0] + 1) * TX, (win[1] + 1) * TX, (win[2] - 1) * TX, (win[3] - 1) * TX);
  for (const t of dirty) {
    if (!ready) continue;
    // a path drawn is still being drawn, so it waits until it stays as it is
    const [x, z] = middle(t),
      e = TILE / 2 + 1;
    plan.changed(
      [Math.floor((x - e) / TX), Math.floor((z - e) / TX), Math.ceil((x + e) / TX), Math.ceil((z + e) / TX)],
      frame,
      12,
      t,
    );
  }
  dirty.clear();
  ready = true;
  if (news) {
    const { where, everywhere } = takeShovelled();
    if (everywhere) plan.refresh();
    else
      for (const [x, z] of where)
        plan.again([
          Math.floor((x - 2.6) / TX),
          Math.floor((z - 2.6) / TX),
          Math.ceil((x + 2.6) / TX),
          Math.ceil((z + 2.6) / TX),
        ]);
  }
  const r = (x: number) => Math.round(x * 50),
    now = [
      r(U.fall.value),
      r(U.spring.value),
      r(U.snow.value),
      r(U.wet.value),
      U.wet.value ? r(U.night.value) : 0,
      charted,
    ].join();
  if (now !== weather) {
    if (weather) plan.refresh();
    weather = now;
  }
  const work = plan.take(frame);
  if (work.length) {
    const was = R3.getRenderTarget(),
      clear = R3.autoClear;
    R3.autoClear = false;
    sheet.scissorTest = true;
    R3.setRenderTarget(sheet);
    for (const w of work)
      for (const [x, y, wide, high] of wrap(w, PR)) {
        sheet.scissor.set(x, y, wide, high);
        paint.render(R3);
      }
    R3.autoClear = clear;
    R3.setRenderTarget(was);
  }
  const bad = plan.stale(wrong.length);
  wrong.forEach((u, i) => {
    const b = bad[i];
    if (b) u.value.set((b[0] - 1) * TX, (b[1] - 1) * TX, (b[2] + 1) * TX, (b[3] + 1) * TX);
    else u.value.set(1e9, 1e9, 1e9, 1e9);
  });
}
const SKIRT = 1.5;
/** Triangles of a tile using every `step`-th corner. Skirts at the edges hide gaps between tiles of different detail. */
const indices = new Map<number, T.BufferAttribute>();
function index(step: number) {
  let a = indices.get(step);
  if (a) return a;
  const on: number[] = [],
    out: number[] = [];
  for (let i = 0; i < CELLS; i += step) on.push(i);
  // a sliver at the end would look odd, so the last step may be a little longer
  if (step > 1 && CELLS - on[on.length - 1]! < step / 2) on.pop();
  on.push(CELLS);
  for (let q = 1; q < on.length; q++) {
    const j = on[q - 1]! * L,
      k = on[q]! * L;
    for (let p = 1; p < on.length; p++) {
      const i = on[p - 1]!,
        n = on[p]!;
      out.push(j + i, k + i, j + n, j + n, k + i, k + n);
    }
    const i = on[q - 1]!,
      n = on[q]!;
    [i, CELLS * L + n, n * L, i * L + CELLS].forEach((a, side) => {
      const b = [n, CELLS * L + i, i * L, n * L + CELLS][side]!,
        low = L * L + side * L,
        [la, lb] = side === 1 || side === 2 ? [low + n, low + i] : [low + i, low + n];
      out.push(a, b, la, b, lb, la);
    });
  }
  indices.set(step, (a = new T.BufferAttribute(new Uint32Array(out), 1)));
  return a;
}

/** Corners of any tile, counted from its own. y is how far the skirts hang down. The shader finds the heights. */
const grid = new Float32Array((L * L + 4 * L) * 3);
for (let j = 0, k = 0; j < L; j++) for (let i = 0; i < L; i++, k += 3) grid.set([i, 0, j], k);
for (let side = 0, k = L * L * 3; side < 4; side++)
  for (let i = 0; i < L; i++, k += 3) {
    const [x, z] = [
      [i, 0],
      [i, CELLS],
      [0, i],
      [CELLS, i],
    ][side]!;
    grid.set([x!, -SKIRT, z!], k);
  }
const corners = new T.BufferAttribute(grid, 3),
  ups = new T.BufferAttribute(
    grid.map((_, i) => (i % 3 === 1 ? 1 : 0)),
    3,
  );
/** All tiles of one detail are drawn at once: those the player sees, or all of them to cast shadows */
function sheetOf(step: number, casts: boolean) {
  const g = new T.InstancedBufferGeometry(),
    tiles = new T.InstancedBufferAttribute(new Float32Array(TILES).fill(-1), 1);
  g.setAttribute('position', corners);
  g.setAttribute('normal', ups);
  g.setAttribute('aTile', tiles);
  g.setIndex(index(step));
  const mesh = new T.Mesh(g, material);
  mesh.frustumCulled = mesh.visible = false;
  if (casts) {
    // the layer of the sun, as in herds
    mesh.layers.set(1);
    mesh.castShadow = true;
  } else mesh.receiveShadow = true;
  scene.add(mesh);
  let n = 0;
  return {
    add(t: number) {
      if (tiles.array[n] !== t) {
        tiles.array[n] = t;
        tiles.needsUpdate = true;
      }
      n++;
    },
    done() {
      g.instanceCount = n;
      mesh.visible = n > 0;
      n = 0;
    },
  };
}
const FINE = [1, 2, 4, 8],
  [seen, cast] = [false, true].map((casts) => FINE.map((step) => sheetOf(step, casts))) as [
    ReturnType<typeof sheetOf>[],
    ReturnType<typeof sheetOf>[],
  ];

/** A ball around each open tile */
const lands: (T.Sphere | undefined)[] = Array(TILES);
function lay(t: number) {
  let low = 1e9,
    high = -1e9;
  const from = Math.floor(t / SIDE) * CELLS * N + (t % SIDE) * CELLS;
  for (let j = 0; j < L; j++)
    for (let c = from + j * N, end = c + L; c < end; c++) {
      const h = H[c]!;
      if (h < low) low = h;
      if (h > high) high = h;
    }
  const [x, z] = middle(t);
  lands[t] = new T.Sphere(new T.Vector3(x, (low + high) / 2, z), Math.hypot(40, (high - low) / 2 + SKIRT));
}

/** A number that changes when the ground near the edge of a tile does */
function edge(t: number) {
  const a = Math.floor(t / SIDE) * CELLS * N + (t % SIDE) * CELLS;
  let s = 0;
  for (let i = 0; i < CELLS; i++)
    for (const c of [a + i, a + N + i, a + i * N, a + i * N + 1, a + (CELLS - 1) * N + i, a + i * N + CELLS - 1])
      s = (Math.imul(s, 31) + Math.round(H[c]! * 1000) + mask[c * 4]! + mask[c * 4 + 2]! * 7) | 0;
  return s;
}
const edges: number[] = [];
/** Redraw the tiles that changed, and open neighbours whose shared edge did. Returns all of them. */
export function syncGround(changed: number[]) {
  const all = new Set(changed);
  for (const t of changed) {
    const e = opened[t] ? edge(t) : NaN;
    if (e === edges[t]) continue;
    edges[t] = e;
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const a = (t % SIDE) + i,
          b = Math.floor(t / SIDE) + j;
        if (a >= 0 && b >= 0 && a < SIDE && b < SIDE && opened[b * SIDE + a]) all.add(b * SIDE + a);
      }
  }
  for (const t of all) {
    dirty.add(t);
    sendTile(t);
    if (opened[t]) lay(t);
    else lands[t] = undefined;
  }
  return all;
}
const view = new T.Frustum(),
  M = new T.Matrix4();
/** Fewer triangles further away, and what is nearest first, so that less is worked out that is not seen */
export function detailGround() {
  cam.updateMatrixWorld();
  view.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem);
  const p = cam.position,
    gap = (v: number) => Math.max(0, Math.abs(v) - TILE / 2),
    near: { t: number; ball: T.Sphere; d: number }[] = [];
  lands.forEach((ball, t) => {
    if (!ball) return;
    // from the nearest part of the tile, which is flat enough for that. Its shades are found for every pixel anyway.
    const { x, y, z } = ball.center;
    near.push({ t, ball, d: Math.hypot(gap(p.x - x), Math.max(0, p.y - y), gap(p.z - z)) * (touch ? 1.5 : 1) });
  });
  near.sort((a, b) => a.d - b.d);
  for (const { t, ball, d } of near) {
    const k = d < 32 ? 0 : d < 80 ? 1 : d < 200 ? 2 : 3;
    cast[k]!.add(t);
    if (view.intersectsSphere(ball)) seen[k]!.add(t);
  }
  for (const s of [...seen, ...cast]) s.done();
}
