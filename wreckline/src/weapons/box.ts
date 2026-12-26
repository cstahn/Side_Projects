/**
 * The cardboard box on the roof and the firework rockets in it: they lean forward out of an open box, coloured heads up, so that from behind the car one can count them. The same rockets fly.
 * All of it is two draw calls (a list of boxes, a list of rockets) in the material of the street furniture, without shadows. The first thing to go when a picture gets heavy: first on the rivals, then on everybody.
 */
import * as THREE from 'three';
import type { Game } from '../core/contracts';
import type { Vehicle } from '../core/types';
import { pose } from '../powerups/art';
import { roofOf } from '../powerups/shape';
import { HALL, HALL_MIRROR } from '../render/hall';
import { Kind } from '../render/kinds';
import type { Rack } from './weapons';
import { ROCKET, type Rockets } from './rockets';

const CARS = 9, MOST = CARS * 4 + ROCKET.most, /** Beyond this a box on a roof is a few dots. */ FAR = 55;
type P3 = readonly [number, number, number];
/** Flat faces in the game's own vertex format. */
class Faces {
  p: number[] = []; n: number[] = []; c: number[] = []; m: number[] = []; i: number[] = [];
  /** Corners against the clock, seen from outside. */
  face(q: readonly P3[], col: number, gloss = 0.1, ao = 1, glow = 0): void {
    const o = this.p.length / 3, [a, b, c] = q, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
    for (const k of q) { this.p.push(k[0], k[1], k[2]); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push((col >> 16) & 255, (col >> 8) & 255, col & 255, Math.round(ao * 255)); this.m.push(glow ? Kind.GLOW : Kind.MATTE, Math.round(gloss * 255), Math.round(glow * 255), 0); } for (let k = 2; k < q.length; k++) this.i.push(o, o + k - 1, o + k);
  }
  both(q: readonly P3[], col: number, inner: number, ao = 0.6): void { this.face(q, col); this.face([...q].reverse(), inner, 0.05, ao); }
  build(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(), n = this.p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(this.m), 4)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aCol2', new THREE.BufferAttribute(new Uint8Array(n * 4), 4)); g.setIndex(this.i); return g; }
}
/** So far behind the highest place of the roof: seen from behind it hides less of the road there. */ const SET = 0.22;
/** Half width, half length and height of the box. */ const W = 0.36, L = 0.2, H = 0.13, CARD = 0xb98a56, DARK = 0x6e4f30, TAPE = 0xe6d6b0, INK = 0x3a2a1c;
function drawBox(): THREE.BufferGeometry {
  const F = new Faces(), t = 0.012, q = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): P3[] => [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]];
  F.both(q(-W, 0, L, W, H, L), CARD, DARK); F.both(q(W, 0, -L, -W, H, -L), CARD, DARK); F.both(q(W, 0, L, W, H, -L), CARD, DARK); F.both(q(-W, 0, -L, -W, H, L), CARD, DARK); F.face([[-W, 0.02, L], [W, 0.02, L], [W, 0.02, -L], [-W, 0.02, -L]], DARK, 0, 0.35);
  F.both([[-W, H, L], [W, H, L], [W * 0.97, H - 0.03, L + 0.12], [-W * 0.97, H - 0.03, L + 0.12]], 0xc79a64, 0xc79a64, 0.95); F.both([[W, H, L], [W, H, -L], [W + 0.12, H - 0.05, -L], [W + 0.12, H - 0.05, L]], 0xc79a64, 0xa97c4a, 0.9); F.both([[-W, H, -L], [-W, H, L], [-W - 0.12, H - 0.05, L], [-W - 0.12, H - 0.05, -L]], 0xc79a64, 0xa97c4a, 0.9); // the lids stand open
  F.face(q(-0.05, 0.004, L + t, 0.05, H - 0.004, L + t), TAPE, 0.35); for (const s of [-1, 1]) { const x = s * 0.21, z = L + t; for (const [r, k] of [[0.05, INK], [0.029, 0xe0632c]] as const) { const pts: P3[] = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, w = i % 2 ? r * 0.45 : r; pts.push([x + Math.cos(a) * w, H * 0.5 + Math.sin(a) * w, z + (r < 0.04 ? 0.004 : 0)]); } const c: P3 = [x, H * 0.5, z + (r < 0.04 ? 0.004 : 0)]; for (let i = 0; i < 8; i++) F.face([c, pts[i], pts[(i + 1) % 8]], k, 0.15); } } // a star is printed on it
  for (const x of [-0.2, 0.2]) F.face(q(x - 0.022, H + 0.004, -L, x + 0.022, H + 0.004, L).map(([a, , c], i) => [i === 0 || i === 3 ? x - 0.022 : x + 0.022, H * 0.62 + 0.0, i < 2 ? L + 0.02 : L + 0.021] as P3), TAPE, 0.3); return F.build();
}
/** Points along -Z, its middle at the origin. */
function drawRocket(): THREE.BufferGeometry {
  const F = new Faces(), N = 8, ring = (z: number, r: number): P3[] => Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, z] as P3; }), tube = (a: P3[], b: P3[], c: number, gloss = 0.35, glow = 0): void => { for (let i = 0; i < N; i++) { const j = (i + 1) % N; F.face([a[i], a[j], b[j], b[i]], c, gloss, 1, glow); } };
  const r = 0.062, z = [0.2, 0.12, 0.05, -0.03, -0.1], col = [0xe4572e, 0xf6ead2, 0xe4572e, 0xf6ead2]; for (let k = 0; k < 4; k++) tube(ring(z[k], r), ring(z[k + 1], r), col[k]); tube(ring(-0.1, r * 1.32), ring(-0.27, 0.004), 0x2fa58c, 0.4); F.face([...ring(-0.1, r * 1.32)].reverse(), 0x1f6f5e); F.face(ring(0.2, r * 0.9), 0x2a1c12, 0, 0.4);
  const s = 0.011, y = r + s, B = (a: number, b: number): void => { const P: P3[][] = [[[-s, y - s, a], [s, y - s, a], [s, y + s, a], [-s, y + s, a]], [[-s, y - s, b], [s, y - s, b], [s, y + s, b], [-s, y + s, b]]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; F.face([P[0][i], P[0][j], P[1][j], P[1][i]], 0xd2ae74); } F.face(P[0], 0xd2ae74); }; B(0.52, -0.02); return F.build();
}
const P = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(), O = new THREE.Vector3(), R = new THREE.Quaternion(), LEAN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.34), AHEAD = new THREE.Vector3(0, 0, -1), DIR = new THREE.Vector3(), ROLL = new THREE.Quaternion();

