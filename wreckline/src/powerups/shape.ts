/**
 * The solid things of the power-ups. They are real objects from tools/blender/items_build.py (pack map_items.bin): a workshop magnet, a wrecking ball, a V-plow, a parcel, washing.
 * What has to fit every car is made here from the car itself: the strip of lamps that runs round its sills and bumpers, and the place on its roof where something can stand.
 */
import * as THREE from 'three';
import type { Game, PackMesh } from '../core/contracts';
import type { Vehicle } from '../core/types';
import { Kind } from '../render/kinds';

export type ItemId = 'magnet' | 'ball' | 'link' | 'plow' | 'beacon' | 'parcel' | 'late' | 'shirt' | 'jeans' | 'towel' | 'sock' | 'duck';
/** A thing by name. Without its pack (tests, a page that loads less) a small block stands in. */
export function itemGeo(g: Game, id: ItemId): THREE.BufferGeometry { const a = g.assets as Game['assets'] | undefined; return a?.has?.('it_' + id) ? a.mesh('it_' + id).geometry : block(); }
let stand: THREE.BufferGeometry | null = null;
function block(): THREE.BufferGeometry { if (stand) return stand; const g = (stand = new THREE.BoxGeometry(0.4, 0.4, 0.4)), n = g.attributes.position.count; g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(n * 4).fill(160), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(n * 4), 4)); g.setAttribute('aCol2', new THREE.BufferAttribute(new Uint8Array(n * 4), 4)); return g; }

const body = (g: Game, v: Vehicle): PackMesh | null => { const a = g.assets as Game['assets'] | undefined; return a?.has?.(v.def.model) ? a.mesh(v.def.model) : null; };
/** Parts that stick out or turn: wheels, mirrors. They do not count for the outline of a body. */ const OFF = new Set([7, 8, 10, 11, 12, 13]);

// ------------------------------------------------------------------ the roof
const roofs = new Map<string, { y: number; z: number }>();
/** Where something can stand on this car: height of the roof, and how far back its highest flat part is. Car space, metres. */
export function roofOf(g: Game, v: Vehicle): { y: number; z: number } {
  let r = roofs.get(v.def.model); if (r) return r; const m = body(g, v), H = v.def.half; if (!m) return { y: H.y * 2 + 0.3, z: 0.1 };
  const P = m.geometry.attributes.position.array, M = m.geometry.attributes.aMat.array, N = 17, z0 = -H.z * 0.45, dz = (H.z * 1.1) / N, top = new Float32Array(N); for (let i = 0; i < P.length / 3; i++) { if (OFF.has(M[i * 4 + 3]) || M[i * 4 + 3] === 19 /* a giant ice cream is no roof */ || Math.abs(P[i * 3]) > 0.34) continue; const k = Math.floor((P[i * 3 + 2] - z0) / dz); if (k >= 0 && k < N && P[i * 3 + 1] > top[k]) top[k] = P[i * 3 + 1]; }
  for (let k = 0; k < N; k++) if (!top[k]) top[k] = Math.max(top[k - 1] ?? 0, 0); let best = 0, at = N >> 1; for (let k = 1; k + 1 < N; k++) { const s = Math.min(top[k - 1], top[k], top[k + 1]) - Math.abs(k - N * 0.42) * 0.004; if (s > best) { best = s; at = k; } }
  r = { y: Math.max(top[at - 1], top[at], top[at + 1]), z: z0 + (at + 0.5) * dz }; if (!(r.y > 0.4)) r = { y: H.y * 2 + 0.3, z: 0.1 }; roofs.set(v.def.model, r); return r;
}

