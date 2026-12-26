/**
 * WHAT STANDS IN FRONT OF THE LENS of the replay, at any note of the tape. One ray through the physics world does not know it: the roof of a filling station and the back of a big sign have
 * no colliders, and what fell, drove or broke stands somewhere else now than it did then. So a look goes past four things:
 *   the city     houses and walls by a ray of the physics; everything that is only painted by the veil of Crash Mode (modes/crash/veil.ts: a coarse map of all that is drawn round the site)
 *   the street   furniture that still stands by the same ray, big things that broke later as a box in their old place
 *   the cars     as boxes where the tape has them, buses first of all
 *   the giants   set pieces that were set off: every moving part as a box where the tape has it. Whole ones have colliders
 * Only for the cut of the film, before it begins. Nothing here is asked while a picture is drawn.
 */
import * as THREE from 'three';
import type { V3 } from '../core/types';
import { Layer } from '../core/contracts';
import type { WreckGame } from '../game';
import type { Veil } from '../modes/crash/veil';
import { AT, CARS, FRAMES, NONE, type Tape } from './tape';

/** Metres: what is nearer to the lens than this hides the picture. */ export const NEAR = 8;
/** A block in the world: its middle, three directions, half its size along each. */
interface Box { x: number; y: number; z: number; a: number[]; h: number[]; r: number; id: string }
const V = (): V3 => ({ x: 0, y: 0, z: 0 }), M = new THREE.Matrix4(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), C = new THREE.Vector3();
function box(m: THREE.Matrix4, lo: V3, hi: V3, id: string): Box {
  const e = m.elements, h = [(hi.x - lo.x) / 2, (hi.y - lo.y) / 2, (hi.z - lo.z) / 2], a: number[] = []; C.set((hi.x + lo.x) / 2, (hi.y + lo.y) / 2, (hi.z + lo.z) / 2).applyMatrix4(m); for (let c = 0; c < 3; c++) { const l = Math.hypot(e[c * 4], e[c * 4 + 1], e[c * 4 + 2]) || 1; h[c] *= l; a.push(e[c * 4] / l, e[c * 4 + 1] / l, e[c * 4 + 2] / l); } return { x: C.x, y: C.y, z: C.z, a, h, r: Math.hypot(h[0], h[1], h[2]), id };
}
/** Metres to a block along a ray, or -1. */
function meets(b: Box, o: V3, d: V3, len: number): number {
  const X = b.x - o.x, Y = b.y - o.y, Z = b.z - o.z, t = X * d.x + Y * d.y + Z * d.z; if (t < -b.r || t > len + b.r || X * X + Y * Y + Z * Z - t * t > b.r * b.r) return -1; let t0 = 0, t1 = len;
  for (let c = 0; c < 3; c++) { const i = c * 3, e = X * b.a[i] + Y * b.a[i + 1] + Z * b.a[i + 2], f = d.x * b.a[i] + d.y * b.a[i + 1] + d.z * b.a[i + 2], h = b.h[c]; if (Math.abs(f) < 1e-6) { if (Math.abs(e) > h) return -1; continue; } const p = (e - h) / f, q = (e + h) / f; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t0 > t1) return -1; } return t0;
}

