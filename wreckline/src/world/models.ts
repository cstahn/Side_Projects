/**
 * MODELS: pack meshes standing in the static world (WorldBuilder.model). Up to three InstancedMeshes per name:
 *   hi    the full version, near the camera and in view
 *   lo    `<name>_lo`, further away and in view
 *   dim   the simple version for the shadow map (everything close, also behind you) and for the blurred mirror in wet roads
 * Placements are grouped in 40 m grid cells. Instance lists are written again only when a cell changes sides.
 */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import { oneProgram } from '../render/one';
import type { ModelPlacement } from './builder';

const CELL = 40, SHADOW = 38, MIRROR = 90;
interface Span { cell: number; /** First instance and one past the last. */ a: number; z: number; /** Bits: 1 hi, 2 lo, 4 shadow, 8 mirror. */ now: number }
interface Kind { hi: THREE.InstancedMesh; lo: THREE.InstancedMesh | null; dim: THREE.InstancedMesh; M: Float32Array; C: Float32Array; spans: Span[]; full: number; far: number; flat: boolean; /** Lower than a house. */ small: boolean; tris: number; /** Instances in `dim` for the shadow map, and for the mirror (those plus the ones further ahead). */ cast: number; all: number }

/** The same material once more, for instances only: same program, same uniform objects. When one material changes between single and repeated meshes, three.js works out its program again every time, some ten times per picture. */
function twin(m: THREE.Material): THREE.Material {
  if (!(m instanceof THREE.ShaderMaterial)) return m; const again = (a: THREE.ShaderMaterial): THREE.ShaderMaterial => { const b = new THREE.ShaderMaterial({ name: a.name, vertexShader: a.vertexShader, fragmentShader: a.fragmentShader, uniforms: a.uniforms, defines: a.defines, side: a.side, colorWrite: a.colorWrite }); b.polygonOffset = a.polygonOffset; b.polygonOffsetFactor = a.polygonOffsetFactor; b.polygonOffsetUnits = a.polygonOffsetUnits; b.userData = { ...a.userData }; return oneProgram(b, a); };
  const q = again(m); if (m.userData.depth) q.userData.depth = again(m.userData.depth as THREE.ShaderMaterial); return q;
}

