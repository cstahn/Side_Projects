/**
 * Draws every vehicle.
 *  - Undamaged traffic: instanced per model (near mesh and '_lo' mesh), 1 draw call each. The blurred road mirror always gets the '_lo' mesh.
 *  - Between near and far every body has a middle version: fewer triangles between the same corners, so dents and doors stay (PackMesh.mid, tools/car-mids.mjs).
 *  - Player, rivals and anything dented: its own mesh from a pool. One draw call; doors, wheels and lids move in the shader.
 *    Far away, in the shadow map and in the wet road they join the instanced simple bodies, so a pile-up costs one call per car, not three.
 *  - Lost parts: small rigid bodies. Their triangles are copied into one shared mesh, so all of them together are one draw call per pass.
 */
import * as THREE from 'three';
import type { Game, PackMesh } from '../core/contracts';
import { Layer } from '../core/contracts';
import { PartState, type Dent, type GameSystem, type Q4, type V3, type Vehicle } from '../core/types';
import { clamp, lerp, rotate, slerp } from '../core/math';
import { applyDent, DENT_RING, lidOpen, PART, restoreMesh } from './damage';
import { identityParts, midnight, PARTS, U } from '../render/midnight';
import { FLAT } from './talents';

/** Who stands in while a model is not in the pack yet. Anything else missing is drawn as the starter. */
const STAND_IN: Record<string, string> = { oldflame: 'dunerat', meter: 'taxi', towtruck: 'tusk', highchair: 'tusk', nightbus: 'bus', premium: 'tanker' };

/** Layer bits of the shadow map and the road mirror (render/gfx.ts). Both are blurred: other cars use the simple body there. */ const SHADOW = 1 << 1, MIRROR = 1 << 3, /** Metres from the camera: from here on another racer is the simple body in the mirror. */ MIRROR_LO = 7;
/** The player's own car never turns see-through. */ const SOLID = { value: new THREE.Vector4(0, 0, 0, 0) };
const LO_DIST = 38, /** The picture is this many metres high where the car stands: from here on the middle version does. */ MID_VIEW = 21, POD_MAX = 40, DROPS = PARTS; // lost parts share the list of matrices of one 'car' shader
const M = new THREE.Matrix4(), Mt = new THREE.Matrix4(), Mr = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(), C = new THREE.Color(), SPH = new THREE.Sphere(), FR = new THREE.Frustum(), PV = new THREE.Matrix4();
const q: Q4 = { x: 0, y: 0, z: 0, w: 1 };

/** All triangles of a model and then the coarser ones, one buffer for every car of that model. */
const joined = new WeakMap<PackMesh, THREE.BufferAttribute>();
function both(m: PackMesh): THREE.BufferAttribute {
  const src = m.geometry.index!, mid = m.mid; if (!mid) return src; let a = joined.get(m); if (!a) { const I = new (src.array.constructor as Uint16ArrayConstructor)(src.count + mid.length); I.set(src.array); I.set(mid, src.count); joined.set(m, (a = new THREE.BufferAttribute(I, 1))); } return a;
}