// ------------------------------------------------------------------ the strip of lamps
export interface Strip { rail: THREE.BufferGeometry; bulbs: THREE.BufferGeometry }
const strips = new Map<string, Strip>(), RAYS = 180, STEP = 0.112;
/** An aluminium channel with warm bulbs, following the body: along the sills low down, round the nose and the tail at the height of the bumpers, open at the wheels. It stands a finger's breadth off the paint and covers neither lamps nor plate. */
export function stripOf(g: Game, v: Vehicle): Strip {
  let s = strips.get(v.def.model); if (s) return s; const m = body(g, v), H = v.def.half, big = Math.max(1, H.z / 2.9), runs: { y: number; p: [number, number][] }[] = []; let y0 = 0.3, zF = -v.def.wheelbase / 2, zR = v.def.wheelbase / 2;
  if (m) {
    const P = m.geometry.attributes.position.array, M = m.geometry.attributes.aMat.array, I = m.mid ?? m.geometry.index!.array, piv = (m.meta.piv ?? {}) as Record<string, number[]>, W = v.def.wheelRadius * 1.2; zF = piv.wheelFL?.[2] ?? zF; zR = piv.wheelRL?.[2] ?? zR; const mid = (zF + zR) / 2;
    let low = 9; for (let i = 0; i < P.length / 3; i++) if (!OFF.has(M[i * 4 + 3]) && Math.abs(P[i * 3 + 2] - mid) < 0.4 && Math.abs(P[i * 3]) > H.x * 0.8 && P[i * 3 + 1] < low) low = P[i * 3 + 1]; if (low < 1) y0 = low + 0.06 * big;
    const T: number[] = [], top = y0 + 0.44 * big, all: { y: number; far: Float32Array }[] = []; for (let i = 0; i < I.length; i += 3) { if (OFF.has(M[I[i] * 4 + 3])) continue; const a = P[I[i] * 3 + 1], b = P[I[i + 1] * 3 + 1], c = P[I[i + 2] * 3 + 1]; if (Math.min(a, b, c) < top && Math.max(a, b, c) > y0 - 0.02) T.push(I[i], I[i + 1], I[i + 2]); }
    /** Cuts the body at height y: how far out it reaches in every direction. */ const cut = (y: number): Float32Array => {
      const far = new Float32Array(RAYS); for (let i = 0; i < T.length; i += 3) {
        let n = 0; for (let k = 0; k < 3; k++) { const a = T[i + k] * 3, b = T[i + (k + 1) % 3] * 3, ya = P[a + 1], yb = P[b + 1]; if ((ya > y) === (yb > y)) continue; const t = (y - ya) / (yb - ya); CUT[n * 2] = P[a] + (P[b] - P[a]) * t; CUT[n * 2 + 1] = P[a + 2] + (P[b + 2] - P[a + 2]) * t; n++; } if (n < 2) continue;
        const ax = CUT[0], az = CUT[1], bx = CUT[2] - ax, bz = CUT[3] - az, t0 = Math.atan2(az, ax), d0 = Math.atan2(CUT[3], CUT[2]) - t0, dt = d0 > Math.PI ? d0 - 2 * Math.PI : d0 < -Math.PI ? d0 + 2 * Math.PI : d0, k0 = Math.ceil(Math.min(t0, t0 + dt) / DA), k1 = Math.floor(Math.max(t0, t0 + dt) / DA);
        for (let k = k0; k <= k1; k++) { const c = Math.cos(k * DA), q = Math.sin(k * DA), d = c * bz - q * bx; if (Math.abs(d) < 1e-9) continue; const r = (ax * bz - az * bx) / d, j = ((k % RAYS) + RAYS) % RAYS; if (r > far[j]) far[j] = r; } }
      const out = new Float32Array(RAYS); for (let j = 0; j < RAYS; j++) { const w: number[] = []; for (let k = -3; k <= 3; k++) { const r = far[(j + k + RAYS) % RAYS]; if (r) w.push(r); } w.sort((a, b) => a - b); out[j] = w.length ? w[w.length >> 1] : 0; } return out; };
    /** Points of a cut that belong to one stretch, in their order round the car, starting after the longest gap. */ const take = (y: number, far: Float32Array, ok: (x: number, z: number) => boolean): void => {
      let from = 0; const p = (j: number): [number, number] => [Math.cos(j * DA) * far[j % RAYS], Math.sin(j * DA) * far[j % RAYS]], on = (j: number): boolean => { const [x, z] = p(j); return (x !== 0 || z !== 0) && ok(x, z); }; while (from < RAYS && on(from)) from++; let run: [number, number][] = [];
      for (let i = 0; i <= RAYS; i++) if (i < RAYS && on(from + i)) run.push(p(from + i)); else { if (run.length > 3) runs.push({ y, p: run }); run = []; } };
    /** Foot of the number plate at this end (the only bright flat thing in the middle that looks straight out), or somewhere high up. */ const plate = (d: number, most: number): number => { const C = m.geometry.attributes.aCol.array, N = m.geometry.attributes.normal.array, one = N instanceof Int16Array ? 32767 : 127; let lo = 9; for (let i = 0; i < P.length / 3; i++) if (Math.abs(P[i * 3]) < 0.32 && P[i * 3 + 2] * d > most - 0.3 && N[i * 4 + 2] * d > 0.8 * one && M[i * 4] === Kind.MATTE && Math.min(C[i * 4], C[i * 4 + 1], C[i * 4 + 2]) > 165 && P[i * 3 + 1] > 0.25 && P[i * 3 + 1] < lo) lo = P[i * 3 + 1]; return lo; };
    for (let y = y0; y < top - 0.06 * big; y += 0.065 * big) all.push({ y, far: cut(y + 0.03 * big) }); take(y0, all[0].far, (x, z) => z > zF + W && z < zR - W && Math.abs(x) > H.x * 0.6);
    for (const d of [-1, 1]) { // bumpers: the lowest height at which the body is as long as it gets
      const reach = all.map((q) => { let z = 0; for (let k = -8; k <= 8; k++) { const j = (RAYS * (d > 0 ? 0.25 : 0.75) + k) | 0; z = Math.max(z, Math.abs(Math.sin(j * DA) * q.far[j])); } return z; }), most = Math.max(...reach), c = all[reach.findIndex((z) => z > most - 0.05)]; if (most > 0.5) take(Math.min(c.y, plate(d, most) - 0.075 * big), c.far, (_x, z) => (d < 0 ? z < zF - W : z > zR + W)); }
  }
  let len = 0; for (const r of runs) for (let i = 1; i < r.p.length; i++) len += Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]);
  if (len < H.z * 1.6) { // a buggy, a tractor on stilts: no body to follow, so four straight pieces on the frame
    runs.length = 0; const y = Math.max(0.42, y0), x = H.x * 0.62, R = v.def.wheelRadius * 1.15; for (const q of [-1, 1]) { runs.push({ y, p: [[q * x, zF + R], [q * x, zR - R]] }); runs.push({ y, p: [[-x, q * H.z * 0.96], [x, q * H.z * 0.96]] }); } }
  const L = new Shape(), pos: number[] = [], nrm: number[] = [], id: number[] = [], ix: number[] = []; let count = 0; const k = big, SEC: [number, number, number][] = [[-0.012, 0.030, 0], [0.024, 0.030, 0], [0.024, 0.024, 0], [0.006, 0.020, 1], [0.006, -0.020, 1], [0.024, -0.024, 0], [0.024, -0.030, 0], [-0.012, -0.030, 0]];
  for (const { y: yr, p: raw } of runs) {
    const R = even(raw, STEP * k / 2); if (R.length < 3) continue; const out = R.map((p, i) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let x = (b[1] - a[1]) / l, z = -(b[0] - a[0]) / l; if (x * p[0] + z * p[1] < 0) { x = -x; z = -z; } return [x, z]; });
    const spot = (i: number, o: number, u: number): [number, number, number] => [R[i][0] + out[i][0] * (o * k + 0.010), yr + 0.03 * k + u * k, R[i][1] + out[i][1] * (o * k + 0.010)];
    for (let i = 0; i + 2 < R.length; i += 2) for (let e = 0; e + 1 < SEC.length; e++) L.quad(spot(i, SEC[e][0], SEC[e][1]), spot(i + 2, SEC[e][0], SEC[e][1]), spot(i + 2, SEC[e + 1][0], SEC[e + 1][1]), spot(i, SEC[e + 1][0], SEC[e + 1][1]), [out[i][0] * (e === 3 ? 1 : 0.2), e < 2 ? 1 : e > 4 ? -1 : 0, out[i][1]], SEC[e][2] && SEC[e + 1][2] ? GUTTER : ALU);
    for (let i = 1; i < R.length - 1; i += 2) { // a bulb: half a ball that looks out of the channel
      const b = pos.length / 3, c = spot(i, 0.010, 0), [ox, oz] = out[i], r = 0.024 * k, S = 7; for (let q = 0; q < 2; q++) for (let j = 0; j < S; j++) { const a = (j / S) * Math.PI * 2, co = Math.cos(q * 0.78), si = Math.sin(q * 0.78), s1 = Math.cos(a) * co, u1 = Math.sin(a) * co; const nx = -oz * s1 + ox * si, nz = ox * s1 + oz * si; pos.push(c[0] + nx * r + ox * si * r * 0.35, c[1] + u1 * r, c[2] + nz * r + oz * si * r * 0.35); nrm.push(nx, u1, nz); id.push(count); }
      pos.push(c[0] + ox * r * 1.35, c[1], c[2] + oz * r * 1.35); nrm.push(ox, 0, oz); id.push(count); for (let j = 0; j < S; j++) { const j2 = (j + 1) % S; ix.push(b + j, b + S + j2, b + j2, b + j, b + S + j, b + S + j2, b + S + j, b + S * 2, b + S + j2); } count++;
    }
  }
  const B = new THREE.BufferGeometry(); B.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); B.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3)); B.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(id), 1)); B.setIndex(ix); s = { rail: L.build(), bulbs: B }; strips.set(v.def.model, s); return s;
}
const CUT = new Float32Array(6), DA = (Math.PI * 2) / RAYS;
/** A line through these points with corners at equal distances. */
function even(p: [number, number][], step: number): [number, number][] {
  let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); const n = Math.max(2, Math.round(len / step / 2) * 2), d = len / n, out: [number, number][] = [p[0]]; let i = 1, left = d, x = p[0][0], z = p[0][1];
  while (i < p.length && out.length <= n) { const l = Math.hypot(p[i][0] - x, p[i][1] - z); if (l >= left) { const t = left / l; x += (p[i][0] - x) * t; z += (p[i][1] - z) * t; out.push([x, z]); left = d; } else { left -= l; x = p[i][0]; z = p[i][1]; i++; } } if (out.length <= n) out.push(p[p.length - 1]); return out;
}