export class Models {
  readonly root = new THREE.Group(); private kinds: Kind[] = [];
  private cells: { x: number; y: number; z: number; r: number }[] = []; private gfx: Pick<Game['gfx'], 'detail' | 'quality'>; /** How far away every cell is, and whether it is in the picture. */ private far = new Float64Array(0); private see = new Uint8Array(0); private sph = new THREE.Sphere(); readonly missing: string[] = [];
  constructor(g: Pick<Game, 'gfx' | 'assets'>, list: readonly ModelPlacement[]) {
    this.gfx = g.gfx; this.root.name = 'models'; this.root.matrixAutoUpdate = false; if (!g.assets) return;
    const by = new Map<string, ModelPlacement[]>(), at = new Map<number, number>(), o = new THREE.Object3D(), c = new THREE.Color(); o.rotation.order = 'YXZ'; for (const p of list) { const l = by.get(p.name); l ? l.push(p) : by.set(p.name, [p]); }
    const cellId = (p: ModelPlacement): number => { const k = (Math.floor(p.x / CELL) + 512) * 1024 + Math.floor(p.z / CELL) + 512; let i = at.get(k); if (i === undefined) { at.set(k, (i = this.cells.length)); this.cells.push({ x: (Math.floor(p.x / CELL) + 0.5) * CELL, y: 0, z: (Math.floor(p.z / CELL) + 0.5) * CELL, r: 0 }); } return i; };
    const paint = twin(g.gfx.material('prop', { see: true }));
    for (const [name, l] of by) {
      if (!g.assets.has(name)) { this.missing.push(name); continue; }
      const mesh = g.assets.mesh(name), low = g.assets.has(name + '_lo') ? g.assets.mesh(name + '_lo') : null, n = l.length, sorted = l.map((p) => ({ p, cell: cellId(p) })).sort((a, b) => a.cell - b.cell), M = new Float32Array(n * 16), C = new Float32Array(n * 3), size = mesh.geometry.boundingSphere!.radius + mesh.geometry.boundingSphere!.center.length(), spans: Kind['spans'] = []; let big = 1;
      sorted.forEach(({ p, cell }, i) => {
        o.position.set(p.x, p.y, p.z); o.rotation.set(p.pitch, p.heading, p.roll); o.scale.setScalar(p.scale); o.updateMatrix(); o.matrix.toArray(M, i * 16); c.set(p.tint ?? 0xffffff); C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; big = Math.max(big, p.scale);
        const s = spans[spans.length - 1]; if (s?.cell === cell) s.z = i + 1; else spans.push({ cell, a: i, z: i + 1, now: 0 });
        const q = this.cells[cell], r = size * p.scale, d = Math.hypot(p.x - q.x, p.z - q.z) + r; if (!q.r) q.y = p.y; q.r = Math.max(q.r, d, Math.abs(p.y - q.y) + r);
      });
      const make = (geo: THREE.BufferGeometry, tail: string): THREE.InstancedMesh => { const im = new THREE.InstancedMesh(geo, paint, n); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); im.frustumCulled = false; im.matrixAutoUpdate = false; im.name = `model:${name}${tail}`; im.count = 0; im.visible = false; this.root.add(im); return im; };
      const simple = low?.tris ?? mesh.tris, tall = size * big, one = n <= 3 && tall > 9;
      const k: Kind = { hi: make(mesh.geometry, ''), lo: low ? make(low.geometry, '_lo') : null, dim: make((low ?? mesh).geometry, '_dim'), M, C, spans, full: Math.min(110, Math.max(25, tall * 5)), far: Math.min(1300, Math.max(180, tall * (one ? 150 : simple < 60 ? 90 : 45))), flat: mesh.geometry.boundingBox!.max.y * big < 1.5, small: tall < 12, tris: mesh.tris, cast: 0, all: 0 }; this.kinds.push(k);
      g.gfx.castShadow(k.dim); g.gfx.reflect(k.dim); k.dim.layers.disable(0); k.dim.onBeforeRender = (_r, _s, cam) => { k.dim.count = cam.layers.mask & 8 ? k.all : k.cast; };
    }
    if (this.missing.length) console.warn('models: not in any pack: ' + this.missing.join(', '));
  }
  /** Before drawing. p = position of the main camera, view = what it sees. The full versions end sooner by gfx.detail, and so does the mirror; on low, things lower than a house also vanish sooner. */
  update(p: { x: number; y: number; z: number }, view: THREE.Frustum): void {
    const C = this.cells, D = this.far, K = this.gfx.detail ?? 1, low = this.gfx.quality === 'low'; if (D.length !== C.length) { this.far = new Float64Array(C.length); this.see = new Uint8Array(C.length); return this.update(p, view); }
    for (let i = 0; i < C.length; i++) { const c = C[i], x = c.x - p.x, y = c.y - p.y, z = c.z - p.z; D[i] = Math.sqrt(x * x + y * y + z * z) - c.r; this.sph.center.set(c.x, c.y, c.z); this.sph.radius = c.r * 1.05 + 4; this.see[i] = view.intersectsSphere(this.sph) ? 1 : 0; }
    for (const k of this.kinds) {
      const far = low && k.small ? k.far / 1.35 : k.far; let dirty = false; for (let i = 0; i < k.spans.length; i++) { const s = k.spans[i], w = s.now, d = D[s.cell]; let f = 0; if (this.see[s.cell]) { if (!k.lo || d * K < k.full + (w & 1 ? 8 : 0)) { if (d < far) f |= 1; } else if (d < far + (w & 2 ? 8 : 0)) f |= 2; if (!k.flat && d * K < MIRROR) f |= 8; } if (d < SHADOW) f |= 4; if (f !== w) { s.now = f; dirty = true; } }
      if (dirty) this.fill(k);
    }
  }
  private put(m: THREE.InstancedMesh | null, k: Kind, bits: number, not: number, at: number): number {
    if (!m) return 0; const a = m.instanceMatrix.array as Float32Array, b = m.instanceColor!.array as Float32Array; for (const s of k.spans) if (s.now & bits && !(s.now & not)) { a.set(k.M.subarray(s.a * 16, s.z * 16), at * 16); b.set(k.C.subarray(s.a * 3, s.z * 3), at * 3); at += s.z - s.a; }
    m.count = at; m.visible = at > 0; if (at) for (const [t, w] of [[m.instanceMatrix, 16], [m.instanceColor!, 3]] as const) { t.clearUpdateRanges(); t.addUpdateRange(0, at * w); t.needsUpdate = true; } return at;
  }
  private fill(k: Kind): void { this.put(k.hi, k, 1, 0, 0); this.put(k.lo, k, 2, 0, 0); k.cast = this.put(k.dim, k, 4, 0, 0); k.all = this.put(k.dim, k, 8, 4, k.cast); }
}
