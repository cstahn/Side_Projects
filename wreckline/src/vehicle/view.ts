/**
 * Draws every vehicle.
 *  - Undamaged traffic: instanced per model (near mesh and '_lo' mesh), 1 draw call each. The blurred road mirror always gets the '_lo' mesh.
 *  - Between near and far every body has two coarser versions: fewer triangles between the same corners, so dents and doors stay (PackMesh.mid and .far, tools/car-mids.mjs).
 *  - Player, rivals and anything dented: its own mesh from a pool. One draw call; doors, wheels and lids move in the shader. Within GLASS_DIST of the camera a second one for its panes and lamp covers:
 *    really see-through, same corners, drawn after everything solid. Everywhere else (far away, shadow map, mirrors, traffic without a scratch) panes are solid dark glass with a cabin painted behind them.
 *    Far away, in the shadow map and in the wet road they join the instanced simple bodies, so a pile-up costs one call per car, not three.
 *  - Lost parts: small rigid bodies. Their triangles are copied into one shared mesh, so all of them together are one draw call per pass.
 */
import * as THREE from 'three';
import type { Game, PackMesh } from '../core/contracts';
import { Layer } from '../core/contracts';
import { PartState, type Dent, type GameSystem, type Q4, type V3, type Vehicle } from '../core/types';
import { clamp, lerp, rotate, slerp } from '../core/math';
import { DENT_RING, lidOpen, PART } from './damage';
import { forgetShape, Metal, shapeOf, type Shape } from './metal';
import { ORDERS, plated } from './plates';
import { dropLists, lists, type Lists } from '../render/assets';
import { budget } from '../core/tier';
import { Front, planesOf, type Planes } from '../render/cut';
import { HEAVY_IDS, TRAFFIC_IDS } from './defs';
import { HALL, HALL_MIRROR } from '../render/hall';
import { FINISH, fitCar, identityParts, MAX_BLOBS, midnight, MINE, PARTS, U } from '../render/midnight';
import { FLAT } from './talents';

/** Who stands in while a model is not in the pack yet. Anything else missing is drawn as the starter. */
const STAND_IN: Record<string, string> = { oldflame: 'dunerat', meter: 'taxi', towtruck: 'tusk', highchair: 'tusk', nightbus: 'bus', premium: 'tanker' };

/** Layer bits of the shadow map and the road mirror (render/gfx.ts). Both are blurred: other cars use the simple body there. */ const SHADOW = 1 << 1, MIRROR = 1 << 3, /** Metres from the camera: from here on another racer is the simple body in the mirror. */ MIRROR_LO = 7;
/** The bright edge round one's own wreck in Crash Mode (uRim in midnight.ts), by day and by night. */ const RIM = { day: .25, night: .45 };
const LO_DIST = 38, /** The picture is this many metres high where the car stands: from here on the middle version does, and then the far one. */ MID_VIEW = 11, FAR_VIEW = 24, /** The rival next to you is drawn in full only up to here: the middle version holds up that close (tools/lib/body-view.mjs at 94 dots per metre), and in a tight pack this is 30,000 triangles. */ RIVAL_VIEW = 8, /** So near to the camera one looks through the panes. */ GLASS_DIST = 30, POD_MAX = 40, DROPS = PARTS; // lost parts share the list of matrices of one 'car' shader
const M = new THREE.Matrix4(), Mt = new THREE.Matrix4(), Mr = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(), C = new THREE.Color(), SPH = new THREE.Sphere(), FR = new THREE.Frustum(), PV = new THREE.Matrix4();
const q: Q4 = { x: 0, y: 0, z: 0, w: 1 };

/** What is not sprayed in metallic paint. */ const COAT: Record<string, keyof typeof FINISH> = { ballast: 'satin', lastsupper: 'solid', dunerat: 'solid', towtruck: 'solid', premium: 'solid', taxi: 'solid', van: 'solid', boxtruck: 'solid', bus: 'solid', mixer: 'solid', tanker: 'solid' };
/** 0 = one sees every spoke, 1 = the rim is a blurred disc. */ const whirl = (v: Vehicle): number => (v.wrecked || v.grounded === 0 ? 0 : clamp((v.speed - 11) / 15, 0, 1));
/** Slower phones: fine detail ends sooner, the same share for cars, props and houses. */ const detail = (gfx: Game['gfx']): number => (gfx as { detail?: number }).detail ?? (gfx.quality === 'low' ? 1.6 : gfx.quality === 'medium' ? 1.25 : 1);
/** Which list of triangles does where the picture is so many metres high. */
const stepAt = (high: number): number => (high < MID_VIEW ? 0 : high < FAR_VIEW ? 1 : 2);

