/**
 * The breakable city: placing, drawing, smashing, toppling, exploding and standing everything up again.
 *
 * Physics idea: a standing prop is one static collider. Before every physics step each fast vehicle is swept against a
 * grid of props. If it is about to hit one hard enough, the prop breaks BEFORE contact, so the car ploughs through and
 * only loses the speed we decide. Everything softer is left to the solver, so slow cars are stopped or push things.
 * Broken bits come from two fixed pools: RIGID real bodies for big pieces, LIGHT cheap bouncing ones for the small stuff.
 *
 * Drawing idea (few draw calls): the simple '_lo' version of every prop on the map stands in one table (stock.ts). Three index
 * lists say what is drawn of it: the main view, the shadow map and the wet-road reflection, one draw call each. They are written
 * again when the camera has moved 2 m or turned 4 degrees. Close to the camera a prop leaves the main list and is drawn in full
 * detail with one InstancedMesh per type. Everything loose is one more mesh, and only what can be seen of it: things behind you are left out, far ones and all shadows use the simple version.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderRef, Game, IProps } from '../core/contracts';
import { Layer } from '../core/contracts';
import type { ActorId, PropDef, Q4, V3, Vehicle } from '../core/types';
import { clamp, quatFromHeading, rotate, v3 } from '../core/math';
import { PROPS, type PropInfo, type PropShape } from './propdefs';
import { worth } from './builder';
import type { ShopGlass } from './shopglass';
import { Stock } from './stock';
import type { PropBoom } from './propboom';
import { partMesh } from './houseparts';
import { U } from '../render/midnight';
import { frontMesh } from './propdefs-fronts';

/** Real bodies and cheap bits. Of the bodies houses may have HOUSE at a time: a house beside a pile-up takes nothing from it, and the other way round. (replay/tape.ts knows these numbers too.) */
export const RIGID = 84, LIGHT = 96, HOUSE = 22;
/** Who looks after the parts of houses (houses.ts). They stand in the table of props and break in the same sweep, everything else is decided there. */
export interface PartKeeper {
  /** Factor on the speed that breaks part i for this car. */ ease(i: number, v: Vehicle): number;
  /** The share of its speed this wall may cost this car, out of `share`. */ toll(i: number, v: Vehicle, share: number): number;
  /** Part i has just gone. eff = how fast for a normal car, how = by what. */ broke(i: number, vel: V3, eff: number, by: ActorId, how: 'car' | 'blast' | 'shot'): void;
  /** A big piece hits the ground. */ landed(p: V3, half: V3): void;
  /** Everything stands again (props.restore). */ restore(): void;
  /** Houses that lie in ruins, as DOWN + number: they travel in the list of broken things. */ readonly downs: readonly number[];
  /** ... and come back out of it, without a sound. */ clear(list: readonly number[]): void;
}
export const DOWN = 1_000_000;
/** Balconies and awnings that hang on a wall are drawn so many metres far at most (the ones baked into the walls end at 60). */ const HUNG = 120;
const CELL = 8, VCELL = 72, REACH = 2.5, /** Things with a longer half than this stand in several squares of the grid. */ LONG = 4, /** Railway wagons and the like take only this share of the speed of whoever hits them: pushed over, not shot across the yard. */ HEAVY = 2000, HEAVE = .32, STAND = 0, GONE = 1, /** Reflections of things further away are not worth it. */ MIRROR2 = 85 ** 2, /** From these distances on the small shapes of a prop are left out. */ THIN = [40, 85, 160];
const key = (ix: number, iz: number) => (ix + 4096) * 8192 + (iz + 4096);
/** How the sweep feels. */
/** Go, slow, stop. */
const SIGNAL = [0x28ff96, 0xffa01e, 0xff2a16];
export const SMASH = {
  /** Share of the honest momentum exchange that the car really loses. */ loss: 0.6, lossBoost: 0.28, lossMax: 0.38,
  /** Look-ahead in physics steps and extra skin in metres. */ ahead: 1.35, skin: 0.07,
  /** A glancing touch still counts for this share of the full speed. */ glance: 0.5,
  life: 9, fade: 0.45, credit: 8,
} as const;

/** When a loose piece is put to sleep: squares of its speed (m/s) and turn (rad/s) in front of the player, and what is allowed behind them (further back than `back` metres) or more than `far` metres away. */ const REST = { still: .4, turn: 1, creep: 3, roll: 10, back: 14, far: 60 } as const;
interface PackedMesh { name: string; geometry: THREE.BufferGeometry; meta: any; lo: V3; hi: V3 }

// ------------------------------------------------------------------ drawing
type Attr = THREE.BufferAttribute;
/** Round everything: meshes that are never culled need no exact one, and it cannot be worked out from corners that are gone. */ const WIDE = new THREE.Sphere(new THREE.Vector3(), 1e4);
const arr = (m: PackedMesh, k: string) => (m.geometry.attributes[k] as Attr).array;
/** Everything that touches three.js. Absent in tests. */
class Draw {
  readonly root = new THREE.Group(); readonly near: THREE.Material; readonly flat: THREE.Material;
  constructor(readonly g: Game) { this.near = g.gfx.material('prop', { ifx: true }); this.flat = g.gfx.material('prop', { see: true }); this.root.name = 'props'; this.root.matrixAutoUpdate = false; g.gfx.scene.add(this.root); }
  /** A plain mesh in world space, for any mix of the three passes. */
  put(geo: THREE.BufferGeometry, name: string, main: boolean, shadow: boolean, mirror: boolean, mat = this.flat): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat); m.name = name; m.matrixAutoUpdate = false; this.root.add(m); if (shadow) this.g.gfx.castShadow(m); if (mirror) this.g.gfx.reflect(m); if (!main) m.layers.disable(0); return m;
  }
}
/** Full-detail props of one type close to the camera. iFx = lamp on, sway, shrink, seed. */
class Batch {
  im: THREE.InstancedMesh | null = null; n = 0; private cap = 0; private M!: Float32Array; private C!: Float32Array; private F!: THREE.InstancedBufferAttribute;
  constructor(private draw: Draw, readonly mesh: PackedMesh) {}
  private grow(): void {
    const cap = Math.max(8, this.cap * 2), old = this.im, g = new THREE.BufferGeometry(), src = this.mesh.geometry; for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index);
    const F = (this.F = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)); for (let i = 0; i < cap; i++) { F.array[i * 4] = 1; F.array[i * 4 + 3] = (i * .618) % 1; } g.setAttribute('iFx', F);
    const im = new THREE.InstancedMesh(g, this.draw.near, cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; im.frustumCulled = false; im.matrixAutoUpdate = false; im.name = 'near:' + this.mesh.name;
    const M = im.instanceMatrix.array as Float32Array, C = im.instanceColor.array as Float32Array; if (old) { M.set(this.M); C.set(this.C); this.draw.root.remove(old); old.geometry.dispose(); old.dispose(); } this.M = M; this.C = C; this.cap = cap; this.im = im; this.draw.root.add(im);
  }
  add(mats: Float32Array, tint: Float32Array, i: number): void { if (this.n >= this.cap) this.grow(); const o = this.n * 16, c = this.n * 3, a = i * 16; for (let e = 0; e < 16; e++) this.M[o + e] = mats[a + e]; for (let e = 0; e < 3; e++) this.C[c + e] = tint[i * 3 + e]; this.n++; }
  flush(): void { const im = this.im; if (!im) return; im.count = this.n; im.visible = this.n > 0; if (!this.n) return; for (const [a, w] of [[im.instanceMatrix, 16], [im.instanceColor!, 3]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * w); a.needsUpdate = true; } }
}
/** Growing vertex store in the shared format. */
class Store {
  P = new Float32Array(0); N = new Int8Array(0); C = new Uint8Array(0); A = new Uint8Array(0); U = new Float32Array(0); D = new Uint8Array(0); I: Uint32Array | Uint16Array = new Uint32Array(0); nv = 0; ni = 0;
  need(v: number, i: number): boolean {
    let grew = false; const up = <T extends Float32Array | Int8Array | Uint8Array | Uint32Array | Uint16Array>(a: T, n: number): T => { const b = new (a.constructor as any)(n); b.set(a); return b; };
    if (v * 3 > this.P.length) { const n = Math.max(v, Math.ceil((this.P.length / 3) * 1.6)); this.P = up(this.P, n * 3); this.N = up(this.N, n * 4); this.C = up(this.C, n * 4); this.A = up(this.A, n * 4); this.U = up(this.U, n * 2); this.D = up(this.D, n * 4); grew = true; }
    if (i > this.I.length) { this.I = up(this.I, Math.max(i, Math.ceil(this.I.length * 1.6))); grew = true; } return grew;
  }
  /** Everything but the pose: colour (tinted where it is paint), material, texture. */
  skin(m: PackedMesh, r: number, g: number, b: number, glow: number, burst = false): void {
    const n = m.geometry.attributes.position.count, v = this.nv, c = arr(m, 'aCol') as Uint8Array, a = arr(m, 'aMat') as Uint8Array, dyed = r < .999 || g < .999 || b < .999; this.C.set(c, v * 4); this.A.set(a, v * 4); this.U.set(arr(m, 'uv') as Float32Array, v * 2); this.D.set(arr(m, 'aCol2') as Uint8Array, v * 4);
    if (dyed || glow < 1) for (let i = 0; i < n; i++) { const o = (v + i) * 4, k = a[i * 4]; if (dyed && k === 1) { this.C[o] = tone(c[i * 4], r); this.C[o + 1] = tone(c[i * 4 + 1], g); this.C[o + 2] = tone(c[i * 4 + 2], b); } if (glow < 1 && (k === 7 || k === 10)) this.A[o + 2] = a[i * 4 + 2] * glow; }
    this.nv += n; const ix = m.geometry.index!.array; let at = this.ni; for (let i = 0; i < ix.length; i += 3) { const o = ix[i] * 4; if (burst && a[o + 3] === 1) continue; /* panes (part 1 in tools/blender/props.py): the glass of a phone box flies as shards, the frame tumbles empty */ this.I[at++] = ix[i] + v; this.I[at++] = ix[i + 1] + v; this.I[at++] = ix[i + 2] + v; } this.ni = at;
  }
  /** Transform a mesh into the store at vertex v. m = column-major 3x3 (with scale) and position. */
  pose(m: PackedMesh, v: number, T: Float32Array, s: number): void {
    const p = arr(m, 'position') as Float32Array, q = arr(m, 'normal') as Int8Array, n = p.length / 3, P = this.P, N = this.N, k = 1 / (s || 1), a = T[0], b = T[1], c = T[2], d = T[3], e = T[4], f = T[5], g = T[6], h = T[7], i = T[8], x0 = T[9], y0 = T[10], z0 = T[11];
    for (let j = 0, u = 0, w = v * 3, t = v * 4; j < n; j++, w += 3, t += 4, u += 4) { const x = p[j * 3], y = p[j * 3 + 1], z = p[j * 3 + 2]; P[w] = a * x + d * y + g * z + x0; P[w + 1] = b * x + e * y + h * z + y0; P[w + 2] = c * x + f * y + i * z + z0; const l = q[u] * k, m2 = q[u + 1] * k, o = q[u + 2] * k; N[t] = a * l + d * m2 + g * o; N[t + 1] = b * l + e * m2 + h * o; N[t + 2] = c * l + f * m2 + i * o; }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.boundingSphere = WIDE; const put = (k: string, a: any, w: number, norm: boolean): void => { const t = new THREE.BufferAttribute(a, w, norm); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); };
    put('position', this.P, 3, false); put('normal', this.N, 4, true); put('aCol', this.C, 4, true); put('aMat', this.A, 4, false); put('uv', this.U, 2, false); put('aCol2', this.D, 4, false); const ix = new THREE.BufferAttribute(this.I, 1); ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix); return g;
  }
}
/** sRGB byte times a linear tint, back to an sRGB byte. */
const tone = (c: number, k: number): number => { const l = (c / 255) ** 2.2 * k; return Math.min(255, 255 * l ** (1 / 2.2)); };
/** One 72 m square of standing props, those that are visible from furthest away first. */
class Cell { readonly list: number[] = []; dirty = true; constructor(readonly x: number, readonly z: number) {} }
/** Triangle corners the lists for the picture, the shadow map and the mirror have room for from the start: nearly twice the longest ones measured in roam, race and crash (116,000, 39,000 and 13,000). */ const ROOM = { cell: 200000, shade: 70000, mirror: 30000 };
/** One index list over the stock. The numbers in it need room, but no corners. */
class View {
  readonly mesh: THREE.Mesh; I: Uint32Array; n = 0; private geo = new THREE.BufferGeometry();
  constructor(draw: Draw, name: string, pass: [boolean, boolean, boolean], room: number, mat: THREE.Material) { this.I = new Uint32Array(room); this.geo.boundingSphere = WIDE; this.index(); this.mesh = draw.put(this.geo, name, ...pass, mat); this.mesh.frustumCulled = false; this.mesh.visible = false; }
  private index(): void { this.geo.setIndex(new THREE.BufferAttribute(this.I, 1).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute); }
  /** The first n corners of a list, for a copy of its mesh that starts at corner v. */
  take(ix: Uint32Array, n: number, v: number): void { if (this.n + n > this.I.length) { const b = new Uint32Array(Math.max(this.I.length * 2, this.n + n)); b.set(this.I.subarray(0, this.n)); this.I = b; } const I = this.I; let w = this.n; for (let a = 0; a < n; a++) I[w++] = ix[a] + v; this.n = w; }
  flush(): void { const g = this.geo; let ix = g.index!; if (ix.array !== this.I) { this.index(); ix = g.index!; } g.setDrawRange(0, this.n); this.mesh.visible = this.n > 0; if (this.n) { ix.clearUpdateRanges(); ix.addUpdateRange(0, this.n); ix.needsUpdate = true; } }
}