class Body {
  readonly mesh: THREE.Mesh; readonly mat: THREE.ShaderMaterial; readonly pos: Float32Array; readonly rest: Float32Array; readonly nrm: Int8Array; readonly restN: Int8Array; readonly dmg: Uint8Array; readonly partOf: Uint8Array;
  readonly parts = identityParts(); owner: Vehicle | null = null; /** Burnt all over by a blast 0..1, and how hot that still is. */ burnt = 0; hot = 0; seen = 0; fixed = -1; used = 0; gone = 0; /** How flat it is drawn, 0..1. */ flat = 0; /** Small in the picture: draw the middle version. */ far = false;
  constructor(readonly model: PackMesh) {
    const src = model.geometry, g = new THREE.BufferGeometry(), rest = src.attributes.position.array as Float32Array, rn = src.attributes.normal.array as Int8Array;
    this.rest = rest; this.pos = rest.slice(); this.restN = rn; this.nrm = rn.slice(); this.partOf = src.attributes.aMat.array as Uint8Array; this.dmg = new Uint8Array(rest.length / 3);
    const pa = new THREE.BufferAttribute(this.pos, 3), na = new THREE.BufferAttribute(this.nrm, 4, true), da = new THREE.BufferAttribute(this.dmg, 1, true); pa.usage = na.usage = da.usage = THREE.DynamicDrawUsage;
    g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('aCol', src.attributes.aCol); g.setAttribute('aMat', src.attributes.aMat); g.setAttribute('aDmg', da); g.setIndex(both(model));
    g.boundingSphere = new THREE.Sphere(src.boundingSphere!.center.clone(), src.boundingSphere!.radius * 1.25);
    this.mat = midnight('car'); this.mat.uniforms.uPart.value = this.parts; this.mesh = new THREE.Mesh(g, this.mat); this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
    const n = src.index!.count, m = model.mid?.length ?? 0; if (m) { g.setDrawRange(0, n); this.mesh.onBeforeRender = (_r, _s, cam, geo) => { if (this.far || !(cam.layers.mask & 1)) geo.setDrawRange(n, m); else geo.setDrawRange(0, n); }; }
  }
  restore(): void { this.burnt = this.hot = 0; restoreMesh(this.pos, this.rest, this.nrm, this.restN); this.dmg.fill(0); const a = this.mesh.geometry.attributes; for (const n of ['position', 'normal', 'aDmg']) { const b = a[n] as THREE.BufferAttribute; b.clearUpdateRanges(); b.needsUpdate = true; } this.gone = 0; }
  dent(d: Dent, v: Vehicle): void {
    const r = applyDent(this.pos, this.rest, d, this.partOf, { partStride: 4, partOffset: 3, maxDepth: (v.wrecked ? .62 : .42) * clamp(v.def.half.z / 2.3, 1, 1.75), /* a bus folds deeper than a hatchback */ normals: this.nrm, restNormals: this.restN, normalStride: 4 }); if (!r.touched) return;
    const a = this.mesh.geometry.attributes, pa = a.position as THREE.BufferAttribute, na = a.normal as THREE.BufferAttribute, da = a.aDmg as THREE.BufferAttribute, r2 = d.r * d.r * 1.2, k = clamp(d.depth * 520, 40, 255);
    for (let j = 0; j < r.n; j++) { const s = r.ranges[j * 2], n = r.ranges[j * 2 + 1]; for (let v0 = s; v0 < s + n; v0++) { const x = this.rest[v0 * 3] - d.x, y = this.rest[v0 * 3 + 1] - d.y, z = this.rest[v0 * 3 + 2] - d.z, f = 1 - (x * x + y * y + z * z) / r2; if (f > 0) this.dmg[v0] = Math.min(255, this.dmg[v0] + f * k); } pa.addUpdateRange(s * 3, n * 3); na.addUpdateRange(s * 4, n * 4); da.addUpdateRange(s, n); }
    pa.needsUpdate = na.needsUpdate = da.needsUpdate = true;
  }
}
class Pods {
  readonly im: THREE.InstancedMesh; readonly pa: THREE.InstancedBufferAttribute; readonly pb: THREE.InstancedBufferAttribute; readonly st: THREE.InstancedBufferAttribute; n = 0;
  /** far = a set for those that are small in the picture: the middle version. */
  constructor(m: PackMesh, far = false) {
    const g = new THREE.BufferGeometry(), s = m.geometry; for (const k of ['position', 'normal', 'aCol', 'aMat']) g.setAttribute(k, s.attributes[k]); g.setIndex(both(m)); if (m.mid) { if (far) g.setDrawRange(s.index!.count, m.mid.length); else g.setDrawRange(0, s.index!.count); }
    this.pa = new THREE.InstancedBufferAttribute(new Float32Array(POD_MAX * 3), 3); this.pb = new THREE.InstancedBufferAttribute(new Float32Array(POD_MAX * 3), 3); this.st = new THREE.InstancedBufferAttribute(new Float32Array(POD_MAX * 4), 4);
    for (const a of [this.pa, this.pb, this.st]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iPaintA', this.pa); g.setAttribute('iPaintB', this.pb); g.setAttribute('iState', this.st);
    const mat = midnight('pod'), piv = m.meta.piv ?? {}; ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'].forEach((w, i) => { const p = piv[w]; if (p) mat.uniforms.uPiv.value[i].set(p[0], p[1], p[2]); });
    this.im = new THREE.InstancedMesh(g, mat, POD_MAX); this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.im.frustumCulled = false; this.im.count = 0;
  }
}
interface Drop { body: any; col: any; slot: number; from: Body | null; life: number; cx: number; cy: number; cz: number }
/** sRGB byte times a linear tint, back to an sRGB byte. */
const tone = (c: number, k: number): number => { const l = (c / 255) ** 2.2 * k; return Math.min(255, 255 * l ** (1 / 2.2)); };
/** All lost parts in one mesh. Every part owns a fixed stretch of the buffers; the 'car' shader moves it with its own matrix, like a door on a hinge. */
class Heap {
  /** Corners per part, a little more than the biggest one in the pack has. */ static readonly V = 1000; readonly mesh: THREE.Mesh; readonly parts = identityParts(); private at: Record<string, THREE.BufferAttribute> = {}; private ix: THREE.BufferAttribute; private lists: Uint16Array[] = []; private stale = false;
  constructor() {
    const g = new THREE.BufferGeometry(), n = DROPS * Heap.V, put = (k: string, a: THREE.BufferAttribute): void => { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, (this.at[k] = a)); };
    put('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); put('normal', new THREE.BufferAttribute(new Int8Array(n * 4), 4, true)); put('aCol', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true)); put('aMat', new THREE.BufferAttribute(new Uint8Array(n * 4), 4)); put('aDmg', new THREE.BufferAttribute(new Uint8Array(n), 1, true));
    this.ix = new THREE.BufferAttribute(new Uint16Array(DROPS * 2400), 1); this.ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(this.ix); g.setDrawRange(0, 0); this.parts.fill(0);
    const m = midnight('car'); m.uniforms.uPart.value = this.parts; m.uniforms.uPaintA.value.set(0xffffff); m.uniforms.uPaintB.value.set(0xffffff); m.uniforms.uState.value.set(0, 0, 1, 0); this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'lost-parts'; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
  }
  /** Copy the triangles `I` of a car, with its dents, paint and soot, into a slot. */
  fill(slot: number, b: Body, I: ArrayLike<number>, v: Vehicle, soot: number): void {
    const P = this.at.position.array as Float32Array, N = this.at.normal.array as Int8Array, K = this.at.aCol.array as Uint8Array, A = this.at.aMat.array as Uint8Array, D = this.at.aDmg.array as Uint8Array, X = new Uint16Array(I.length), col = b.model.geometry.attributes.aCol.array as Uint8Array, mat = b.partOf, v0 = slot * Heap.V, map = new Map<number, number>(), dye = [[1, 1, 1], C.set(v.paint).toArray(), C.set(v.paint2).toArray()], w = 1 - .95 * soot; let n = 0, e = 0;
    for (let i = 0; i + 2 < I.length && n + 3 <= Heap.V; i += 3) for (let k = 0; k < 3; k++) {
      const o = I[i + k]; let t = map.get(o); if (t === undefined) { map.set(o, (t = v0 + n++)); const q = dye[mat[o * 4] === 1 ? 1 : mat[o * 4] === 2 ? 2 : 0]; for (let c = 0; c < 3; c++) { P[t * 3 + c] = b.pos[o * 3 + c]; K[t * 4 + c] = tone(col[o * 4 + c], q[c] * w); } K[t * 4 + 3] = col[o * 4 + 3]; for (let c = 0; c < 4; c++) { N[t * 4 + c] = b.nrm[o * 4 + c]; A[t * 4 + c] = mat[o * 4 + c]; } A[t * 4 + 3] = slot; D[t] = b.dmg[o]; }
      X[e++] = t;
    }
    this.lists[slot] = X.subarray(0, e); this.stale = true; for (const k of Object.keys(this.at)) { const a = this.at[k]; a.addUpdateRange(v0 * a.itemSize, n * a.itemSize); a.needsUpdate = true; } }
  /** Where a part is; null = gone. */
  pose(slot: number, m: THREE.Matrix4 | null): void { if (m) m.toArray(this.parts, slot * 16); else if (this.lists[slot]?.length) { this.lists[slot] = new Uint16Array(0); this.stale = true; } }
  /** Before drawing: only parts that are still lying around are in the list. */
  flush(): void { if (!this.stale) return; this.stale = false; const a = this.ix; let n = 0; for (const l of this.lists) if (l && n + l.length <= a.count) { (a.array as Uint16Array).set(l, n); n += l.length; } if (n) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; } this.mesh.geometry.setDrawRange(0, n); this.mesh.visible = n > 0; }
}

