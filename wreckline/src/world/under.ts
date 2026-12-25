/**
 * UNDER WATER: what you see when the camera follows a car into the sea, the harbour, the ship canal or the lake. Teal haze that hides the city, weed that sways, a
 * bus that got here first, a chest, a shoal, and bubbles from the car. Built the first time somebody goes in, drawn only while the camera is below.
 * Where no land is drawn (docks, far out) there is a bed of our own, DEEP metres down if nothing else is known, and the camera looks from the side where no quay is in the way.
 * The haze is made by lending the shared colours to the main picture while it is drawn, and giving them back right after.
 */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { Kind } from '../render/kinds';
import { U } from '../render/midnight';

/** Depth of water that has no land under it. */ export const DEEP = 7;
const FISH = 14, BUBBLES = 44, WEED = 26, SHELL = 62;
const TEAL = { top: new THREE.Color(0.05, 0.2, 0.26), low: new THREE.Color(0.006, 0.045, 0.075), up: new THREE.Color(0.16, 0.42, 0.46), dn: new THREE.Color(0.05, 0.14, 0.16), sky: new THREE.Color(0.3, 0.7, 0.75) }, BLACK = new THREE.Color(0, 0, 0);
const ROUND = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.6, -2.6, 3.14];
/** The bubble of the pack has thirty flat sides, and it comes right up to the lens: the same size and stuff as a smooth ball. */
export function round(from: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!from.boundingSphere) from.computeBoundingSphere(); const b = from.boundingSphere!, g = new THREE.SphereGeometry(b.radius, 16, 10); g.translate(b.center.x, b.center.y, b.center.z); const n = g.attributes.position.count;
  for (const k of Object.keys(from.attributes)) { if (k === 'position' || k === 'normal') continue; const a = from.attributes[k] as THREE.BufferAttribute, s = a.itemSize, A = a.array, C = A.constructor as Uint8ArrayConstructor, o = new C(n * s); for (let i = 0; i < n * s; i++) o[i] = A[i % s]; g.setAttribute(k, new THREE.BufferAttribute(o, s, a.normalized)); }
  return g;
}
interface Bubble { x: number; y: number; z: number; s: number; v: number; t: number }

export class Under {
  /** The camera is below the surface. */ on = false;
  private root = new THREE.Group(); private made = false; private fish: THREE.InstancedMesh | null = null; private air: THREE.InstancedMesh | null = null; private shell: THREE.Mesh | null = null;
  private b: Bubble[] = []; private next = 0; private due = 0; private t = 0; private top = 0; private at: V3 = { x: 0, y: 0, z: 0 }; private o = new THREE.Object3D(); private lent = false; /** Seconds since a car was last sinking here, counted down. */ private live = 0; private bed: THREE.Mesh | null = null;
  /** The camera walks round the car by this much, and where it wants to be. */ private turn = 0; private to = 0; private busy = 0;
  private keep = { fog: 0, thin: 0, sun: new THREE.Color(), lamp: 0, top: new THREE.Color(), hor: new THREE.Color(), glow: new THREE.Color(), up: new THREE.Color(), dn: new THREE.Color() };
  /** `ground` = the bed here. `shut` = no open water here: shore, quay, hull. `own` = no land is drawn here, so our bed has to show. */
  constructor(private g: Partial<Game>, private ground: (x: number, z: number) => number, private shut: (x: number, z: number) => boolean = () => false, private own: (x: number, z: number) => boolean = () => false) { this.root.name = 'under'; this.root.visible = false; }

