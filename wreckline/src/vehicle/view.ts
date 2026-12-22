/**
 * Draws every vehicle.
 *  - Undamaged traffic: instanced per model (near mesh and '_lo' mesh), 1 draw call each.
 *  - Player, rivals and anything dented: its own mesh from a pool. One draw call; doors, wheels and lids move in the shader.
 *  - Lost parts: small rigid bodies that borrow the triangles of the car they fell off.
 */
import * as THREE from 'three';
import type { Game, PackMesh } from '../core/contracts';
import { Layer } from '../core/contracts';
import { PartState, type Dent, type GameSystem, type Q4, type V3, type Vehicle } from '../core/types';
import { clamp, lerp, rotate, slerp } from '../core/math';
import { applyDent, DENT_RING, PART, restoreMesh } from './damage';
import { identityParts, midnight, PARTS } from '../render/midnight';

/** Layer bits of the shadow map and the road mirror (render/gfx.ts). Both are blurred: other cars use the simple body there. */ const SHADOW = 1 << 1, MIRROR = 1 << 3, MIRROR_LO = 9;
const LO_DIST = 38, POD_MAX = 40, DROPS = 16;
const M = new THREE.Matrix4(), Mt = new THREE.Matrix4(), Mr = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(), C = new THREE.Color(), SPH = new THREE.Sphere(), FR = new THREE.Frustum(), PV = new THREE.Matrix4();
const q: Q4 = { x: 0, y: 0, z: 0, w: 1 };