interface Kind {
  i: number; def: PropInfo; /** Parked at the kerb. */ car: boolean; mesh: PackedMesh | null; pieces: Piece[]; count: number; cull2: number; radius: number; height: number; /** Squared distance where the cheap mesh takes over. */ lod2: number;
  lo: PackedMesh | null; near: Batch | null; /** Index list of `lo` with the big shapes first, and how much of it to draw from THIN[0], [1], [2] metres away. */ ix: Uint32Array; cut: number[];
}
/** Physical shape of a pack mesh. lo = its simple version, if it has one, and reach = the distance where that takes over. */
interface Piece { /** Part of a house: its panes fall out first, and it costs nobody any speed. */ part?: boolean; name: string; mesh: PackedMesh | null; lo: PackedMesh | null; reach: number; off: V3; half: V3; shape: PropShape; solid: RAPIER.Shape | null; size: number }

class Rigid {
  /** Drawn in full detail in the last picture? */ fine = true; /** Where it is drawn now: 1 only in the picture, 2 everywhere, 4 only in the shadow map and the mirror. */ see = 0;
  on = false; mesh: Piece = null!; kind = -1; prop = -1; age = 0; life = 9; shrink = 0; glow = 1; mass = 10; cool = 0; grace = 0; sleep = false; /** Steps in a row in which it hardly moved. */ calm = 0; /** A piece of a house. */ house = false; scale = 1; r = 1; g = 1; b = 1; by: ActorId = 0; thud = 0; uid = 0;
  dx = 0; dy = 0; dz = 0; readonly half = v3(); readonly p = v3(); readonly q: Q4 = { x: 0, y: 0, z: 0, w: 1 }; readonly pp = v3(); readonly pq: Q4 = { x: 0, y: 0, z: 0, w: 1 }; readonly vel = v3(); readonly ref: ColliderRef & { kind: 'debris' };
  constructor(readonly i: number, readonly body: RAPIER.RigidBody, readonly col: RAPIER.Collider) { this.ref = { kind: 'debris', index: i, instigator: 0, until: 0 }; }
}
class Light {
  on = false; uid = 0; piece: Piece = null!; age = 0; life = 5; r = 1; g = 1; b = 1; rest = false; rad = .1; floaty = false; roll = false; /** Part of a house on its way down: 1 = tips over about its foot along (ax, az), 2 = drops and leans that way. k = how far it leans in the end, low = the height it comes to rest at. */ fall = 0; ax = 0; az = 0; th = 0; om = 0; k = 0; low = 0; scale = 1; readonly q0: Q4 = { x: 0, y: 0, z: 0, w: 1 }; readonly p = v3(); readonly v = v3(); readonly w = v3(); readonly q: Q4 = { x: 0, y: 0, z: 0, w: 1 };
}
/** Corners and triangle corners in the smallest list of loose things. */ const SOUP = [3000, 7000] as const;
/** One thing in the mesh of loose things. */
interface Part { r: Rigid | null; l: Light | null; m: PackedMesh }
const enum Job { Boom = 0, Break = 1, Spark = 2 }
interface Later { job: Job; t: number; i: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; k: number; by: ActorId; on: boolean }
interface Jet { on: boolean; x: number; y: number; z: number; t: number }

const FR = new THREE.Frustum(), PV = new THREE.Matrix4(), BALL = new THREE.Sphere();
const UPV = v3(0, 1, 0), A = v3(), B = v3(), P = v3(), W = v3(), TQ: Q4 = { x: 0, y: 0, z: 0, w: 1 }, IDQ: Q4 = { x: 0, y: 0, z: 0, w: 1 };
const FRUIT = [0xd9731a, 0xa81f1c, 0x7c9a2c, 0xd8b41f, 0x5a2340], CANS = [0xb8301c, 0xd98a14, 0x1f6a96, 0x8fb60f, 0xd8d4ca], WHITE = 0xffffff;
const lin = (h: number, o: THREE.Color) => o.setHex(h);
const qmul = (o: Q4, a: Q4, b: Q4): Q4 => { const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z; o.x = x; o.y = y; o.z = z; o.w = w; return o; };

export class Props implements IProps {
  readonly id = 'props';
  readonly defs: Record<string, PropDef> = PROPS;
  readonly stats = { rigid: 0, light: 0, sweepMs: 0, drawn: 0 };
  smashed = 0;
  /** Houses that fall (houses.ts). */ keeper: PartKeeper | null = null; private how: 'car' | 'blast' | 'shot' = 'shot'; /** Things that came later (ruins, a roof that sags), in the order in which they appeared. */ readonly came: number[] = [];
  /** What blows up, burns first and falls with an arc (propboom.ts, set by harm.ts). Null in small tests: then things go off at once, as in Crash Mode. */ boom: PropBoom | null = null; /** The last loose body that debris() has made. */ last: Rigid | null = null; private body: Rigid | null = null;
  get total(): number { return this.n; } idOf(i: number): string { return this.kinds[this.type[i]].def.id; }
  /** The shop windows (shopglass.ts): blasts, restarts and what was broken before a race go for them too. */ glass: ShopGlass | null = null; private both: number[] = [];
  private kinds: Kind[] = []; private kindOf = new Map<string, number>(); private pieces = new Map<string, Piece>();
  // placed props, one entry per index
  private n = 0; private type = new Uint8Array(256); private state = new Uint8Array(256); private pos = new Float32Array(1024); /* x y z heading */ private size = new Float32Array(256); private tint = new Float32Array(768); private mats = new Float32Array(4096);
  private cols: (RAPIER.Collider | null)[] = []; private grid = new Map<number, number[]>(); private view = new Map<number, Cell>(); private cells: Cell[] = []; private close = new Uint8Array(256); private closeList: number[] = []; private spare: number[] = []; /** The simple versions of all of them, for the graphics chip. */ private stock: Stock | null = null; /** Picture, shadow map and mirror. */ private views: View[] = []; private camTan = 0; private fineAt = 1; private gone: number[] = []; private windy: number[] = [];
  private rigid: Rigid[] = []; private light: Light[] = []; private later: Later[] = []; private jets: Jet[] = []; private lightAt = 0; private fresh = 0;
  private draw: Draw | null; private col = new THREE.Color(); private dirty = true; private camAt = v3(1e9); private camDir = v3(); private clock = 0; private windT = 0; private fast: Vehicle[] = [];
  private signals: { i: number; group: number; phase: number; from: number; per: number; lit: number }[] | null = null; private lens: THREE.Mesh | null = null; private lensT = 0;
  /** The list of loose things in sizes that double, each made when it is needed for the first time and kept: a changed list goes to the chip whole on an iPhone, so it must not stay as long as the longest one ever was. */ private soups: { S: Store; g: THREE.BufferGeometry }[] = []; private soup = new Store(); private soupK = -1; private soupMesh: THREE.Mesh | null = null; private soupSig: number[] = []; private soupN = 0; /** The list: only the picture | picture, shadow map and mirror | only shadow map and mirror. Where the second and the third part begin. */ private soupA = 0; private soupB = 0; private parts: Part[] = []; private partN = 0; private alpha = 1; private late = false; private poseT = new Float32Array(12); private soupStill = false;
  // result of the last sweep test
  private hitT = 0; private hitX = 0; private hitZ = 0;

