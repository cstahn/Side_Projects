/**
 * THE VEIL: what the camera of Crash Mode cannot see through. Big signs, gantries, awnings and trestle beams have no colliders, so a
 * ray through the physics world does not find them and the picture shows only the back of a billboard. This is a coarse map (1 m cells)
 * of everything that is really drawn around one site, filled from the finished geometry, a little per frame while the guide talks.
 *   veil.load(focus, id)   start on another site (nothing to do when it is the same one)
 *   veil.work(ms)          fill for at most so many milliseconds; ready when done
 *   veil.ray(from, dir, len)   metres to the first solid cell, or -1; a last argument says which cells to look through
 *   veil.eaves(x, z)       height of the thin roof over this place (petrol stations, open halls), or -1e9
 * Set pieces are drawn apart from the city, so they have a second map: everything of them that stands, and once one has been set off only
 * what is still standing of it (a railway bridge keeps its outer spans).   veil.fallen(id) when a set piece lets go.
 */
import * as THREE from 'three';
import type { Game } from '../../core/contracts';
import type { V3 } from '../../core/types';
import { readBack } from '../../render/press';

const R = 84, W = R * 2, H = 44, /** A roof one can drive under: that many metres above the ground, that many cells at least, and most of its edge without a wall. */ EAVES = { low: 3.4, high: 8.5, least: 40, wall: 0.25 } as const, NONE = -1e9, /** Surface in a cell, in units of 0.05 m2, from which on it hides things: a neon tube does not, a board does. */ SOLID = 13, STEP = 0.62;
interface Meshish { name: string; geometry: THREE.BufferGeometry }
interface KindLike { hi: { geometry: THREE.BufferGeometry }; M: Float32Array; flat: boolean }

