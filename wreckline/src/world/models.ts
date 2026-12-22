/**
 * MODELS: pack meshes standing in the static world (WorldBuilder.model). One InstancedMesh per name for the full version and one
 * for `<name>_lo`. Every frame the 60 m grid cells are tested against the view; only when the set of cells changes are the
 * instance lists written again, so standing still or driving straight costs nothing.
 */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import type { ModelPlacement } from './builder';

const CELL = 60, FULL = 120, AROUND = 70;
interface Kind { hi: THREE.InstancedMesh; lo: THREE.InstancedMesh | null; M: Float32Array; C: Float32Array; /** Per cell: first instance and one past the last. */ spans: { cell: number; a: number; z: number }[]; far: number; dirty: boolean; tris: number }

export class Models {
  readonly root = new THREE.Group(); private kinds: Kind[] = [];
  private cells: { x: number; y: number; z: number; r: number; state: number; kinds: Kind[]; d: number }[] = [];
  private fr = new THREE.Frustum(); private pv = new THREE.Matrix4(); private sph = new THREE.Sphere(); readonly missing: string[] = [];
  constructor(g: Pick<Game, 'gfx' | 'assets'>, list: readonly ModelPlacement[]) {
    this.root.name = 'models'; this.root.matrixAutoUpdate = false; if (!g.assets) return;
    const by = new Map<string, ModelPlacement[]>(), at = new Map<number, number>(), o = new THREE.Object3D(), c = new THREE.Color(); o.rotation.order = 'YXZ'; for (const p of list) { const l = by.get(p.name); l ? l.push(p) : by.set(p.name, [p]); }
    const cellId = (p: ModelPlacement): number => { const k = (Math.floor(p.x / CELL) + 512) * 1024 + Math.floor(p.z / CELL) + 512; let i = at.get(k); if (i === undefined) { at.set(k, (i = this.cells.length)); this.cells.push({ x: (Math.floor(p.x / CELL) + 0.5) * CELL, y: 0, z: (Math.floor(p.z / CELL) + 0.5) * CELL, r: 0, state: 0, kinds: [], d: 0 }); } return i; };
    for (const [name, l] of by) {
      if (!g.assets.has(name)) { this.missing.push(name); continue; }
      const mesh = g.assets.mesh(name), low = g.assets.has(name + '_lo') ? g.assets.mesh(name + '_lo') : null, n = l.length, sorted = l.map((p) => ({ p, cell: cellId(p) })).sort((a, b) => a.cell - b.cell), M = new Float32Array(n * 16), C = new Float32Array(n * 3), size = mesh.geometry.boundingSphere!.radius + mesh.geometry.boundingSphere!.center.length(), spans: Kind['spans'] = []; let big = 1;
      sorted.forEach(({ p, cell }, i) => {
        o.position.set(p.x, p.y, p.z); o.rotation.set(p.pitch, p.heading, p.roll); o.scale.setScalar(p.scale); o.updateMatrix(); o.matrix.toArray(M, i * 16); c.set(p.tint ?? 0xffffff); C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; big = Math.max(big, p.scale);
        const s = spans[spans.length - 1]; if (s?.cell === cell) s.z = i + 1; else spans.push({ cell, a: i, z: i + 1 });
        const q = this.cells[cell], r = size * p.scale, d = Math.hypot(p.x - q.x, p.z - q.z) + r; if (!q.r) q.y = p.y; q.r = Math.max(q.r, d, Math.abs(p.y - q.y) + r);
      });
      const make = (geo: THREE.BufferGeometry, near: boolean): THREE.InstancedMesh => { const im = new THREE.InstancedMesh(geo, g.gfx.material('prop'), n); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); im.frustumCulled = false; im.matrixAutoUpdate = false; im.name = `model:${name}${near ? '' : '_lo'}`; im.count = 0; im.visible = false; if (near) g.gfx.castShadow(im); g.gfx.reflect(im); this.root.add(im); return im; };
      const k: Kind = { hi: make(mesh.geometry, true), lo: low ? make(low.geometry, false) : null, M, C, spans, far: Math.min(1300, Math.max(260, size * big * 150)), dirty: true, tris: mesh.tris }; this.kinds.push(k); for (const s of spans) this.cells[s.cell].kinds.push(k);
    }
    if (this.missing.length) console.warn('models: not in any pack: ' + this.missing.join(', '));
  }
  /** Before drawing. cam = the main camera. */
  update(cam: THREE.PerspectiveCamera): void {
    if (!this.kinds.length) return; this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pv); const p = cam.position;
    for (const c of this.cells) {
      const d = Math.hypot(c.x - p.x, c.z - p.z) - c.r; this.sph.center.set(c.x, c.y, c.z); this.sph.radius = c.r * 1.15 + 6; const see = d < AROUND || this.fr.intersectsSphere(this.sph);
      const s = !see ? 0 : d < (c.state === 1 ? FULL + 10 : FULL) ? 1 : 2 + Math.floor(Math.max(0, d) / 100); if (s !== c.state) { c.state = s; for (const k of c.kinds) k.dirty = true; } c.d = d;
    }
    for (const k of this.kinds) if (k.dirty) { k.dirty = false; this.fill(k); }
  }
  private fill(k: Kind): void {
    let a = 0, b = 0; const hm = k.hi.instanceMatrix.array as Float32Array, hc = k.hi.instanceColor!.array as Float32Array, lm = k.lo?.instanceMatrix.array as Float32Array, lc = k.lo?.instanceColor!.array as Float32Array;
    for (const s of k.spans) { const c = this.cells[s.cell]; if (!c.state || c.d > k.far) continue; const n = s.z - s.a, lo = k.lo !== null && c.state > 1; if (lo) { lm.set(k.M.subarray(s.a * 16, s.z * 16), b * 16); lc.set(k.C.subarray(s.a * 3, s.z * 3), b * 3); b += n; } else { hm.set(k.M.subarray(s.a * 16, s.z * 16), a * 16); hc.set(k.C.subarray(s.a * 3, s.z * 3), a * 3); a += n; } }
    for (const [m, n] of [[k.hi, a], [k.lo, b]] as const) { if (!m) continue; m.count = n; m.visible = n > 0; if (n) for (const [t, w] of [[m.instanceMatrix, 16], [m.instanceColor!, 3]] as const) { t.clearUpdateRanges(); t.addUpdateRange(0, n * w); t.needsUpdate = true; } }
  }
}