interface Look { c: number; kind: number; gloss: number; glow: number }
const ALU: Look = { c: 0x9a9c9e, kind: Kind.MATTE, gloss: 0.6, glow: 0 }, /** The inside of the channel, lit by its bulbs. */ GUTTER: Look = { c: 0x8a5a30, kind: Kind.GLOW, gloss: 0.3, glow: 0.03 };
/** Four-cornered faces in the game's own vertex format, so they get the same light, gloss and wet reflections as everything else. */
class Shape {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private m: number[] = []; private i: number[] = [];
  /** `n` = roughly outwards: the face turns that way. */
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], L: Look): void {
    const o = this.p.length / 3, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1, s = x * n[0] + y * n[1] + z * n[2] < 0 ? -1 : 1; x *= s / l; y *= s / l; z *= s / l;
    this.p.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { this.n.push(x, y, z); this.c.push((L.c >> 16) & 255, (L.c >> 8) & 255, L.c & 255, 235); this.m.push(L.kind, Math.round(L.gloss * 255), Math.round(L.glow * 255), 0); } if (s > 0) this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); else this.i.push(o, o + 2, o + 1, o, o + 3, o + 2);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(this.m), 4));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aCol2', new THREE.BufferAttribute(new Uint8Array(n * 4), 4)); g.setIndex(this.i); return g;
  }
}
