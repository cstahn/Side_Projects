/**
 * MODELS: pack meshes standing in the static world (WorldBuilder.model). Up to three InstancedMeshes per name:
 *   hi    the full version, near the camera and in view
 *   lo    `<name>_lo`, further away and in view
 *   dim   the simple version for the shadow map (everything close, also behind you) and for the blurred mirror in wet roads
 * Placements are grouped in 40 m grid cells. Instance lists are written again only when a cell changes sides.
 */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import type { ModelPlacement } from './builder';

const CELL = 40, SHADOW = 38, MIRROR = 90;
interface Span { cell: number; /** First instance and one past the last. */ a: number; z: number; /** Bits: 1 hi, 2 lo, 4 shadow, 8 mirror. */ now: number }
interface Kind { hi: THREE.InstancedMesh; lo: THREE.InstancedMesh | null; dim: THREE.InstancedMesh; M: Float32Array; C: Float32Array; spans: Span[]; full: number; far: number; flat: boolean; tris: number; /** Instances in `dim` for the shadow map, and for the mirror (those plus the ones further ahead). */ cast: number; all: number }

export class Models {
  readonly root = new THREE.Group(); private kinds: Kind[] = [];
  private cells: { x: number; y: number; z: number; r: number; d: number; see: boolean }[] = []; private sph = new THREE.Sphere(); readonly missing: string[] = [];
  constructor(g: Pick<Game, 'gfx' | 'assets'>, list: readonly ModelPlacement[]) {
    this.root.name = 'models'; this.root.matrixAutoUpdate = false; if (!g.assets) return;
    const by = new Map<string, ModelPlacement[]>(), at = new Map<number, number>(), o = new THREE.Object3D(), c = new THREE.Color(); o.rotation.order = 'YXZ'; for (const p of list) { const l = by.get(p.name); l ? l.push(p) : by.set(p.name, [p]); }
    const cellId = (p: ModelPlacement): number => { const k = (Math.floor(p.x / CELL) + 512) * 1024 + Math.floor(p.z / CELL) + 512; let i = at.get(k); if (i === undefined) { at.set(k, (i = this.cells.length)); this.cells.push({ x: (Math.floor(p.x / CELL) + 0.5) * CELL, y: 0, z: (Math.floor(p.z / CELL) + 0.5) * CELL, r: 0, d: 0, see: false }); } return i; };
    for (const [name, l] of by) {
      if (!g.assets.has(name)) { this.missing.push(name); continue; }
      const mesh = g.assets.mesh(name), low = g.assets.has(name + '_lo') ? g.assets.mesh(name + '_lo') : null, n = l.length, sorted = l.map((p) => ({ p, cell: cellId(p) })).sort((a, b) => a.cell - b.cell), M = new Float32Array(n * 16), C = new Float32Array(n * 3), size = mesh.geometry.boundingSphere!.radius + mesh.geometry.boundingSphere!.center.length(), spans: Kind['spans'] = []; let big = 1;
      sorted.forEach(({ p, cell }, i) => {
        o.position.set(p.x, p.y, p.z); o.rotation.set(p.pitch, p.heading, p.roll); o.scale.setScalar(p.scale); o.updateMatrix(); o.matrix.toArray(M, i * 16); c.set(p.tint ?? 0xffffff); C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; big = Math.max(big, p.scale);
        const s = spans[spans.length - 1]; if (s?.cell === cell) s.z = i + 1; else spans.push({ cell, a: i, z: i + 1, now: 0 });
        const q = this.cells[cell], r = size * p.scale, d = Math.hypot(p.x - q.x, p.z - q.z) + r; if (!q.r) q.y = p.y; q.r = Math.max(q.r, d, Math.abs(p.y - q.y) + r);
      });
      const make = (geo: THREE.BufferGeometry, tail: string): THREE.InstancedMesh => { const im = new THREE.InstancedMesh(geo, g.gfx.material('prop', { see: true }), n); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); im.frustumCulled = false; im.matrixAutoUpdate = false; im.name = `model:${name}${tail}`; im.count = 0; im.visible = false; this.root.add(im); return im; };
      const simple = low?.tris ?? mesh.tris, tall = size * big, one = n <= 3 && tall > 9;
      const k: Kind = { hi: make(mesh.geometry, ''), lo: low ? make(low.geometry, '_lo') : null, dim: make((low ?? mesh).geometry, '_dim'), M, C, spans, full: Math.min(110, Math.max(25, tall * 5)), far: Math.min(1300, Math.max(180, tall * (one ? 150 : simple < 60 ? 90 : 45))), flat: mesh.geometry.boundingBox!.max.y * big < 1.5, tris: mesh.tris, cast: 0, all: 0 }; this.kinds.push(k);
      g.gfx.castShadow(k.dim); g.gfx.reflect(k.dim); k.dim.layers.disable(0); k.dim.onBeforeRender = (_r, _s, cam) => { k.dim.count = cam.layers.mask & 8 ? k.all : k.cast; };
    }
    if (this.missing.length) console.warn('models: not in any pack: ' + this.missing.join(', '));
  }
  /** Before drawing. p = position of the main camera, view = what it sees. */
  update(p: { x: number; y: number; z: number }, view: THREE.Frustum): void {
    for (const c of this.cells) { c.d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) - c.r; this.sph.center.set(c.x, c.y, c.z); this.sph.radius = c.r * 1.05 + 4; c.see = view.intersectsSphere(this.sph); }
    for (const k of this.kinds) {
      let dirty = false; for (const s of k.spans) { const c = this.cells[s.cell], w = s.now, d = c.d; let f = 0; if (c.see) { if (!k.lo || d < k.full + (w & 1 ? 8 : 0)) { if (d < k.far) f |= 1; } else if (d < k.far + (w & 2 ? 8 : 0)) f |= 2; if (!k.flat && d < MIRROR) f |= 8; } if (d < SHADOW) f |= 4; if (f !== w) { s.now = f; dirty = true; } }
      if (dirty) this.fill(k);
    }
  }
  private put(m: THREE.InstancedMesh | null, k: Kind, bits: number, not: number, at: number): number {
    if (!m) return 0; const a = m.instanceMatrix.array as Float32Array, b = m.instanceColor!.array as Float32Array; for (const s of k.spans) if (s.now & bits && !(s.now & not)) { a.set(k.M.subarray(s.a * 16, s.z * 16), at * 16); b.set(k.C.subarray(s.a * 3, s.z * 3), at * 3); at += s.z - s.a; }
    m.count = at; m.visible = at > 0; if (at) for (const [t, w] of [[m.instanceMatrix, 16], [m.instanceColor!, 3]] as const) { t.clearUpdateRanges(); t.addUpdateRange(0, at * w); t.needsUpdate = true; } return at;
  }
  private fill(k: Kind): void { this.put(k.hi, k, 1, 0, 0); this.put(k.lo, k, 2, 0, 0); k.cast = this.put(k.dim, k, 4, 0, 0); k.all = this.put(k.dim, k, 8, 4, k.cast); }
}