export class Sight {
  private cars = new Map<number, Box[]>(); private falls = new Map<number, Box[]>(); private veil: Veil | null = null; private fired = new Map<string, number>(); private broke: { f: number; b: Box }[] = []; private first = Infinity; private d = V(); private o = V();
  /** set = puts the set pieces where they were at a note (Replay.giants); moved = does this node move on the tape at all? */
  constructor(private g: WreckGame, private tape: Tape, private set: (f: number) => void, private moved: (node: number) => boolean) {}
  /** A new film. */
  load(): void {
    this.drop(); const g = this.g as any, T = this.tape; for (const n of T.heard) { if (n.kind === 'setPieceFired') { if (!this.fired.has(n.s)) this.fired.set(n.s, n.f); this.first = Math.min(this.first, n.f); } }
    const v = g.modes?.view?.mode === 'pileup' ? (g.modes.rules?.pileup?.director?.veil as Veil | undefined) : undefined; if (v) { v.work(120); if (v.ready) this.veil = v; }
    const p = g.props; if (p?.kinds && p.pos) for (let i = Math.max(0, T.gones - T.gone.length); i < T.gones; i++) { const k = T.gone[i % T.gone.length], h = p.kinds[p.type[k]]?.def.half as V3 | undefined, s = p.size[k]; if (!h || h.y * s < .9 || Math.max(h.x, h.z) * s < .7) continue; /* a post or a bin hides nothing */ M.compose(P.fromArray(p.pos, k * 4), Q.setFromAxisAngle(S.set(0, 1, 0), p.pos[k * 4 + 3]), S.set(s, s, s)); const H = (g.houses?.all as { from: number; to: number; info: { id: number } }[] | undefined)?.find((q) => k >= q.from && k < q.to); this.broke.push({ f: T.goneF[i % T.gone.length], b: box(M, { x: -h.x, y: 0, z: -h.z }, { x: h.x, y: h.y * 2, z: h.z }, H ? 'house:' + H.info.id : '') }); }
  }
  /** Something was set off on this tape. */ get fallen(): boolean { return this.first < Infinity; }
  drop(): void { this.cars.clear(); this.falls.clear(); this.fired.clear(); this.broke.length = 0; this.veil = null; this.first = Infinity; }

  private traffic(f: number): Box[] {
    let L = this.cars.get(f); if (L) return L; this.cars.set(f, (L = [])); const T = this.tape, i = (f % FRAMES) * CARS; for (let s = 0; s < CARS; s++) {
      const a = i + s, w = T.who[a], A = w === NONE ? null : T.actors[w]; if (!A || A.kind === 'player') continue; const o = a * AT.CF, q = a * AT.CI, h = A.def.half, y = (A.v as unknown as { geom?: { clear: number } }).geom?.clear ?? .25; M.compose(P.set(T.cf[o], T.cf[o + 1], T.cf[o + 2]), Q.set(T.ci[q], T.ci[q + 1], T.ci[q + 2], T.ci[q + 3]).normalize(), S.set(1, 1, 1)); L.push(box(M, { x: -h.x, y, z: -h.z }, { x: h.x, y: y + h.y * 2, z: h.z }, 'car'));
    } return L;
  }
  /** The parts of what has been set off. Before that they all stand still. */
  private giants(f: number): Box[] {
    if (this.first === Infinity) return []; const at = f < this.first ? -1 : Math.floor(f / 5) * 5; const shown = (o: THREE.Object3D | null): boolean => { for (; o; o = o.parent) if (!o.visible && o.parent !== this.g.gfx.scene) return false; return true; }; let L = this.falls.get(at); if (L) return L; this.falls.set(at, (L = [])); this.set(at < 0 ? this.first - 1 : at); this.tape.nodes.forEach((n, k) => {
      const m = n.o as THREE.InstancedMesh, id = n.stage.p.info.id; if (!m.isMesh || !shown(m) || !m.geometry || (m.isInstancedMesh && n.at < 0) || !this.fired.has(id) || !this.moves(k)) return; m.updateWorldMatrix(true, false); if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox!; M.copy(m.matrixWorld); if (n.at >= 0) M.multiply(new THREE.Matrix4().fromArray(m.instanceMatrix.array as Float32Array, n.at * 16)); if (b.isEmpty()) return; L!.push(box(M, b.min, b.max, id)); }); return L;
  }
  /** This node or one of the groups it hangs in is on the tape. */
  private moves(k: number): boolean { const N = this.tape.nodes; for (let o: THREE.Object3D | null = N[k].o; o; o = o.parent) for (let i = 0; i < N.length; i++) if (N[i].o === o && this.moved(i)) return true; return false; }
  /** A wheel or the outline of a whole crane is a block full of air. */
  private static airy(b: Box): boolean { const h = [...b.h].sort((x, y) => x - y); return h[1] > 7; }

