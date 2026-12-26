/** All meshes of the power-ups, made once and reused. Nothing here is created during a race after the first use of each kind. */
import * as THREE from 'three';
import { oneProgram } from '../render/one';
import type { Game } from '../core/contracts';
import type { Vehicle } from '../core/types';
import { lerp, slerp } from '../core/math';
import { air, MINE } from './air';
import { Transients } from './transient';
import { itemGeo, roofOf, stripOf, type ItemId } from './shape';

export type ArtId = 'magnet' | 'plow' | 'ball' | 'chain' | 'parcel' | 'beacon' | 'late' | 'shirt' | 'jeans' | 'towel' | 'sock' | 'duck' | 'rail' | 'bulbs' | 'wave' | 'field' | 'scrap' | 'dome' | 'floaters' | 'devil' | 'litter' | 'glint' | 'mark';
export const LINKS = 15, /** Roof signs at once. */ SIGNS = 16;
/** Washing in a dust devil: how many of each, and the colours it comes in. */
export const WASH: readonly { id: ArtId; n: number; cols: readonly number[] }[] = [{ id: 'shirt', n: 4, cols: [0xd9d6cd, 0x8fa3b5, 0x7a2f2a, 0xc7b98f] }, { id: 'jeans', n: 2, cols: [0x3b4c66, 0x5d6f86] }, { id: 'towel', n: 3, cols: [0xc9c3b4, 0x4f6d68, 0xb88a4a] }, { id: 'sock', n: 5, cols: [0xe2ded4, 0x2c2f36, 0x8a3b34, 0xd8d3c6, 0x4b5a48] }, { id: 'duck', n: 1, cols: [0xffffff] }];
const SMALL = new Set<ArtId>(['chain', 'beacon', 'late', 'shirt', 'jeans', 'towel', 'sock', 'duck', 'rail']), COUNT: Partial<Record<ArtId, number>> = { chain: LINKS, late: SIGNS, shirt: 4, jeans: 2, towel: 3, sock: 5, duck: 1 }, CLOTH = new Set<ArtId>(['shirt', 'jeans', 'towel', 'sock']);
const SOLID = ['magnet', 'plow', 'ball', 'chain', 'parcel', 'beacon', 'late', 'shirt', 'jeans', 'towel', 'sock', 'duck', 'rail'] as const, ALL: readonly ArtId[] = [...SOLID, 'bulbs', 'wave', 'field', 'scrap', 'dome', 'floaters', 'devil', 'litter', 'glint', 'mark'];
/** Shape of the dust devil: radius at its foot and at its top, height. */
export const DEVIL = new THREE.Vector3(0.9, 5.6, 13);
/** Its radius at height y. */ export const devilR = (y: number): number => DEVIL.x + (DEVIL.y - DEVIL.x) * Math.pow(Math.min(1, Math.max(0, y / DEVIL.z)), 1.45);

const Q0 = { x: 0, y: 0, z: 0, w: 1 };
/** Where a car is drawn this frame. */
export function pose(v: Vehicle, alpha: number, p: THREE.Vector3, q: THREE.Quaternion): void {
  p.set(lerp(v.prevPos.x, v.pos.x, alpha), lerp(v.prevPos.y, v.pos.y, alpha), lerp(v.prevPos.z, v.pos.z, alpha)); slerp(Q0, v.prevRot, v.rot, alpha); q.set(Q0.x, Q0.y, Q0.z, Q0.w);
}

export class Art {
  readonly root = new THREE.Group();
  /** Rings and glints that look after themselves. */ readonly flash: Transients;
  /** Bodies of our own wrecking balls, so magnets and waves leave them alone. */ readonly balls = new Set<number>();
  private free = new Map<ArtId, THREE.Mesh[]>(); private made = new Map<ArtId, number>(); private geo = new Map<ArtId, THREE.BufferGeometry>(); private out = new Set<THREE.Object3D>();
  constructor(private g: Game) { this.root.name = 'powerups'; this.flash = new Transients(this, g); g.gfx.scene.add(this.root); }

