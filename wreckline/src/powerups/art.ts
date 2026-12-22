/** All meshes of the power-ups, made once and reused. Nothing here is created during a race after the first use of each kind. */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import type { V3, Vehicle } from '../core/types';
import { lerp, slerp } from '../core/math';
import { POWER } from './defs';
import { neon } from './neon';
import { Transients } from './transient';
import { ballShape, beaconShape, linkShape, laundryShape, magnetShape, parcelShape, plowShape } from './shape';

export type ArtId = 'magnet' | 'plow' | 'ball' | 'chain' | 'parcel' | 'laundry' | 'wave' | 'hearts' | 'heartmotes' | 'bubble' | 'moonmotes' | 'funnel' | 'suds' | 'bulbs' | 'star' | 'mark' | 'eyes' | 'beacon';
export const LINKS = 13, EYES = 16;
/** Radius of the tornado at height y. */
export const funnelR = (y: number): number => 0.8 + Math.pow(Math.max(0, y) / 13, 1.5) * 5.2;

const Q0 = { x: 0, y: 0, z: 0, w: 1 };
/** Where a car is drawn this frame. */
export function pose(v: Vehicle, alpha: number, p: THREE.Vector3, q: THREE.Quaternion): void {
  p.set(lerp(v.prevPos.x, v.pos.x, alpha), lerp(v.prevPos.y, v.pos.y, alpha), lerp(v.prevPos.z, v.pos.z, alpha)); slerp(Q0, v.prevRot, v.rot, alpha); q.set(Q0.x, Q0.y, Q0.z, Q0.w);
}

export class Art {
  readonly root = new THREE.Group();
  /** Rings and stars that look after themselves. */ readonly flash: Transients;
  /** Bodies of our own wrecking balls, so magnets and waves leave them alone. */ readonly balls = new Set<number>();
  private free = new Map<ArtId, THREE.Mesh[]>(); private made = new Map<ArtId, number>(); private geo = new Map<ArtId, THREE.BufferGeometry>(); private out = new Set<THREE.Object3D>();
  constructor(private g: Game) { this.root.name = 'powerups'; this.flash = new Transients(this, g); g.gfx.scene.add(this.root); }

  /** Borrow a mesh. Give it back with `put`. */
  take(id: ArtId): THREE.Mesh {
    let l = this.free.get(id); if (!l) this.free.set(id, (l = [])); let m = l.pop();
    if (!m) { m = this.make(id); m.userData.art = id; this.made.set(id, (this.made.get(id) ?? 0) + 1); this.root.add(m); }
    m.visible = true; m.scale.setScalar(1); m.quaternion.identity(); m.position.set(0, id === 'chain' || id === 'eyes' ? 0 : -500, 0); /* instanced ones place themselves */ const u = (m.material as THREE.ShaderMaterial).uniforms; if (u?.uK && u.uAge) { u.uK.value = 1; u.uAge.value = 0; }
    this.out.add(m); return m;
  }
  put(m: THREE.Object3D | null): void { if (!m || !this.out.delete(m)) return; m.visible = false; this.free.get(m.userData.art as ArtId)!.push(m as THREE.Mesh); }
  /** For tests: how many are out, how many exist. */
  get stats(): { out: number; made: number } { let made = 0; for (const n of this.made.values()) made += n; return { out: this.out.size, made }; }
  /** Compile and build ahead of time, so the first use does not stutter. */
  warm(): void { const l: THREE.Mesh[] = []; for (const id of ['magnet', 'plow', 'ball', 'chain', 'parcel', 'laundry', 'wave', 'hearts', 'heartmotes', 'bubble', 'moonmotes', 'funnel', 'suds', 'bulbs', 'star', 'mark', 'eyes', 'beacon'] as ArtId[]) l.push(this.take(id)); for (const m of l) this.put(m); const { renderer: r, camera, scene } = this.g.gfx; r.compile?.(this.root, camera, scene); }