  /** Where a set piece is at a note: its middle, and how big it is round it. Null = the tape has nothing of it. */
  fall(id: string, f: number, by: V3): { p: V3; r: number } | null {
    const near = (b: Box, r: number): boolean => Math.hypot(b.x - by.x, b.z - by.z) < r && Math.abs(b.y - by.y) < 90, all = this.giants(f).filter((b) => b.id === id && b.r > 1.5), B = all.some((b) => near(b, 38)) ? all.filter((b) => near(b, 38)) /* not the lid that flew into the sea, nor what waits somewhere under the ground */ : all.filter((b) => near(b, 150)); if (!B.length) return null; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const b of B) { const c = [b.x, b.y, b.z]; for (let k = 0; k < 3; k++) { const e = Math.abs(b.a[k]) * b.h[0] + Math.abs(b.a[k + 3]) * b.h[1] + Math.abs(b.a[k + 6]) * b.h[2]; lo[k] = Math.min(lo[k], c[k] - e); hi[k] = Math.max(hi[k], c[k] + e); } } return { p: { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2 }, r: Math.max((hi[1] - lo[1]) / 2, Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) * .28) /* the picture is twice as wide as high */ };
  }

  /** Metres to the first thing on the way, or -1. at = what the picture is about: the floor under it and the cars round it are the picture and hide nothing, neither does the giant `but`. street = also what stands on the pavement and is thin. */
  ray(o: V3, d: V3, len: number, f: number, at: V3, but = '', street = true): number {
    const g = this.g, h = g.physics.ray(o, d, len, Layer.WORLD | Layer.SETPIECE | (street ? Layer.PROP : 0)), gone = h?.ref?.kind === 'setpiece' && this.fired.has(h.ref.id), floor = h && h.normal.y > .7 && (h.point.y < at.y + 1.5 || h.point.y < g.world.groundY(h.point.x, h.point.z) + 2.4); let best = h && !gone && !floor ? h.dist : len + 1;
    if (gone) { const w = g.physics.ray(o, d, len, Layer.WORLD); /* the collider lies where it fell */ if (w && !(w.normal.y > .7 && w.point.y < at.y + 1.5)) best = w.dist; }
    if (this.veil) { const v = this.veil.ray(o, d.x, d.y, d.z, Math.min(len, best), (_x, y) => y < at.y + .5); if (v >= 0) best = Math.min(best, v); }
    for (const q of this.broke) if (f < q.f && !(but && q.b.id === but) /* its own walls hide no falling house */) { const t = meets(q.b, o, d, best); if (t >= 0) best = Math.min(best, t); }
    for (const b of this.traffic(f)) { if (Math.hypot(b.x - at.x, b.z - at.z) < b.r + 2) continue; const t = meets(b, o, d, best); if (t >= 0) best = Math.min(best, t); }
    for (const b of this.giants(f)) { if (b.id === but || Sight.airy(b)) continue; const t = meets(b, o, d, best); if (t >= 0) best = Math.min(best, t); }
    return best <= len ? best : -1;
  }
  /** Share of the picture that something nearer than NEAR stands in front of: a few rays all over it. */
  cover(p: V3, at: V3, fov: number, aspect: number, f: number, but = '', nx = 5, ny = 3): number {
    let x = at.x - p.x, y = at.y - p.y, z = at.z - p.z; const l = Math.hypot(x, y, z) || 1, h = Math.hypot(x, z) || 1, t = Math.tan(fov * Math.PI / 360), d = this.d, o = this.o; x /= l; y /= l; z /= l; const rx = -z * l / h, rz = x * l / h, ux = -rz * y, uy = rz * x - rx * z, uz = rx * y; let n = 0; o.x = p.x; o.y = p.y; o.z = p.z;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = (((i + .5) / nx) * 2 - 1) * t * aspect, b = (((j + (i & 1 ? .75 : .25)) / ny) * 2 - 1) * t /* every other column half a step higher: a beam across the whole picture lay between the rows and nobody saw it */; d.x = x + rx * a + ux * b; d.y = y + uy * b; d.z = z + rz * a + uz * b; const k = Math.hypot(d.x, d.y, d.z); d.x /= k; d.y /= k; d.z /= k; if (this.ray(o, d, NEAR, f, at, but) >= 0) n++; } return n / (nx * ny);
  }
}