export class Veil {
  ready = false; /** For the debug page. */ readonly stats = { ms: 0, tris: 0, cells: 0 };
  private grid: Uint8Array | null = null; private x0 = 0; private y0 = 0; private z0 = 0; private id = ''; private job: Generator<void> | null = null;
  private near: Uint8Array | null = null; private out!: Uint8Array; private still = new Map<string, THREE.Mesh[]>(); private gone = new Set<string>(); private job2: Generator<void> | null = null; private at = { x: 0, z: 0 };
  constructor(private g: Game) {}
  load(focus: { x: number; z: number; y?: number }, id: string): void {
    const root = (this.g.world as unknown as { root?: { children: unknown[] } }).root; if (id === this.id || !root?.children.length || !this.g.gfx?.scene) return; this.id = id; this.ready = false; this.grid ??= new Uint8Array(W * W * H); this.grid.fill(0);
    const y = focus.y ?? this.g.world.groundY(focus.x, focus.z); this.x0 = focus.x - R; this.z0 = focus.z - R; this.y0 = y - 9; Object.assign(this.stats, { ms: 0, tris: 0, cells: 0 }); this.job = this.fill(); this.at.x = focus.x; this.at.z = focus.z; this.near ??= new Uint8Array(W * W * H); this.stand();
  }
  /** All set pieces stand again (a new run). */
  again(): void { if (this.gone.size) this.stand(); }
  stand(): void { if (!this.near) return; this.gone.clear(); this.still.clear(); this.job2 = this.pieces(); }
  fallen(id: string): void { if (!this.near || this.gone.has(id)) return; this.gone.add(id); this.job2 = this.pieces(); }
  work(ms: number): void { const t = performance.now(); while ((this.job || this.job2) && performance.now() - t < ms) { if (this.job) { if (this.job.next().done) { this.job = null; this.ready = true; } } else if (this.job2!.next().done) this.job2 = null; } this.stats.ms += performance.now() - t; }
  /** Is this point inside something that is drawn? */
  inside(p: V3): boolean { const G = this.grid, N = this.near, x = Math.floor(p.x - this.x0), y = Math.floor(p.y - this.y0), z = Math.floor(p.z - this.z0); return !!G && this.ready && x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < W && (G[(y * W + z) * W + x] >= SOLID || N![(y * W + z) * W + x] >= SOLID); }
  /** Underside of the roof over this place. */
  private over: Float32Array | null = null; eaves(x: number, z: number): number { const X = Math.floor(x - this.x0), Z = Math.floor(z - this.z0); return this.over && this.ready && X >= 0 && Z >= 0 && X < W && Z < W ? this.over[Z * W + X] : NONE; }
  /** Straight walk through the cells. */
  ray(o: V3, dx: number, dy: number, dz: number, len: number, through?: (x: number, y: number, z: number) => boolean): number {
    const G = this.grid, N = this.near!; if (!G || !this.ready) return -1; for (let s = 0.6; s < len; s += 0.75) { const x = Math.floor(o.x + dx * s - this.x0), y = Math.floor(o.y + dy * s - this.y0), z = Math.floor(o.z + dz * s - this.z0); if (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= W) continue; const c = (y * W + z) * W + x; if ((G[c] >= SOLID || N[c] >= SOLID) && !through?.(o.x + dx * s, o.y + dy * s, o.z + dz * s)) return s; } return -1;
  }
  private *fill(): Generator<void> {
    this.out = this.grid!;
    const w = this.g.world as unknown as { root: { children: Meshish[] }; models?: { kinds?: KindLike[] } | null }, x1 = this.x0 + W, z1 = this.z0 + W;
    for (const m of [...w.root.children]) {
      if (m.name !== 'world' || !m.geometry?.index) continue; const g = m.geometry, b = g.boundingBox; if (b && (b.max.x < this.x0 || b.min.x > x1 || b.max.z < this.z0 || b.min.z > z1)) continue; yield* this.mesh(readBack(g), null, 0); yield;
    }
    for (const k of w.models?.kinds ?? []) {
      if (k.flat) continue; for (let i = 0; i < k.M.length; i += 16) { const x = k.M[i + 12], z = k.M[i + 14]; if (x < this.x0 - 6 || x > x1 + 6 || z < this.z0 - 6 || z > z1 + 6) continue; yield* this.mesh(k.hi.geometry, k.M, i); }
    }
    yield* this.roofs();
  }
  /** Where one can stand under something thin: air from the ground up to EAVES.low, then something solid, in patches with open sides. A house has walls round it. */
  private *roofs(): Generator<void> {
    const G = this.grid!, U = (this.over ??= new Float32Array(W * W)).fill(NONE), F = new Float32Array(W * W), y0 = this.y0, full = (y: number, k: number): boolean => y >= 0 && y < H && G[y * W * W + k] >= SOLID;
    for (let z = 0; z < W; z++) { if (z % 12 === 0) yield; for (let x = 0; x < W; x++) { const k = z * W + x, g = (F[k] = this.g.world.groundY(x + this.x0 + 0.5, z + this.z0 + 0.5)) - y0, a = Math.floor(g + EAVES.low); let y = Math.ceil(g + 0.6); while (y < a && !full(y, k)) y++; if (y < a) continue; for (const b = Math.floor(g + EAVES.high); y <= b; y++) if (full(y, k)) { U[k] = y + y0; break; } } }
    const seen = new Uint8Array(W * W), step = [1, -1, W, -W], q: number[] = []; for (let s = 0; s < W * W; s++) {
      if (s % 4096 === 0) yield; if (seen[s] || U[s] === NONE) continue; q.length = 0; q.push(s); seen[s] = 1; let edge = 0, wall = 0; for (let i = 0; i < q.length; i++) for (const d of step) { const k = q[i], n = k + d; if (n < 0 || n >= W * W || (Math.abs(d) === 1 && Math.floor(n / W) !== Math.floor(k / W))) continue; if (U[n] !== NONE && Math.abs(U[n] - U[k]) <= 1.1) { if (!seen[n]) { seen[n] = 1; q.push(n); } continue; } edge++; if (full(Math.floor(F[n] + 2 - y0), n)) wall++; }
      if (q.length < EAVES.least || wall > edge * EAVES.wall) for (const k of q) U[k] = NONE;
    }
  }
  private *pieces(): Generator<void> {
    const L = (this.g.setpieces as unknown as { stages?: { p: { info: { id: string; pos: V3 } }; objs: THREE.Object3D[] }[] }).stages ?? [], M = new THREE.Matrix4(), one = new Float32Array(16); this.near!.fill(0); this.out = this.near!;
    for (const { p, objs } of L) {
      const id = p.info.id, gone = this.gone.has(id); if (Math.hypot(p.info.pos.x - this.at.x, p.info.pos.z - this.at.z) > R + 50 || (gone && (p as { state?: { s?: number } }).state?.s !== undefined)) continue; /* a wheel that rolls away hides nothing here any more */ let all = this.still.get(id); if (!all) { all = []; const add = (m: THREE.Object3D): void => { if ((m as THREE.Mesh).isMesh && (m as THREE.Mesh).geometry?.index) all!.push(m as THREE.Mesh); }; for (const o of objs) { if (!o.children.length) add(o); for (const c of o.children) c.traverseVisible(add); } this.still.set(id, all); } // the root itself may be switched off by distance
      for (const m of all) { if (gone && !m.visible) continue; const n = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1; m.updateWorldMatrix(true, false); for (let i = 0; i < n; i++) { M.copy(m.matrixWorld); if ((m as THREE.InstancedMesh).isInstancedMesh) { (m as THREE.InstancedMesh).getMatrixAt(i, TMP); M.multiply(TMP); } M.toArray(one); yield* this.mesh(m.geometry, one, 0); } }
    }
  }
  private *mesh(g: THREE.BufferGeometry, M: Float32Array | null, o: number): Generator<void> {
    const p = g.getAttribute('position'), I = g.index!, n = I.count, P = new Float32Array(9), G = this.out, x0 = this.x0, y0 = this.y0, z0 = this.z0;
    for (let i = 0; i + 2 < n; i += 3) {
      if (i % 1536 === 0) yield; for (let k = 0; k < 3; k++) { const v = I.getX(i + k); let x = p.getX(v), y = p.getY(v), z = p.getZ(v); if (M) { const a = x, b = y, c = z; x = M[o] * a + M[o + 4] * b + M[o + 8] * c + M[o + 12]; y = M[o + 1] * a + M[o + 5] * b + M[o + 9] * c + M[o + 13]; z = M[o + 2] * a + M[o + 6] * b + M[o + 10] * c + M[o + 14]; } P[k * 3] = x - x0; P[k * 3 + 1] = y - y0; P[k * 3 + 2] = z - z0; }
      if ((P[0] < 0 && P[3] < 0 && P[6] < 0) || (P[0] > W && P[3] > W && P[6] > W) || (P[2] < 0 && P[5] < 0 && P[8] < 0) || (P[2] > W && P[5] > W && P[8] > W) || (P[1] > H && P[4] > H && P[7] > H) || (P[1] < 0 && P[4] < 0 && P[7] < 0)) continue;
      const ax = P[3] - P[0], ay = P[4] - P[1], az = P[5] - P[2], bx = P[6] - P[0], by = P[7] - P[1], bz = P[8] - P[2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, twice = Math.hypot(nx, ny, nz); if (twice < 0.02) continue; if (Math.abs(ny) > twice * 0.9) { const x = (P[0] + P[3] + P[6]) / 3 + x0, z = (P[2] + P[5] + P[8]) / 3 + z0; if ((P[1] + P[4] + P[7]) / 3 + y0 < this.g.world.groundY(x, z) + 2.4) continue; } // streets and floors hide nothing, a canopy does
      this.stats.tris++; const nu = Math.min(120, Math.max(1, Math.ceil(Math.hypot(ax, ay, az) / STEP))), nv = Math.min(120, Math.max(1, Math.ceil(Math.hypot(bx, by, bz) / STEP))), area = (twice * 0.5) / (nu * nv * 0.5), add = Math.max(1, Math.min(255, Math.round(area * 20)));
      for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) { const s = (u + 0.5) / nu, t = (v + 0.5) / nv; if (s + t > 1) continue; const x = P[0] + ax * s + bx * t, y = P[1] + ay * s + by * t, z = P[2] + az * s + bz * t; if (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= W) continue; const c = (Math.floor(y) * W + Math.floor(z)) * W + Math.floor(x), was = G[c]; if (was < SOLID && was + add >= SOLID) this.stats.cells++; G[c] = Math.min(255, was + add); }
    }
  }
}
const TMP = new THREE.Matrix4();