  /** Where the chest of this dive stands, null = there is none or it is empty. */ chest: V3 | null = null; private lid: THREE.Object3D | null = null;
  /** Somebody touched it. False when it was open already. */
  open(): boolean { if (!this.chest) return false; this.chest = null; if (this.lid) this.lid.visible = false; return true; }
  /** A car went in here. Lays the scene out on the bed ahead of it, so that it is there when the car comes down. */
  dive(v: Vehicle, surface: number): void {
    const s = Math.hypot(v.vel.x, v.vel.z) || 1; let d = Math.min(20, s * 0.6); while (d > 1 && this.shut(v.pos.x + (v.vel.x / s) * d, v.pos.z + (v.vel.z / s) * d)) d *= 0.6; const x = v.pos.x + (v.vel.x / s) * d, z = v.pos.z + (v.vel.z / s) * d;
    this.build(); if (!this.made) return; this.top = surface; this.at.x = x; this.at.z = z; this.at.y = this.ground(x, z); this.root.position.set(x, 0, z); const h = Math.atan2(-v.vel.x, -v.vel.z), c = Math.cos(h), q = Math.sin(h);
    for (const m of this.root.children) { const p = m.userData.spot as [number, number, number] | undefined; if (!p) continue; const lx = p[0] * c + p[1] * q, lz = -p[0] * q + p[1] * c; m.position.set(lx, this.ground(x + lx, z + lz) + p[2], lz); m.rotation.y = h + (m.userData.turn as number); if (m.name === 'uw_chest') { this.lid = m; m.visible = true; this.chest = { x: x + lx, y: m.position.y, z: z + lz }; } }
    if (this.bed) { let any = this.own(x, z); for (let i = 0; i < 8 && !any; i++) any = this.own(x + Math.cos(i * 0.785) * 22, z + Math.sin(i * 0.785) * 22); this.bed.visible = any; if (any) { const P = this.bed.geometry.attributes.position as THREE.BufferAttribute, X = P.array as Float32Array; for (let i = 0; i < X.length; i += 3) X[i + 1] = Math.min(this.ground(x + X[i], z + X[i + 2]), surface - 0.6) - 0.12 + 0.22 * Math.sin(X[i] * 0.31 + 1) * Math.cos(X[i + 2] * 0.27); P.needsUpdate = true; } }
    const weed = this.root.getObjectByName('uw-weed') as THREE.InstancedMesh | undefined, o = this.o; if (!weed) return;
    for (let i = 0; i < WEED; i++) { const a = i * 2.4, r = 3.5 + 21 * Math.sqrt(i / WEED), lx = Math.cos(a) * r, lz = Math.sin(a) * r, y = this.ground(x + lx, z + lz); o.position.set(lx, y - 0.1, lz); o.rotation.set(0, a * 1.7, 0); o.scale.setScalar(Math.min(0.75 + ((i * 7) % 5) * 0.16, Math.max(0.01, (surface - y - 0.4) / 3.1))); o.updateMatrix(); weed.setMatrixAt(i, o.matrix); } weed.instanceMatrix.needsUpdate = true;
  }
  /** Air out of a sinking car. */
  breathe(v: Vehicle, surface: number, dt: number): void {
    if (!this.made) return; this.top = surface; this.live = 0.4; this.due -= dt;
    while (this.due <= 0) { this.due += 0.045; const b = this.b[this.next++ % BUBBLES], k = this.next * 2.399; b.x = v.pos.x + Math.cos(k) * 0.9; b.y = v.pos.y + 0.6 + (this.next % 3) * 0.25; b.z = v.pos.z + Math.sin(k) * 1.6; b.s = 0.1 + ((this.next * 13) % 10) * 0.028; b.v = 1.6 + b.s * 5; b.t = 0; }
  }

  /** The chase camera follows the car below the surface as soon as its roof is under. Called by camera.ts with the car and the place it wants to look from. */
  pull(car: V3, cam: V3): void {
    const s = this.top, k = Math.min(1, (s - 1.2 - car.y) / 0.6); if (this.live <= 0 || k <= 0 || Math.hypot(car.x - this.at.x, car.z - this.at.z) > 60) { this.busy = 0; return; }
    // far enough back to see the whole car, and never inside a quay: the smallest walk round the car that has open water behind it
    const dx = cam.x - car.x, dz = cam.z - car.z, a = Math.atan2(dx, dz), r = Math.max(6.4, Math.hypot(dx, dz)), open = (o: number): boolean => { for (const q of [0.4, 0.7, 1]) if (this.shut(car.x + Math.sin(a + o) * r * q, car.z + Math.cos(a + o) * r * q)) return false; return true; };
    if (!open(this.to) || !this.busy) { this.to = 0; for (const o of ROUND) if (open(o)) { this.to = o; break; } if (!this.busy) this.turn = this.to; } this.busy = 1;
    const x = car.x + Math.sin(a + this.turn) * r, z = car.z + Math.cos(a + this.turn) * r; cam.x += (x - cam.x) * k; cam.z += (z - cam.z) * k;
    const y = Math.max(this.ground(cam.x, cam.z) + 0.6, Math.min(cam.y, s - 0.55, car.y + 2.2)); cam.y += (Math.min(y, s - 0.4) - cam.y) * k;
  }