  private geometry(id: ArtId): THREE.BufferGeometry {
    let g = this.geo.get(id); if (g) return g;
    switch (id) {
      case 'magnet': g = magnetShape(); break; case 'plow': g = plowShape(); break; case 'beacon': g = beaconShape(); break; case 'ball': g = ballShape(); break; case 'chain': g = linkShape(); break; case 'parcel': g = parcelShape(); break; case 'laundry': g = laundryShape(funnelR); break;
      case 'wave': g = waveGeo(); break;
      case 'hearts': case 'mark': g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); break;
      case 'bubble': g = new THREE.SphereGeometry(1, 40, 24); break;
      case 'funnel': g = new THREE.LatheGeometry(Array.from({ length: 13 }, (_, i) => new THREE.Vector2(funnelR(i * 13 / 12), i * 13 / 12)), 26); break;
      case 'bulbs': g = bandGeo(); break;
      case 'star': g = new THREE.PlaneGeometry(1, 1); break;
      case 'eyes': g = new THREE.PlaneGeometry(1, 1); break;
      default: { const n = id === 'suds' ? 110 : id === 'moonmotes' ? 170 : 60, p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = (i * 0.618034) % 1; p[i * 3 + 1] = (i * 0.754878 + 0.3) % 1; p[i * 3 + 2] = (i * 0.569840 + 0.7) % 1; s[i] = (i * 0.438579) % 1; } g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(s, 1)); }
    }
    this.geo.set(id, g); return g;
  }
  private make(id: ArtId): THREE.Mesh {
    const g = this.geometry(id), gfx = this.g.gfx, c = (p: keyof typeof POWER) => POWER[p].color; let m: THREE.Object3D;
    const solid = (n = 0, side: THREE.Side = THREE.FrontSide, small = false) => { const mat = gfx.material('prop', side === THREE.FrontSide ? {} : { side }); if (mat.uniforms) mat.uniforms.uSee = { value: new THREE.Vector4(0, 0, 0, 0) }; /* the ball on its chain is the show: never see-through */ let o: THREE.Mesh; if (n) { const im = new THREE.InstancedMesh(g, mat, n); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; o = im; } else o = new THREE.Mesh(g, mat); if (!small) { gfx.castShadow(o); gfx.reflect(o); } return o; };                                                  // small things save two draw calls each
    const light = (mat: THREE.ShaderMaterial, order: number, mirror = false) => { const o = new THREE.Mesh(g, mat); o.renderOrder = order; if (mirror) gfx.reflect(o); return o; };
    const motes = (col: number, r: number, h: number, kind: number) => { const o = new THREE.Points(g, neon('motes', col, new THREE.Vector3(r, h, kind))); o.renderOrder = 23; o.onBeforeRender = (rn) => { const s = rn.getRenderTarget(); (o.material as THREE.ShaderMaterial).uniforms.uSeed.value = (s ? s.height : 390) * 0.5; }; return o; };
    switch (id) {
      case 'magnet': case 'plow': case 'ball': case 'parcel': m = solid(); break;
      case 'beacon': m = solid(0, THREE.FrontSide, true); break;
      case 'laundry': m = solid(0, THREE.DoubleSide); break;
      case 'chain': m = solid(LINKS, THREE.FrontSide, true); break;
      case 'wave': m = light(neon('wave', c('slammer')), 18, true); break;
      case 'hearts': m = light(ground(neon('hearts', c('lovetrap'))), 6); break;
      case 'heartmotes': m = motes(c('lovetrap'), 12, 3, 0); break;
      case 'bubble': m = light(neon('bubble', c('moonboots'), 0xb06bff), 19, true); break;
      case 'moonmotes': m = motes(0xbfd4ff, 22, 13, 1); break;
      case 'funnel': m = light(neon('funnel', c('spincycle'), 0xff5fa8), 17, true); break;
      case 'suds': m = motes(c('spincycle'), 6, 11, 2); break;
      case 'bulbs': m = light(neon('bulbs', c('pinball'), 0xff2e9a), 18, true); break;
      case 'star': m = light(neon('star', c('pinball')), 24); break;
      case 'mark': m = light(ground(neon('mark', c('rushhour'))), 7); break;
      case 'eyes': { const im = new THREE.InstancedMesh(g, neon('eyes', 0xff2810), EYES); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.renderOrder = 22; m = im; break; }
    }
    m!.traverse((o) => { o.frustumCulled = false; }); return m! as THREE.Mesh;
  }
}
/** Lies on the road without fighting it for depth. */
function ground(m: THREE.ShaderMaterial): THREE.ShaderMaterial { m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -10; return m; }

/** Unit disc in rings plus a unit wall around it (y 0..1). */
function waveGeo(): THREE.BufferGeometry {
  const N = 56, R = [0.04, 0.3, 0.55, 0.75, 0.88, 0.96, 1], p: number[] = [], i: number[] = [];
  for (const r of R) for (let k = 0; k <= N; k++) { const a = (k / N) * Math.PI * 2; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let r = 0; r + 1 < R.length; r++) for (let k = 0; k < N; k++) { const a = r * (N + 1) + k, b = a + N + 1; i.push(a, b, a + 1, a + 1, b, b + 1); }
  for (const y of [0.002, 0.45, 1]) for (let k = 0; k <= N; k++) { const a = (k / N) * Math.PI * 2; p.push(Math.cos(a), y, Math.sin(a)); }
  const o = R.length * (N + 1); for (let r = 0; r < 2; r++) for (let k = 0; k < N; k++) { const a = o + r * (N + 1) + k, b = a + N + 1; i.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.length), 3)); g.setIndex(i); return g;
}
/** Upright band around a rounded rectangle of half size 1 x 1; x and z are scaled to the car. */
function bandGeo(): THREE.BufferGeometry {
  const p: number[] = [], u: number[] = [], i: number[] = [], N = 72, at2 = (k: number) => { const a = (k / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), l = Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(s), 5), -1 / 5); return [c * l, s * l]; }, cum = [0];
  for (let k = 1; k <= N; k++) { const [x, z] = at2(k), [x0, z0] = at2(k - 1); cum.push(cum[k - 1] + Math.hypot(x - x0, (z - z0) * 2.3)); }                      // bulbs evenly spaced on a car-shaped outline
  for (let k = 0; k <= N; k++) { const [x, z] = at2(k), t = cum[k] / cum[N]; p.push(x, -0.5, z, x, 0.5, z); u.push(t, 0, t, 1); if (k < N) { const b = k * 2; i.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u), 2)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.length), 3)); g.setIndex(i); return g;
}
export const dials = (m: THREE.Object3D): Record<string, THREE.IUniform> => ((m as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
export const V3of = (p: V3, o: THREE.Vector3): THREE.Vector3 => o.set(p.x, p.y, p.z);