  constructor(private g: Game) {
    this.draw = g.gfx?.scene ? new Draw(g) : null; const before = this.draw && g.gfx.before; if (before) { this.late = true; before.push(() => this.picture()); } // when the camera stands where the picture is taken from
    const R = g.physics.R, w = g.physics.world;
    for (let i = 0; i < RIGID; i++) {
      const body = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, -500 - i * 3, 0).setLinearDamping(.06).setAngularDamping(.35).setEnabled(false));
      const c = w.createCollider(R.ColliderDesc.cuboid(.2, .2, .2).setFriction(.65).setRestitution(.22).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS).setCollisionGroups(this.soft()), body), d = new Rigid(i, body, c);
      g.physics.tag(c, d.ref); this.rigid.push(d);
    }
    for (let i = 0; i < LIGHT; i++) this.light.push(new Light());
    for (let i = 0; i < 48; i++) this.later.push({ job: 0, t: 0, i: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, k: 0, by: 0, on: false });
    for (let i = 0; i < 6; i++) this.jets.push({ on: false, x: 0, y: 0, z: 0, t: 0 });
    g.physics.onContact((c) => {
      if (c.a.kind === 'prop') this.touched(c.a.index, c.b, c.speed); else if (c.b.kind === 'prop') this.touched(c.b.index, c.a, c.speed);
      else if (c.a.kind === 'debris') this.thud(c.a.index, c.speed, c.point); else if (c.b.kind === 'debris') this.thud(c.b.index, c.speed, c.point);
    });
    g.events.on('explosion', (e) => { this.smashInRadius(e.pos, e.radius, e.power, e.instigator); });
  }
  private soft(): number { return this.g.physics.groups(Layer.DEBRIS, Layer.WORLD | Layer.PROP | Layer.SETPIECE); }
  private hard(): number { return this.g.physics.groups(Layer.DEBRIS, Layer.WORLD | Layer.PROP | Layer.SETPIECE | Layer.DEBRIS); }
  private heavy(): number { return this.g.physics.groups(Layer.DEBRIS, Layer.ALL); }
  get standing(): number { return this.n - this.gone.length - this.unseen; } /** Placed, but not there yet. */ private unseen = 0;

  // ================================================================== placing
  private mesh(name: string): PackedMesh | null { const a = this.g.assets; return a?.has?.(name) ? (a.mesh(name) as PackedMesh) : ((partMesh(name) ?? frontMesh(name)) as PackedMesh | null); }
  private piece(name: string, shape?: PropShape): Piece {
    let p = this.pieces.get(name); if (p) return p;
    const m = this.mesh(name), h = m ? v3((m.hi.x - m.lo.x) / 2, (m.hi.y - m.lo.y) / 2, (m.hi.z - m.lo.z) / 2) : v3(.3, .2, .3), o = m?.meta?.off, s = m?.meta?.shape === 'ball' ? 'ball' : m?.meta?.shape === 'cyl' ? (m.meta.axis === 'x' ? 'cylx' : 'cyl') : shape ?? 'box', size = Math.hypot(h.x, h.y, h.z);
    p = { name, mesh: m, lo: this.mesh(name + '_lo'), reach: clamp(12 + size * 8, 16, 30), off: o ? v3(o[0], o[1], o[2]) : v3(), half: h, shape: s, solid: null, size, part: name.startsWith('h_') }; this.pieces.set(name, p); return p;
  }
  /** Sort the triangles of a mesh: shapes that matter from far away first. */
  private thin(m: PackedMesh | null): { ix: Uint32Array; cut: number[] } {
    if (!m) return { ix: new Uint32Array(0), cut: [0, 0, 0, 0] }; const I = m.geometry.index!.array, P = arr(m, 'position'), A = arr(m, 'aMat'), n = P.length / 3, up = Array.from({ length: n }, (_, i) => i), root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    // corners at the same place belong together, even if the pack stores them twice for a hard edge
    const seen = new Map<string, number>(); for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 200)},${Math.round(P[i * 3 + 1] * 200)},${Math.round(P[i * 3 + 2] * 200)}`, o = seen.get(k); if (o === undefined) seen.set(k, i); else up[root(i)] = root(o); } for (let k = 0; k < I.length; k += 3) { up[root(I[k])] = root(I[k + 1]); up[root(I[k + 1])] = root(I[k + 2]); }
    const area = new Float32Array(n), box = new Map<number, number[]>(); for (let k = 0; k < I.length; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; area[root(I[k])] += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; }
    for (let i = 0; i < n; i++) { const r = root(i); let b = box.get(r); if (!b) box.set(r, (b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])); for (let e = 0; e < 3; e++) { b[e] = Math.min(b[e], P[i * 3 + e]); b[e + 3] = Math.max(b[e + 3], P[i * 3 + e]); } }
    const level = (r: number): number => { const b = box.get(r)!, l = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]), g = A[r * 4] === 7 || A[r * 4] === 10; for (let q = 2; q >= 0; q--) if (worth(area[r] / 2, l, THIN[q], g)) return q + 1; return 0; }, ix = new Uint32Array(I.length), cut = [I.length, 0, 0, 0]; let w = 0;
    for (let q = 3; q >= 0; q--) { for (let k = 0; k < I.length; k += 3) if (level(root(I[k])) === q) { ix[w++] = I[k]; ix[w++] = I[k + 1]; ix[w++] = I[k + 2]; } if (q) cut[q] = w; } return { ix, cut };
  }
  private kind(type: string): Kind {
    const at = this.kindOf.get(type); if (at !== undefined) return this.kinds[at];
    const def = PROPS[type]; if (!def) throw new Error(`Unknown prop "${type}"`);
    const mesh = this.mesh(def.mesh), pieces: Piece[] = []; for (let k = 0; this.mesh(`${def.mesh}_k${k}`); k++) { const q = this.piece(`${def.mesh}_k${k}`, def.shape); pieces.push(q); if (!def.pieces.includes(q.name)) def.pieces.push(q.name); }
    const D = this.draw, k: Kind = { i: this.kinds.length, def, car: type.startsWith('parked_'), mesh, pieces, count: 0, cull2: Math.min(def.cullDist ?? 200, def.hung ? HUNG : 1e9) ** 2, radius: Math.hypot(def.half.x, def.half.z), height: def.half.y * 2, lod2: clamp(12 + def.half.y * 4.5 + Math.max(def.half.x, def.half.z) * 8, 16, 38) ** 2, lo: this.mesh(def.mesh + '_lo') ?? mesh, near: D && mesh && !def.part && !def.hung ? new Batch(D, mesh) : null, ...(D ? this.thin(this.mesh(def.mesh + '_lo') ?? mesh) : { ix: new Uint32Array(0), cut: [0, 0, 0, 0] }) };
    this.kinds.push(k); this.kindOf.set(type, k.i); return k;
  }
  private room(): void {
    if (this.n < this.type.length) return; const k = this.n < 16384 ? 2 : 1.25, up = <T extends Float32Array | Uint8Array | Int32Array>(a: T): T => { const b = new (a.constructor as any)(a.length * k); b.set(a); return b; };
    this.type = up(this.type); this.state = up(this.state); this.pos = up(this.pos); this.size = up(this.size); this.tint = up(this.tint); this.mats = up(this.mats); this.close = up(this.close);
  }
  add(type: string, pos: V3, heading: number, scale = 1, tint?: number): number {
    const k = this.kind(type), d = k.def, i = this.n; this.room(); this.n++; k.count++; this.raw.push(i); this.type[i] = k.i; this.state[i] = STAND; this.size[i] = scale;
    const o = i * 4, s = Math.sin(heading), c = Math.cos(heading), m = this.mats, a = i * 16; this.pos[o] = pos.x; this.pos[o + 1] = pos.y; this.pos[o + 2] = pos.z; this.pos[o + 3] = heading;
    m[a] = c * scale; m[a + 2] = -s * scale; m[a + 5] = scale; m[a + 8] = s * scale; m[a + 10] = c * scale; m[a + 12] = pos.x; m[a + 13] = pos.y; m[a + 14] = pos.z; m[a + 15] = 1;
    const t = tint ?? (d.tints.length ? d.tints[Math.abs(Math.round(pos.x * 7.3 + pos.z * 13.7)) % d.tints.length] : WHITE), q = lin(t, this.col); this.tint[i * 3] = q.r; this.tint[i * 3 + 1] = q.g; this.tint[i * 3 + 2] = q.b;
    const ph = this.g.physics, R = ph.R, h = d.half; if (d.part || d.hung) this.cols.push(null); else { const desc = d.shape === 'cyl' ? R.ColliderDesc.cylinder(h.y * scale, h.x * scale) : R.ColliderDesc.cuboid(h.x * scale, h.y * scale, h.z * scale);
    const col = ph.world.createCollider(desc.setTranslation(pos.x, pos.y + h.y * scale, pos.z).setRotation(quatFromHeading(TQ, heading)).setFriction(.35).setRestitution(.1).setCollisionGroups(ph.groups(Layer.PROP, Layer.VEHICLE | Layer.DEBRIS))); ph.tag(col, { kind: 'prop', index: i }); this.cols.push(col); }
    if (!d.part || d.part === 'wall' || d.part === 'up') { // floors, ruins, letters and furniture are for the eye: no car and no blast looks for them
   
    const ck = key(Math.floor(pos.x / CELL), Math.floor(pos.z / CELL)); let l = this.grid.get(ck); if (!l) this.grid.set(ck, (l = [])); l.push(i);
    if (Math.max(h.x, h.z) * scale > LONG) for (const e of [-1, -.5, .5, 1]) { const u = h.x > h.z ? h.x * scale * e : 0, w = h.x > h.z ? 0 : h.z * scale * e, q2 = key(Math.floor((pos.x + c * u + s * w) / CELL), Math.floor((pos.z - s * u + c * w) / CELL)); let g2 = this.grid.get(q2); if (!g2) this.grid.set(q2, (g2 = [])); if (!g2.includes(i)) g2.push(i); } /* a wagon is found at both ends too, not only from its middle */ }
    const vx = Math.floor(pos.x / VCELL), vz = Math.floor(pos.z / VCELL), vk = key(vx, vz); let v = this.view.get(vk); if (!v) { this.view.set(vk, (v = new Cell((vx + .5) * VCELL, (vz + .5) * VCELL))); this.cells.push(v); } v.list.push(i); v.dirty = true;
    if (d.windTopple !== undefined) this.windy.push(i); this.dirty = true; this.signals = null; return i;
  }

  // ================================================================== before the physics step
  fixedUpdate(dt: number): void {
    const t0 = performance.now(); this.clock += dt; this.fresh = Math.max(0, this.fresh - dt * 34);
    for (const l of this.later) if (l.on && (l.t -= dt) <= 0) { l.on = false; this.run(l); }
    const list = this.g.vehicles?.list; this.fast.length = 0;
    if (list) for (let i = 0; i < list.length; i++) { const v = list[i], s = v.vel, q = s.x * s.x + s.y * s.y + s.z * s.z; if (q > 1.4) { this.sweep(v, Math.sqrt(q), dt); if (q > 20) this.fast.push(v); } }
    this.stepRigid(dt); this.stepJets(dt); this.stepWind(dt); this.stats.sweepMs = performance.now() - t0;
  }
  /** Moving car box against one prop, seen from above, plus a height check. Fills hitT and the direction car -> prop. */
  private meets(v: Vehicle, cx: number, cy: number, cz: number, i: number, T: number): boolean {
    const o = i * 4, k = this.kinds[this.type[i]], s = this.size[i], h = k.def.half, px = this.pos[o] - cx, pz = this.pos[o + 2] - cz, H = v.def.half, m = v.mods.scale, hx = H.x * m, hy = H.y * m, hz = H.z * m, R = v.right, U = v.up, F = v.fwd;
    const ey = hx * Math.abs(R.y) + hy * Math.abs(U.y) + hz * Math.abs(F.y), y0 = this.pos[o + 1]; if (cy - ey > y0 + k.height * s || cy + ey < y0) return false;
    const a = this.pos[o + 3], sa = Math.sin(a), ca = Math.cos(a); let rl = Math.hypot(R.x, R.z), fl = Math.hypot(F.x, F.z); if (rl < .2) rl = 0; if (fl < .2) fl = 0;
    let t0 = -1e9, t1 = T, nx = 0, nz = 0;
    for (let q = 0; q < 4; q++) {
      const x = q === 0 ? R.x / rl : q === 1 ? F.x / fl : q === 2 ? ca : sa, z = q === 0 ? R.z / rl : q === 1 ? F.z / fl : q === 2 ? -sa : ca; if ((q === 0 && !rl) || (q === 1 && !fl)) continue;
      const r = hx * Math.abs(R.x * x + R.z * z) + hy * Math.abs(U.x * x + U.z * z) + hz * Math.abs(F.x * x + F.z * z) + (h.x * Math.abs(ca * x - sa * z) + h.z * Math.abs(sa * x + ca * z)) * s + SMASH.skin;
      const d = px * x + pz * z, w = v.vel.x * x + v.vel.z * z; // the prop drifts by -w relative to the car
      if (Math.abs(w) < 1e-4) { if (Math.abs(d) > r) return false; continue; }
      const e = (d - Math.sign(w) * r) / w, l = (d + Math.sign(w) * r) / w; if (e > t0) { t0 = e; nx = x * Math.sign(d || w); nz = z * Math.sign(d || w); } if (l < t1) t1 = l; if (t0 > t1) return false;
    }
    if (t1 < 0) return false; this.hitT = Math.max(0, t0);
    if (t0 <= 0) { const l = Math.hypot(px, pz) || 1; nx = px / l; nz = pz / l; }
    this.hitX = nx; this.hitZ = nz; return true;
  }
  private sweep(v: Vehicle, speed: number, dt: number): void {
    const H = v.def.half, m = v.mods.scale, T = dt * SMASH.ahead, lift = (H.y + .3) * m, cx = v.pos.x + v.up.x * lift, cy = v.pos.y + v.up.y * lift, cz = v.pos.z + v.up.z * lift, rad = Math.hypot(H.x, H.y, H.z) * m + REACH, ex = v.vel.x * T, ez = v.vel.z * T;
    const x0 = Math.floor((Math.min(cx, cx + ex) - rad) / CELL), x1 = Math.floor((Math.max(cx, cx + ex) + rad) / CELL), z0 = Math.floor((Math.min(cz, cz + ez) - rad) / CELL), z1 = Math.floor((Math.max(cz, cz + ez) + rad) / CELL), far = rad + speed * T;
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const l = this.grid.get(key(ix, iz)); if (!l) continue;
      for (let q = 0; q < l.length; q++) {
        const i = l[q]; if (this.state[i] !== STAND) continue; const o = i * 4, dx = this.pos[o] - cx, dz = this.pos[o + 2] - cz; if (dx * dx + dz * dz > (far + Math.max(0, this.kinds[this.type[i]].radius * this.size[i] - REACH)) ** 2) continue;
        if (this.meets(v, cx, cy, cz, i, T)) this.ram(v, i, speed);
      }
    }
  }
  private massK(kg: number): number { return clamp(Math.sqrt(kg / 1400), .75, 2.8); }
  private owner(v: Vehicle): ActorId { return v.kind !== 'player' && v.instigator && v.instigatorUntil > this.g.time.now ? v.instigator : v.id; }
  private ram(v: Vehicle, i: number, speed: number): void {
    const k = this.kinds[this.type[i]], d = k.def, vn = v.vel.x * this.hitX + v.vel.z * this.hitZ; if (vn <= .3) return;
    const kg = v.def.handling.mass * v.mods.mass, ram = Math.max(1, v.mods.ram), eff = Math.max(vn, speed * SMASH.glance) * this.massK(kg) * ram * (v.boosting ? 1.2 : 1), own = d.part ? this.keeper : null, soft = own?.ease(i, v) ?? 1, need = d.breakSpeed * Math.sqrt(this.size[i]) * soft;
    if (eff < (own ? need : d.push)) return; const nx = this.hitX, nz = this.hitZ, by = this.owner(v); if (this.hold?.(i, by)) return;
    if (eff < need) { set3(P, v.vel.x * .75 + nx, 1.2, v.vel.z * .75 + nz); this.how = 'car'; this.fell(i, P, eff, by, true); return; }
    // the price: a tuned share of a real collision, along the line of the hit
    const M = d.mass * this.size[i], share = Math.min(SMASH.lossMax, (M / (M + kg)) * (v.boosting ? SMASH.lossBoost : SMASH.loss) / ram), dv = Math.max(vn, 0) * (own ? own.toll(i, v, share) : share);
    this.how = 'car'; this.fell(i, v.vel, eff, by, false);
    if (dv > .05) { set3(A, -nx * dv * kg, 0, -nz * dv * kg); if (M > 140) { const side = clamp((this.pos[i * 4] - v.pos.x) * v.right.x + (this.pos[i * 4 + 2] - v.pos.z) * v.right.z, -1, 1) * .16, c = v.def.handling.comY; set3(B, v.pos.x + v.right.x * side + v.up.x * c, v.pos.y + v.right.y * side + v.up.y * c, v.pos.z + v.right.z * side + v.up.z * c); this.g.vehicles.kick(v, A, B); } else this.g.vehicles.kick(v, A); }
  }
  /** The solver reported a real contact with a standing prop. */
  private touched(i: number, o: ColliderRef, speed: number): void {
    if (this.state[i] !== STAND || speed < 2 || this.hold?.(i, o.kind === 'vehicle' ? this.owner(o.vehicle) : o.kind === 'debris' && o.until > this.g.time.now ? o.instigator : 0)) return; const d = this.kinds[this.type[i]].def;
    if (o.kind === 'debris') {
      const r = this.rigid[o.index]; if (!r?.on || r.shrink > 0) return; const eff = speed * clamp(Math.sqrt(r.mass / 230), .16, 1.7);
      if (eff > d.breakSpeed * .85) this.queue(Job.Break, 0, i, 0, 0, 0, r.vel.x * .8, 1.5, r.vel.z * .8, eff, o.until > this.g.time.now ? o.instigator : 0);
    } else if (o.kind === 'vehicle') {
      const v = o.vehicle, eff = speed * this.massK(v.def.handling.mass * v.mods.mass) * Math.max(1, v.mods.ram); if (eff > d.breakSpeed) this.queue(Job.Break, 0, i, 0, 0, 0, v.preVel.x * .8, 1.5, v.preVel.z * .8, eff, this.owner(v));
    }
  }

  /** Something heavy came down: dust, a clang, a shudder. */
  private thud(i: number, speed: number, at: V3): void {
    const r = this.rigid[i]; if (!r?.on || r.mass < 60 || speed < 4.5 || r.thud > this.clock) return; r.thud = this.clock + .3; const k = clamp((speed / 14) * Math.sqrt(r.mass / 200), .25, 1.6), d = r.kind >= 0 ? this.kinds[r.kind].def : null, tall = !!d?.topple;
    this.g.fx?.burst('dust', at, { power: k }); this.g.fx?.shake(k * .22, at); if (d?.material === 'metal') this.g.fx?.burst('sparks', at, { power: k * .6 }); if (d?.material === 'plant') this.g.fx?.burst('leaves', at, { power: k * 1.5, size: 1.3 });
    this.g.audio?.play(d?.material === 'plant' ? 'wood' : tall ? 'pole' : 'debris', { pos: at, vol: clamp(k, .3, 1), rate: tall ? .8 : 1 });
  }

  // ================================================================== breaking
  /** Crash Mode: things that may not break yet, by index and by who does it (the fuse of a step that the player can still do). */ hold: ((i: number, by: ActorId) => boolean) | null = null;
  where(i: number): V3 { return v3(this.pos[i * 4], this.pos[i * 4 + 1], this.pos[i * 4 + 2]); }
  /** Whole things that explode, within r metres of a place. */
  explosives(x: number, z: number, r: number): number[] { const out: number[] = []; for (let i = 0; i < this.n; i++) if (this.state[i] === STAND && this.kinds[this.type[i]].def.effect === 'explode' && Math.hypot(this.pos[i * 4] - x, this.pos[i * 4 + 2] - z) <= r) out.push(i); return out; }
  smash(i: number, vel: V3, force: number, by: ActorId): void { if (i >= 0 && i < this.n && this.state[i] === STAND) { copy3(P, vel); this.how = 'shot'; this.fell(i, P, Math.max(this.kinds[this.type[i]].def.breakSpeed, force * 16), by, false); } }
  smashInRadius(pos: V3, r: number, power: number, by: ActorId): number {
    let hits = 0; const R = r + 1.5, x0 = Math.floor((pos.x - R) / CELL), x1 = Math.floor((pos.x + R) / CELL), z0 = Math.floor((pos.z - R) / CELL), z1 = Math.floor((pos.z + R) / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const l = this.grid.get(key(ix, iz)); if (!l) continue;
      for (let q = 0; q < l.length; q++) {
        const i = l[q]; if (this.state[i] !== STAND) continue; const o = i * 4, k = this.kinds[this.type[i]], s = this.size[i], dx = this.pos[o] - pos.x, dz = this.pos[o + 2] - pos.z, y0 = this.pos[o + 1], dy = pos.y < y0 ? y0 - pos.y : Math.max(0, pos.y - y0 - k.height * s), flat = Math.max(0, Math.hypot(dx, dz) - k.radius * s * .8), d = Math.hypot(flat, dy);
        if (d > r) continue; const near = 1 - d / r, eff = power * (.55 + .9 * near); if (eff < k.def.breakSpeed * .62 || this.hold?.(i, by)) continue;
        const h = Math.hypot(dx, dz) || 1, push = power * (.35 + near); hits++; const vx = (dx / h) * push, vz = (dz / h) * push, vy = 1 + power * .28 * near;
        if (k.def.effect === 'explode' && this.boom?.lit(i, d, eff, by)) continue;
        if (k.def.effect === 'explode' || this.fresh > 26) this.queue(Job.Break, .05 + d * .022 + this.g.rng.next() * .05, i, 0, 0, 0, vx, vy, vz, eff, by); else { set3(P, vx, vy, vz); this.how = 'blast'; this.fell(i, P, eff, by, false); }
      }
    }
    return hits + (this.glass?.blast(pos, r, power, by) ?? 0);
  }
  /** A car has hit the wall of a house at p, `speed` m/s straight into it: what hangs over that place on the wall comes down (balconies, awnings). n = away from the wall. Returns how many. */
  shake(p: V3, nx: number, nz: number, speed: number, by: ActorId): number {
    let n = 0; const c0 = Math.floor((p.x - 6) / CELL), c1 = Math.floor((p.x + 6) / CELL), d0 = Math.floor((p.z - 6) / CELL), d1 = Math.floor((p.z + 6) / CELL); for (let ix = c0; ix <= c1; ix++) for (let iz = d0; iz <= d1; iz++) for (const i of this.grid.get(key(ix, iz)) ?? []) {
      const d = this.kinds[this.type[i]].def; if (!d.hung || this.state[i] !== STAND || speed < d.hung || this.hold?.(i, by)) continue; const o = i * 4, x = this.pos[o] - p.x, z = this.pos[o + 2] - p.z, up = this.pos[o + 1] - p.y, side = Math.abs(x * nz - z * nx) - d.half.x * this.size[i], out = x * nx + z * nz;
      if (side > 3 - d.half.x || out < -1 || out > 2.5 || up < 0 || up > (speed > d.hung * 1.5 ? 8 : 5)) continue; /* the second floor needs a harder blow */ this.queue(Job.Break, .05 + up * .025, i, 0, 0, 0, nx * 1.7, .2, nz * 1.7, d.breakSpeed, by); n++; } return n;
  }
  private queue(job: Job, t: number, i: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, k: number, by: ActorId): void {
    let s: Later | null = null; for (const l of this.later) { if (!l.on) { s = s ?? l; } else if (job === Job.Break && l.job === job && l.i === i) return; } if (!s) return;
    s.on = true; s.job = job; s.t = t; s.i = i; s.x = x; s.y = y; s.z = z; s.vx = vx; s.vy = vy; s.vz = vz; s.k = k; s.by = by;
  }
  private run(l: Later): void {
    set3(P, l.vx, l.vy, l.vz);
    if (l.job === Job.Break) { this.how = 'blast'; if (this.state[l.i] === STAND) this.fell(l.i, P, l.k, l.by, false); return; }
    set3(B, l.x, l.y, l.z);
    if (l.job === Job.Boom) { const b = this.kinds[this.type[l.i]].def.blast ?? [9, 9]; this.g.physics.explode(B, b[0], b[1], l.by); this.g.fx?.shake(.25 + b[1] * .02, B); }
    else this.g.fx?.burst('sparks', B, { vel: P, power: l.k, count: Math.round(10 + 14 * l.k) });
  }

  /** Take one prop down. vel = speed of what hit it, eff = effective closing speed, shoved = only pushed loose. */
  private fell(i: number, vel: V3, eff: number, by: ActorId, shoved: boolean): void {
    const g = this.g, o = i * 4, k = this.kinds[this.type[i]], d = k.def, s = this.size[i], x = this.pos[o], y = this.pos[o + 1], z = this.pos[o + 2], head = this.pos[o + 3], rng = g.rng, vx = vel.x, vy = vel.y, vz = vel.z, sp = Math.hypot(vx, vz);
    this.state[i] = GONE; this.cols[i]?.setEnabled(false); this.gone.push(i); this.smashed++; this.hide(i); (g.gfx as any)?.lampsOff?.(i);
    if (d.part) { const how = this.how, on = v3(vx, vy, vz); /* a wall: torn pieces, and then the house looks what that means */ this.shatter(k, i, x, y, z, quatFromHeading(TQ, head), s, vx * .8, vy, vz * .8, by, this.tint[i * 3], this.tint[i * 3 + 1], this.tint[i * 3 + 2]); g.events.emit('smash', { type: 'house_wall' /* one name for all of them on the score */, value: d.value, force: clamp(.4 + eff / 25, .5, 2), pos: v3(x, y + d.half.y * s, z), vel: v3(vx, vy, vz), material: d.material, big: false, instigator: by }); this.keeper?.broke(i, on, eff, by, how); return; }
    this.body = null; const crowded = this.fresh > 30, flat = sp > .5 ? 1 / sp : 0, dx = vx * flat, dz = vz * flat, whole = !crowded || d.topple;
    if (d.topple && !(eff > 44 && k.pieces.length > 2 && rng.chance(.3))) {
      // hinge at the foot: the top goes over in the direction of the hit, a fast hit also throws the whole thing
      const lean = sp > .5 ? 1 : 0, a = rng.next() * 6.283, tx = lean ? dx : Math.cos(a), tz = lean ? dz : Math.sin(a), hy = d.half.y * s, throwK = clamp((sp - 9) / 30, 0, 1), w = clamp(.75 + sp * .045, .8, 2.6) * Math.min(1, 4 / hy + .35), carry = Math.max(0, w * hy * .55 * (1 - throwK) + sp * .62 * throwK);
      const r = this.whole(i, k, by, 11); if (r) { set3(A, tx * carry, 1 + throwK * 4.2, tz * carry); r.body.setLinvel(A, true); set3(W, tz * w * (1 + throwK), rng.range(-.5, .5) * (1 + throwK * 2), -tx * w * (1 + throwK)); r.body.setAngvel(W, true); r.grace = .55; }
    } else if (k.pieces.length === 0 || shoved || (whole && eff < d.breakSpeed * d.whole)) {
      const r = this.whole(i, k, by, SMASH.life); if (r) { const light = clamp(60 / d.mass, .25, 1.1), slow = d.mass > HEAVY ? HEAVE : 1; set3(A, vx * slow * lerp(.75, 1.05, rng.next()) + rng.range(-1, 1) * sp * .10 * light, shoved ? .6 : 1.2 + sp * .16 * light, vz * slow * lerp(.75, 1.05, rng.next()) + rng.range(-1, 1) * sp * .10 * light); r.body.setLinvel(A, true); const w = (shoved ? .8 : clamp(sp * .4, 2, 13) * Math.min(1, light + .2)) * slow; set3(W, dz * w + rng.range(-.4, .4) * w, rng.range(-.7, .7) * w, -dx * w + rng.range(-.4, .4) * w); r.body.setAngvel(W, true); r.grace = shoved || d.hung ? 0 : .5; /* what comes off a house stays soft for ever: it never touches a car */ }
    } else this.shatter(k, i, x, y, z, quatFromHeading(TQ, head), s, vx, vy, vz, by, this.tint[i * 3], this.tint[i * 3 + 1], this.tint[i * 3 + 2]);
    this.extras(k, i, x, y, z, s, vx, vy, vz, sp, by, shoved); this.boom?.fell(i, d.id, this.body, sp, by, shoved);
    g.events.emit('smash', { type: d.id, value: d.value, force: clamp(.4 + eff / 25, .5, 3), pos: v3(x, y + d.half.y * s, z), vel: v3(vx, vy, vz), material: d.material, big: d.value >= 180 || d.mass >= 200, instigator: by });
  }
  /** Every piece leaves where it stood, with the speed of the hit plus its own ideas. High parts lag, so they rain over the car. */
  private shatter(k: Kind, i: number, x: number, y: number, z: number, q: Q4, s: number, vx: number, vy: number, vz: number, by: ActorId, cr: number, cg: number, cb: number): void {
    const d = k.def, n = k.pieces.length, rng = this.g.rng, sp = Math.hypot(vx, vz), max = this.fresh > 34 ? 2 : this.fresh > 20 ? 4 : n, qx = q.x, qy = q.y, qz = q.z, qw = q.w; let made = 0;
    for (let e = 0; e < n && made < max; e++) {
      const c = k.pieces[(e + i) % n]; if (max < n && c.size < .35) continue; TQ.x = qx; TQ.y = qy; TQ.z = qz; TQ.w = qw; rotate(A, TQ, c.off); const up = clamp(c.off.y / Math.max(.5, k.height), 0, 1), ox = A.x, oz = A.z;
      const small = s * (1 - .34 * clamp((c.size - .75) / .9, 0, 1)); // a whole shop counter tumbling over the bonnet hides the road: the biggest slabs lose their edges as they break off
      const r = this.spawn(c, x + ox * s, y + A.y * s + .03, z + oz * s, TQ, small, by, !!d.part); if (!r) break; made++; this.setMass(r, Math.max(2, (d.mass / n) * clamp(c.size, .5, 1.4))); r.r = cr; r.g = cg; r.b = cb;
      const f = lerp(1.08, .50, up) * rng.range(.72, 1.08), big = clamp((c.size - .6) / 1.2, 0, 1), way = rng.range(-1, 1), side = (way + Math.sign(way || 1) * big * .9) * (1.2 + sp * (.13 + big * .07)), l = Math.hypot(ox, oz) + .3, out = 1.2 + sp * .07;
      set3(A, vx * f + (ox / l) * out - (vz / (sp || 1)) * side, vy * .5 + 1.4 + sp * .075 * (1 + up) + rng.next() * (1.5 + sp * .05) * (1 - big * .5), vz * f + (oz / l) * out + (vx / (sp || 1)) * side); if (d.part && d.material === 'glass') A.y = A.y * .3 - .8; /* what is left of a window frame drops */ r.body.setLinvel(A, true);
      const w = clamp(2 + sp * .32, 2, 15) * (.5 + rng.next()) / Math.max(.7, c.size); set3(W, rng.range(-w, w), rng.range(-w, w), rng.range(-w, w)); r.body.setAngvel(W, true);
    }
    this.fresh += made;
  }
  /** Loose bits, jets, sparks, bangs. Bursts of splinters, papers, leaves and the visible water come from the fx module, which listens to 'smash'. */
  private extras(k: Kind, i: number, x: number, y: number, z: number, s: number, vx: number, vy: number, vz: number, sp: number, by: ActorId, shoved: boolean): void {
    const d = k.def, rng = this.g.rng, mid = y + d.half.y * s;
    if (!shoved) for (const [name, cnt] of d.bits) for (let e = 0; e < cnt; e++) {
      const h = d.half; if (this.fresh > 40 && e > 2) break; this.fling(name, x + rng.range(-h.x, h.x) * .8, y + .3 + rng.next() * h.y * 1.4, z + rng.range(-h.x, h.x) * .8, vx * rng.range(.45, 1.05) + rng.range(-1, 1) * (1.5 + sp * .16), 2 + rng.next() * (3 + sp * .10) + Math.max(0, vy) * .4, vz * rng.range(.45, 1.05) + rng.range(-1, 1) * (1.5 + sp * .16));
    }
    set3(B, x, mid, z); set3(A, vx * .5, 2, vz * .5);
    switch (d.effect) {
      case 'hydrant': { const j = this.jets.find((q) => !q.on) ?? this.jets[0]; j.on = true; j.x = x; j.y = y; j.z = z; j.t = 8; break; }
      case 'explode': if (!shoved && !this.boom?.up(i, x + vx * .06, mid, z + vz * .06, by, sp > 4 ? .07 : .02)) this.queue(Job.Boom, sp > 4 ? .07 : .02, i, x + vx * .06, mid, z + vz * .06, 0, 0, 0, 1, by); break;
      case 'sparks': if (d.topple) this.queue(Job.Spark, .12, i, x + vx * .05, y + d.half.y * 1.9, z + vz * .05, vx * .3, 1, vz * .3, 1, by); break; // the head shorts out as it starts to fall
    }
  }

  // ================================================================== debris: real bodies
  private shapeOf(p: Piece, s: number): RAPIER.Shape {
    if (p.solid && s === 1) return p.solid; const R = this.g.physics.R, h = p.half, k = .94 * s, m = .035; let c: RAPIER.Shape;
    if (p.shape === 'ball') c = new R.Ball(h.x * s); else if (p.shape === 'box') c = new R.Cuboid(Math.max(m, h.x * k), Math.max(m, h.y * k), Math.max(m, h.z * k));
    else c = p.shape === 'cyl' ? new R.Cylinder(Math.max(m, h.y * k), Math.max(h.x, h.z) * k) : p.shape === 'cylx' ? new R.Cylinder(Math.max(m, h.x * k), Math.max(h.y, h.z) * k) : new R.Cylinder(Math.max(m, h.z * k), Math.max(h.x, h.y) * k);
    if (s === 1) p.solid = c; return c;
  }
  private free(house = false): Rigid | null {
    let best: Rigid | null = null, score = -1; const c = this.camAt; let full = false; if (house) { let n = 0; for (const r of this.rigid) if (r.on && r.house) n++; full = n >= HOUSE; }
    for (const r of this.rigid) {
      if (!r.on) { if (full) continue; return r; } if (full && !r.house) continue; let s = r.age / r.life + (r.sleep ? .5 : 0) - Math.min(.3, r.mesh.size * .1); if (r.age < .4) s -= 2;
      if (this.draw) { const x = r.p.x - c.x, z = r.p.z - c.z; if (x * this.camDir.x + z * this.camDir.z < -2) s += 2; } if (s > score) { score = s; best = r; }
    }
    if (best) this.retire(best); return best;
  }
  /** Wake a pooled body as a copy of `p`, mesh origin at x y z. */
  private spawn(p: Piece, x: number, y: number, z: number, q: Q4, s: number, by: ActorId, house = false): Rigid | null {
    const r = this.free(house); if (!r) return null; r.house = house; const b = r.body, half = Math.SQRT1_2;
    r.on = true; r.uid++; r.thud = 0; /* the clock starts again with every run */ r.mesh = p; r.kind = -1; r.prop = -1; r.age = 0; r.life = SMASH.life * (.8 + this.g.rng.next() * .4); r.shrink = 0; r.glow = 1; r.cool = .25; r.fine = true; r.grace = r.calm = 0; r.sleep = false; r.scale = s; r.r = r.g = r.b = 1; r.by = by; r.dx = r.dy = r.dz = 0;
    r.ref.instigator = by; r.ref.until = this.g.time.now + SMASH.credit; r.half.x = p.half.x * s; r.half.y = p.half.y * s; r.half.z = p.half.z * s;
    r.col.setShape(this.shapeOf(p, s)); if (p.shape === 'cylx') r.col.setRotationWrtParent({ x: 0, y: 0, z: half, w: half }); else if (p.shape === 'cylz') r.col.setRotationWrtParent({ x: half, y: 0, z: 0, w: half }); else r.col.setRotationWrtParent(IDQ);
    r.col.setCollisionGroups(p.size > .7 ? this.hard() : this.soft()); r.col.setFriction(p.shape === 'box' ? .65 : .4);
    set3(r.p, x, y, z); copy3(r.pp, r.p); r.q.x = r.pq.x = q.x; r.q.y = r.pq.y = q.y; r.q.z = r.pq.z = q.z; r.q.w = r.pq.w = q.w; b.setEnabled(true); b.setTranslation(r.p, true); b.setRotation(r.q, true); set3(r.vel, 0, 0, 0); return r;
  }
  private setMass(r: Rigid, kg: number): void { r.mass = kg; r.col.setMass(kg); }
  /** The whole prop as one body. */
  private whole(i: number, k: Kind, by: ActorId, life: number): Rigid | null {
    const s = this.size[i], o = i * 4, h = k.def.half; let p = this.pieces.get('=' + k.def.id);
    if (!p) this.pieces.set('=' + k.def.id, (p = { name: k.def.mesh, mesh: k.mesh, lo: k.lo === k.mesh ? null : k.lo, reach: Math.sqrt(k.lod2) * .77, off: v3(), half: v3(h.x, h.y, h.z), shape: k.def.shape, solid: null, size: Math.hypot(h.x, h.y, h.z) }));
    const r = this.spawn(p, this.pos[o], this.pos[o + 1] + h.y * s + .04, this.pos[o + 2], quatFromHeading(TQ, this.pos[o + 3]), s, by); if (!r) return null;
    r.kind = k.i; r.prop = i; r.dy = -h.y * s; r.life = life; r.r = this.tint[i * 3]; r.g = this.tint[i * 3 + 1]; r.b = this.tint[i * 3 + 2]; this.setMass(r, k.def.mass * s); this.fresh += 1; this.body = r; return r;
  }
  private retire(r: Rigid): void { if (!r.on) return; r.on = false; r.body.setEnabled(false); r.ref.instigator = 0; r.ref.until = 0; }
  debris(mesh: string, pos: V3, rot: Q4, vel: V3, spin: V3, by: ActorId, opts?: { tint?: number; life?: number; mass?: number; half?: V3 }): void {
    const p = this.piece(mesh); if (opts?.half && !p.mesh) { p.half.x = opts.half.x; p.half.y = opts.half.y; p.half.z = opts.half.z; }
    TQ.x = rot.x; TQ.y = rot.y; TQ.z = rot.z; TQ.w = rot.w; const r = this.spawn(p, pos.x, pos.y, pos.z, TQ, 1, by); this.last = r; if (!r) return; this.setMass(r, opts?.mass ?? Math.max(2, p.size * 22)); if (opts?.life) r.life = opts.life;
    if (opts?.tint !== undefined) { const c = lin(opts.tint, this.col); r.r = c.r; r.g = c.g; r.b = c.b; } r.body.setLinvel(vel, true); r.body.setAngvel(spin, true); this.fresh += 1;
  }
  /** Cars push loose things away without feeling them. Whole props that are hit again burst. */
  private stepRigid(dt: number): void {
    const F = this.fast, now = this.g.time.now, rng = this.g.rng;
    for (const r of this.rigid) {
      if (!r.on) continue; r.age += dt; r.cool -= dt;
      if (r.kind >= 0 && r.grace > 0 && (r.grace -= dt) <= 0) { if (r.mass >= 55 && !this.near(r)) r.col.setCollisionGroups(this.heavy()); else if (r.mass >= 55) r.grace = .2; }
      if (r.age > r.life) { r.shrink = (r.age - r.life) / SMASH.fade; if (r.shrink >= 1) { this.retire(r); continue; } }
      if (r.cool > 0 || r.shrink > 0) continue;
      for (let e = 0; e < F.length; e++) {
        const v = F[e], dx = r.p.x - v.pos.x, dz = r.p.z - v.pos.z, reach = v.def.half.z * v.mods.scale + Math.max(r.half.x, r.half.y, r.half.z) + 1.2; if (dx * dx + dz * dz > reach * reach) continue;
        const H = v.def.half, m = v.mods.scale, dy = r.p.y - v.pos.y - H.y * m; rotate(A, r.q, UPV); const lx = dx * v.right.x + dz * v.right.z, lz = dx * v.fwd.x + dz * v.fwd.z, ax = Math.abs(A.x * v.right.x + A.z * v.right.z), az = Math.abs(A.x * v.fwd.x + A.z * v.fwd.z), low = Math.min(r.half.x, r.half.z);
        const ex = H.x * m + low + Math.max(0, r.half.y - low) * ax, ez = H.z * m + low + Math.max(0, r.half.y - low) * az + v.speed * dt; if (Math.abs(lx) > ex || Math.abs(lz) > ez || Math.abs(dy) > H.y * m + .5 + low) continue;
        const rx = v.vel.x - r.vel.x, rz = v.vel.z - r.vel.z, rel = Math.hypot(rx, rz); if (rel < 4 || rx * dx + rz * dz < -.5) continue; const by = this.owner(v), kg = v.def.handling.mass * v.mods.mass;
        r.cool = .3; r.by = by; r.ref.instigator = by; r.ref.until = now + SMASH.credit; const k = r.kind >= 0 ? this.kinds[r.kind] : null;
        if (r.mass > 25 && !r.house && !k?.def.hung) { const f = -(r.mass / (r.mass + kg)) * .4 * kg / Math.max(1, v.mods.ram); set3(B, rx * f, 0, rz * f); this.g.vehicles.kick(v, B); }
        if (k && k.pieces.length && rel * this.massK(kg) > k.def.breakSpeed * .8) { rotate(B, r.q, set3(B, r.dx, r.dy, r.dz)); const x = r.p.x + B.x, y = r.p.y + B.y, z = r.p.z + B.z, i = r.prop; TQ.x = r.q.x; TQ.y = r.q.y; TQ.z = r.q.z; TQ.w = r.q.w; const s = r.scale, cr = r.r, cg = r.g, cb = r.b; this.retire(r); this.shatter(k, i, x, y, z, TQ, s, v.vel.x, 1, v.vel.z, by, cr, cg, cb); set3(B, r.p.x, r.p.y, r.p.z); set3(A, v.vel.x * .4, 2, v.vel.z * .4); this.g.fx?.burst(k.def.material === 'plant' ? 'leaves' : k.def.material === 'wood' ? 'splinters' : 'metal', B, { vel: A, power: .8 }); break; }
        const side = Math.sign(lx || rng.next() - .5) * (1 + rel * .16), slow = r.mass > HEAVY ? HEAVE : 1; set3(B, (v.vel.x * rng.range(.82, 1.12) + v.right.x * side) * slow, (1.6 + rel * rng.range(.05, .13)) * slow, (v.vel.z * rng.range(.82, 1.12) + v.right.z * side) * slow); r.body.setLinvel(B, true);
        const w = (clamp(rel * .35, 2, 13) * slow) / Math.max(.8, r.mesh.size); set3(W, rng.range(-w, w), rng.range(-w, w), rng.range(-w, w)); r.body.setAngvel(W, true); r.sleep = false; break;
      }
    }
  }
  private near(r: Rigid): boolean { for (const v of this.g.vehicles?.list ?? []) if (Math.hypot(v.pos.x - r.p.x, v.pos.z - r.p.z) < 2.2 + Math.min(4, r.half.y)) return true; return false; }

  // ================================================================== houses (houses.ts decides, here it happens)
  /** Part i leaves the table without a word. */ take(i: number): void { if (this.state[i] !== STAND) return; this.state[i] = GONE; this.gone.push(i); this.dirty = true; (this.g.gfx as any)?.lampsOff?.(i); }
  /** Part i is there from now on (it was put away with veil()). */ come(i: number): void { if (this.state[i] === STAND) return; this.state[i] = STAND; this.came.push(i); this.unseen--; this.dirty = true; }
  /** Part i waits unseen until come(). */ veil(i: number): void { if (this.state[i] !== STAND) return; this.state[i] = GONE; this.unseen++; this.dirty = true; }
  /**
   * A whole part comes loose and falls as one piece. real = a body of its own, else a cheap one: tip = it tips over about its foot in the direction (dx, dz), otherwise it drops to `low` and leans that way by `lean`.
   * wait = seconds until it moves; it stands (or hangs) there until then, but only for the eye.
   */
  loosen(i: number, by: ActorId, o: { real?: boolean; tip?: boolean; dx?: number; dz?: number; lean?: number; low?: number; wait?: number; vx?: number; vy?: number; vz?: number; life?: number }): void {
    if (this.state[i] !== STAND) return; const k = this.kinds[this.type[i]], a = i * 4, s = this.size[i], x = this.pos[a], y = this.pos[a + 1], z = this.pos[a + 2], rng = this.g.rng, dx = o.dx ?? 0, dz = o.dz ?? 0, p = this.piece(k.def.mesh), H = k.def.half; this.take(i); quatFromHeading(TQ, this.pos[a + 3]);
    if (o.real) { const n = '+' + p.name; let q = this.pieces.get(n); if (!q) this.pieces.set(n, (q = { ...p, half: v3(H.x, H.y, H.z), shape: 'box', solid: null })); const r = this.spawn(q, x, y + H.y * s, z, TQ, s, by, true); if (r) { r.dy = -H.y * s; r.life = o.life ?? SMASH.life; r.r = this.tint[i * 3]; r.g = this.tint[i * 3 + 1]; r.b = this.tint[i * 3 + 2]; this.setMass(r, k.def.mass * s); set3(A, o.vx ?? 0, o.vy ?? 0, o.vz ?? 0); r.body.setLinvel(A, true); const w = o.lean ?? 1; set3(W, dz * w, rng.range(-.4, .4), -dx * w); r.body.setAngvel(W, true); return; } }
    const l = this.light[this.lightAt]; this.lightAt = (this.lightAt + 1) % LIGHT; l.on = true; l.uid++; l.piece = p; l.age = -(o.wait ?? 0); l.life = o.life ?? SMASH.life; l.rest = false; l.rad = .1; l.floaty = l.roll = false; l.scale = s; l.fall = o.tip ? 1 : 2; l.ax = dz; l.az = -dx; l.th = .02; l.om = o.tip ? .25 + rng.next() * .3 : (o.lean ?? .2) * 1.6; l.k = o.lean ?? .2; l.low = o.low ?? y;
    set3(l.p, x, y, z); set3(l.v, o.vx ?? 0, o.vy ?? 0, o.vz ?? 0); l.q0.x = l.q.x = TQ.x; l.q0.y = l.q.y = TQ.y; l.q0.z = l.q.z = TQ.z; l.q0.w = l.q.w = TQ.w; l.r = this.tint[i * 3]; l.g = this.tint[i * 3 + 1]; l.b = this.tint[i * 3 + 2];
  }
  /** Quietly as it was: the props from .. to stand again, those that came later are gone. Only for places nobody sees. */
  rebuild(from: number, to: number, late: readonly number[]): void {
    const mine = (i: number): boolean => i >= from && i < to, off = new Set(late); let w = 0, a = 0, b = 0;
    for (const i of this.gone) { if (!mine(i)) { this.gone[w++] = i; continue; } a++; if (!off.has(i)) { this.state[i] = STAND; this.cols[i]?.setEnabled(true); (this.g.gfx as any)?.lampsOn?.(i); } } this.gone.length = w; w = 0;
    for (const i of this.came) { if (!mine(i)) { this.came[w++] = i; continue; } b++; this.state[i] = GONE; this.unseen++; } this.came.length = w; this.dirty = true;
    if (a || b) (this.g as unknown as { replay?: { tape?: { forget?(gone: number, came: number): void } } }).replay?.tape?.forget?.(a, b);
  }

  // ================================================================== debris: cheap little bits
  private fling(mesh: string, x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
    const l = this.light[this.lightAt]; this.lightAt = (this.lightAt + 1) % LIGHT; const p = this.piece(mesh), rng = this.g.rng; l.on = true; l.uid++; l.piece = p; l.age = 0; l.life = rng.range(3.5, 6); l.rest = false; l.rad = p.shape === 'ball' ? p.half.x : Math.min(p.half.x, p.half.y, p.half.z) + .02; l.floaty = mesh === 'd_paper'; l.roll = p.shape === 'ball' || mesh === 'd_can' || mesh === 'd_wheel'; l.fall = 0; l.scale = 1;
    set3(l.p, x, y, z); set3(l.v, vx, vy, vz); const w = l.floaty ? 6 : 14; set3(l.w, rng.range(-w, w), rng.range(-w, w), rng.range(-w, w)); const a = rng.next() * 6.28; l.q.x = 0; l.q.y = Math.sin(a / 2); l.q.z = 0; l.q.w = Math.cos(a / 2);
    const c = lin(mesh === 'd_fruit' ? rng.pick(FRUIT) : mesh === 'd_can' ? rng.pick(CANS) : WHITE, this.col); l.r = c.r; l.g = c.g; l.b = c.b;
  }
  private stepLight(dt: number): void {
    const wd = this.g.world, G = this.g.physics.gravity; let n = 0;
    for (const l of this.light) {
      if (!l.on) continue; n++; l.age += dt; if (l.age > l.life + SMASH.fade) { l.on = false; continue; } if (l.rest) continue; const p = l.p, v = l.v; if (l.fall) { this.stepFall(l, dt, G); continue; }
      if (l.floaty) { const k = Math.exp(-1.6 * dt); v.x *= k; v.z *= k; v.y = Math.max(-1.6, v.y - 9 * dt); v.x += Math.sin(l.age * 5 + l.life * 9) * 3 * dt; } else v.y -= G * dt;
      p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt; const gy = (wd?.groundY ? wd.groundY(p.x, p.z) : 0) + l.rad;
      if (p.y < gy) {
        if (p.y < gy - 1.5) { l.on = false; continue; } p.y = gy; if (v.y < -2 && !l.floaty) { v.y *= -.38; v.x *= .82; v.z *= .82; l.w.x *= .6; l.w.y *= .6; l.w.z *= .6; } else { v.y = 0; const f = Math.exp(-(l.roll ? .7 : l.floaty ? 6 : 5) * dt); v.x *= f; v.z *= f; if (l.roll) { set3(l.w, v.z / l.rad, l.w.y * .95, -v.x / l.rad); } else { l.w.x *= f; l.w.y *= f; l.w.z *= f; if (Math.hypot(v.x, v.z) < .25) this.settle(l); } }
      }
      const a = Math.hypot(l.w.x, l.w.y, l.w.z); if (a > .01) { const h = a * dt * .5, s = Math.sin(h) / a; TQ.x = l.w.x * s; TQ.y = l.w.y * s; TQ.z = l.w.z * s; TQ.w = Math.cos(h); qmul(l.q, TQ, l.q); const m = 1 / Math.hypot(l.q.x, l.q.y, l.q.z, l.q.w); l.q.x *= m; l.q.y *= m; l.q.z *= m; l.q.w *= m; }
    }
    this.stats.light = n;
  }
  /** A whole panel comes down by itself: no collisions, so it can never touch a car. It tips over about its foot, or it drops, and one small bounce tells how heavy it is. */
  private stepFall(l: Light, dt: number, G: number): void {
    const p = l.p, H = l.piece.half.y * 2 * l.scale; if (l.age < 0) return;
    if (l.fall === 1) { l.om += 1.5 * G / Math.max(.8, H) * Math.sin(l.th + .05) * dt; l.th += l.om * dt; if (p.y > l.low) { l.v.y -= G * dt; p.y = Math.max(l.low, p.y + l.v.y * dt); } p.x += l.v.x * dt; p.z += l.v.z * dt; }
    else { l.v.y -= G * dt; p.x += l.v.x * dt; p.y += l.v.y * dt; p.z += l.v.z * dt; l.th = Math.min(l.k, l.th + l.om * dt); }
    if (l.fall === 1 ? l.th >= l.k : p.y <= l.low) { const hard = l.fall === 1 ? l.om * H * .5 : -l.v.y; if (l.fall === 1) { l.th = l.k; l.om *= -.16; l.v.x = l.v.z = 0; } else { p.y = l.low; l.v.y *= -.16; l.v.x *= .4; l.v.z *= .4; } if (hard > 2.5) this.keeper?.landed(l.fall === 1 ? set3(W, p.x + l.az * H * .5, p.y + .2, p.z - l.ax * H * .5) : p, l.piece.half); if (hard < 1.2) { l.rest = true; if (l.fall === 2) l.th = l.k; } }
    const h = l.th / 2, s = Math.sin(h); TQ.x = l.ax * s; TQ.y = 0; TQ.z = l.az * s; TQ.w = Math.cos(h); qmul(l.q, TQ, l.q0);
  }
  /** Lie flat, so nothing stops balancing on a corner. */
  private settle(l: Light): void { l.rest = true; const yaw = Math.atan2(2 * (l.q.w * l.q.y + l.q.x * l.q.z), 1 - 2 * (l.q.y * l.q.y + l.q.x * l.q.x)), h = l.piece.half, flat = h.z < h.y; if (flat) { quatFromHeading(TQ, yaw); qmul(l.q, TQ, { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }); } else quatFromHeading(l.q, yaw); }

  // ================================================================== water and wind
  private stepJets(dt: number): void {
    for (const j of this.jets) {
      if (!j.on) continue; j.t -= dt; if (j.t <= 0) { j.on = false; continue; } const k = Math.min(1, j.t / 2);
      for (const v of this.g.vehicles?.list ?? []) { const h = Math.hypot(v.pos.x - j.x, v.pos.z - j.z), y = v.pos.y - j.y; if (h < 2.2 && y < 4 && y > -1) { const kg = v.def.handling.mass * v.mods.mass; set3(A, 0, kg * 30 * dt * k * (1 - y / 4), 0); set3(B, j.x, v.pos.y + .3, j.z); this.g.vehicles.kick(v, A, B); } }
    }
  }
  private stepWind(dt: number): void {
    const w = this.g.sky?.w; if (!w || w.storm < .4 || !this.windy.length) return; if ((this.windT -= dt) > 0) return; this.windT = .3 + this.g.rng.next() * .5;
    const p = this.g.vehicles?.player?.pos, gust = w.storm * (.7 + .4 * w.wind), a = .7 + Math.sin(this.clock * .05) * .5; if (!p) return;
    for (let t = 0; t < 10; t++) {
      const i = this.windy[Math.floor(this.g.rng.next() * this.windy.length)], o = i * 4; if (this.state[i] !== STAND) continue; const d = this.kinds[this.type[i]].def, x = this.pos[o] - p.x, z = this.pos[o + 2] - p.z, r2 = x * x + z * z;
      if (d.windTopple! > gust || r2 > 140 * 140 || r2 < 25) continue; const s = 4 + 9 * (gust - d.windTopple!) + (d.mass < 50 ? 4 : 0); set3(P, Math.cos(a) * s, .5, Math.sin(a) * s); this.fell(i, P, Math.max(d.push, d.breakSpeed * .9), 0, !d.topple && d.mass > 20); return;
    }
  }

  // ================================================================== after the physics step
  postPhysics(dt: number): void {
    let n = 0; const me = this.g.vehicles?.player;
    for (const r of this.rigid) {
      if (!r.on) continue; n++; copy3(r.pp, r.p); r.pq.x = r.q.x; r.pq.y = r.q.y; r.pq.z = r.q.z; r.pq.w = r.q.w; const b = r.body; r.sleep = b.isSleeping(); if (r.sleep) { set3(r.vel, 0, 0, 0); if (r.age < r.life - 3 && r.kind < 0) r.age = Math.max(r.age, r.life - 5); continue; }
      b.translation(r.p); b.rotation(r.q); b.linvel(r.vel); if (r.p.y < -60 || !(r.p.y < 900)) { this.retire(r); continue; }
      /* What lies nearly still is put to sleep: Rapier itself waits two seconds, and four in five of the pieces that cost something were only trembling. Behind the player and far away a piece may still creep; one at the top of its flight is never that slow for so long. */
      const x = me ? r.p.x - me.pos.x : 0, z = me ? r.p.z - me.pos.z : 0, gone = !!me && (x * x + z * z > REST.far ** 2 || x * me.fwd.x + z * me.fwd.z < -REST.back), v = r.vel; if (r.age < .4 || v.x * v.x + v.y * v.y + v.z * v.z > (gone ? REST.creep : REST.still)) { r.calm = 0; continue; } const w = b.angvel(W);
      if (w.x * w.x + w.y * w.y + w.z * w.z > (gone ? REST.roll : REST.turn)) r.calm = 0; else if (++r.calm >= (gone ? 16 : 12)) { r.calm = 0; b.sleep(); }
    }
    this.stats.rigid = n; this.stepLight(dt);
  }

  // ================================================================== drawing
  update(_dt: number, _real: number, alpha: number): void {
    if (!this.draw) return; this.alpha = alpha; if (!this.late) this.picture();
  }
  /** Just before the picture is taken. */
  private picture(): void {
    const cam = this.g.gfx.camera; cam.updateMatrixWorld(); FR.setFromProjectionMatrix(PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const e = cam.matrixWorld.elements, f = set3(B, -e[8], -e[9], -e[10]);
    const dx = e[12] - this.camAt.x, dy = e[13] - this.camAt.y, dz = e[14] - this.camAt.z; const tan = 1 / cam.projectionMatrix.elements[0]; if (dx * dx + dy * dy + dz * dz > 4 || f.x * this.camDir.x + f.y * this.camDir.y + f.z * this.camDir.z < .9976 || Math.abs(tan - this.camTan) > .04 * tan || Math.abs(this.detail - this.fineAt) > .08) this.dirty = true;
    if (this.dirty) { set3(this.camAt, e[12], e[13], e[14]); copy3(this.camDir, f); this.camTan = tan; this.fineAt = this.detail; this.refresh(); this.dirty = false; }
    this.drawLoose(this.alpha); this.drawSignals();
  }
  /** Fine detail ends sooner by this factor: on slower phones, and close to 300,000 triangles (gfx.ts). */
  private get detail(): number { const G = this.g.gfx; return G.detail ?? 1 + .25 * (G.load ?? 0); }
  /** Every new prop gets its line in the stock. */
  private enter(): void {
    const D = this.draw; if (!D || !this.raw.length) return; const S = (this.stock ??= new Stock(D.flat)); if (!this.views.length) this.views.push(new View(D, 'props-cell', [true, false, false], ROOM.cell, S.mat), new View(D, 'props-shade', [false, true, false], ROOM.shade, S.mat), new View(D, 'props-mirror', [false, false, true], ROOM.mirror, S.mat));
    for (const i of this.raw) { const m = this.kinds[this.type[i]].lo; if (!m) continue; S.shape(m); const d = this.kinds[this.type[i]].def; S.stand(i, m, this.mats, i * 16, this.tint, i * 3, d.part && d.part !== 'floor' && d.part !== 'ruin' ? d.half : undefined); } this.raw = []; S.flush(); this.dirty = true;
    for (const c of this.cells) if (c.dirty) { c.list.sort((a, b) => this.kinds[this.type[b]].cull2 - this.kinds[this.type[a]].cull2 || a - b); c.dirty = false; }
  }
  private raw: number[] = [];
  private hide(_i: number): void { this.dirty = true; }
  private show(_i: number): void { this.dirty = true; }
  /** Which props are drawn in which pass, and who is close enough for full detail. */
  private refresh(): void {
    if (this.raw.length) this.enter(); const W = this.views, per = this.stock?.per ?? 0; if (!W.length) return; for (const v of W) v.n = 0;
    const c = this.camAt, d = this.camDir, l = Math.hypot(d.x, d.z) || 1, fx = d.x / l, fz = d.z / l, wide = l < .7, side = this.camTan / l * 1.1 + .06, old = this.closeList, now = this.spare, H = VCELL * .71, sx = c.x + fx * 37, sz = c.z + fz * 37; const crowd = this.detail ** 2, slow = this.g.gfx.quality === 'low' ? 1.6 ** 2 : this.g.gfx.quality === 'medium' ? 1.25 ** 2 : 1; now.length = 0; let drawn = 0; for (const k of this.kinds) if (k.near) k.near.n = 0;
    for (const v of this.cells) {
      const X = v.x - c.x, Z = v.z - c.z, far = Math.sqrt(X * X + Z * Z) - H, sees = wide || (X * fx + Z * fz > -H && Math.abs(X * fz - Z * fx) - H * (1 + side) < (X * fx + Z * fz) * side), shade = (v.x - sx) ** 2 + (v.z - sz) ** 2 < (74 + H) ** 2; if (!sees && !shade) continue; const f2 = far > 0 ? far * far : 0;
      for (const i of v.list) {
        const k = this.kinds[this.type[i]]; if (k.cull2 < f2) break; if (this.state[i] !== STAND) continue; const o = i * 4, x = this.pos[o] - c.x, z = this.pos[o + 2] - c.z, h = c.y - this.pos[o + 1], r2 = x * x + z * z, /** how far it really is, also for a camera high above it: decides how fine it is drawn */ r3 = (r2 + (h > k.height ? (h - k.height) ** 2 : 0)) * crowd, r = k.radius * this.size[i], ahead = x * fx + z * fz, at = i * per;
        if (shade) { const a = this.pos[o] - sx, b = this.pos[o + 2] - sz, q = a * a + b * b; if (q < (k.height > 1.5 ? 5000 : 1400)) W[1].take(k.ix, k.cut[k.height <= 1.5 || r3 < 900 ? 1 : r3 < 3000 ? 2 : 3], at); /* thin bits of tall things throw no shadow you could see from 30 m, nor their arms from 55 m */ }
        if ((k.height > 1.5 ? r2 : r2 * slow /* small things go sooner on slower phones */) > k.cull2 || !(wide ? this.inside(i, k, r2 + h * h) : ahead > -3 - r && Math.abs(x * fz - z * fx) < ahead * side + r * 1.5 + 4)) continue; drawn++;
        if (r3 < k.lod2 * (this.close[i] ? 1.12 : 1) && k.near) { now.push(i); k.near.add(this.mats, this.tint, i); } else W[0].take(k.ix, k.cut[r3 < T0 ? 0 : r3 < T1 ? 1 : r3 < T2 ? 2 : 3], at);
        if (r3 < MIRROR2 && k.height > 1.5) W[2].take(k.ix, k.cut[r3 < 2500 ? 2 : 3], at);
      }
    }
    for (const i of old) this.close[i] = 0; for (const i of now) this.close[i] = 1; this.closeList = now; this.spare = old; for (const k of this.kinds) k.near?.flush(); for (const v of this.views) v.flush(); this.stats.drawn = drawn; this.pickLenses(side, fx, fz, wide);
  }
  /** Is it in the picture of a camera that looks down (crash sites)? With room for what the camera may do until the lists are written again: 2 m, 4 degrees, a little zoom. */
  private inside(i: number, k: Kind, d2: number): boolean { const o = i * 4, s = this.size[i], h = k.height * s * .5; BALL.center.set(this.pos[o], this.pos[o + 1] + h, this.pos[o + 2]); BALL.radius = h + k.radius * s + 2.5 + Math.sqrt(d2) * .1; return FR.intersectsSphere(BALL); }
  /** Big pieces tumbling past the camera shrink away instead of covering the screen. */
  private lensGap(x: number, y: number, z: number, size: number): number { if (size < .2) return 1; const p = this.g.gfx.camera.position; if (size < .4) return Math.min(1, Math.max(.001, (Math.hypot(x - p.x, y - p.y, z - p.z) - .4) * .13 / size)); const d = Math.hypot(x - p.x, y - p.y, z - p.z) - Math.min(size, 2.2) * .8, far = 1.6 + Math.min(size, 2.2) * 1.5; return d >= far ? 1 : Math.max(.001, d <= .5 ? .001 : (d - .5) / (far - .5)); }
  /** A loose piece of a house between the lens and the player's car is not drawn at all, like the parts that still stand (midnight.ts, vHide): no wall may tumble across the picture in dots. */
  private inWay(x: number, y: number, z: number, size: number): boolean { const s = U.uSee.value; if (s.w < .5 || size < .5) return false; const c = this.g.gfx.camera.position, dx = s.x - c.x, dy = s.y - c.y, dz = s.z - c.z, X = x - c.x, Y = y - c.y, Z = z - c.z, t = (X * dx + Y * dy + Z * dz) / Math.max(.01, dx * dx + dy * dy + dz * dz); return t > .02 && t < .9 && (X - dx * t) ** 2 + (Y - dy * t) ** 2 + (Z - dz * t) ** 2 < (size * .55 + .55) ** 2; }
  /**
   * Everything loose in one mesh. Colours are rewritten only when the cast changes, poses only while something in it moves.
   * What cannot be seen is not in it: things outside the picture stay only close by (their shadow or their mirror image may reach into it), and for those the simple version will do.
   */
  private drawLoose(alpha: number): void {
    const sig = this.soupSig, T = this.poseT, k = 1 - alpha, cam = this.g.gfx.camera, c = cam.position, D = this.detail, my = this.g.gfx.mirrorY ?? 0; let n = 0, v = 0, ni = 0, changed = false, awake = false; this.partN = 0;
    const put = (r: Rigid | null, l: Light | null, m: PackedMesh, id: number): void => { const q = (this.parts[this.partN] ??= { r: null, l: null, m }); this.partN++; q.r = r; q.l = l; q.m = m; const g = m.geometry; v += g.attributes.position.count; ni += g.index!.count; if (sig[n] !== id) { sig[n] = id; changed = true; } n++; };
    const seen = (p: V3, r: number, y: number): boolean => { BALL.center.set(p.x, y, p.z); BALL.radius = r; return FR.intersectsSphere(BALL); };
    // only in the picture: little bits, and things in full detail that have a simple version for the rest
    for (let i = 0; i < this.light.length; i++) { const l = this.light[i]; if (!l.on || !l.piece.mesh || !seen(l.p, l.piece.size + .8, l.p.y)) continue; put(null, l, l.piece.mesh, -(i + 1) - l.uid * 100); if (!l.rest || l.age > l.life) awake = true; } // cans and splinters throw no shadow anyone could see, and do not show in the blurred road mirror
    for (const r of this.rigid) {
      if (!r.on || !r.mesh.mesh) { r.see = 0; continue; } const m = r.mesh, x = r.p.x - c.x, y = r.p.y - c.y, z = r.p.z - c.z, d = Math.sqrt(x * x + y * y + z * z), R = m.size * r.scale, inside = seen(r.p, R + .9, r.p.y), beside = d < 10 + R * 2 || seen(r.p, R + .9, 2 * my - r.p.y); r.see = 0; if (!inside && !beside) continue;
      r.glow = this.kinds[r.kind]?.def.effect === 'sparks' ? (r.age > .8 ? 0 : Math.floor(r.age * 14) % 3 ? 1 : .1) : r.kind < 0 && r.age > .5 ? .12 : 1; if (!r.sleep || r.shrink > 0) awake = true;
      r.fine = !m.lo || d * D < m.reach * (r.fine ? 1.12 : 1); r.see = inside ? (d > 92 || (m.size < .35 && d > 20) ? 1 : r.fine && m.lo ? 5 : 2) : d < 92 ? 4 : 0; if (r.see & 1) put(r, null, r.fine ? m.mesh! : m.lo!, r.i + r.uid * 100 + r.glow * .5 + (r.fine ? 0 : .25));
    }
    const a0 = this.partN; for (const r of this.rigid) if (r.see & 2) put(r, null, r.fine ? r.mesh.mesh! : r.mesh.lo!, 1e7 + r.i + r.uid * 100 + r.glow * .5 + (r.fine ? 0 : .25)); const b0 = this.partN; for (const r of this.rigid) if (r.see & 4) put(r, null, r.mesh.lo ?? r.mesh.mesh!, 2e7 + r.i + r.uid * 100 + r.glow * .5);
    if (n !== this.soupN) { this.soupN = n; changed = true; } if (!n) { if (this.soupMesh) this.soupMesh.visible = false; return; } if (!changed && !awake && this.soupStill) { this.soupMesh!.visible = true; return; } this.soupStill = !awake;
    const fits = (k: number, q = 1): boolean => v <= SOUP[0] * 2 ** k * q && ni <= SOUP[1] * 2 ** k * q; let K = this.soupK; if (K < 0 || !fits(K) || (K > 0 && fits(K - 1, .8))) { K = 0; while (!fits(K)) K++; this.soupK = K; changed = true; if (!this.soups[K]) { const S = new Store(); S.need(SOUP[0] * 2 ** K, SOUP[1] * 2 ** K); this.soups[K] = { S, g: S.geometry() }; } const { S, g } = this.soups[K]; this.soup = S; if (this.soupMesh) this.soupMesh.geometry = g; else { this.soupMesh = this.draw!.put(g, 'props-loose', true, true, true); this.soupMesh.frustumCulled = false; this.soupMesh.onBeforeRender = (_r, _s, cam, geo) => { if (cam.layers.mask & 1) geo.setDrawRange(0, this.soupB); else geo.setDrawRange(this.soupA, this.soup.ni - this.soupA); }; } }
    const S = this.soup, N = this.partN, Q = this.parts; if (changed) { S.nv = S.ni = 0; for (let i = 0; i < N; i++) { if (i === a0) this.soupA = S.ni; if (i === b0) this.soupB = S.ni; const { r, l, m } = Q[i]; if (r) S.skin(m, r.r, r.g, r.b, r.glow, r.kind < 0); else S.skin(m, l!.r, l!.g, l!.b, 1, l!.piece.part); } if (a0 === N) this.soupA = S.ni; if (b0 === N) this.soupB = S.ni; }
    let at = 0; for (let i = 0; i < N; i++) {
      const { r, l, m: mesh } = Q[i]; if (l) { const s = (l.age > l.life ? Math.max(.001, 1 - (l.age - l.life) / SMASH.fade) : 1) * (l.scale ?? 1) * (l.piece.part && (l.fall ? (rotate(A, l.q, set3(A, 0, l.piece.half.y * l.scale, 0)), this.inWay(l.p.x + A.x, l.p.y + A.y, l.p.z + A.z, l.piece.size)) : this.inWay(l.p.x, l.p.y, l.p.z, l.piece.size)) ? .001 : this.lensGap(l.p.x, l.p.y, l.p.z, l.piece.size)); mat3(T, l.q, s, l.p.x, l.p.y, l.p.z); S.pose(mesh, at, T, s); at += mesh.geometry.attributes.position.count; continue; } if (!r) continue;
      const a = r.pp, b = r.p, q = r.pq, w = r.q, sg = q.x * w.x + q.y * w.y + q.z * w.z + q.w * w.w < 0 ? -alpha : alpha; TQ.x = q.x * k + w.x * sg; TQ.y = q.y * k + w.y * sg; TQ.z = q.z * k + w.z * sg; TQ.w = q.w * k + w.w * sg; const m = 1 / (Math.sqrt(TQ.x * TQ.x + TQ.y * TQ.y + TQ.z * TQ.z + TQ.w * TQ.w) || 1), ax = a.x * k + b.x * alpha, ay = a.y * k + b.y * alpha, az = a.z * k + b.z * alpha, z = (1 - Math.min(1, r.shrink)) * (r.house && this.inWay(ax, ay, az, r.mesh.size) ? .001 : this.lensGap(ax, ay, az, r.mesh.size)), s = r.scale * z; TQ.x *= m; TQ.y *= m; TQ.z *= m; TQ.w *= m;
      rotate(A, TQ, set3(A, r.dx, r.dy * z, r.dz)); mat3(T, TQ, s, ax + A.x, ay + A.y, az + A.z); S.pose(mesh, at, T, s); at += mesh.geometry.attributes.position.count;
    }
    const g = this.soupMesh!.geometry, send = (a: THREE.BufferAttribute, c: number): void => { a.clearUpdateRanges(); a.addUpdateRange(0, c * a.itemSize); a.needsUpdate = true; }; g.setDrawRange(0, this.soupB); this.soupMesh!.visible = true; send(g.attributes.position as Attr, at); send(g.attributes.normal as Attr, at); if (changed) { for (const q of ['aCol', 'aMat', 'uv', 'aCol2']) send(g.attributes[q] as Attr, at); send(g.index!, S.ni); }
  }

  /** Traffic lights show what the drivers see. All lenses are one mesh; a change rewrites their glow. */
  /** After dark a traffic light colours the road in front of it. Pools of light last one picture. */
  private signalGlow(): void {
    const G = this.g.gfx?.glow, on = this.g.sky?.night ?? 0; if (!G || on <= .2 || !this.signals?.length) return;
    const H: number[][] = this.kinds[this.kindOf.get('trafficlight')!].mesh?.meta.heads ?? []; if (!H.length) return; const h = H.reduce((a, c) => (Math.abs(c[0]) > Math.abs(a[0]) ? c : a)), hz = h[2] - 4;
    for (const s of this.signals) {
      if (s.lit < 0 || s.lit > 2 || this.state[s.i] !== STAND) continue; const o = s.i * 4, dx = this.pos[o] - this.camAt.x, dz = this.pos[o + 2] - this.camAt.z; if (dx * dx + dz * dz > 4900) continue;
      const a = this.pos[o + 3], sa = Math.sin(a), ca = Math.cos(a); G.pool(this.pos[o] + h[0] * ca + hz * sa, this.pos[o + 1] + .04, this.pos[o + 2] - h[0] * sa + hz * ca, a, 3.6, 6, SIGNAL[s.lit], .14 * on, 0);
    }
  }
  private drawSignals(): void {
    this.signalGlow();
    if ((this.lensT -= 1) > 0) return; this.lensT = 8; const at = this.kindOf.get('trafficlight'), k = at === undefined ? null : this.kinds[at]; if (!k?.mesh || !this.mesh('d_lens_r')) return; if (!this.signals) this.link(k);
    const L = this.lens; if (!L) return; const a = L.geometry.attributes.aMat as Attr, b = a.array as Uint8Array, tint = L.geometry.attributes.aCol as Attr, C = tint.array as Uint8Array, full = this.lensHue; let touched = false;
    for (const s of this.signals!) {
      const c = (this.clock + s.phase * 7) % 14, w = s.group >= 0 && this.g.world?.signal ? this.g.world.signal(s.group, s.phase) : c < 6 ? 'go' : c < 7.5 ? 'slow' : 'stop', lit = this.state[s.i] !== STAND ? 9 : w === 'go' ? 0 : w === 'slow' ? 1 : 2; if (lit === s.lit) continue; s.lit = lit; touched = true;
      const heads = s.per; for (let h = 0; h < heads; h++) for (let n = 0; n < 3; n++) { const o = (s.from + (h * 3 + n) * this.lensN) * 4; for (let e = o; e < o + this.lensN * 4; e += 4) { b[e + 2] = n === lit ? 245 : 0; for (let k = 0; k < 3; k++) C[e + k] = n === lit ? full[e + k] : full[e + k] * .2; } /* a lamp that is off is a dark lens, by day too */ } for (const q of [a, tint]) q.addUpdateRange(s.from * 4, heads * 3 * this.lensN * 4);
    }
    if (touched) a.needsUpdate = tint.needsUpdate = true;
  }
  private lensN = 0; /** Colours of the lenses when lit. */ private lensHue = new Uint8Array(0);
  private link(k: Kind): void {
    this.signals = []; const lanes = this.g.world?.lanes ?? [];
    for (let i = 0; i < this.n; i++) {
      if (this.type[i] !== k.i) continue; const o = i * 4, x = this.pos[o], z = this.pos[o + 2], fx = Math.sin(this.pos[o + 3]), fz = Math.cos(this.pos[o + 3]); let best = 34, g = -1, ph = i % 2; // drivers come from the front, so they travel along +z of the prop
      for (const l of lanes) { if (l.signal < 0 || l.pts.length < 2) continue; const e = l.pts[l.pts.length - 1], b = l.pts[l.pts.length - 2], ex = e.x - b.x, ez = e.z - b.z, m = Math.hypot(ex, ez) || 1; if ((ex * fx + ez * fz) / m < .75) continue; const d = Math.hypot(e.x - x, e.z - z); if (d < best) { best = d; g = l.signal; ph = l.signalPhase; } }
      this.signals.push({ i, group: g, phase: ph, from: 0, per: 0, lit: -1 });
    }
    // one little glowing disc per lamp, placed over the dark lenses of the model
    const S = new Store(), heads: number[][] = k.mesh!.meta.heads ?? [], disc = ['g', 'a', 'r'].map((c) => this.mesh('d_lens_' + c)!), T = this.poseT; this.lensN = disc[0].geometry.attributes.position.count; S.need(this.signals.length * heads.length * 3 * this.lensN, this.signals.length * heads.length * 3 * disc[0].geometry.index!.count);
    for (const s of this.signals) { const o = s.i * 4, a = this.pos[o + 3], sa = Math.sin(a), ca = Math.cos(a), z = this.size[s.i]; s.from = S.nv; s.per = heads.length; quatFromHeading(TQ, a); for (const h of heads) for (let n = 0; n < 3; n++) { const hx = h[0] * z, hy = (h[1] + (n - 1) * .41 * h[3]) * z, hz = (h[2] - .18 * h[3]) * z, v = S.nv; S.skin(disc[n], 1, 1, 1, 0); mat3(T, TQ, h[3] * z, this.pos[o] + hx * ca + hz * sa, this.pos[o + 1] + hy, this.pos[o + 2] - hx * sa + hz * ca); S.pose(disc[n], v, T, h[3] * z); } }
    if (this.lens) { this.draw!.root.remove(this.lens); this.lens.geometry.dispose(); } const g = S.geometry(); this.lens = S.ni ? this.draw!.put(g, 'props-lenses', true, false, true) : null; if (this.lens) { this.lens.frustumCulled = false; this.lensAll = S.I.slice(0, S.ni); this.lensHue = S.C.slice(); } this.dirty = true;
  }
  private lensAll: Uint32Array | Uint16Array = new Uint32Array(0);
  /** Only the lights that are near enough to matter. */
  private pickLenses(side: number, fx: number, fz: number, wide: boolean): void {
    const L = this.lens, all = this.signals; if (!L || !all?.length) return; const ix = L.geometry.index!, a = ix.array as Uint32Array, per = this.lensAll.length / all.length; let n = 0;
    for (let k = 0; k < all.length; k++) { if (this.state[all[k].i] !== STAND) continue; /* the pole is down: its lamps do not stay hanging in the air */ const o = all[k].i * 4, x = this.pos[o] - this.camAt.x, z = this.pos[o + 2] - this.camAt.z, ahead = x * fx + z * fz; if (x * x + z * z > 190 * 190 || !(wide || (ahead > -8 && Math.abs(x * fz - z * fx) < ahead * side + 12))) continue; for (let e = k * per; e < (k + 1) * per; e++) a[n++] = this.lensAll[e]; }
    L.visible = n > 0; L.geometry.setDrawRange(0, n); if (n) { ix.clearUpdateRanges(); ix.addUpdateRange(0, n); ix.needsUpdate = true; }
  }

  // ================================================================== start again
  restore(): void {
    this.boom?.reset(); // what waited to go up stands whole again
    for (const i of this.gone) { this.state[i] = STAND; this.cols[i]?.setEnabled(true); this.show(i); } for (const i of this.came) { this.state[i] = GONE; this.unseen++; this.dirty = true; } this.came.length = 0; if (this.gone.length) { (this.g.gfx as any)?.lampsRestore?.(); this.dirty = true; } this.gone.length = 0; this.smashed = 0; this.glass?.restore(); this.both = [];
    for (const r of this.rigid) this.retire(r); for (const l of this.light) l.on = false; for (const l of this.later) l.on = false; for (const j of this.jets) j.on = false; this.fresh = 0; this.windT = 1; this.keeper?.restore();
  }
  reset(): void { if (this.gone.length || this.smashed || this.glass?.busy) this.restore(); this.clock = 0; }
  /** What is broken right now: props, and shop windows as negative numbers. */ get broken(): readonly number[] { const w = this.glass?.gone ?? [], h = this.keeper?.downs ?? []; if (!w.length && !h.length) return this.gone; if (this.both.length !== this.gone.length + w.length + h.length) this.both = [...this.gone, ...w, ...h]; return this.both; }
  /** Free roam goes on after a race: these were broken before, and lie nowhere any more. No noise, no points. */
  clear(list: readonly number[]): void { for (const i of list) { if (i < 0) this.glass?.clear(i); if (i < 0 || i >= this.n || this.state[i] !== STAND) continue; this.state[i] = GONE; this.cols[i]?.setEnabled(false); this.gone.push(i); this.hide(i); (this.g.gfx as any)?.lampsOff?.(i); } this.dirty = true; this.keeper?.clear(list); }
  /** Replay (src/replay): other loose pieces to draw, and back. The physics does not hear of it. */
  borrow(rigid: Rigid[], light: Light[]): () => void { const r = this.rigid, l = this.light, k = this.clock; this.rigid = rigid; this.light = light; return () => { this.rigid = r; this.light = l; this.clock = k; this.soupStill = false; this.soupN = -1; this.dirty = true; }; }
  /** Replay: this one stands or is gone, for the picture only. Whoever uses it puts everything back. */
  seem(i: number, stands: boolean): void { this.state[i] = stands ? STAND : GONE; this.dirty = true; }
  /** Parked cars within r metres that still stand: x, y, z, heading, half width, half length. For the shade under them (vehicle/view.ts). */
  parkedNear(x: number, z: number, r: number, put: (x: number, y: number, z: number, heading: number, hx: number, hz: number) => void): void {
    const P = this.pos, x1 = Math.floor((x + r) / CELL), z1 = Math.floor((z + r) / CELL); for (let ix = Math.floor((x - r) / CELL); ix <= x1; ix++) for (let iz = Math.floor((z - r) / CELL); iz <= z1; iz++) {
      const l = this.grid.get(key(ix, iz)); if (l) for (let q = 0; q < l.length; q++) { const i = l[q], k = this.kinds[this.type[i]], o = i * 4; if (k.car && this.state[i] === STAND && (P[o] - x) ** 2 + (P[o + 2] - z) ** 2 < r * r) put(P[o], P[o + 1], P[o + 2], P[o + 3], k.def.half.x * this.size[i], k.def.half.z * this.size[i]); } }
  }
  /** For tests and the debug API. */
  isStanding(i: number): boolean { return this.state[i] === STAND; }
  get loose(): readonly { on: boolean; p: V3; vel: V3; kind: number; age: number; by: ActorId; mass: number }[] { return this.rigid; }
}
/** Column-major rotation times scale, then the position. */
const [T0, T1, T2] = THIN.map((d) => d * d);
const mat3 = (m: Float32Array, q: Q4, s: number, x: number, y: number, z: number): void => { const x2 = q.x * 2, y2 = q.y * 2, z2 = q.z * 2, xx = q.x * x2, xy = q.x * y2, xz = q.x * z2, yy = q.y * y2, yz = q.y * z2, zz = q.z * z2, wx = q.w * x2, wy = q.w * y2, wz = q.w * z2; m[0] = (1 - yy - zz) * s; m[1] = (xy + wz) * s; m[2] = (xz - wy) * s; m[3] = (xy - wz) * s; m[4] = (1 - xx - zz) * s; m[5] = (yz + wx) * s; m[6] = (xz + wy) * s; m[7] = (yz - wx) * s; m[8] = (1 - xx - yy) * s; m[9] = x; m[10] = y; m[11] = z; };
const set3 = (o: V3, x: number, y: number, z: number): V3 => { o.x = x; o.y = y; o.z = z; return o; };
const copy3 = (o: V3, a: V3): V3 => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function createProps(g: Game): IProps { return new Props(g); }
