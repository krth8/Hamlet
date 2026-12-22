import * as T from 'three';
import { C, CELLS, H, N, SIDE, TILES, at, band, mask, middle, opened } from '../core/grid';
import { wild } from '../core/wild';
import { touch } from '../state';
import { NOISE } from './glsl';
import { patch, sendTile } from './patch';
import { cam, scene } from './stage';

/**
 * One painted ground for all land. `start` reads paths and wear from the village, `wild` works out its colours per pixel
 * and `far` per corner, which is enough at a distance.
 */
export function groundMaterial(kind: 'start' | 'wild' | 'far') {
  const m = new T.MeshLambertMaterial();
  m.defines = { [kind.toUpperCase()]: 1 };
  return patch(
    m,
    (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vW,vN;varying vec4 vC;\n' + NOISE)
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvW=position;vN=normal;\n#ifdef FAR\nvC=vec4(sqrt(grassC(position.xz)),vn(position.xz*.6));\n#endif\n',
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vW,vN;varying vec4 vC;vec3 dome=vec3(0.);vec2 away;\n' +
            NOISE +
            `
  vec3 cob(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),o=vec2(h21(i+g),h21(i+g+31.))*.8+.1;float d=length(g+o-f);if(d<a){b=a;a=d;id=h21(i+g+5.);away=f-g-o;}else if(d<b)b=d;}return vec3(a,b-a,id);}`,
        )
        .replace(
          '#include <color_fragment>',
          `
  vec2 p=vW.xz;vec3 n=normalize(vN);
  #ifdef START
  vec4 m=mAt(p);vec2 g=abs(p-uGc);
  vec4 bk=max(g.x,g.y)<27.9?texture2D(uG,(p-uGc)/56.+.5):vec4(sqrt(grassC(p)),fb(p*1.3));
  #else
  vec4 m=vec4(0.);
  #ifdef FAR
  vec4 bk=vC;
  #else
  vec4 bk=vec4(sqrt(grassC(p)),fb(p*1.3));
  #endif
  #endif
  float q=bk.a,fine=vn(p*9.);
  vec3 col=bk.rgb*bk.rgb;
  float fl=step(.965,h21(floor(p*4.5)))*smoothstep(.16,.08,length(fract(p*4.5)-.5))*smoothstep(.45,.6,vn(p*.35+60.));
  col=mix(col,h21(floor(p*4.5)+9.)>.5?vec3(.9,.85,.7):vec3(.85,.4,.35),fl);
  float rk=smoothstep(.80,.68,n.y+(q-.5)*.18);if(rk>.01){float strata=vn(vec2(vW.y*3.2+q*1.6,(p.x+p.y)*.25));
  vec3 rock=mix(vec3(.2,.185,.165),vec3(.46,.42,.36),strata*.65+fine*.25);
  rock=mix(rock,vec3(.17,.23,.07),smoothstep(.55,.75,fb(p*.9+4.))*.6);
  col=mix(col,rock,rk);}
  float hi=smoothstep(24.,40.,vW.y+(q-.5)*14.);col=mix(col,mix(vec3(.30,.29,.25),vec3(.44,.42,.37),q),hi*.85);
  col=mix(col,vec3(.86,.89,.93),smoothstep(44.,54.,vW.y+(vn(p*.11)-.5)*16.)*smoothstep(.45,.7,n.y));
  vec3 sand=mix(vec3(.52,.42,.26),vec3(.68,.58,.39),fine*.5+q*.5);
  col=mix(col,sand,smoothstep(.55,.2,vW.y+(q-.5)*.5));
  col=mix(col,mix(vec3(.17,.14,.09),vec3(.33,.29,.2),fine),smoothstep(.55,.9,m.b+(q-.5)*.4));
  float pa=smoothstep(.35,.6,m.r+(q-.5)*.45);
  // a path is earth and pebbles out in the grass, and the closer to a house the more of it is paved
  vec3 cb=vec3(0.);float laid=0.,stone=0.;
  if(pa>.01){laid=clamp((1.-m.a)*2.7,0.,1.);
   vec3 dirt=mix(vec3(.36,.27,.17),vec3(.52,.42,.27),q*.7+fine*.3);
   vec3 pb=cob(p*6.5);vec2 pebble=away;float small=smoothstep(.06,.16,pb.y)*step(.66,pb.z)*smoothstep(.42,.3,pb.x);
   dirt=mix(dirt,mix(vec3(.50,.45,.37),vec3(.66,.61,.52),fract(pb.z*7.)),small*.85);
   cb=cob(p*2.5);stone=smoothstep(.05,.13,cb.y)*step(cb.z,laid*1.25-.12);
   vec3 slab=mix(vec3(.47,.45,.42),vec3(.66,.59,.48),fract(cb.z*9.))*(.86+.28*fract(cb.z*23.));
   vec3 joint=mix(dirt*.8,vec3(.2,.27,.1),smoothstep(.45,.65,q)*.6);
   col=mix(col,mix(mix(dirt,joint,laid),slab*(.93+.14*fine),stone),pa);
   vec2 up=mix(pebble*small*1.1,away*.75*smoothstep(.2,.5,length(away)),stone)*pa;dome=vec3(up.x,0.,up.y);}
  col*=1.-.45*m.g; col*=mix(1.,.45,smoothstep(0.,-1.6,vW.y));
  diffuseColor.rgb=col;
  // grass has a faint sheen. Wet sand, banks and rock glisten, each paving stone lies at its own angle, and snow glitters.
  stone*=pa;float wetness=max(smoothstep(.42,.12,vW.y+(q-.5)*.3),smoothstep(.6,.95,m.b)*.8)*step(-.05,vW.y);
  float snow=smoothstep(44.,54.,vW.y)*smoothstep(.45,.7,n.y);
  float bare=max(max(rk,pa),max(smoothstep(.55,.2,vW.y+(q-.5)*.5),max(smoothstep(.55,.9,m.b),hi)));
  gloss=.06+.06*q;shine=10.;own=1.-bare;
  gloss=mix(gloss,.13*(.4+fine),rk);shine=mix(shine,16.,rk);
  gloss=mix(gloss,.2+.12*cb.z,stone);shine=mix(shine,26.,stone);
  gloss=mix(gloss,.42*(.45+fine),wetness);shine=mix(shine,42.,wetness);
  gloss=mix(gloss,.12+.9*step(.985,h21(floor(p*7.))),snow);shine=mix(shine,18.,snow);
  gloss*=1.-fl;
  vec2 lie=(vec2(vn(p*3.1),vn(p*3.1+40.))-.5)*mix(.22,.1,wetness)+(vec2(h21(vec2(cb.z,1.)),h21(vec2(cb.z,2.)))-.5)*.3*stone;
  tilt=(viewMatrix*vec4(lie.x,0.,lie.y,0.)).xyz;`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\nnormal=normalize(normal+(viewMatrix*vec4(dome,0.)).xyz);',
        );
    },
    [0.05, 10],
  );
}
const L = CELLS + 1,
  material = groundMaterial('start'),
  SKIRT = 1.5;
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