  /** Borrow a mesh. Give it back with `put`. `on` = the car it is fixed to: what moves with the player's car stays as sharp as the car when the picture blurs with speed. */
  take(id: ArtId, on?: Vehicle): THREE.Mesh {
    let l = this.free.get(id); if (!l) this.free.set(id, (l = [])); let m = l.pop();
    if (!m) { m = this.make(id); m.userData.art = id; this.made.set(id, (this.made.get(id) ?? 0) + 1); this.root.add(m); }
    if (on && (id === 'rail' || id === 'bulbs')) m.geometry = stripOf(this.g, on)[id];
    m.visible = true; m.scale.setScalar(1); m.quaternion.identity(); m.position.set(0, COUNT[id] ? 0 : -500, 0); /* instanced ones place themselves */ const u = (m.material as THREE.ShaderMaterial).uniforms; if (u?.uOwn) u.uOwn.value = !on ? 0.5 : on.kind === 'player' ? 0 : 0.4; if (u?.uK && u.uAge) { u.uK.value = 1; u.uAge.value = 0; }
    this.out.add(m); return m;
  }
  put(m: THREE.Object3D | null): void { if (!m || !this.out.delete(m)) return; m.visible = false; this.free.get(m.userData.art as ArtId)!.push(m as THREE.Mesh); }
  /** For tests: how many are out, how many exist. */
  get stats(): { out: number; made: number } { let made = 0; for (const n of this.made.values()) made += n; return { out: this.out.size, made }; }
  /** Measures one racer's car for its strip of lamps and its roof, if that has not happened yet: a few milliseconds that nobody notices before the race. */
  fit(): void { for (const v of this.g.vehicles.list) if (v.kind !== 'traffic' && !this.known.has(v.def.model)) { this.known.add(v.def.model); stripOf(this.g, v); roofOf(this.g, v); return; } }
  private known = new Set<string>();
  /** Every frame: where the player's car is, so that nothing big hangs between it and the lens. */
  view(alpha: number): void { const p = this.g.vehicles.player; if (!p) { MINE.value.w = 0; return; } MINE.value.set(lerp(p.prevPos.x, p.pos.x, alpha), lerp(p.prevPos.y, p.pos.y, alpha) + 0.7, lerp(p.prevPos.z, p.pos.z, alpha), this.g.playing ? 1 : 0); }
  /** 0..1: may something r metres big be at p? Not on the lens and not between the lens and the player's car. */
  room(p: THREE.Vector3, r: number): number {
    const c = this.g.gfx.camera.position, dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, d = Math.hypot(dx, dy, dz); if (d < 7 + r * 3) return 0; let k = Math.min(1, (d - 7 - r * 3) / 2.5); const M = MINE.value; if (M.w < 0.5) return k;
    const ax = M.x - c.x, ay = M.y - c.y, az = M.z - c.z, l = Math.hypot(ax, ay, az) || 1, t = (dx * ax + dy * ay + dz * az) / l; if (t > 0 && t < l + 0.5) { const s = Math.sqrt(Math.max(0, d * d - t * t)) * l / Math.max(1, t) - r; k = Math.min(k, Math.max(0, (s - 1.7) / 1.2)); } return k;
  }
  /** Compile and build ahead of time, so the first use does not stutter. */
  warm(): void { const l: THREE.Mesh[] = []; for (const id of ALL) l.push(this.take(id)); for (const m of l) this.put(m); if (this.g.vehicles.player) this.fit(); const { renderer: r, camera, scene } = this.g.gfx; r.compile?.(this.root, camera, scene); }

