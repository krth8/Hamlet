import * as T from 'three/webgpu';
import { R3, U, cam, gpu, scene, sun } from './stage';
import { type Bit, Fn, If, dot, float, instanceIndex, length, max, shared, tsl, vec4 } from './tsl';

/**
 * Many copies of a few shapes, picked by the GPU itself. Each frame a small program there looks at every copy, leaves
 * out what is outside the picture or too small to see, and chooses a simple shape for those far away. The CPU never
 * hears of it. Only for WebGPU; in WebGL the same copies are plain instanced meshes.
 */
const MOST = 112,
  WORDS = 5;
/** How many points of the picture something must reach out from its middle to be drawn, and to cast a shadow */
export const LEAST = { seen: 0.6, casts: 2 };
/** how many of each to draw, written by the programs and read by the draw calls */
export const orders = gpu ? new (T as Bit).IndirectStorageBufferAttribute(new Uint32Array(MOST * WORDS), 1) : null;
const tally: Bit = gpu && tsl.storage(orders, 'uint', MOST * WORDS).toAtomic();
let used = 0;
/** A line in the list of what to draw */
export class Order {
  readonly at = used++;
  /** Buffer of the numbers of those picked, or whatever else is written for them */
  constructor(readonly shape: T.BufferGeometry) {
    if (this.at >= MOST) throw new Error('too many orders');
    orders.array[this.at * WORDS] = (shape.index ?? shape.attributes.position!).count;
    orders.needsUpdate = true;
  }
  /** The shape, to be drawn as many times as were picked */
  drawn(extra: Record<string, T.BufferAttribute>) {
    const g = new T.InstancedBufferGeometry();
    g.index = this.shape.index;
    for (const [k, a] of Object.entries({ ...this.shape.attributes, ...extra })) g.setAttribute(k, a);
    g.instanceCount = 1;
    g.setIndirect(orders, this.at * WORDS * 4);
    return g;
  }
  /** In a program: one more, please. Gives its place in the buffer. */
  /** So many of them, counted elsewhere */
  fill = (n: Bit) => tsl.atomicStore(tally.element(this.at * WORDS + 1), n);
  take = (): Bit => tsl.atomicAdd(tally.element(this.at * WORDS + 1), 1).toVar();
}
const clear = (list: Order[]): Bit =>
  tsl
    .Fn(() => {
      for (const o of list) tsl.atomicStore(tally.element(o.at * WORDS + 1), 0);
    })()
    .compute(1, [1]);

/** What an eye sees: six planes, where it is, and how large something a metre away must be to matter */
export class Eye {
  private planes = Array.from({ length: 6 }, () => new T.Vector4());
  private sides: Bit = gpu && tsl.uniformArray(this.planes, 'vec4');
  readonly tiny: Bit = shared(0);
  private last = new T.Matrix4();
  private all = new T.Matrix4();
  private frustum = new T.Frustum();
  /** Look through a camera. Returns true when it moved. */
  look(c: T.Camera, tiny: number) {
    this.tiny.value = tiny;
    this.all.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    if (this.all.equals(this.last)) return false;
    this.last.copy(this.all);
    this.frustum.setFromProjectionMatrix(this.all, c.coordinateSystem);
    this.frustum.planes.forEach((p, i) => this.planes[i]!.set(p.normal.x, p.normal.y, p.normal.z, p.constant));
    return true;
  }
  /** Is any of this ball in view? */
  sees(at: Bit, r: Bit): Bit {
    const p = vec4(at, 1).toVar();
    let yes: Bit = null;
    for (let i = 0; i < 6; i++) {
      const inside = dot(this.sides.element(i), p).greaterThan(float(r).negate());
      yes = yes ? yes.and(inside) : inside;
    }
    return yes;
  }
}
/** The one that plays, and the sun that casts shadows */
export const player = new Eye(),
  sunny = new Eye();
const eyeAt: Bit = shared(new T.Vector3());

/** Programs to run, and the orders they fill */
interface Task {
  /** one program, or some that run one after the other */
  run: Bit | Bit[];
  orders: Order[];
  /** is there anything to do? */
  on: () => boolean;
}
const tasks = { player: [] as Task[], sun: [] as Task[] },
  clears: Partial<Record<keyof typeof tasks, Bit>> = {};
let stale = true;
/** Something was moved, so it must all be picked again */
export const stir = () => void (stale = true);
export function assign(eye: keyof typeof tasks, task: Task) {
  tasks[eye].push(task);
  delete clears[eye];
  stale = true;
}
const herds: Herd[] = [];
let age = 0;
/** Pick what to draw in this frame. Nothing is done while all is still. */
export function pick() {
  if (!gpu) return;
  // kinds there are none of are left out, once they have been drawn a few times and their shaders are ready
  if (stale || age < 5) {
    if (age < 5) age++;
    for (const h of herds) for (const m of h.drawn) m.visible = age < 5 || h.count > 0;
  }
  cam.updateMatrixWorld();
  eyeAt.value.setFromMatrixPosition(cam.matrixWorld);
  const list: Bit[] = [],
    add = (eye: keyof typeof tasks) => {
      list.push((clears[eye] ??= clear(tasks[eye].flatMap((t) => t.orders))));
      for (const t of tasks[eye]) if (t.on()) list.push(...[t.run].flat());
    };
  if (player.look(cam, LEAST.seen / U.px.value) || stale) add('player');
  stale = false;
  if (sun.shadow.needsUpdate) {
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);
    sunny.look(sun.shadow.camera, LEAST.casts / U.px.value);
    add('sun');
  }
  if (list.length) R3.compute(list);
}