  private build(): void {
    const g = this.g, A = g.assets, gfx = g.gfx; if (this.made || !gfx || !A) return; this.made = true; const R = this.root, mat = gfx.material('prop');
    const many = (name: string, n: number, tag: string): THREE.InstancedMesh | null => { if (!A.has(name)) return null; const m = new THREE.InstancedMesh(A.mesh(name).geometry, mat, n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); m.frustumCulled = false; m.name = tag; R.add(m); return m; };
    const put = (name: string, x: number, z: number, y: number, turn: number, tilt = 0): void => { const m = many(name, 1, name); if (!m) return; m.setMatrixAt(0, new THREE.Matrix4()); m.rotation.order = 'YXZ'; m.rotation.x = tilt; m.rotation.z = tilt * 0.8; m.userData = { spot: [x, z, y], turn }; };
    put('p_oldbus', -7.5, -9, -0.5, 0.7, 0.13); put('p_wreck', 6.5, -13, -0.25, -0.8, -0.1); put('uw_chest', 3.6, -5.5, -0.12, 0.5, 0.06); put('p_scarecrow', 9.5, -5, -0.3, 2.6, 0.1);
    many('uw_weed', WEED, 'uw-weed'); this.fish = many('uw_fish', FISH, 'uw-fish'); this.air = many('uw_bubble', BUBBLES, 'uw-air'); if (this.air) this.air.geometry = round(this.air.geometry);
    if (this.fish) { const c = new THREE.Color(), cols = [0xff8a2a, 0xffd23a, 0xff5a8a, 0x4ad8e0, 0xf2f2ff]; for (let i = 0; i < FISH; i++) { c.setHex(cols[i % cols.length]); this.fish.setColorAt(i, c); } this.fish.instanceColor!.needsUpdate = true; }
    for (let i = 0; i < BUBBLES; i++) this.b.push({ x: 0, y: -999, z: 0, s: 0, v: 0, t: 9 });
    { // mud and sand where no land is drawn: docks, and the sea floor far out. dive() bends it to the depth of the place
      const N = 9, K = 22, P: number[] = [0, 0, 0], I: number[] = []; for (let i = 1; i <= N; i++) for (let j = 0; j < K; j++) { const a = (j / K) * Math.PI * 2, r = 46 * (i / N) ** 1.2, x = Math.cos(a) * r, z = Math.sin(a) * r; P.push(x, 0, z); }
      for (let j = 0; j < K; j++) I.push(0, 1 + ((j + 1) % K), 1 + j); for (let i = 0; i + 1 < N; i++) for (let j = 0; j < K; j++) { const q = 1 + i * K + j, u = 1 + i * K + ((j + 1) % K); I.push(q, u, q + K, u, u + K, q + K); }
      const n = P.length / 3, G = new THREE.BufferGeometry(), all = (v: number[]) => { const o = new Uint8Array(n * 4); for (let i = 0; i < n; i++) o.set(v, i * 4); return o; }; G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setIndex(I); G.computeVertexNormals();
      G.setAttribute('aCol', new THREE.BufferAttribute(all([134, 122, 96, 255]), 4, true)); G.setAttribute('aMat', new THREE.BufferAttribute(all([Kind.MATTE, 10, 0, 0]), 4)); G.setAttribute('aCol2', new THREE.BufferAttribute(all([74, 84, 74, 14]), 4)); G.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap((_, i) => (i % 3 ? [] : [P[i] / 6, P[i + 2] / 6])), 2));
      this.bed = new THREE.Mesh(G, gfx.material('terrain')); this.bed.name = 'uw-bed'; this.bed.frustumCulled = false; R.add(this.bed);
    }
    // what lies further away than the haze reaches: a ball of water round the camera, light above, dark below
    const s = new THREE.SphereGeometry(SHELL, 20, 12), P = s.attributes.position, C = new Float32Array(P.count * 3), k = new THREE.Color();
    for (let i = 0; i < P.count; i++) { const u = P.getY(i) / SHELL; k.copy(TEAL.low).lerp(TEAL.top, Math.min(1, Math.max(0, u * 0.75 + 0.42))); if (u > 0.55) k.lerp(TEAL.sky, (u - 0.55) * 1.1); C.set([k.r, k.g, k.b], i * 3); } s.setAttribute('color', new THREE.BufferAttribute(C, 3));
    this.shell = new THREE.Mesh(s, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false })); this.shell.frustumCulled = false; R.add(this.shell); gfx.scene.add(R);
    const scene = gfx.scene as THREE.Scene, was = scene.onBeforeRender, then = scene.onAfterRender;
    scene.onBeforeRender = (...a: Parameters<typeof was>) => { was.apply(scene, a); if (this.on && (a[2] as unknown) === gfx.camera) this.lend(); }; scene.onAfterRender = (...a: Parameters<typeof then>) => { this.giveBack(); then.apply(scene, a); };
  }
  private lend(): void {
    if (this.lent) return; this.lent = true; const k = this.keep; k.fog = U.uFogDen.value; k.thin = U.uFogH.value; k.sun.copy(U.uMist.value); k.lamp = U.uLampK.value; k.top.copy(U.uSkyTop.value); k.hor.copy(U.uSkyHor.value); k.glow.copy(U.uGlowCol.value); k.up.copy(U.uAmbUp.value); k.dn.copy(U.uAmbDn.value);
    U.uFogDen.value = 0.036; U.uFogH.value = 0.006; U.uMist.value.copy(BLACK); U.uLampK.value = k.lamp * 0.25; U.uSkyTop.value.copy(TEAL.top); U.uSkyHor.value.copy(TEAL.low).lerp(TEAL.top, 0.42); U.uGlowCol.value.copy(BLACK); U.uAmbUp.value.copy(TEAL.up); U.uAmbDn.value.copy(TEAL.dn);
  }
  private giveBack(): void { if (!this.lent) return; this.lent = false; const k = this.keep; U.uFogDen.value = k.fog; U.uFogH.value = k.thin; U.uMist.value.copy(k.sun); U.uLampK.value = k.lamp; U.uSkyTop.value.copy(k.top); U.uSkyHor.value.copy(k.hor); U.uGlowCol.value.copy(k.glow); U.uAmbUp.value.copy(k.up); U.uAmbDn.value.copy(k.dn); }

  /** surface = height of the water over the camera, null on land. */
  update(dt: number, cam: V3, surface: number | null): void {
    if (!this.made) return; this.live = Math.max(0, this.live - dt); this.turn += (this.to - this.turn) * (1 - Math.exp(-5 * dt)); this.on = surface !== null && cam.y < surface - 0.05; this.root.visible = this.on; if (!this.on) return;
    this.t += dt; const o = this.o, X = this.root.position, t = this.t; this.shell!.position.set(cam.x - X.x, cam.y, cam.z - X.z);
    if (this.fish) {
      for (let i = 0; i < FISH; i++) { const sg = i % 2 ? 1 : -1, a = t * (0.34 + (i % 4) * 0.05) * sg + i * 1.9, r = 4.5 + (i % 5) * 1.7, y = Math.min(this.top - 0.8, this.at.y + 1.2 + (i % 6) * 0.55 + Math.sin(t * 0.9 + i) * 0.3); o.position.set(Math.cos(a) * r + (i % 3) * 2 - 2, y, Math.sin(a) * r - 5); /* nose = -z, along the circle */ o.rotation.set(0, Math.atan2(Math.sin(a) * sg, -Math.cos(a) * sg) + Math.sin(t * 7 + i * 2) * 0.16, 0); o.scale.setScalar(0.55 + (i % 4) * 0.17); o.updateMatrix(); this.fish.setMatrixAt(i, o.matrix); }
      this.fish.instanceMatrix.needsUpdate = true;
    }
    if (this.air) {
      for (let i = 0; i < BUBBLES; i++) { const b = this.b[i]; b.t += dt; b.y += b.v * dt; const gone = b.y > this.top - 0.1; o.position.set(b.x - X.x + Math.sin(b.t * 5 + i) * 0.12, gone ? -999 : b.y, b.z - X.z + Math.cos(b.t * 4.3 + i) * 0.12); o.rotation.set(0, 0, 0); o.scale.setScalar(gone ? 0.001 : b.s * Math.min(1, 0.4 + b.t)); o.updateMatrix(); this.air.setMatrixAt(i, o.matrix); }
      this.air.instanceMatrix.needsUpdate = true;
    }
  }
}