  private geometry(id: ArtId): THREE.BufferGeometry {
    let g = this.geo.get(id); if (g) return g;
    switch (id) {
      case 'chain': g = itemGeo(this.g, 'link'); break; case 'rail': case 'bulbs': g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3)); break;
      case 'wave': g = waveGeo(); break; case 'devil': g = devilGeo(); break; case 'glint': g = new THREE.PlaneGeometry(1, 1); break;
      case 'field': case 'mark': g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); break;
      case 'dome': g = new THREE.SphereGeometry(1, 40, 24); break;
      case 'litter': g = bits(150); break; case 'floaters': g = bits(90); break; case 'scrap': g = bits(46); break;
      default: g = itemGeo(this.g, id as ItemId);
    }
    this.geo.set(id, g); return g;
  }
  private make(id: ArtId): THREE.Mesh {
    const g = this.geometry(id), gfx = this.g.gfx; let m: THREE.Mesh;
    const solid = (): THREE.Mesh => { const n = COUNT[id] ?? 0, mat = this.own(CLOTH.has(id)); let o: THREE.Mesh; if (n) { const im = new THREE.InstancedMesh(g, mat, n); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const w = WASH.find((q) => q.id === id); if (w) for (let i = 0; i < n; i++) im.setColorAt(i, new THREE.Color(w.cols[i % w.cols.length])); im.count = 0; o = im; } else o = new THREE.Mesh(g, mat); if (!SMALL.has(id)) { gfx.castShadow(o); gfx.reflect(o); } return o; }; // small things save two draw calls each
    const soft = (mat: THREE.ShaderMaterial, order: number): THREE.Mesh => { const o = new THREE.Mesh(g, mat); o.renderOrder = order; return o; };
    const loose = (mode: number, r: number, h: number, speed: number): THREE.Mesh => { const mat = air('litter', 0xffffff, new THREE.Vector3(r, h, speed)); mat.uniforms.uSeed.value = mode; return new THREE.Mesh(g, mat); };
    switch (id) {
      case 'bulbs': m = new THREE.Mesh(g, air('bulbs', 0xff8a30, 0xffdca8)); break;
      case 'wave': m = soft(air('wave', 0xbcac92), 18); break;
      case 'field': m = soft(ground(air('field', 0xe8dccb)), 6); break;
      case 'mark': m = soft(ground(air('mark', 0xf2ece0)), 7); break;
      case 'dome': m = soft(air('dome', 0xb9b4a8, 0xcfe0ff), 19); break;
      case 'devil': m = soft(air('devil', 0x9c8a72, DEVIL), 17); break;
      case 'glint': m = soft(air('glint', 0xfff0d8), 24); break;
      case 'litter': m = loose(0, DEVIL.y, DEVIL.z * 0.86, 1); break; case 'floaters': m = loose(1, 20, 9, 1); break; case 'scrap': m = loose(2, 7.5, 1.9, 1); break;
      default: m = solid();
    }
    m.traverse((o) => { o.frustumCulled = false; }); return m;
  }
  /** The surface of a thing: the shader of the street furniture, with two dials of its own (never see-through: the ball on its chain is the show; and how much it blurs with speed). */
  private own(two: boolean): THREE.Material {
    const b = this.g.gfx.material('prop', two ? { side: THREE.DoubleSide } : {}); if (!b.uniforms) return b; b.uniforms.uSee = { value: new THREE.Vector4(0, 0, 0, 0) }; // the shared one too: other modules count on it since the first version
    const m = new THREE.ShaderMaterial({ name: b.name, vertexShader: b.vertexShader, fragmentShader: b.fragmentShader, uniforms: { ...b.uniforms, uSee: { value: new THREE.Vector4(0, 0, 0, 0) }, uOwn: { value: 0.5 } }, defines: b.defines, side: b.side }); m.userData.depth = b.userData.depth; return oneProgram(m, b);
  }
}
/** Lies on the road without fighting it for depth. */
function ground(m: THREE.ShaderMaterial): THREE.ShaderMaterial { m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -10; return m; }

/** Unit disc in rings plus a unit wall around it (y 0..1). */
function waveGeo(): THREE.BufferGeometry {
  const N = 72, R = [0.04, 0.3, 0.55, 0.75, 0.88, 0.96, 1], p: number[] = [], i: number[] = [];
  for (const r of R) for (let k = 0; k <= N; k++) { const a = (k / N) * Math.PI * 2; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let r = 0; r + 1 < R.length; r++) for (let k = 0; k < N; k++) { const a = r * (N + 1) + k, b = a + N + 1; i.push(a, b, a + 1, a + 1, b, b + 1); }
  for (const y of [0.002, 0.33, 0.66, 1]) for (let k = 0; k <= N; k++) { const a = (k / N) * Math.PI * 2; p.push(Math.cos(a), y, Math.sin(a)); }
  const o = R.length * (N + 1); for (let r = 0; r < 3; r++) for (let k = 0; k < N; k++) { const a = o + r * (N + 1) + k, b = a + N + 1; i.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(i); return g;
}
/** Two sleeves, outer and inner: the shader gives them their shape. */
function devilGeo(): THREE.BufferGeometry {
  const N = 30, M = 16, p: number[] = [], i: number[] = []; for (let s = 0; s < 2; s++) { const o = p.length / 3; for (let j = 0; j <= M; j++) for (let k = 0; k <= N; k++) p.push(k / N, j / M, s); for (let j = 0; j < M; j++) for (let k = 0; k < N; k++) { const a = o + j * (N + 1) + k, b = a + N + 1; i.push(a, b, a + 1, a + 1, b, b + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(i); return g;
}
/** n small cards with four random numbers each. */
function bits(n: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = (i * 0.618034) % 1; a[i * 4 + 1] = (i * 0.754878 + 0.3) % 1; a[i * 4 + 2] = (i * 0.56984 + 0.7) % 1; a[i * 4 + 3] = (i * 0.438579) % 1; }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0, 0, -0.5, 0, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g;
}
export const dials = (m: THREE.Object3D): Record<string, THREE.IUniform> => ((m as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