/** Models that stand for traffic: always some of them about. */ const ROAD = new Set<string>([...TRAFFIC_IDS, ...HEAVY_IDS]);
type Normals = Int8Array | Int16Array;
/** What there is to know about bending a model. Worked out behind the loading bar for the traffic (prime). */
const shape = (m: PackMesh): Shape => { const g = m.geometry; return shapeOf(m, { rest: g.attributes.position.array as Float32Array, restN: g.attributes.normal.array as Normals, stride: 4, mat: g.attributes.aMat.array, index: g.index!.array }); };
/** The part numbers a bent body is drawn with: a side window that hangs in a door gets the number of the door, and turns with it. */
const hung = new WeakMap<PackMesh, THREE.BufferAttribute>();
const partNumbers = (m: PackMesh): THREE.BufferAttribute => {
  let a = hung.get(m); if (a) return a; const src = m.geometry.attributes.aMat as THREE.BufferAttribute, panes = shape(m).panes.filter((p) => p.tied); a = src;
  if (panes.length) { const k = (src.array as Uint8Array).slice(); for (const p of panes) for (const i of p.v) k[i * 4 + 3] = p.door; a = new THREE.BufferAttribute(k, 4, src.normalized); } hung.set(m, a); return a;
};
/** Where the triangles of a model look (render/cut.ts), worked out behind the loading bar. */ const looks = new WeakMap<PackMesh, Planes[]>();
/** One set for every step of fineness. */ const looksOf = (m: PackMesh, step: number): Planes => { let f = looks.get(m); if (!f) { const part = partNumbers(m).array, L = lists(m), P = shape(m).rest; looks.set(m, (f = L.step.map((q, i) => (i && q === L.step[i - 1] ? null! : planesOf(L.index.array, q[0], q[1], P, (v) => part[v * 4 + 3]))))); for (let i = 1; i < f.length; i++) f[i] ??= f[i - 1]; } return f[step]; };
/** A car of the replay (src/replay/replay.ts): it brings its body to the moment that is shown. */ export type Ghosted = Vehicle & { bend?(b: Body): void };
export class Body {
  /** The picture is nearly full: a car that has just been dented is drawn whole for ten pictures (see facing), and then the middle version will do: 24,000 triangles instead of 39,000, among the sparks. */ static crowd = false;
  readonly mesh: THREE.Mesh; /** Panes and lamp covers, near the camera. */ readonly panes: THREE.Mesh | null = null; readonly mat: THREE.ShaderMaterial; readonly metal: Metal; readonly pos: Float32Array; readonly nrm: Normals; readonly dmg: Uint8Array; readonly partOf: Uint8Array;
  readonly parts = identityParts(); owner: Vehicle | null = null; /** Burnt all over by a blast 0..1, and how hot that still is. */ burnt = 0; hot = 0; seen = 0; fixed = -1; used = 0; gone = 0; /** How flat it is drawn, 0..1. */ flat = 0; /** How fine it is drawn: 0 full, 1 middle, 2 far. */ step = 0; /** Its panes are drawn on their own now. */ clear = false;
  constructor(readonly model: PackMesh) {
    const src = model.geometry, g = new THREE.BufferGeometry(), L: Lists = lists(model), M = (this.metal = new Metal(shape(model)));
    this.pos = M.pos; this.nrm = M.nrm as Normals; this.partOf = src.attributes.aMat.array as Uint8Array; this.dmg = new Uint8Array(M.shape.n);
    const pa = new THREE.BufferAttribute(this.pos, 3), na = new THREE.BufferAttribute(this.nrm, 4, true), da = new THREE.BufferAttribute(this.dmg, 1, true); pa.usage = na.usage = da.usage = THREE.DynamicDrawUsage;
    g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('aCol', src.attributes.aCol); looksOf(model, 0); g.setAttribute('aMat', partNumbers(model)); g.setAttribute('aDmg', da); g.setIndex(L.index);
    g.boundingSphere = new THREE.Sphere(src.boundingSphere!.center.clone(), src.boundingSphere!.radius * 1.25);
    this.mat = midnight('car'); this.mat.uniforms.uPart.value = this.parts; fitCar(this.mat, src, model.meta.piv); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; g.setDrawRange(0, L.step[0][1] + L.step[0][2]);
    this.mesh.onBeforeRender = (_r, _s, cam, geo) => { const eye = (cam.layers.mask & 9) === 1 || cam.layers.mask === HALL, step = eye ? (Body.crowd && this.step === 0 && this.bent >= 0 && this.bent < 10 ? 1 : this.step) : 2, q = L.step[step]; if (eye || cam.layers.mask & MIRROR) { const f = this.facing(L, cam, step, eye ? 0 : 1); if (f) { geo.index = f.index; geo.setDrawRange(0, f.solid + (this.clear ? 0 : q[2])); return; } } geo.index = L.index; geo.setDrawRange(q[0], q[1] + (eye && this.clear ? 0 : q[2])); }; // shadow map and mirror are blurred: the coarsest does
    if (L.step[0][2]) { const pg = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) pg.setAttribute(k, g.attributes[k]); pg.setIndex(L.index); pg.boundingSphere = g.boundingSphere; const p = (this.panes = new THREE.Mesh(pg, midnight('car', { glass: this.mat }))); p.matrixAutoUpdate = false; p.visible = false; p.renderOrder = 11; /* after the sky, before smoke and light */ p.name = 'panes'; p.onBeforeRender = (_r, _s, _c, geo) => { const q = L.step[this.step]; geo.setDrawRange(q[0] + q[1], q[2]); }; pg.setDrawRange(L.step[0][0] + L.step[0][1], L.step[0][2]); }
  }
  /** The triangles that can show their front to this camera; one list for the picture and one for the wet road. Straight after a dent nobody knows how the metal lies: then everything is drawn, until it has been quiet for ten pictures. */
  private facing(L: Lists, cam: THREE.Camera, step: number, which: 0 | 1): Front | null {
    if (this.bent >= 0 && this.bent < 10) { if (!which) this.bent++; return null; } const q = L.step[step], base = looksOf(this.model, step); let P = base; if (this.bent > 0 && !(P = this.own[step])) P = this.own[step] = planesOf(L.index.array, q[0], q[1], this.pos, () => 0, base);
    const f = (this.fronts[which] ??= new Front(L.index.array instanceof Uint32Array ? Uint32Array : Uint16Array)); return f.see(cam, this.mesh.matrixWorld, this.parts, P, L.index.array, q[0], q[2]) ? f : null;
  }
  /** Gives everything of its own back to the graphics chip. `last` = nobody else draws this model: what its bodies share goes too. */
  dispose(last: boolean): void {
    const g = this.mesh.geometry, pg = this.panes?.geometry; if (pg) { for (const k of Object.keys(pg.attributes)) pg.deleteAttribute(k); pg.setIndex(null); pg.dispose(); (this.panes!.material as THREE.Material).dispose(); }
    if (!last) { g.deleteAttribute('aCol'); g.deleteAttribute('aMat'); } g.setIndex(last ? lists(this.model).index : null); this.fronts.forEach((f, i) => { if (f?.index) g.setAttribute('list' + i, f.index); }); /* three.js frees what a shape holds when it goes: the two lists of the front count as well */ g.dispose(); this.mat.dispose(); this.own.length = this.fronts.length = 0;
  }
  private own: Planes[] = []; private fronts: Front[] = []; /** Pictures since the last dent, -1 = as new. */ private bent = -1;
  restore(): void { this.bent = -1; this.own.length = 0; this.burnt = this.hot = 0; this.metal.restore(); this.dmg.fill(0); const a = this.mesh.geometry.attributes; for (const n of ['position', 'normal', 'aDmg']) { const b = a[n] as THREE.BufferAttribute; b.clearUpdateRanges(); b.needsUpdate = true; } this.gone = 0; }
  /** The whole state of the bent body, and back to it: while a replay borrows it. An untouched one needs no copy. */
  keep(): (() => void) { const { burnt, hot, seen, fixed, gone, flat } = this, metal = this.metal.keep(), dmg = metal ? this.dmg.slice() : null; return () => { this.restore(); if (metal) { metal(); this.bent = 0; this.own.length = 0; } if (dmg) this.dmg.set(dmg); Object.assign(this, { burnt, hot, seen, fixed, gone, flat }); }; }
  /** Press a dent in and chafe the paint where it hit. show() brings it to the screen. */
  dent(d: Dent, v: Vehicle): void {
    if (d.r < 0) { this.metal.sag(d.depth); return; } // no dent but a broken back (crush below); it comes this way so that the tape of the replay has it too
    if (!this.metal.dent(d, { maxDepth: (v.wrecked ? .62 : .46) * clamp(v.def.half.z / 2.3, 1, 1.75) /* a bus folds deeper than a hatchback */ })) return;
    const R = this.metal.shape.rest, D = this.dmg, r = d.r * 1.05, r2 = r * r, k = clamp(d.depth * 620, 40, 255); for (let i = 0, o = 0; i < D.length; i++, o += 3) { const x = R[o] - d.x; if (x > r || x < -r) continue; const z = R[o + 2] - d.z; if (z > r || z < -r) continue; const y = R[o + 1] - d.y, f = 1 - (x * x + y * y + z * z) / r2; if (f > 0) D[i] = Math.min(255, D[i] + f * f * k); }
  }
  /** After the last dent of this picture: the light on the bent metal, and off to the graphics chip with what has changed. */
  show(): void {
    if (!this.metal.settle()) return; this.bent = 0; this.own.length = 0; const a = this.mesh.geometry.attributes, pa = a.position as THREE.BufferAttribute, na = a.normal as THREE.BufferAttribute, da = a.aDmg as THREE.BufferAttribute, { moved, lit } = this.metal;
    for (let j = 0; j < moved.n; j++) { const s = moved.list[j * 2], n = moved.list[j * 2 + 1]; pa.addUpdateRange(s * 3, n * 3); da.addUpdateRange(s, n); } for (let j = 0; j < lit.n; j++) na.addUpdateRange(lit.list[j * 2] * 4, lit.list[j * 2 + 1] * 4); pa.needsUpdate = na.needsUpdate = da.needsUpdate = true;
  }
}
class Pods {
  readonly im: THREE.InstancedMesh; readonly pa: THREE.InstancedBufferAttribute; readonly pb: THREE.InstancedBufferAttribute; readonly st: THREE.InstancedBufferAttribute; n = 0;
  /** step = how fine: 0 full, 1 middle, 2 far. */
  constructor(m: PackMesh, step = 0) {
    const g = new THREE.BufferGeometry(), s = m.geometry, L = lists(m), q = L.step[step]; for (const k of ['position', 'normal', 'aCol', 'aMat']) g.setAttribute(k, s.attributes[k]); g.setIndex(L.index); g.setDrawRange(q[0], q[1] + q[2]);
    this.pa = new THREE.InstancedBufferAttribute(new Float32Array(POD_MAX * 3), 3); this.pb = new THREE.InstancedBufferAttribute(new Float32Array(POD_MAX * 3), 3); this.st = new THREE.InstancedBufferAttribute(new Float32Array(POD_MAX * 4), 4);
    for (const a of [this.pa, this.pb, this.st]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iPaintA', this.pa); g.setAttribute('iPaintB', this.pb); g.setAttribute('iState', this.st);
    const mat = midnight('pod'); fitCar(mat, s, m.meta.piv); (mat.uniforms.uFinish.value as THREE.Vector4).fromArray(FINISH[COAT[m.name.replace('_lo', '')] ?? 'metallic']);
    this.im = new THREE.InstancedMesh(g, mat, POD_MAX); this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.im.frustumCulled = false; this.im.count = 0;
  }
}
/** Colours in the save and on the swatches are as bright as a screen can show. Real lacquer throws back half of that at most: the brighter and purer the colour, the deeper it is drawn. Colours taken from real cars pass unchanged. */
export const lacquer = (c: THREE.Color): THREE.Color => { const m = Math.max(c.r, c.g, c.b, 1e-3), s = ((m - Math.min(c.r, c.g, c.b)) / m) * (1 - .5 * Math.max(0, Math.min(c.r, c.g) - c.b) / m) /* a dark yellow is brown */, t = clamp((m - .35) / .65, 0, 1), k = Math.min(1 - .56 * s * t * t * (3 - 2 * t), .82 / m); return c.multiplyScalar(k); };
interface Drop { body: any; col: any; slot: number; from: Body | null; life: number; cx: number; cy: number; cz: number }
/** sRGB byte times a linear tint, back to an sRGB byte. */
const tone = (c: number, k: number): number => { const l = (c / 255) ** 2.2 * k; return Math.min(255, 255 * l ** (1 / 2.2)); };
/** All lost parts in one mesh. Every part owns a fixed stretch of the buffers; the 'car' shader moves it with its own matrix, like a door on a hinge. */
export class Heap {
  /** Corners per part: room for the biggest one there is (1552, a bumper; tests/view-room.test.ts looks through all models). All together stay under 65536. */ static readonly V = 1700; /** Triangles of all lost parts together, three numbers each: the biggest has 4278. */ static readonly I = 90000; readonly mesh: THREE.Mesh; readonly parts = identityParts(); private at: Record<string, THREE.BufferAttribute> = {}; private ix: THREE.BufferAttribute; private lists: Uint16Array[] = []; private stale = false;
  constructor() {
    const g = new THREE.BufferGeometry(), n = DROPS * Heap.V, put = (k: string, a: THREE.BufferAttribute): void => { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, (this.at[k] = a)); };
    put('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); put('normal', new THREE.BufferAttribute(new Int16Array(n * 4), 4, true)); put('aCol', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true)); put('aMat', new THREE.BufferAttribute(new Uint8Array(n * 4), 4)); put('aDmg', new THREE.BufferAttribute(new Uint8Array(n), 1, true));
    this.ix = new THREE.BufferAttribute(new Uint16Array(Heap.I), 1); this.ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(this.ix); g.setDrawRange(0, 0); this.parts.fill(0);
    const m = midnight('car'); m.uniforms.uPart.value = this.parts; m.uniforms.uPaintA.value.set(0xffffff); m.uniforms.uPaintB.value.set(0xffffff); m.uniforms.uState.value.set(0, 0, 1, 0); this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'lost-parts'; this.mesh.userData.early = true; /* 1 MB: sent behind the loading bar (gfx.once) */ this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
  }
  /** Copy the triangles `I` of a car, with its dents, paint and soot, into a slot. */
  fill(slot: number, b: Body, I: ArrayLike<number>, v: Vehicle, soot: number): void {
    const P = this.at.position.array as Float32Array, N = this.at.normal.array as Int16Array, fine = b.nrm instanceof Int16Array ? 1 : 258, K = this.at.aCol.array as Uint8Array, A = this.at.aMat.array as Uint8Array, D = this.at.aDmg.array as Uint8Array, X = new Uint16Array(I.length), col = b.model.geometry.attributes.aCol.array as Uint8Array, mat = b.partOf, v0 = slot * Heap.V, map = new Map<number, number>(), dye = [[1, 1, 1], lacquer(C.set(v.paint)).toArray(), lacquer(C.set(v.paint2)).toArray()], w = 1 - .95 * soot; let n = 0, e = 0;
    for (let i = 0; i + 2 < I.length && n + 3 <= Heap.V; i += 3) for (let k = 0; k < 3; k++) {
      const o = I[i + k]; let t = map.get(o); if (t === undefined) { map.set(o, (t = v0 + n++)); const q = dye[mat[o * 4] === 1 ? 1 : mat[o * 4] === 2 ? 2 : 0]; for (let c = 0; c < 3; c++) { P[t * 3 + c] = b.pos[o * 3 + c]; K[t * 4 + c] = tone(col[o * 4 + c], q[c] * w); } K[t * 4 + 3] = col[o * 4 + 3]; for (let c = 0; c < 4; c++) { N[t * 4 + c] = b.nrm[o * 4 + c] * fine; A[t * 4 + c] = mat[o * 4 + c]; } A[t * 4 + 3] = slot; D[t] = b.dmg[o]; }
      X[e++] = t;
    }
    this.lists[slot] = X.subarray(0, e); this.stale = true; for (const k of Object.keys(this.at)) { const a = this.at[k]; a.addUpdateRange(v0 * a.itemSize, n * a.itemSize); a.needsUpdate = true; } }
  /** Everything that lies around, and back to it (replay). */
  keep(): () => void { const used = this.lists.map((l, slot) => ({ slot, l })).filter((q) => q.l?.length), all = used.map(({ slot, l }) => ({ slot, l, a: Object.values(this.at).map((a) => (a.array as Float32Array).slice(slot * Heap.V * a.itemSize, (slot + 1) * Heap.V * a.itemSize)) })), pose = this.parts.slice(); for (const { slot } of used) this.pose(slot, null);
    return () => { this.lists.length = 0; for (const { slot, l, a } of all) { this.lists[slot] = l; Object.values(this.at).forEach((b, k) => { (b.array as Float32Array).set(a[k], slot * Heap.V * b.itemSize); b.addUpdateRange(slot * Heap.V * b.itemSize, a[k].length); b.needsUpdate = true; }); } this.parts.set(pose); this.stale = true; }; }
  /** Where a part is; null = gone. */
  pose(slot: number, m: THREE.Matrix4 | null): void { if (m) m.toArray(this.parts, slot * 16); else if (this.lists[slot]?.length) { this.lists[slot] = new Uint16Array(0); this.stale = true; } }
  /** Before drawing: only parts that are still lying around are in the list. */
  flush(): void { if (!this.stale) return; this.stale = false; const a = this.ix; let n = 0; for (const l of this.lists) if (l && n + l.length <= a.count) { (a.array as Uint16Array).set(l, n); n += l.length; } if (n) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; } this.mesh.geometry.setDrawRange(0, n); this.mesh.visible = n > 0; }
}