class Body {
  readonly mesh: THREE.Mesh; readonly lo: THREE.Mesh | null; readonly mat: THREE.ShaderMaterial; readonly pos: Float32Array; readonly rest: Float32Array; readonly nrm: Int8Array; readonly restN: Int8Array; readonly dmg: Uint8Array; readonly partOf: Uint8Array;
  readonly parts = identityParts(); owner: Vehicle | null = null; /** Burnt all over by a blast 0..1, and how hot that still is. */ burnt = 0; hot = 0; seen = 0; fixed = -1; used = 0; gone = 0;
  constructor(readonly model: PackMesh, readonly loModel: PackMesh | null) {
    const src = model.geometry, g = new THREE.BufferGeometry(), rest = src.attributes.position.array as Float32Array, rn = src.attributes.normal.array as Int8Array;
    this.rest = rest; this.pos = rest.slice(); this.restN = rn; this.nrm = rn.slice(); this.partOf = src.attributes.aMat.array as Uint8Array; this.dmg = new Uint8Array(rest.length / 3);
    const pa = new THREE.BufferAttribute(this.pos, 3), na = new THREE.BufferAttribute(this.nrm, 4, true), da = new THREE.BufferAttribute(this.dmg, 1, true); pa.usage = na.usage = da.usage = THREE.DynamicDrawUsage;
    g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('aCol', src.attributes.aCol); g.setAttribute('aMat', src.attributes.aMat); g.setAttribute('aDmg', da); g.setIndex(src.index);
    g.boundingSphere = new THREE.Sphere(src.boundingSphere!.center.clone(), src.boundingSphere!.radius * 1.25);
    this.mat = midnight('car'); this.mat.uniforms.uPart.value = this.parts; this.mesh = new THREE.Mesh(g, this.mat); this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
    if (loModel) { const lg = loModel.geometry.clone(); lg.setAttribute('aDmg', new THREE.BufferAttribute(new Uint8Array(lg.attributes.position.count), 1, true)); this.lo = new THREE.Mesh(lg, this.mat); this.lo.matrixAutoUpdate = false; this.lo.visible = false; } else this.lo = null;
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
  constructor(m: PackMesh) {
    const g = new THREE.BufferGeometry(), s = m.geometry; for (const k of ['position', 'normal', 'aCol', 'aMat']) g.setAttribute(k, s.attributes[k]); g.setIndex(s.index);
    this.pa = new THREE.InstancedBufferAttribute(new Float32Array(POD_MAX * 3), 3); this.pb = new THREE.InstancedBufferAttribute(new Float32Array(POD_MAX * 3), 3); this.st = new THREE.InstancedBufferAttribute(new Float32Array(POD_MAX * 4), 4);
    for (const a of [this.pa, this.pb, this.st]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iPaintA', this.pa); g.setAttribute('iPaintB', this.pb); g.setAttribute('iState', this.st);
    const mat = midnight('pod'), piv = m.meta.piv ?? {}; ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR'].forEach((w, i) => { const p = piv[w]; if (p) mat.uniforms.uPiv.value[i].set(p[0], p[1], p[2]); });
    this.im = new THREE.InstancedMesh(g, mat, POD_MAX); this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.im.frustumCulled = false; this.im.count = 0;
  }
}
interface Drop { body: any; col: any; mesh: THREE.Mesh | null; from: Body | null; mat: THREE.ShaderMaterial; life: number; parts: Float32Array; part: number; cx: number; cy: number; cz: number }

export class VehicleView implements GameSystem {
  readonly id = 'vehicleView';
  private bodies = new Map<string, Body[]>(); private pods = new Map<string, Pods>(); private byV = new Map<Vehicle, Body>(); private drops: Drop[] = []; private subset = new Map<string, THREE.BufferAttribute>(); private stamp = 0;
  readonly root = new THREE.Group();
  constructor(private g: Game) {
    g.gfx.scene.add(this.root);
    g.events.on('partGone', (e) => this.drop(e.v, e.part, e.pos, e.vel));
    // a blast chars every wreck and every badly hurt car it reaches
    g.events.on('explosion', (e) => { for (const v of g.vehicles.list) { if (!v.wrecked && v.health > .25) continue; const k = clamp(1.25 - Math.hypot(v.pos.x - e.pos.x, v.pos.y - e.pos.y, v.pos.z - e.pos.z) / Math.max(4, e.radius * .8), 0, 1); if (k < .1) continue; const b = this.take(v); b.used = this.stamp; b.burnt = Math.max(b.burnt, k); b.hot = Math.max(b.hot, k); if (k > .35) this.crush(b, v, e.pos, k); } });
  }
  /** Build meshes ahead of time so nothing hitches in the first crash. */
  warm(model: string, count: number): void { const l = this.pool(model); while (l.length < count) l.push(this.make(model)); }
  private pool(m: string): Body[] { let l = this.bodies.get(m); if (!l) this.bodies.set(m, (l = [])); return l; }
  private make(model: string): Body {
    const A = this.g.assets, b = new Body(A.mesh(model), A.has(model + '_lo') ? A.mesh(model + '_lo') : null); this.root.add(b.mesh); this.g.gfx.castShadow(b.mesh); this.g.gfx.reflect(b.mesh); if (b.lo) { this.root.add(b.lo); this.g.gfx.castShadow(b.lo); this.g.gfx.reflect(b.lo); } return b;
  }
  private take(v: Vehicle): Body {
    let b = this.byV.get(v); if (b) return b; const l = this.pool(v.def.model); b = l.find((x) => !x.owner); if (!b) l.push((b = this.make(v.def.model)));
    b.owner = v; b.restore(); b.seen = Math.max(0, v.rig.dentCount - DENT_RING); b.fixed = v.rig.repaired; this.byV.set(v, b); return b;
  }
  private release(v: Vehicle, b: Body): void { b.owner = null; b.mesh.visible = false; if (b.lo) b.lo.visible = false; this.byV.delete(v); for (const d of this.drops) if (d.from === b) this.hide(d); }
  /** What a blast does to a body: the side that faces it caves in, the roof bows, the far corner buckles. Only for the eye, the dents of the rules are untouched. */
  private crush(b: Body, v: Vehicle, from: V3, k: number): void {
    const X = from.x - v.pos.x, Y = from.y - v.pos.y, Z = from.z - v.pos.z, l = Math.hypot(X, Y, Z) || 1, x = (X * v.right.x + Y * v.right.y + Z * v.right.z) / l, z = -(X * v.fwd.x + Y * v.fwd.y + Z * v.fwd.z) / l, h = v.def.half, big = clamp(h.z / 2.3, .9, 1.7), top = .25 + h.y * 2, s = clamp(Math.min(h.x / Math.max(.01, Math.abs(x)), h.z / Math.max(.01, Math.abs(z))), 0, h.z), rnd = (): number => Math.random() * 2 - 1;
    const d = (px: number, py: number, pz: number, dx: number, dy: number, dz: number, r: number, depth: number): void => { const q = this.boom; q.x = px; q.y = py; q.z = pz; q.dx = dx; q.dy = dy; q.dz = dz; q.r = r * big; q.depth = depth * k * big; b.dent(q, v); };
    d(x * s, top * .45, z * s, -x, .1, -z, 1.15, .42); d(x * s * .8 + z * .5, top * .6, z * s * .8 - x * .9, -x, .25, -z, .85, .34); d(rnd() * h.x * .3, top, h.z * .12, 0, -1, 0, 1.2, .34); d(-x * s, top * .5, -z * s, x, -.2, z, .8, .22);
  }
  private boom: Dent = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, r: 1, depth: 0 };
  /** One draw call per model. `shade`: only seen by the shadow map, always the simple body. */
  private pod(name: string, shade = false): Pods {
    const key = shade ? name + '#' : name; let p = this.pods.get(key); if (p) return p; p = new Pods(this.g.assets.mesh(name)); this.pods.set(key, p); this.root.add(p.im);
    if (shade) { this.g.gfx.castShadow(p.im); p.im.layers.mask = SHADOW; } else { this.g.gfx.reflect(p.im); if (!this.g.assets.has(name + '_lo') && !name.endsWith('_lo')) this.g.gfx.castShadow(p.im); } return p;
  }

  /** Where a vehicle is drawn this frame. */
  pose(v: Vehicle, alpha: number, pos: THREE.Vector3, quat: THREE.Quaternion): void { pos.set(lerp(v.prevPos.x, v.pos.x, alpha), lerp(v.prevPos.y, v.pos.y, alpha), lerp(v.prevPos.z, v.pos.z, alpha)); slerp(q, v.prevRot, v.rot, alpha); quat.set(q.x, q.y, q.z, q.w); }

  update(dt: number, _real: number, alpha: number): void {
    const g = this.g, cam = g.gfx.camera, list = g.vehicles.list; this.stamp++; cam.updateMatrixWorld(); FR.setFromProjectionMatrix(PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const p of this.pods.values()) p.n = 0;
    for (let i = 0; i < list.length; i++) {
      const v = list[i]; this.pose(v, alpha, P, Q); S.setScalar(v.mods.scale); M.compose(P, Q, S); const d = Math.hypot(P.x - cam.position.x, P.z - cam.position.z), own = v.kind !== 'traffic' || v.rig.dentCount > 0 || this.byV.has(v);
      if (!own) {
        SPH.center.copy(P); SPH.radius = 9; if (d > 30 && !FR.intersectsSphere(SPH)) continue; const lo = d > LO_DIST && g.assets.has(v.def.model + '_lo'), p = this.pod(lo ? v.def.model + '_lo' : v.def.model); if (p.n >= POD_MAX) continue; const k = p.n++;
        p.im.setMatrixAt(k, M); C.set(v.paint).toArray(p.pa.array, k * 3); C.set(v.paint2).toArray(p.pb.array, k * 3); const s = p.st.array as Float32Array; s[k * 4] = v.rig.spin[0] % 6.28318; s[k * 4 + 1] = v.rig.steer; s[k * 4 + 2] = v.rig.brakeLight ? 1 : 0; s[k * 4 + 3] = (v.id * .37) % 1; if (d < 70 && g.assets.has(v.def.model + '_lo')) { const q = this.pod(v.def.model + '_lo', true); if (q.n < POD_MAX) q.im.setMatrixAt(q.n++, M); } continue;
      }
      const b = this.take(v); b.used = this.stamp; if (b.fixed !== v.rig.repaired) { b.fixed = v.rig.repaired; b.restore(); b.seen = v.rig.dentCount; for (const o of this.drops) if (o.from === b) this.hide(o); }
      if (b.seen < v.rig.dentCount - DENT_RING) b.seen = v.rig.dentCount - DENT_RING; while (b.seen < v.rig.dentCount) b.dent(v.rig.dents[b.seen++ % DENT_RING], v);
      const lo = !!b.lo && d > LO_DIST * 1.2 && v.kind !== 'player'; b.mesh.visible = !lo; b.mesh.matrix.copy(M); b.mesh.matrixWorldNeedsUpdate = true;
      // shadow and wet-road mirror are blurred: everybody but the player gets the simple body there, even while the camera sees the full one
      const sh = !!b.lo && v.kind !== 'player', mir = sh && !lo && d > MIRROR_LO; if (b.lo) { b.lo.visible = sh; if (sh) { b.lo.matrix.copy(M); b.lo.matrixWorldNeedsUpdate = true; b.lo.layers.mask = SHADOW | (lo ? 1 | MIRROR : mir ? MIRROR : 0); } } b.mesh.layers.mask = 1 | (sh ? 0 : SHADOW) | (mir ? 0 : MIRROR);
      const u = b.mat.uniforms; u.uPaintA.value.set(v.paint); u.uPaintB.value.set(v.paint2); const flick = v.parts[PART.lights] === PartState.Loose ? (Math.sin(this.stamp * 1.7) > .2 ? 1 : .1) : 1; u.uState.value.set(v.parts[PART.lights] === PartState.Gone || v.wrecked ? .12 * flick : flick, v.rig.brakeLight ? 1 : 0, v.health, (v.id * .37) % 1); this.partsOf(v, b);
      b.hot = Math.max(0, b.hot - dt * .11); u.uChar.value.set(v.wrecked ? clamp((v.wreckTime - .4) / 4.5, 0, .92) : v.health < .2 ? .25 : 0, b.burnt, b.hot); // the fire sits under the bonnet and eats its way back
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
    this.setPart(b, PART.hood, piv.hood, h[3], 0, 0); this.setPart(b, PART.trunk, piv.trunk, -h[4], 0, 0); this.setPart(b, PART.doorL, piv.doorL, 0, -h[5], 0); this.setPart(b, PART.doorR, piv.doorR, 0, h[6], 0);
    this.setPart(b, PART.bumperF, piv.bumperF, 0, h[1] * .3, -h[1]); this.setPart(b, PART.bumperR, piv.bumperR, 0, -h[2] * .3, -h[2]); this.setPart(b, PART.mirrorL, piv.mirrorL, 0, 0, h[7]); this.setPart(b, PART.mirrorR, piv.mirrorR, 0, 0, -h[8]); this.setPart(b, PART.spoiler, piv.spoiler, 0, 0, h[9]); this.setPart(b, PART.extra, piv.extra, 0, 0, h[19]);
    for (let i = 1; i < PARTS; i++) if (i !== PART.lights && st[i] === PartState.Gone) { const o = i * 16; for (let k = 0; k < 12; k++) a[o + k] = 0; } else if (i >= 14 && i <= 18 || (i === 0)) { const o = i * 16; a[o] = a[o + 5] = a[o + 10] = 1; }
    let glass = 0; for (let i = 14; i <= 17; i++) if (st[i] === PartState.Loose) glass |= 1 << i; if (glass && (b.gone & glass) !== glass) { b.gone |= glass; const mat = b.partOf, n = b.dmg.length; for (let i = 0; i < n; i++) if ((glass >> mat[i * 4 + 3]) & 1) b.dmg[i] = Math.max(b.dmg[i], 150); const da = b.mesh.geometry.attributes.aDmg as THREE.BufferAttribute; da.clearUpdateRanges(); da.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- lost parts
  private subsetOf(m: PackMesh, part: number): THREE.BufferAttribute | null {
    const key = m.name + part; let a = this.subset.get(key); if (a) return a; const I = m.geometry.index!.array, mat = m.geometry.attributes.aMat.array, out: number[] = []; for (let i = 0; i < I.length; i += 3) if (mat[I[i] * 4 + 3] === part) out.push(I[i], I[i + 1], I[i + 2]);
    if (!out.length) return null; a = new THREE.BufferAttribute(m.geometry.attributes.position.count > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1); this.subset.set(key, a); return a;
  }
  private hide(d: Drop): void { d.life = 0; d.from = null; if (d.mesh) d.mesh.visible = false; d.body?.setEnabled(false); }
  private drop(v: Vehicle, part: number, pos: V3, vel: V3): void {
    if (part >= 14 && part <= 18) return; const cam = this.g.gfx.camera.position; if (Math.hypot(pos.x - cam.x, pos.z - cam.z) > 90) return;
    const b = this.take(v), idx = this.subsetOf(b.model, part); if (!idx) return; const ph = this.g.physics, R = ph.R;
    let d = this.drops.find((x) => x.life <= 0); if (!d && this.drops.length < DROPS) { const body = ph.world.createRigidBody(R.RigidBodyDesc.dynamic().setAngularDamping(.6).setLinearDamping(.1)); const mat = midnight('car'); d = { body, col: null, mesh: null, from: null, mat, life: 0, parts: identityParts(), part: 0, cx: 0, cy: 0, cz: 0 }; mat.uniforms.uPart.value = d.parts; this.drops.push(d); }
    if (!d) d = this.drops.reduce((a, x) => (a.life < x.life ? a : x));
    const g = new THREE.BufferGeometry(), s = b.mesh.geometry.attributes; for (const k of ['position', 'normal', 'aCol', 'aMat', 'aDmg']) g.setAttribute(k, s[k]); g.setIndex(idx);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; const I = idx.array; for (let i = 0; i < I.length; i++) { const o = I[i] * 3, X = b.pos[o], Y = b.pos[o + 1], Z = b.pos[o + 2]; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z; }
    d.cx = (x0 + x1) / 2; d.cy = (y0 + y1) / 2; d.cz = (z0 + z1) / 2; const hx = Math.max(.06, (x1 - x0) / 2), hy = Math.max(.05, (y1 - y0) / 2), hz = Math.max(.06, (z1 - z0) / 2); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.cx, d.cy, d.cz), Math.hypot(hx, hy, hz));
    if (d.mesh) { const old = d.mesh.geometry; d.mesh.geometry = g; old.setIndex(null); for (const k of Object.keys(old.attributes)) old.deleteAttribute(k); old.dispose(); /* its buffers belong to the car: take them out first, then free the rest */ } else { d.mesh = new THREE.Mesh(g, d.mat); d.mesh.matrixAutoUpdate = false; this.root.add(d.mesh); this.g.gfx.castShadow(d.mesh); this.g.gfx.reflect(d.mesh); }
    d.mesh.visible = true; d.from = b; d.part = part; d.life = 9; d.mat.uniforms.uPaintA.value.set(v.paint); d.mat.uniforms.uPaintB.value.set(v.paint2); d.mat.uniforms.uState.value.set(0, 0, 1, 0); d.mat.uniforms.uChar.value.copy(b.mat.uniforms.uChar.value);
    if (d.col) { ph.untag(d.col); ph.world.removeCollider(d.col, false); } const wheel = part >= 10 && part <= 13, cd = wheel ? R.ColliderDesc.cylinder(hx, Math.max(hy, hz)).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }) : R.ColliderDesc.cuboid(hx * .9, hy * .8, hz * .9);
    d.col = ph.world.createCollider(cd.setDensity(60).setFriction(wheel ? .5 : .55).setRestitution(wheel ? .55 : .3).setCollisionGroups(ph.groups(Layer.DEBRIS, Layer.WORLD)), d.body); ph.tag(d.col, { kind: 'debris', index: -1, instigator: v.instigator, until: 0 });
    const o = rotate(this.t, v.rot, { x: d.cx, y: d.cy, z: d.cz }), rnd = () => Math.random() - .5; d.body.setEnabled(true); d.body.setTranslation({ x: v.pos.x + o.x, y: v.pos.y + o.y + .15, z: v.pos.z + o.z }, true); d.body.setRotation(v.rot, true); d.body.setLinvel({ x: vel.x * .82 + rnd() * 5, y: Math.max(vel.y, 0) * .6 + 3.5 + Math.random() * 5, z: vel.z * .82 + rnd() * 5 }, true); d.body.setAngvel({ x: rnd() * 16, y: rnd() * 10, z: rnd() * 16 }, true);
  }
  private t: V3 = { x: 0, y: 0, z: 0 };
  private updateDrops(dt: number): void {
    for (const d of this.drops) { if (d.life <= 0) continue; d.life -= dt; if (d.life <= 0 || !d.mesh) { this.hide(d); continue; } const p = d.body.translation(), r = d.body.rotation(), k = d.life < .6 ? d.life / .6 : 1; P.set(p.x, p.y, p.z); Q.set(r.x, r.y, r.z, r.w); S.setScalar(k); d.mesh.matrix.compose(P, Q, S).multiply(Mt.makeTranslation(-d.cx, -d.cy, -d.cz)); d.mesh.matrixWorldNeedsUpdate = true; if (p.y < -30) this.hide(d); }
  }
  reset(): void { for (const d of this.drops) this.hide(d); }
}