const lands: (T.Mesh | undefined)[] = Array(TILES);
/** Height of any corner. Closed tiles have none stored, so it is worked out. */
const corner = (i: number, j: number) =>
  i >= 0 && j >= 0 && i < N && j < N && opened[band[j]! * SIDE + band[i]!] ? H[j * N + i]! : wild(at(i), at(j));

function shape(t: number) {
  let mesh = lands[t];
  if (!mesh) {
    const g = new T.BufferGeometry();
    for (const k of ['position', 'normal'])
      g.setAttribute(k, new T.BufferAttribute(new Float32Array((L * L + 4 * L) * 3), 3));
    g.boundingSphere = new T.Sphere();
    mesh = lands[t] = new T.Mesh(g, material);
    mesh.receiveShadow = mesh.castShadow = true;
    scene.add(mesh);
  }
  const { position, normal } = mesh.geometry.attributes as Record<string, T.BufferAttribute>,
    p = position!.array as Float32Array,
    n = normal!.array as Float32Array,
    i0 = (t % SIDE) * CELLS,
    j0 = Math.floor(t / SIDE) * CELLS;
  let low = 1e9,
    high = -1e9;
  for (let j = 0, k = 0; j < L; j++)
    for (let i = 0; i < L; i++, k += 3) {
      const c = (j0 + j) * N + i0 + i,
        inner = i > 0 && j > 0 && i < CELLS && j < CELLS,
        h = H[c]!,
        a = inner ? H[c - 1]! - H[c + 1]! : corner(i0 + i - 1, j0 + j) - corner(i0 + i + 1, j0 + j),
        b = inner ? H[c - N]! - H[c + N]! : corner(i0 + i, j0 + j - 1) - corner(i0 + i, j0 + j + 1),
        l = 1 / Math.hypot(a, b, 2 * C);
      p[k] = at(i0 + i);
      p[k + 1] = h;
      p[k + 2] = at(j0 + j);
      n[k] = a * l;
      n[k + 1] = 2 * C * l;
      n[k + 2] = b * l;
      if (h < low) low = h;
      if (h > high) high = h;
    }
  for (let side = 0, k = L * L * 3; side < 4; side++)
    for (let i = 0; i < L; i++, k += 3) {
      const from = [i, CELLS * L + i, i * L, i * L + CELLS][side]! * 3;
      p.copyWithin(k, from, from + 3);
      n.copyWithin(k, from, from + 3);
      p[k + 1]! -= SKIRT;
    }
  position!.needsUpdate = normal!.needsUpdate = true;
  const [x, z] = middle(t);
  mesh.geometry.boundingSphere!.set(new T.Vector3(x, (low + high) / 2, z), Math.hypot(40, (high - low) / 2 + SKIRT));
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
    sendTile(t);
    if (opened[t]) shape(t);
    else if (lands[t]) {
      scene.remove(lands[t]!);
      lands[t]!.geometry.dispose();
      lands[t] = undefined;
    }
  }
  return all;
}
/** Fewer triangles further away */
export function detailGround() {
  for (const m of lands) {
    if (!m) continue;
    const s = m.geometry.boundingSphere!,
      d = (s.center.distanceTo(cam.position) - s.radius) * (touch ? 1.6 : 1);
    const a = index(d < 45 ? 1 : d < 110 ? 2 : d < 230 ? 4 : 8);
    if (m.geometry.index !== a) m.geometry.setIndex(a);
  }
}