export class VehicleView implements GameSystem {
  readonly id = 'vehicleView';
  private bodies = new Map<string, Body[]>(); private pods = new Map<string, Pods>(); private byV = new Map<Vehicle, Body>(); private drops: Drop[] = []; private heap: Heap | null = null; private subset = new Map<string, number[]>(); private stamp = 0;
  readonly root = new THREE.Group();
  constructor(private g: Game) {
    g.gfx.scene.add(this.root);
    g.events.on('partGone', (e) => this.drop(e.v, e.part, e.pos, e.vel));
    // a blast chars every wreck and every badly hurt car it reaches
    g.events.on('explosion', (e) => { for (const v of g.vehicles.list) { if (!v.wrecked && v.health > .25) continue; const k = clamp(1.25 - Math.hypot(v.pos.x - e.pos.x, v.pos.y - e.pos.y, v.pos.z - e.pos.z) / Math.max(4, e.radius * .8), 0, 1); if (k < .1) continue; const b = this.take(v); b.used = this.stamp; b.burnt = Math.max(b.burnt, k); b.hot = Math.max(b.hot, k); if (k > .35) this.crush(b, v, e.pos, k); } });
  }
  /** One set of traffic, so its shaders are built behind the loading bar and not when the first car drives by. */
  prime(): void { this.pod('sedan'); this.pod('sedan_lo', SHADOW); this.heap ??= this.pile(); }
  /** Build meshes ahead of time so nothing hitches in the first crash. */
  warm(model: string, count: number): void { const l = this.pool(model); while (l.length < count) l.push(this.make(model)); }
  private pool(m: string): Body[] { let l = this.bodies.get(m); if (!l) this.bodies.set(m, (l = [])); return l; }
  private real(model: string): string { const A = this.g.assets; if (A.has(model)) return model; const s = STAND_IN[model]; return s && A.has(s) ? s : 'rivet'; }
  private make(model: string): Body {
    const A = this.g.assets, b = new Body(A.mesh(model)); this.root.add(b.mesh); this.g.gfx.castShadow(b.mesh); this.g.gfx.reflect(b.mesh); return b;
  }
  private take(v: Vehicle): Body {
    let b = this.byV.get(v); if (b) return b; const m = this.real(v.def.model), l = this.pool(m); b = l.find((x) => !x.owner); if (!b) l.push((b = this.make(m)));
    b.owner = v; b.flat = 0; b.mat.uniforms.uSee = v.kind === 'player' ? SOLID : U.uSee; b.restore(); b.seen = Math.max(0, v.rig.dentCount - DENT_RING); b.fixed = v.rig.repaired; this.byV.set(v, b); return b;
  }
  private release(v: Vehicle, b: Body): void { b.owner = null; b.mesh.visible = false; this.byV.delete(v); for (const d of this.drops) if (d.from === b) this.hide(d); }
  /** Bring the mesh up to date with the damage: every new dent, or whole again after a repair. */
  private sync(b: Body, v: Vehicle): void {
    if (b.fixed !== v.rig.repaired) { b.fixed = v.rig.repaired; b.restore(); b.seen = v.rig.dentCount; for (const o of this.drops) if (o.from === b) this.hide(o); }
    if (b.seen < v.rig.dentCount - DENT_RING) b.seen = v.rig.dentCount - DENT_RING; while (b.seen < v.rig.dentCount) b.dent(v.rig.dents[b.seen++ % DENT_RING], v);
  }
  /** What a blast does to a body: the side that faces it caves in, the roof bows, the far corner buckles. Only for the eye, the dents of the rules are untouched. */
  private crush(b: Body, v: Vehicle, from: V3, k: number): void {
    const X = from.x - v.pos.x, Y = from.y - v.pos.y, Z = from.z - v.pos.z, l = Math.hypot(X, Y, Z) || 1, x = (X * v.right.x + Y * v.right.y + Z * v.right.z) / l, z = -(X * v.fwd.x + Y * v.fwd.y + Z * v.fwd.z) / l, h = v.def.half, big = clamp(h.z / 2.3, .9, 1.7), top = .25 + h.y * 2, s = clamp(Math.min(h.x / Math.max(.01, Math.abs(x)), h.z / Math.max(.01, Math.abs(z))), 0, h.z), rnd = (): number => Math.random() * 2 - 1;
    const d = (px: number, py: number, pz: number, dx: number, dy: number, dz: number, r: number, depth: number): void => { const q = this.boom; q.x = px; q.y = py; q.z = pz; q.dx = dx; q.dy = dy; q.dz = dz; q.r = r * big; q.depth = depth * k * big; b.dent(q, v); };
    d(x * s, top * .45, z * s, -x, .1, -z, 1.15, .42); d(x * s * .8 + z * .5, top * .6, z * s * .8 - x * .9, -x, .25, -z, .85, .34); d(rnd() * h.x * .3, top, h.z * .12, 0, -1, 0, 1.2, .34); d(-x * s, top * .5, -z * s, x, -.2, z, .8, .22);
  }
  private boom: Dent = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, r: 1, depth: 0 };
  /** One draw call per model. `only` = SHADOW or MIRROR: seen by that pass alone, always the simple body. */
  private pod(name: string, only = 0, far = false): Pods {
    const key = far ? name + '~' : only ? `${name}#${only}` : name; let p = this.pods.get(key); if (p) return p; p = new Pods(this.g.assets.mesh(name), far); this.pods.set(key, p); this.root.add(p.im);
    if (only) { if (only === SHADOW) this.g.gfx.castShadow(p.im); p.im.layers.mask = only; } else if (!this.g.assets.has(name + '_lo')) { this.g.gfx.reflect(p.im); if (!name.endsWith('_lo')) this.g.gfx.castShadow(p.im); } return p;
  }
  /** Add this vehicle (its place is in M) to a set of instanced bodies. burnt 0..1 darkens it, dead lights are -1. */
  private put(p: Pods, v: Vehicle, burnt = 0, dead = false): void {
    if (p.n >= POD_MAX) return; const k = p.n++, w = 1 - .95 * burnt, s = p.st.array as Float32Array; p.im.setMatrixAt(k, M); C.set(v.paint).multiplyScalar(w).toArray(p.pa.array, k * 3); C.set(v.paint2).multiplyScalar(w).toArray(p.pb.array, k * 3);
    s[k * 4] = v.rig.spin[0] % 6.28318; s[k * 4 + 1] = v.rig.steer; s[k * 4 + 2] = dead ? -1 : v.rig.brakeLight ? 1 : 0; s[k * 4 + 3] = (v.id * .37) % 1;
  }

  /** Where a vehicle is drawn this frame. */
  pose(v: Vehicle, alpha: number, pos: THREE.Vector3, quat: THREE.Quaternion): void { pos.set(lerp(v.prevPos.x, v.pos.x, alpha), lerp(v.prevPos.y, v.pos.y, alpha), lerp(v.prevPos.z, v.pos.z, alpha)); slerp(q, v.prevRot, v.rot, alpha); quat.set(q.x, q.y, q.z, q.w); }

  update(dt: number, _real: number, alpha: number): void {
    const g = this.g, cam = g.gfx.camera, list = g.vehicles.list; this.stamp++; cam.updateMatrixWorld(); FR.setFromProjectionMatrix(PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const p of this.pods.values()) p.n = 0; const crowd = 1 + .25 * (g.gfx.load ?? 0), wide = 2 * crowd / cam.projectionMatrix.elements[5], cy = cam.position.y; // height of the picture in metres, per metre of distance
    for (let i = 0; i < list.length; i++) {
      const v = list[i]; this.pose(v, alpha, P, Q); S.setScalar(v.mods.scale); M.compose(P, Q, S); const d = Math.hypot(P.x - cam.position.x, P.z - cam.position.z), d3 = Math.hypot(d, P.y - cy), own = v.kind !== 'traffic' || v.rig.dentCount > 0 || this.byV.has(v);
      if (!own) {
        SPH.center.copy(P); SPH.radius = 9; if (d > 30 && !FR.intersectsSphere(SPH)) continue; const low = v.def.model + '_lo', has = g.assets.has(low), lo = has && d3 * crowd > LO_DIST, p = lo ? this.pod(low) : this.pod(v.def.model, 0, d3 * wide > MID_VIEW && !!g.assets.mesh(v.def.model).mid); if (p.n >= POD_MAX) continue;
        this.put(p, v); if (has && !lo) this.put(this.pod(low, MIRROR), v); if (d < 70 && has) { const q = this.pod(v.def.model + '_lo', SHADOW); if (q.n < POD_MAX) q.im.setMatrixAt(q.n++, M); } continue;
      }
      const b = this.take(v); b.used = this.stamp; const flat = v.rig.flat ?? 0; if (flat !== b.flat) b.flat = flat > b.flat ? Math.min(flat, b.flat + dt * 9) : flat;
      if (b.flat) { const s = v.mods.scale, f = b.flat; S.set(s * (1 + 0.12 * f), s * (1 - FLAT.squash * f), s * (1 + 0.05 * f)); M.compose(P, Q, S); } this.sync(b, v);
      // shadow and wet-road mirror are blurred: everybody gets the simple body in the shadow, everybody but the player in the mirror, and all of them share one call per model
      const simple = g.assets.has(v.def.model + '_lo') ? v.def.model + '_lo' : '', other = !!simple && v.kind !== 'player', lo = other && d * crowd > LO_DIST * 1.2 /* near 300k triangles a quarter sooner, like everything else */, mir = other && d > MIRROR_LO; b.mesh.visible = !lo; b.far = d3 * wide > MID_VIEW; b.mesh.matrix.copy(M); b.mesh.matrixWorldNeedsUpdate = true;
      b.mesh.layers.mask = 1 | (simple ? 0 : SHADOW) | (mir ? 0 : MIRROR); if (simple) { SPH.center.copy(P); SPH.radius = 9; const seen = d < 30 || FR.intersectsSphere(SPH), dead = v.wrecked || v.parts[PART.lights] === PartState.Gone, black = Math.max(b.burnt, b.mat.uniforms.uChar.value.x * .6); if (d < 70) this.put(this.pod(simple, SHADOW), v); if (seen && (lo || mir)) this.put(this.pod(simple, lo ? 0 : MIRROR), v, black, dead); }
      const u = b.mat.uniforms; u.uPaintA.value.set(v.paint); u.uPaintB.value.set(v.paint2); const flick = v.parts[PART.lights] === PartState.Loose ? (Math.sin(this.stamp * 1.7) > .2 ? 1 : .1) : 1; u.uState.value.set(v.parts[PART.lights] === PartState.Gone || v.wrecked ? .12 * flick : flick, v.rig.brakeLight ? 1 : 0, v.health, (v.id * .37) % 1); this.partsOf(v, b);
      b.hot = Math.max(0, b.hot - dt * .11); u.uChar.value.set(v.wrecked ? clamp((v.wreckTime - .4) / 4.5, 0, .92) : v.health < .2 ? .25 : 0, b.burnt * (v.kind === 'player' ? (v.wrecked ? .45 : .3) : 1), b.hot); /* while you drive it, it stays your car: sooty, not a cinder */ // the fire sits under the bonnet and eats its way back
    }
    for (const [v, b] of this.byV) if (b.used !== this.stamp) this.release(v, b);
    for (const p of this.pods.values()) { p.im.count = p.n; p.im.visible = p.n > 0; if (p.n) for (const a of [p.im.instanceMatrix, p.pa, p.pb, p.st]) { a.clearUpdateRanges(); a.addUpdateRange(0, p.n * a.itemSize); a.needsUpdate = true; } }
    this.updateDrops(dt);
  }

  private setPart(b: Body, i: number, piv: number[] | undefined, rx: number, ry: number, rz: number, dy = 0): void {
    const o = i * 16; if (!piv) return; E.set(rx, ry, rz, 'YXZ'); Mr.makeRotationFromEuler(E); Mr.setPosition(piv[0], piv[1] + dy, piv[2]); Mt.makeTranslation(-piv[0], -piv[1], -piv[2]); Mr.multiply(Mt).toArray(b.parts, o);
  }
  private partsOf(v: Vehicle, b: Body): void {
    const piv = b.model.meta.piv ?? {}, r = v.rig, a = b.parts, st = v.parts, h = r.hinge;
    const w = ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR']; for (let i = 0; i < 4; i++) this.setPart(b, 10 + i, piv[w[i]], -(r.spin[i] % 6.28318), i < 2 ? r.steer : 0, h[10 + i], r.susp[i]);
    this.setPart(b, PART.hood, piv.hood, lidOpen(v, PART.hood), 0, 0); this.setPart(b, PART.trunk, piv.trunk, -lidOpen(v, PART.trunk), 0, 0); this.setPart(b, PART.doorL, piv.doorL, 0, -h[5], 0); this.setPart(b, PART.doorR, piv.doorR, 0, h[6], 0);
    this.setPart(b, PART.bumperF, piv.bumperF, 0, h[1] * .3, -h[1]); this.setPart(b, PART.bumperR, piv.bumperR, 0, -h[2] * .3, -h[2]); this.setPart(b, PART.mirrorL, piv.mirrorL, 0, 0, h[7]); this.setPart(b, PART.mirrorR, piv.mirrorR, 0, 0, -h[8]); this.setPart(b, PART.spoiler, piv.spoiler, 0, 0, h[9]); this.setPart(b, PART.extra, piv.extra, 0, 0, h[19]);
    for (let i = 1; i < PARTS; i++) if (i !== PART.lights && st[i] === PartState.Gone) { const o = i * 16; for (let k = 0; k < 12; k++) a[o + k] = 0; } else if (i >= 14 && i <= 18 || (i === 0)) { const o = i * 16; a[o] = a[o + 5] = a[o + 10] = 1; }
    let glass = 0; for (let i = 14; i <= 17; i++) if (st[i] === PartState.Loose) glass |= 1 << i; if (glass && (b.gone & glass) !== glass) { b.gone |= glass; const mat = b.partOf, n = b.dmg.length; for (let i = 0; i < n; i++) if ((glass >> mat[i * 4 + 3]) & 1) b.dmg[i] = Math.max(b.dmg[i], 150); const da = b.mesh.geometry.attributes.aDmg as THREE.BufferAttribute; da.clearUpdateRanges(); da.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- lost parts
  /** The triangles of one part, and how many there are. */
  private subsetOf(m: PackMesh, part: number): number[] {
    const key = m.name + part; let a = this.subset.get(key); if (a) return a; const I = m.geometry.index!.array, mat = m.geometry.attributes.aMat.array; a = []; for (let i = 0; i < I.length; i += 3) if (mat[I[i] * 4 + 3] === part) a.push(I[i], I[i + 1], I[i + 2]); this.subset.set(key, a); return a;
  }
  private pile(): Heap { const h = new Heap(); this.root.add(h.mesh); this.g.gfx.castShadow(h.mesh); this.g.gfx.reflect(h.mesh); return h; }
  private hide(d: Drop): void { d.life = 0; d.from = null; this.heap?.pose(d.slot, null); d.body?.setEnabled(false); }
  private drop(v: Vehicle, part: number, pos: V3, vel: V3): void {
    if (part >= 14 && part <= 18) return; const cam = this.g.gfx.camera.position; if (Math.hypot(pos.x - cam.x, pos.z - cam.z) > 90) return;
    const b = this.take(v), I = this.subsetOf(b.model, part); if (!I.length) return; this.sync(b, v); /* it leaves with the dent that tore it off */ const ph = this.g.physics, R = ph.R; const heap = (this.heap ??= this.pile());
    let d = this.drops.find((x) => x.life <= 0); if (!d && this.drops.length < DROPS) { const body = ph.world.createRigidBody(R.RigidBodyDesc.dynamic().setAngularDamping(.6).setLinearDamping(.1)); d = { body, col: null, slot: this.drops.length, from: null, life: 0, cx: 0, cy: 0, cz: 0 }; this.drops.push(d); }
    if (!d) d = this.drops.reduce((a, x) => (a.life < x.life ? a : x));
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < I.length; i++) { const o = I[i] * 3, X = b.pos[o], Y = b.pos[o + 1], Z = b.pos[o + 2]; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z; }
    d.cx = (x0 + x1) / 2; d.cy = (y0 + y1) / 2; d.cz = (z0 + z1) / 2; const hx = Math.max(.06, (x1 - x0) / 2), hy = Math.max(.05, (y1 - y0) / 2), hz = Math.max(.06, (z1 - z0) / 2);
    heap.fill(d.slot, b, I, v, Math.max(b.burnt, b.mat.uniforms.uChar.value.x * .6)); d.from = b; d.life = 9;
    if (d.col) { ph.untag(d.col); ph.world.removeCollider(d.col, false); } const wheel = part >= 10 && part <= 13, cd = wheel ? R.ColliderDesc.cylinder(hx, Math.max(hy, hz)).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }) : R.ColliderDesc.cuboid(hx * .9, hy * .8, hz * .9);
    d.col = ph.world.createCollider(cd.setDensity(60).setFriction(wheel ? .5 : .55).setRestitution(wheel ? .55 : .3).setCollisionGroups(ph.groups(Layer.DEBRIS, Layer.WORLD)), d.body); ph.tag(d.col, { kind: 'debris', index: -1, instigator: v.instigator, until: 0 });
    const o = rotate(this.t, v.rot, { x: d.cx, y: d.cy, z: d.cz }), rnd = () => Math.random() - .5; d.body.setEnabled(true); d.body.setTranslation({ x: v.pos.x + o.x, y: v.pos.y + o.y + .15, z: v.pos.z + o.z }, true); d.body.setRotation(v.rot, true); d.body.setLinvel({ x: vel.x * .82 + rnd() * 5, y: Math.max(vel.y, 0) * .6 + 3.5 + Math.random() * 5, z: vel.z * .82 + rnd() * 5 }, true); d.body.setAngvel({ x: rnd() * 16, y: rnd() * 10, z: rnd() * 16 }, true);
  }
  private t: V3 = { x: 0, y: 0, z: 0 };
  private updateDrops(dt: number): void {
    const h = this.heap; if (!h) return; for (const d of this.drops) { if (d.life <= 0) continue; d.life -= dt; if (d.life <= 0) { this.hide(d); continue; } const p = d.body.translation(), r = d.body.rotation(), k = d.life < .6 ? d.life / .6 : 1; if (p.y < -30) { this.hide(d); continue; } P.set(p.x, p.y, p.z); Q.set(r.x, r.y, r.z, r.w); S.setScalar(k); h.pose(d.slot, M.compose(P, Q, S).multiply(Mt.makeTranslation(-d.cx, -d.cy, -d.cz)));  } h.flush();
  }
  reset(): void { for (const d of this.drops) this.hide(d); }
}