/**
 * Let the sun's copies be the ones some other camera sees, to draw what is there from where it looks. They are picked
 * for the sun again before its shadows are next drawn.
 */
export function pickFor(c: T.Camera) {
  if (!gpu) return;
  c.updateMatrixWorld();
  sunny.look(c, LEAST.casts / U.px.value);
  const list: Bit[] = [(clears.sun ??= clear(tasks.sun.flatMap((t) => t.orders)))];
  for (const t of tasks.sun) if (t.on()) list.push(...[t.run].flat());
  R3.compute(list);
}

export interface HerdLook {
  material: T.Material;
  /** the shape up close, and the one from `far` metres away */
  near: T.BufferGeometry;
  simple?: T.BufferGeometry;
  far?: number;
  shadow?: boolean;
  receive?: boolean;
  /** what hides much of the rest is drawn first, so less is worked out that is not seen. The ground is 0. */
  order?: number;
}
/** Copies of a shape. Each has 16 numbers, see `spot` in tsl.ts */
export class Herd {
  count = 0;
  /** seen by the player, not by the sun */
  readonly meshes: T.Mesh[] = [];
  /** all of them, those of the sun as well */
  readonly drawn: T.Mesh[] = [];
  private marks: T.StorageBufferAttribute;
  constructor(
    readonly data: Float32Array,
    look: HerdLook,
  ) {
    const cap = data.length / 16,
      marks = (this.marks = new T.StorageBufferAttribute(data, 16)),
      from: Bit = tsl.storage(marks, 'mat4', cap).toReadOnly(),
      shapes = look.simple ? [look.near, look.simple] : [look.near];
    herds.push(this);
    age = 0;
    shapes[0]!.computeBoundingSphere();
    const ball = shapes[0]!.boundingSphere!;
    for (const eye of look.shadow ? (['player', 'sun'] as const) : (['player'] as const)) {
      const who = eye === 'sun' ? sunny : player,
        picks = shapes.map((shape) => {
          const o = new Order(shape),
            list = new T.StorageInstancedBufferAttribute(new Uint32Array(cap), 1),
            m = new T.Mesh(o.drawn({ iV: list }), look.material);
          m.userData.marks = marks;
          m.frustumCulled = false;
          // the sun has a layer of its own, for it sees other copies than the player does
          if (eye === 'sun') {
            m.layers.set(1);
            m.castShadow = true;
          } else {
            m.receiveShadow = look.receive ?? true;
            m.renderOrder = look.order ?? 0;
            this.meshes.push(m);
          }
          this.drawn.push(m);
          scene.add(m);
          return { o, into: tsl.storage(list, 'uint', cap) };
        });
      const run = Fn(() => {
        const I = from.element(instanceIndex).toVar(),
          at = I.mul(vec4(ball.center.x, ball.center.y, ball.center.z, 1)).xyz.toVar(),
          size = max(length(I.element(0).xyz), max(length(I.element(1).xyz), length(I.element(2).xyz))).toVar(),
          // room for swaying and popping up
          r = size.mul(ball.radius * 1.12).toVar(),
          away = length(at.sub(eyeAt)).toVar(),
          put = ({ o, into }: (typeof picks)[number]) => into.element(o.take()).assign(instanceIndex);
        If(
          size
            .greaterThan(0)
            .and(r.greaterThan(away.mul(who.tiny)))
            .and(who.sees(at, r)),
          () => {
            if (picks[1]) If(away.lessThan(look.far!), () => put(picks[0]!)).Else(() => put(picks[1]!));
            else put(picks[0]!);
          },
        );
      })().compute(cap, [64]);
      assign(eye, {
        run,
        orders: picks.map((p) => p.o),
        on: () => {
          run.count = this.count;
          return this.count > 0;
        },
      });
    }
  }
  /** These copies changed */
  send(from: number, n: number) {
    if (n <= 0) return stir();
    this.marks.addUpdateRange(from * 16, n * 16);
    this.marks.needsUpdate = true;
    stir();
  }
}
/** A herd made of flocks that come, go and change size, each under a number of its own */
export class Flocks {
  private herd: Herd;
  private at = new Map<number, { from: number; room: number; n: number }>();
  constructor(
    private cap: number,
    look: HerdLook,
  ) {
    this.herd = new Herd(new Float32Array(cap * 16), look);
  }
  /** Room for `n` copies in place of the old ones. Fill it, then call `done`. */
  make(key: number, n: number) {
    let p = this.at.get(key);
    if (!p || p.room < n) {
      if (p) this.wipe(p);
      const room = Math.min(Math.ceil(n * 1.25) + 8, this.cap - this.herd.count);
      p = { from: this.herd.count, room, n: 0 };
      this.herd.count += room;
      this.at.set(key, p);
    }
    p.n = Math.min(n, p.room);
    const all = this.herd.data.subarray(p.from * 16, (p.from + p.room) * 16);
    all.fill(0);
    return all;
  }
  done(key: number) {
    const p = this.at.get(key);
    if (p) this.herd.send(p.from, p.room);
  }
  private wipe(p: { from: number; room: number }) {
    this.herd.data.fill(0, p.from * 16, (p.from + p.room) * 16);
    this.herd.send(p.from, p.room);
  }
  clear() {
    this.at.clear();
    this.herd.count = 0;
    stir();
  }
}