export class Box {
  readonly boxes: THREE.InstancedMesh; readonly rockets: THREE.InstancedMesh; private slim = 0;
  constructor(private g: Game) {
    const art = (g.powerups as unknown as { art?: { root: THREE.Group; own?(two: boolean): THREE.Material } } | null)?.art, mat = art?.own?.(false) ?? g.gfx.material('prop'); this.boxes = new THREE.InstancedMesh(drawBox(), mat, CARS); this.rockets = new THREE.InstancedMesh(drawRocket(), mat, MOST);
    for (const m of [this.boxes, this.rockets]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.name = 'weapons'; g.gfx.scene.add(m); } // not in the group of the power-ups, which a replay hides: these are on its cars as well (weapons.ts, film)
  }
  draw(alpha: number, racks: ReadonlyMap<Vehicle, Rack>, shots: Pick<Rockets, 'air'>, on: boolean): void {
    const g = this.g, load = g.gfx.load ?? 0, eye = g.gfx.camera.position; this.slim = this.shown ? 0 : load > 0.95 ? 2 : load > 0.8 ? Math.max(1, this.slim) : load < 0.7 ? 0 : Math.min(1, this.slim); let b = 0, r = 0;
    if (on) for (const [v, k] of racks) {
      if (k.def.id !== 'rockets' || b >= CARS || (this.slim > 0 && v.kind !== 'player') || this.slim > 1 || Math.hypot(v.pos.x - eye.x, v.pos.z - eye.z) > FAR || this.taken(v)) continue; const s = v.mods.scale, at = roofOf(g, v); pose(v, alpha, P, Q); O.set(0, at.y * s - 0.01, (at.z + SET) * s).applyQuaternion(Q).add(P); this.boxes.setMatrixAt(b++, M.compose(O, Q, S.setScalar(s)));
      const w = Math.min(4, k.max), gap = 0.165; for (let i = 0; i < Math.min(k.n, w) && r < MOST; i++) { O.set((((w - 1) / 2 - i) * -gap) * s, (at.y + 0.135) * s, (at.z + SET - 0.02) * s).applyQuaternion(Q).add(P); this.rockets.setMatrixAt(r++, M.compose(O, R.copy(Q).multiply(LEAN), S.setScalar(s * 1.05))); }
    }
    for (const s of shots.air) { if (r >= MOST) break; const f = (s.speed * (1 - alpha)) / 60; O.set(s.p.x - s.d.x * f, s.p.y - s.d.y * f, s.p.z - s.d.z * f); DIR.set(s.d.x, s.d.y, s.d.z); R.setFromUnitVectors(AHEAD, DIR).multiply(ROLL.setFromAxisAngle(AHEAD, s.spin + s.t * 9)); this.rockets.setMatrixAt(r++, M.compose(O, R, S.setScalar(2.1))); } // a little bigger in the air: it is gone in a second
    for (const [m, n] of [[this.boxes, b], [this.rockets, r]] as const) { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; }
  }
  /** On show, however heavy the picture; in the hall of the garage as well, which draws only what belongs to the car (render/hall.ts). */ private shown = false;
  indoors(on: boolean): void { this.shown = on; for (const m of [this.boxes, this.rockets]) m.layers.mask = on ? m.layers.mask | HALL | HALL_MIRROR : m.layers.mask & ~(HALL | HALL_MIRROR); }
  /** Something else stands on that roof: the magnet, the parcel. */
  private taken(v: Vehicle): boolean { for (const e of (this.g.powerups as unknown as { effects?: readonly { id: string; owner: Vehicle; holder?: Vehicle; over: unknown }[] }).effects ?? []) if (!e.over && ((e.id === 'lovetrap' && e.owner === v) || (e.id === 'hotpotato' && e.holder === v))) return true; return false; }
}