export class VehicleView implements GameSystem {
  readonly id = 'vehicleView';
  private bodies = new Map<string, Body[]>(); private pods = new Map<string, Pods>(); private byV = new Map<Vehicle, Body>(); private drops: Drop[] = []; private heap: Heap | null = null; private subset = new Map<string, number[]>(); private stamp = 0;
  readonly root = new THREE.Group(); /** The replay writes down what only the picture knows (src/replay/tape.ts). */ tape: { blast(v: Vehicle, k: number): void; crush(v: Vehicle, d: Dent): void; part(slot: number, v: Vehicle, part: number): void } | null = null;
  constructor(private g: Game) {
    g.gfx.scene.add(this.root);
    g.events.on('partGone', (e) => this.drop(e.v, e.part, e.pos, e.vel));
    // a blast chars every wreck and every badly hurt car it reaches
    g.events.on('explosion', (e) => { for (const v of g.vehicles.list) { if (!v.wrecked && v.health > .25) continue; const k = clamp(1.25 - Math.hypot(v.pos.x - e.pos.x, v.pos.y - e.pos.y, v.pos.z - e.pos.z) / Math.max(4, e.radius * .8), 0, 1); if (k < .1) continue; const b = this.take(v); b.used = this.stamp; b.burnt = Math.max(b.burnt, k); b.hot = Math.max(b.hot, k); this.tape?.blast(v, k); if (k > .35) this.waiting.push({ v, from: { ...e.pos }, k, fixed: v.rig.repaired }); } });
  }
  /** A blast bends up to a dozen cars, two to five milliseconds each: they take turns, one per picture (two when many wait), behind the flash of the fireball. */ private waiting: { v: Vehicle; from: V3; k: number; fixed: number }[] = [];
  private bendNext(all = false): void { const W = this.waiting; for (let n = all ? W.length : W.length > 4 ? 2 : 1; n > 0 && W.length; n--) { const w = W.shift()!; if (w.v.rig.repaired !== w.fixed || !this.g.vehicles.list.includes(w.v)) continue; const b = this.take(w.v); b.used = this.stamp; this.crush(b, w.v, w.from, w.k); } }
  /** Dents that may still be pressed in this picture, and wrecks that may still get a body of their own. The first moment of a pile-up asks for twenty at once; what is left over follows in the next picture. Your own car never waits. */ private dents = 0; private births = 0;
  /** One set of traffic and the player's own car with its panes, so that all shaders of cars are built behind the loading bar and not when the first one drives by. */
  prime(): void { for (const m of [...TRAFFIC_IDS, ...HEAVY_IDS]) if (this.g.assets.has(m)) looksOf(this.g.assets.mesh(m), 0); /* the first crash must not wait for it. Racers are looked over when their grid is put up, in the dark before a race */ this.warm(this.real(this.g.vehicles.player?.def.model ?? 'rivet'), 1); this.pod('sedan'); this.pod('sedan_lo', SHADOW); this.heap ??= this.pile(); }
  /** Build meshes ahead of time so nothing hitches in the first crash. */
  warm(model: string, count: number): void { const l = this.pool(model); while (l.length < count) l.push(this.make(model)); }
  private pool(m: string): Body[] { let l = this.bodies.get(m); if (!l) this.bodies.set(m, (l = [])); return l; }
  private real(model: string): string { const A = this.g.assets; if (A.has(model)) return model; const s = STAND_IN[model]; return s && A.has(s) ? s : 'rivet'; }
  private make(model: string): Body {
    const A = this.g.assets, b = new Body(A.mesh(model)); this.root.add(b.mesh); if (b.panes) this.root.add(b.panes); this.g.gfx.castShadow(b.mesh); this.g.gfx.reflect(b.mesh); return b;
  }
  /** What blasts have done to a car, kept for as long as it is not repaired: a wreck that leaves the picture gives its body back, and gets a new one when it is seen again. */ private blown = new WeakMap<Vehicle, { fixed: number; burnt: number; dents: Dent[] }>();
  private take(v: Vehicle): Body {
    let b = this.byV.get(v); if (b) return b; const m = this.real(v.def.model), l = this.pool(m); b = l.find((x) => !x.owner); if (!b) l.push((b = this.make(m)));
    b.owner = v; b.flat = 0; b.mat.uniforms.uSee = v.kind === 'player' ? MINE : U.uSee; b.metal.shape = v.kind === 'rival' && v.def.id === this.g.vehicles.player?.def.id ? plated(shape(b.model), 1 + v.id % (ORDERS - 1)) : shape(b.model); /* nobody else drives with your number */ b.restore(); b.seen = Math.max(v.rig.whole ?? 0, v.rig.dentCount - DENT_RING); b.fixed = v.rig.repaired; this.byV.set(v, b); const o = this.blown.get(v); if (o && o.fixed === v.rig.repaired) { for (const d of o.dents) b.dent(d, v); b.burnt = o.burnt; } return b;
  }
  /** Bodies nobody uses are kept for a while, because the next crash wants some: so many of each traffic model and so many of all racers together, the longest unused goes first. The garage shows fourteen cars one after the other, each two megabytes here and one there. */
  private lent = false; private trim(): void {
    if (this.lent) return; const spare = budget.phone ? [2, 1] : [6, 3], driven = new Set(this.g.vehicles.list.map((v) => this.real(v.def.model))), idle: { name: string; b: Body }[] = [];
    for (const [name, l] of this.bodies) { const road = ROAD.has(name), free = l.filter((b) => !b.owner).sort((a, b) => b.used - a.used); for (const b of road ? free.slice(spare[0]) : driven.has(name) ? free.slice(1) : []) if (this.stamp - b.used > 600) this.scrap(name, b); if (!road && !driven.has(name)) for (const b of free) if (l.includes(b)) idle.push({ name, b }); }
    idle.sort((a, b) => b.b.used - a.b.used); for (const { name, b } of idle.slice(spare[1])) this.scrap(name, b); const A = this.g.assets as unknown as { opened?: string[]; close?(n: string): void }; for (const n of A.opened ?? []) if (!this.bodies.has(n) && !driven.has(n) && ![...this.pods.keys()].some((k) => k.split(/[~#]/)[0] === n)) A.close!(n); /* its numbers are folded again (render/assets.ts) */
  }
  /** One body goes for good. With the last one of a racer everything that was worked out for the model goes too. */
  private scrap(name: string, b: Body): void {
    const l = this.pool(name); l.splice(l.indexOf(b), 1); const last = !l.length && !ROAD.has(name) && ![...this.pods.keys()].some((k) => k.split(/[~#]/)[0] === name); this.g.gfx.castShadow(b.mesh, false); this.root.remove(b.mesh); if (b.panes) this.root.remove(b.panes); b.dispose(last);
    if (!last) return; this.bodies.delete(name); const m = b.model; looks.delete(m); hung.delete(m); forgetShape(m); dropLists(m); for (const k of [...this.subset.keys()]) if (k.startsWith(name) && /^\d+$/.test(k.slice(name.length))) this.subset.delete(k);
  }
  private release(v: Vehicle, b: Body): void { b.owner = null; b.mesh.visible = false; if (b.panes) b.panes.visible = false; this.byV.delete(v); for (const d of this.drops) if (d.from === b) this.hide(d); }
  /** Bring the mesh up to date with the damage: every new dent, or whole again after a repair. */
  private sync(b: Body, v: Vehicle, all = v.kind === 'player'): void {
    const G = v as Ghosted; if (G.bend) { G.bend(b); b.show(); return; } // a car on the tape knows its dents by time
    if (b.fixed !== v.rig.repaired) { b.fixed = v.rig.repaired; b.restore(); b.seen = v.rig.dentCount; for (const o of this.drops) if (o.from === b) this.hide(o); }
    if (b.seen < v.rig.dentCount - DENT_RING) b.seen = v.rig.dentCount - DENT_RING; while (b.seen < v.rig.dentCount && (all || this.dents-- > 0)) b.dent(v.rig.dents[b.seen++ % DENT_RING], v); b.show();
  }
  /** What a blast does to a body: the side that faces it caves in, the roof bows, the far corner buckles. Only for the eye, the dents of the rules are untouched. */
  private crush(b: Body, v: Vehicle, from: V3, k: number): void {
    const X = from.x - v.pos.x, Y = from.y - v.pos.y, Z = from.z - v.pos.z, l = Math.hypot(X, Y, Z) || 1, x = (X * v.right.x + Y * v.right.y + Z * v.right.z) / l, z = -(X * v.fwd.x + Y * v.fwd.y + Z * v.fwd.z) / l, h = v.def.half, big = clamp(h.z / 2.3, .9, 1.7), top = .25 + h.y * 2, s = clamp(Math.min(h.x / Math.max(.01, Math.abs(x)), h.z / Math.max(.01, Math.abs(z))), 0, h.z), rnd = (): number => Math.random() * 2 - 1;
    let kept = this.blown.get(v)!; if (!kept || kept.fixed !== v.rig.repaired) this.blown.set(v, (kept = { fixed: v.rig.repaired, burnt: 0, dents: [] })); kept.burnt = Math.max(kept.burnt, k);
    const d = (px: number, py: number, pz: number, dx: number, dy: number, dz: number, r: number, depth: number): void => { const q = this.boom; q.x = px; q.y = py; q.z = pz; q.dx = dx; q.dy = dy; q.dz = dz; q.r = r * big; q.depth = depth * k * big; b.dent(q, v); this.tape?.crush(v, q); if (kept.dents.length < 15) kept.dents.push({ ...q }); };
    d(x * s, top * .45, z * s, -x, .1, -z, 1.15, .42); d(x * s * .8 + z * .5, top * .6, z * s * .8 - x * .9, -x, .25, -z, .85, .34); d(rnd() * h.x * .3, top, h.z * .12, 0, -1, 0, 1.2, .34); d(-x * s, top * .5, -z * s, x, -.2, z, .8, .22); if (v.heavy) d(0, 0, 0, 0, 0, 0, -1 / big, .42 / big); /* a bus breaks its back */ b.show();
  }
  private boom: Dent = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, r: 1, depth: 0 };
  /** One draw call per model. `only` = SHADOW or MIRROR: seen by that pass alone, always the simple body. */
  private pod(name: string, only = 0, step = 0): Pods {
    const key = step ? `${name}~${step}` : only ? `${name}#${only}` : name; let p = this.pods.get(key); if (p) return p; p = new Pods(this.g.assets.mesh(name), step); this.pods.set(key, p); this.root.add(p.im);
    if (only) { if (only === SHADOW) this.g.gfx.castShadow(p.im); p.im.layers.mask = only; } else if (!this.g.assets.has(name + '_lo')) { this.g.gfx.reflect(p.im); if (!name.endsWith('_lo')) this.g.gfx.castShadow(p.im); } return p;
  }
  /** Add this vehicle (its place is in M) to a set of instanced bodies. burnt 0..1 darkens it, dead lights are -1. */
  private put(p: Pods, v: Vehicle, burnt = 0, dead = false): void {
    if (p.n >= POD_MAX) return; const k = p.n++, w = 1 - .95 * burnt, s = p.st.array as Float32Array; p.im.setMatrixAt(k, M); lacquer(C.set(v.paint)).multiplyScalar(w).toArray(p.pa.array, k * 3); lacquer(C.set(v.paint2)).multiplyScalar(w).toArray(p.pb.array, k * 3);
    s[k * 4] = v.rig.spin[0] % 6.28318; s[k * 4 + 1] = v.rig.steer; s[k * 4 + 2] = dead ? -1 : v.rig.brakeLight ? 1 : 0; s[k * 4 + 3] = Math.floor(this.drift(v) * 15) * 16 + Math.floor(whirl(v) * 15);
  }

  /** How much a car moves with the world behind it, as you see it: 0 = right beside you at your own speed, 1 = parked or coming the other way. So much of the blur of speed it gets (post.ts). */
  private drift(v: Vehicle): number { const p = this.g.vehicles.player; if (!p || p === v) return 0; const s = p.speed; return s < 8 ? .5 : clamp(Math.hypot(v.vel.x - p.vel.x, v.vel.z - p.vel.z) / s, 0, 1); }

  /** Your own car: every detail while you drive it and in the garage (the middle version will not do behind the chase camera: at twice the dots of the screen its badge, its stripe and its exhaust pipes break, whatever the mean difference says). Everywhere else, in the flight before a race or above a crash site, by its size in the picture like all others; nobody sees the difference, and it is a tenth of the whole picture. */
  private own(d: number, high: number): number {
    const g = this.g, m = g.camera?.mode; if ((g.gfx as { hall?: { on: boolean } | null }).hall?.on) return 0; if ((m === 'chase' || m === 'far' || m === 'hood') && d < 14) return g.gfx.quality === 'low' ? 1 : 0; return stepAt(high);
  }

  /** Where a vehicle is drawn this frame. */
  pose(v: Vehicle, alpha: number, pos: THREE.Vector3, quat: THREE.Quaternion): void { pos.set(lerp(v.prevPos.x, v.pos.x, alpha), lerp(v.prevPos.y, v.pos.y, alpha), lerp(v.prevPos.z, v.pos.z, alpha)); slerp(q, v.prevRot, v.rot, alpha); quat.set(q.x, q.y, q.z, q.w); }

  update(dt: number, _real: number, alpha: number): void {
    const g = this.g, cam = g.gfx.camera, list = g.vehicles.list; this.stamp++; this.dents = 6; this.births = 2; if (this.waiting.length) this.bendNext(); cam.updateMatrixWorld(); FR.setFromProjectionMatrix(PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const p of this.pods.values()) p.n = 0; const crowd = detail(g.gfx), wide = 2 * crowd / cam.projectionMatrix.elements[5], cy = cam.position.y, road = 2 * (g.gfx.mirrorY ?? 0); /* what stands at y is seen in the wet road at road - y */ // height of the picture in metres, per metre of distance
    let next: Vehicle | null = null, nd = 1e9; for (const v of list) if (v.kind !== 'traffic' && v.kind !== 'player') { const d = Math.hypot(v.pos.x - cam.position.x, v.pos.y - cy, v.pos.z - cam.position.z); if (d < nd) { nd = d; next = v; } } // only the nearest rival is ever drawn in full, the others at most in the middle version
    for (let i = 0; i < list.length; i++) {
      const v = list[i]; this.pose(v, alpha, P, Q); S.setScalar(v.mods.scale); M.compose(P, Q, S); const d = Math.hypot(P.x - cam.position.x, P.z - cam.position.z), d3 = Math.hypot(d, P.y - cy), own = v.kind !== 'traffic' || this.byV.has(v) || (v.rig.dentCount > 0 && this.births-- > 0);
      if (!own) {
        SPH.center.copy(P); SPH.radius = 9; const seen = FR.intersectsSphere(SPH); if (d > 30 && !seen) continue; SPH.center.y = road - P.y; const glass = FR.intersectsSphere(SPH), low = v.def.model + '_lo', has = g.assets.has(low), lo = has && d3 * crowd > LO_DIST, full = g.assets.mesh(v.def.model), want = stepAt(d3 * wide), p = lo ? this.pod(low) : this.pod(v.def.model, 0, want === 2 && full.far ? 2 : want && full.mid ? 1 : 0); if (p.n >= POD_MAX) continue;
        if (seen || (!has || lo) && glass) this.put(p, v); if (has && !lo && glass) this.put(this.pod(low, MIRROR), v); /* beside and behind the camera only the shadow counts */ if (d < 70 && has) { const q = this.pod(v.def.model + '_lo', SHADOW); if (q.n < POD_MAX) q.im.setMatrixAt(q.n++, M); } continue;
      }
      const b = this.take(v); b.used = this.stamp; const flat = v.rig.flat ?? 0; if (flat !== b.flat) b.flat = flat > b.flat ? Math.min(flat, b.flat + dt * 9) : flat;
      if (b.flat) { const s = v.mods.scale, f = b.flat; S.set(s * (1 + 0.12 * f), s * (1 - FLAT.squash * f), s * (1 + 0.05 * f)); M.compose(P, Q, S); } this.sync(b, v);
      // shadow and wet-road mirror are blurred: everybody gets the simple body in the shadow, everybody but the player in the mirror, and all of them share one call per model
      const simple = g.assets.has(v.def.model + '_lo') ? v.def.model + '_lo' : '', other = !!simple && v.kind !== 'player', lo = other && d * crowd > LO_DIST * 1.2 /* near 300k triangles a quarter sooner, like everything else */, mir = (other && d > MIRROR_LO) || (!!simple && !b.model.mid && b.model.tris > 15000); /* no coarse lists yet for a fine body: the simple one stands in */ b.mesh.visible = !lo; b.step = v.kind === 'player' ? this.own(d3, d3 * wide) : v === next && d3 * wide < RIVAL_VIEW * (b.step ? .94 : 1.06) ? 0 : Math.max(1, stepAt(d3 * wide * (v === next ? 1 : 1.3))); b.mesh.matrix.copy(M); b.mesh.matrixWorldNeedsUpdate = true; b.clear = !lo && !!b.panes && d3 < GLASS_DIST && (this.g.gfx.quality !== 'low' || v.kind === 'player'); /* your own rear window stays dark glass on every step */ if (b.panes) { b.panes.visible = b.clear; b.panes.matrix.copy(M); b.panes.matrixWorldNeedsUpdate = true; } b.mat.uniforms.uOwn.value = this.drift(v); b.mat.uniforms.uCab2.value.z = whirl(v); // the car you drive stays sharp when the picture blurs with speed
      const shown = v.kind === 'player' && (g.gfx as { hall?: { on: boolean } | null }).hall?.on; b.mesh.layers.mask = 1 | (simple ? 0 : SHADOW) | (mir ? 0 : MIRROR) | (shown ? HALL | HALL_MIRROR : 0); if (b.panes) b.panes.layers.mask = 1 | (shown ? HALL : 0); if (simple) { SPH.center.copy(P); SPH.radius = 9; const seen = d < 30 || FR.intersectsSphere(SPH), dead = v.wrecked || v.parts[PART.lights] === PartState.Gone, black = Math.max(b.burnt, b.mat.uniforms.uChar.value.x * .6); SPH.radius = 27; /* the light never stands lower than 17 degrees (sky.ts): a bus throws 11 m of shadow, from further outside the picture nothing of it comes in */ if (d < 70 && (seen || FR.intersectsSphere(SPH))) this.put(this.pod(simple, SHADOW), v); SPH.radius = 9; SPH.center.y = road - P.y; if (lo ? seen : mir && FR.intersectsSphere(SPH)) this.put(this.pod(simple, lo ? 0 : MIRROR), v, black, dead); }
      const u = b.mat.uniforms; lacquer(u.uPaintA.value.set(v.paint)); lacquer(u.uPaintB.value.set(v.paint2)); u.uFinish.value.fromArray(FINISH[(v as { finish?: keyof typeof FINISH }).finish ?? COAT[v.def.id] ?? 'metallic']);
      const flick = v.parts[PART.lights] === PartState.Loose ? (Math.sin(this.stamp * 1.7) > .2 ? 1 : .1) : 1; u.uState.value.set(v.parts[PART.lights] === PartState.Gone || v.wrecked ? .12 * flick : flick, v.rig.brakeLight ? 1 : 0, v.health, (v.id * .37) % 1); this.partsOf(v, b);
      b.hot = Math.max(0, b.hot - dt * .11); const me = v.kind === 'player', show = me && v.wrecked && g.modes?.view?.mode === 'pileup'; u.uChar.value.set(v.wrecked ? clamp((v.wreckTime - .4) / 4.5, 0, me ? .42 : .92) : v.health < .2 ? .25 : 0, b.burnt * (me ? .3 : 1), b.hot); /* while you drive or steer it, it stays your car: sooty, not a cinder */ u.uRim.value += ((show ? RIM.day + (RIM.night - RIM.day) * g.sky.night : 0) - u.uRim.value) * Math.min(1, dt * 3); // the fire sits under the bonnet and eats its way back
    }
    for (const [v, b] of this.byV) if (b.used !== this.stamp) this.release(v, b); if (this.stamp % 64 === 0) this.trim();
    this.shade(list, alpha);
    for (const p of this.pods.values()) { p.im.count = p.n; p.im.visible = p.n > 0; if (p.n) for (const a of [p.im.instanceMatrix, p.pa, p.pb, p.st]) { a.clearUpdateRanges(); a.addUpdateRange(0, p.n * a.itemSize); a.needsUpdate = true; } }
    Body.crowd = (g.gfx.load ?? 0) > 1.3; this.updateDrops(dt); if (this.heap) { const L = this.heap.mesh.layers, on = (L.mask & MIRROR) !== 0, load = g.gfx.load ?? 0; if (on ? load > .9 : load < .5) L.mask ^= MIRROR; } /* lost parts in the wet road: the first thing to go when the picture gets full (up to 8,700 triangles) */
  }

  private under: { d: number; v: Vehicle }[] = []; /** Parked cars near the picture, nearest first, and how many of them count now. */ private kerb: { d: number; x: number; y: number; z: number; h: number; hx: number; hz: number }[] = []; private kerbN = 0; private kerbX = 0; private kerbZ = 0;
  private park = (x: number, y: number, z: number, h: number, hx: number, hz: number): void => { const L = this.kerb, d = Math.hypot(x - this.kerbX, z - this.kerbZ); let i = this.kerbN; if (i > MAX_BLOBS) { if (d >= L[MAX_BLOBS].d) return; i = MAX_BLOBS; } else this.kerbN++; const e = (L[i] ??= { d, x, y, z, h, hx, hz }); e.d = d; e.x = x; e.y = y; e.z = z; e.h = h; e.hx = hx; e.hz = hz; for (; i > 0 && L[i - 1].d > d; i--) L[i] = L[i - 1]; L[i] = e; };
  /** The ground below the nearest cars gets no light from the sky (uBlob in midnight.ts), on every phone and in any weather: nothing floats. Parked ones get the places that moving ones leave free; the furthest of them fades, so none jumps. */
  private shade(list: readonly Vehicle[], alpha: number): void {
    const cam = this.g.gfx.camera.position, L = this.under; let n = 0; for (const v of list) { const d = Math.hypot(v.pos.x - cam.x, v.pos.y - cam.y, v.pos.z - cam.z) - (v.kind === 'player' ? 9 : 0); if (d > 70) continue; const e = (L[n] ??= { d: 0, v }); e.d = d; e.v = v; n++; }
    const e = this.g.gfx.camera.matrixWorld.elements; this.kerbN = 0; this.kerbX = cam.x - e[8] * 14; this.kerbZ = cam.z - e[10] * 14; this.g.props?.parkedNear?.(this.kerbX, this.kerbZ, 36, this.park); const m = Math.min(n, Math.max(8, MAX_BLOBS - this.kerbN)), near = n > m /* somebody is left out: the furthest */ ? L.slice(0, n).sort((a, b) => a.d - b.d) : L, free = Math.min(this.kerbN, MAX_BLOBS - m), end = this.kerbN > free ? this.kerb[free].d : 36; U.uBlobN.value = m + free;
    for (let i = 0; i < m; i++) { const v = near[i].v, s = v.mods.scale, h = Math.hypot(v.fwd.x, v.fwd.z) || 1; this.pose(v, alpha, P, Q); U.uBlobA.value[i].set(P.x, P.z, v.fwd.z / h, v.fwd.x / h); U.uBlobB.value[i].set(v.def.half.x * s - .10, v.def.half.z * s - .12, P.y, clamp(v.up.y * 1.6 - .6, 0, 1) * clamp((70 - near[i].d) / 14, 0, 1) * .92); }
    for (let i = 0; i < free; i++) { const k = this.kerb[i]; U.uBlobA.value[m + i].set(k.x, k.z, Math.cos(k.h), Math.sin(k.h)); U.uBlobB.value[m + i].set(k.hx - .10, k.hz - .12, k.y, clamp((end - k.d) / 5, 0, 1) * .92); }
  }
  private setPart(b: Body, i: number, piv: number[] | undefined, rx: number, ry: number, rz: number, dy = 0): void {
    const o = i * 16; if (!piv) return; E.set(rx, ry, rz, 'YXZ'); Mr.makeRotationFromEuler(E); Mr.setPosition(piv[0], piv[1] + dy, piv[2]); Mt.makeTranslation(-piv[0], -piv[1], -piv[2]); Mr.multiply(Mt).toArray(b.parts, o);
  }
  private laid = 0;
  /** The giant ice cream on the van's roof lies down in its bed while you drive, so you can see the road, and stands up again when you stop. Radians about +x. */
  private lay(v: Vehicle, b: Body): number {
    const f = (b.model.meta as { fold?: { angle: number } }).fold; if (!f || v.kind !== 'player') return 0; const m = this.g.camera?.mode; const to = !v.wrecked && v.speed > 6 && (m === 'chase' || m === 'far' || m === 'hood') ? 1 : v.speed > 2 && this.laid > .5 && !v.wrecked ? 1 : 0;
    this.laid += clamp(to - this.laid, -.035, .035); return f.angle * this.laid * this.laid * (3 - 2 * this.laid);
  }
  private partsOf(v: Vehicle, b: Body): void {
    const piv = b.model.meta.piv ?? {}, r = v.rig, a = b.parts, st = v.parts, h = r.hinge;
    const w = ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR']; for (let i = 0; i < 4; i++) this.setPart(b, 10 + i, piv[w[i]], -(r.spin[i] % 6.28318), i < 2 ? r.steer : 0, h[10 + i], r.susp[i]);
    this.setPart(b, PART.hood, piv.hood, lidOpen(v, PART.hood), 0, 0); this.setPart(b, PART.trunk, piv.trunk, -lidOpen(v, PART.trunk), 0, 0); this.setPart(b, PART.doorL, piv.doorL, 0, -h[5], 0); this.setPart(b, PART.doorR, piv.doorR, 0, h[6], 0); this.windows(v, b);
    this.setPart(b, PART.bumperF, piv.bumperF, 0, h[1] * .3, -h[1]); this.setPart(b, PART.bumperR, piv.bumperR, 0, -h[2] * .3, -h[2]); this.setPart(b, PART.mirrorL, piv.mirrorL, 0, 0, h[7]); this.setPart(b, PART.mirrorR, piv.mirrorR, 0, 0, -h[8]); this.setPart(b, PART.spoiler, piv.spoiler, 0, 0, h[9]); this.setPart(b, PART.extra, piv.extra, this.lay(v, b), 0, h[19]);
    for (let i = 1; i < PARTS; i++) if (i !== PART.lights && st[i] === PartState.Gone) { const o = i * 16; for (let k = 0; k < 12; k++) a[o + k] = 0; } else if (i >= 14 && i <= 18 || (i === 0)) { const o = i * 16; a[o] = a[o + 5] = a[o + 10] = 1; }
    let day = 0; for (const i of [PART.doorL, PART.doorR]) day = Math.max(day, st[i] === PartState.Gone ? 1 : clamp(Math.abs(h[i]) * 1.2, 0, .8)); for (let i = 14; i <= 17; i++) if (st[i] === PartState.Gone) day = Math.min(1, day + .3); b.mat.uniforms.uCab2.value.y = day; // light falls in where something is missing
    let glass = 0; for (let i = 14; i <= 17; i++) if (st[i] === PartState.Loose) glass |= 1 << i; if (glass && (b.gone & glass) !== glass) { b.gone |= glass; const mat = b.partOf, n = b.dmg.length; for (let i = 0; i < n; i++) if ((glass >> mat[i * 4 + 3]) & 1) b.dmg[i] = Math.max(b.dmg[i], 150); const da = b.mesh.geometry.attributes.aDmg as THREE.BufferAttribute; da.clearUpdateRanges(); da.needsUpdate = true; }
  }

  /** Side windows belong to their door: they turn with it (partNumbers) and are gone with it. One that reaches far beyond its door, over the back seats too, breaks as soon as the door swings open. */
  private windows(v: Vehicle, b: Body): void {
    const S = b.metal.shape; if (!S.panes.length) return; for (const p of S.panes) if (p.tied ? v.parts[p.glass] === PartState.Gone : v.parts[p.door] === PartState.Gone || Math.abs(v.rig.hinge[p.door]) > .3) b.metal.hide(p.v); b.show();
  }

  // ---------------------------------------------------------------- lost parts
  /** The triangles of one part, and how many there are. */
  private subsetOf(m: PackMesh, part: number): number[] {
    const key = m.name + part; let a = this.subset.get(key); if (a) return a; const I = m.mid && m.mid.length > 24000 ? m.mid : m.geometry.index!.array /* a door in the air does not need every bevel */, mat = m.geometry.attributes.aMat.array; a = []; for (let i = 0; i < I.length; i += 3) if (mat[I[i] * 4 + 3] === part) a.push(I[i], I[i + 1], I[i + 2]); this.subset.set(key, a); return a;
  }
  private pile(): Heap { const h = new Heap(); this.root.add(h.mesh); this.g.gfx.castShadow(h.mesh); this.g.gfx.reflect(h.mesh); return h; }
  private hide(d: Drop): void { d.life = 0; d.from = null; this.heap?.pose(d.slot, null); d.body?.setEnabled(false); }
  private drop(v: Vehicle, part: number, pos: V3, vel: V3): void {
    if (part >= 14 && part <= 18) return; const cam = this.g.gfx.camera.position; if (Math.hypot(pos.x - cam.x, pos.z - cam.z) > 90) return;
    const b = this.take(v), I = this.subsetOf(b.model, part); if (!I.length) return; this.sync(b, v, true); /* it leaves with the dent that tore it off */ const ph = this.g.physics, R = ph.R; const heap = (this.heap ??= this.pile());
    let d = this.drops.find((x) => x.life <= 0); if (!d && this.drops.length < DROPS) { const body = ph.world.createRigidBody(R.RigidBodyDesc.dynamic().setAngularDamping(.6).setLinearDamping(.1)); d = { body, col: null, slot: this.drops.length, from: null, life: 0, cx: 0, cy: 0, cz: 0 }; this.drops.push(d); }
    if (!d) d = this.drops.reduce((a, x) => (a.life < x.life ? a : x));
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < I.length; i++) { const o = I[i] * 3, X = b.pos[o], Y = b.pos[o + 1], Z = b.pos[o + 2]; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z; }
    d.cx = (x0 + x1) / 2; d.cy = (y0 + y1) / 2; d.cz = (z0 + z1) / 2; const hx = Math.max(.06, (x1 - x0) / 2), hy = Math.max(.05, (y1 - y0) / 2), hz = Math.max(.06, (z1 - z0) / 2);
    heap.fill(d.slot, b, I, v, Math.max(b.burnt, b.mat.uniforms.uChar.value.x * .6)); d.from = b; d.life = 9; this.tape?.part(d.slot, v, part);
    if (d.col) { ph.untag(d.col); ph.world.removeCollider(d.col, false); } const wheel = part >= 10 && part <= 13, cd = wheel ? R.ColliderDesc.cylinder(hx, Math.max(hy, hz)).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }) : R.ColliderDesc.cuboid(hx * .9, hy * .8, hz * .9);
    d.col = ph.world.createCollider(cd.setDensity(60).setFriction(wheel ? .5 : .55).setRestitution(wheel ? .55 : .3).setCollisionGroups(ph.groups(Layer.DEBRIS, Layer.WORLD)), d.body); ph.tag(d.col, { kind: 'debris', index: -1, instigator: v.instigator, until: 0 });
    const o = rotate(this.t, v.rot, { x: d.cx, y: d.cy, z: d.cz }), rnd = () => Math.random() - .5; d.body.setEnabled(true); d.body.setTranslation({ x: v.pos.x + o.x, y: v.pos.y + o.y + .15, z: v.pos.z + o.z }, true); d.body.setRotation(v.rot, true); d.body.setLinvel({ x: vel.x * .82 + rnd() * 5, y: Math.max(vel.y, 0) * .6 + 3.5 + Math.random() * 5, z: vel.z * .82 + rnd() * 5 }, true); d.body.setAngvel({ x: rnd() * 16, y: rnd() * 10, z: rnd() * 16 }, true);
  }
  private t: V3 = { x: 0, y: 0, z: 0 };
  private updateDrops(dt: number): void {
    const h = this.heap; if (!h) return; for (const d of this.drops) { if (d.life <= 0) continue; d.life -= dt; if (d.life <= 0) { this.hide(d); continue; } const p = d.body.translation(), r = d.body.rotation(), k = d.life < .6 ? d.life / .6 : 1; if (p.y < -30) { this.hide(d); continue; } P.set(p.x, p.y, p.z); Q.set(r.x, r.y, r.z, r.w); S.setScalar(k); h.pose(d.slot, M.compose(P, Q, S).multiply(Mt.makeTranslation(-d.cx, -d.cy, -d.cz)));  } h.flush();
  }
  reset(): void { this.waiting.length = 0; for (const d of this.drops) this.hide(d); }
  // ---------------------------------------------------------------- replay
  /** The real cars and their lost parts step aside, and the cars of the tape may use their bodies. Nothing of the physics is touched. Returns the way back. */
  aside(): () => void {
    this.bendNext(true);
    this.lent = true; const kept = [...this.byV].map(([v, b]) => { const back = b.keep(); b.owner = null; b.mesh.visible = false; if (b.panes) b.panes.visible = false; return { v, b, back }; }), drops = this.drops, heap = this.heap?.keep(); this.byV = new Map(); this.drops = [];
    return () => { this.lent = false; for (const [v, b] of this.byV) this.release(v, b); for (const { v, b, back } of kept) { back(); b.owner = v; b.mat.uniforms.uSee = v.kind === 'player' ? MINE : U.uSee; b.used = this.stamp; this.byV.set(v, b); } this.drops = drops; heap?.(); };
  }
  /** Lost parts of the tape: where one is (null = gone); `fresh` = whose it is, when its triangles have to be copied from the body first. c = its middle, filled in then. */
  part(slot: number, at: { p: V3; q: Q4; k: number } | null, c: V3, fresh?: { v: Vehicle; part: number }): void {
    const h = (this.heap ??= this.pile()); if (fresh) { const b = this.take(fresh.v), I = this.subsetOf(b.model, fresh.part); b.used = this.stamp; if (!I.length) return; const G = fresh.v as Ghosted; if (G.bend) { G.bend(b); b.show(); } let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (const i of I) { const o = i * 3, X = b.pos[o], Y = b.pos[o + 1], Z = b.pos[o + 2]; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); z0 = Math.min(z0, Z); z1 = Math.max(z1, Z); } c.x = (x0 + x1) / 2; c.y = (y0 + y1) / 2; c.z = (z0 + z1) / 2; h.fill(slot, b, I, fresh.v, Math.max(b.burnt, b.mat.uniforms.uChar.value.x * .6)); }
    if (!at) { h.pose(slot, null); return; } P.set(at.p.x, at.p.y, at.p.z); Q.set(at.q.x, at.q.y, at.q.z, at.q.w); S.setScalar(at.k); h.pose(slot, M.compose(P, Q, S).multiply(Mt.makeTranslation(-c.x, -c.y, -c.z)));
  }
}
