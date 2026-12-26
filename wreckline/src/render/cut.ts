/**
 * CUT: a big piece of the city drawn in squares, so that a street does not pay for the houses behind the camera.
 *
 *   const c = cutUp(geometry, [all, .., fewest])     sorts the list of triangles by squares of SQUARE metres and, inside a square, from what matters far away to small things. The corners stay as they are
 *   cutHook(renderer)                                once per renderer: lets one draw call have several ranges
 *   mesh.onBeforeRender = (r, _s, cam, geo) => ranges(r, cam, geo, c, level)     sends only the squares this camera sees, whichever pass it is: picture, shadow maps, mirror, surroundings
 *
 * One piece stays one call (WEBGL_multi_draw). Without that extension the ranges are drawn one by one, and then the smallest gaps (fine detail that is not due yet) are drawn along, so that there are never more than LOOP of them.
 * The planes come from the very matrix the graphics chip cuts with (also the slanted one of the road mirror), so what is left out here would have been thrown away there: no picture changes.
 */
import * as THREE from 'three';
import { budget } from '../core/tier';

/** Side of a square in metres. */ export const SQUARE = 40;
/** Metres that flags and leaves move out of their box in a storm (midnight.ts), with a little to spare. */ const SWAY = .8;
/** Most ranges of one piece when each of them is a call of its own. Calls that change nothing else are cheap, and a filled gap costs the fine detail that lies in it. */ const LOOP = 24;

export interface Cut { /** Number of squares. */ k: number; /** Which levels there are, see cutUp. */ levels: number; /** min x, y, z, max x, y, z of every square. */ box: Float32Array; /** First index of every square. */ at: Uint32Array; /** Indices to draw per square and level. */ n: Uint32Array; /** Level of every square in the picture and in the shadow map, see fineness(). */ lod: Uint8Array; dim: Uint8Array }

/** Order along a curve that visits neighbours one after the other (Hilbert, 16 x 16), so that squares seen together are mostly one range. */
const curve = (x: number, y: number): number => { let d = 0; for (let s = 8; s > 0; s >>= 1) { const a = x & s ? 1 : 0, b = y & s ? 1 : 0; d += s * s * ((3 * a) ^ b); if (!b) { if (a) { x = 15 - x; y = 15 - y; } const t = x; x = y; y = t; } } return d; };

/** `counts` = how many indices from the start of the list each level draws, the full list first, then ever fewer (FinishedChunk). The list is written anew, in place. */
export function cutUp(g: THREE.BufferGeometry, counts: readonly number[]): Cut {
  const I = g.index!.array, P = g.attributes.position.array, L = counts.length, T = counts[0] / 3, X = new Int32Array(T), Z = new Int32Array(T); let x0 = 1e9, z0 = 1e9;
  for (let t = 0; t < T; t++) { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, x = (X[t] = Math.floor((P[a] + P[b] + P[c]) / 3 / SQUARE)), z = (Z[t] = Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / SQUARE)); if (x < x0) x0 = x; if (z < z0) z0 = z; }
  const per = new Uint32Array(256 * L), lod = new Uint8Array(T); // triangles per square and level. Level 0 of `lod` = drawn from anywhere
  for (let t = 0; t < T; t++) { let l = 0; while (l < L - 1 && t * 3 >= counts[L - 1 - l]) l++; lod[t] = l; X[t] = curve(Math.min(15, X[t] - x0), Math.min(15, Z[t] - z0)); per[X[t] * L + l]++; }
  let k = 0; const slot = new Int16Array(256).fill(-1); for (let s = 0; s < 256; s++) { let m = 0; for (let l = 0; l < L; l++) m += per[s * L + l]; if (m) slot[s] = k++; }
  const cut: Cut = { k, levels: L, box: new Float32Array(k * 6), at: new Uint32Array(k), n: new Uint32Array(k * L), lod: new Uint8Array(k), dim: new Uint8Array(k) }, to = new Uint32Array(256 * L), B = cut.box; let w = 0;
  for (let s = 0; s < 256; s++) { const q = slot[s]; if (q < 0) continue; cut.at[q] = w; const from = w; for (let l = 0; l < L; l++) { to[s * L + l] = w; w += per[s * L + l] * 3; cut.n[q * L + L - 1 - l] = w - from; } for (let e = 0; e < 3; e++) { B[q * 6 + e] = Infinity; B[q * 6 + 3 + e] = -Infinity; } }
  const old = I.slice(0, T * 3); for (let t = 0; t < T; t++) { const s = X[t], o = slot[s] * 6, d = to[s * L + lod[t]]; to[s * L + lod[t]] += 3; for (let e = 0; e < 3; e++) { const v = old[t * 3 + e]; I[d + e] = v; for (let a = 0; a < 3; a++) { const p = P[v * 3 + a]; if (p < B[o + a]) B[o + a] = p; if (p > B[o + 3 + a]) B[o + 3 + a] = p; } } }
  g.index!.needsUpdate = true; return cut;
}

// ------------------------------------------------------------------ drawing
const START = new Int32Array(1024), COUNT = new Int32Array(1024); /** Ranges waiting for the next draw call, in indices, and what they add up to. */ let waiting = 0, total = 0;
interface Multi { multiDrawElementsWEBGL(mode: number, counts: Int32Array, co: number, type: number, offs: Int32Array, oo: number, n: number): void }
const multi = (gl: WebGL2RenderingContext): Multi | null => (budget.plain ? null : (gl.getExtension('WEBGL_multi_draw') as Multi | null));
const hooked = new WeakMap<object, { multi: Multi | null }>();
/** three.js knows one range per mesh. This stands between it and the graphics chip and turns the one call for a cut piece into a call with all its ranges. */
export function cutHook(r: THREE.WebGLRenderer): void {
  const gl = r.getContext() as WebGL2RenderingContext; if (hooked.has(gl)) return; const h = { multi: multi(gl) }, one = gl.drawElements; hooked.set(gl, h);
  r.domElement?.addEventListener?.('webglcontextrestored', () => { h.multi = multi(gl); });
  gl.drawElements = function (mode: number, count: number, type: number, off: number): void {
    const n = waiting; waiting = 0; if (!n || count !== total) { one.call(gl, mode, count, type, off); return; } const b = type === gl.UNSIGNED_INT ? 4 : 2; if (!h.multi) { for (let i = 0; i < n; i++) one.call(gl, mode, COUNT[i], type, START[i] * b); return; }
    for (let i = 0; i < n; i++) START[i] *= b; h.multi.multiDrawElementsWEBGL(mode, COUNT, 0, type, START, 0, n);
  };
}
const pv = new THREE.Matrix4(), PL = new Float32Array(24); let seenBy: THREE.Camera | null = null, seenAt = -1;
/** The six planes of what this camera sees, worked out once per pass. */
function planes(r: THREE.WebGLRenderer, cam: THREE.Camera): void {
  const f = r.info.render.frame; if (cam === seenBy && f === seenAt) return; seenBy = cam; seenAt = f; const m = pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
  for (let i = 0; i < 6; i++) { const a = i >> 1, s = i & 1 ? -1 : 1; for (let c = 0; c < 4; c++) PL[i * 4 + c] = m[c * 4 + 3] + s * m[c * 4 + a]; PL[i * 4 + 3] += SWAY * Math.hypot(PL[i * 4], PL[i * 4 + 1], PL[i * 4 + 2]); }
}
/** Is any of this box in front of every plane? */
export const inside = (B: ArrayLike<number>, o: number): boolean => { for (let i = 0; i < 24; i += 4) { const a = PL[i], b = PL[i + 1], c = PL[i + 2]; if (a * (a > 0 ? B[o + 3] : B[o]) + b * (b > 0 ? B[o + 4] : B[o + 1]) + c * (c > 0 ? B[o + 5] : B[o + 2]) + PL[i + 3] < 0) return false; } return true; };
/**
 * How fine every square is drawn from here: the first of `steps` (metres) that reaches its edge, with ten metres of patience before it gets finer again. A road seen from a crane is as far away as one down the street.
 * `k` stretches distances (slower phones, full pictures). In the shadow map: level `dark` within 30 m, the coarsest beyond. 
 */
export function fineness(c: Cut, p: { x: number; y: number; z: number }, steps: readonly number[], k: number, dark: number): void {
  const B = c.box, N = steps.length; for (let q = 0, o = 0; q < c.k; q++, o += 6) {
    const x = Math.max(B[o] - p.x, 0, p.x - B[o + 3]), y = Math.max(0, p.y - B[o + 4]), z = Math.max(B[o + 2] - p.z, 0, p.z - B[o + 5]), d = Math.sqrt(x * x + z * z), e = Math.sqrt(d * d + y * y) * k; let l = 0; while (l < N && e > steps[l]) l++; if (l < c.lod[q] && e > steps[l] - 10) l++; c.lod[q] = l; c.dim[q] = d < 30 ? dark : c.levels - 1;
  }
}
/** Ranges for the next draw, in the order of the list: begin, add them one by one, done. */
let n = 0, sum = 0; const begin = (): void => { n = sum = waiting = 0; };
const add = (a: number, m: number): void => { if (n && a === START[n - 1] + COUNT[n - 1]) { COUNT[n - 1] += m; sum += m; } else if (n < START.length) { START[n] = a; COUNT[n++] = m; sum += m; } };
function done(r: THREE.WebGLRenderer, geo: THREE.BufferGeometry, fill: boolean): void {
  const gl = hooked.get(r.getContext()); if (!n) { geo.setDrawRange(1, -1); return; } // nothing of it to be seen: three.js skips it
  if (gl && !gl.multi && fill) while (n > LOOP) { let b = 1, g = Infinity; for (let i = 1; i < n; i++) { const d = START[i] - START[i - 1] - COUNT[i - 1]; if (d < g) { g = d; b = i; } } COUNT[b - 1] = START[b] + COUNT[b] - START[b - 1]; sum += g; for (let i = b + 1; i < n; i++) { START[i - 1] = START[i]; COUNT[i - 1] = COUNT[i]; } n--; }
  if (n === 1) { geo.setDrawRange(START[0], COUNT[0]); return; }
  if (!gl) { const a = START[0]; geo.setDrawRange(a, START[n - 1] + COUNT[n - 1] - a); return; } // somebody else's renderer: everything in between as well
  geo.setDrawRange(0, sum); waiting = n; total = sum; // the number is right for the counters, the places are in START
}
/** Puts together what this camera sees of a cut piece, just before it is drawn. `level` = index into the counts it was cut with, for all squares or one by one. `fill` = without the extension gaps may be drawn along (not when something else lies in them). */
export function ranges(r: THREE.WebGLRenderer, cam: THREE.Camera, geo: THREE.BufferGeometry, c: Cut, level: number | Uint8Array, fill = true): void {
  planes(r, cam); begin(); const L = c.levels, each = typeof level === 'number' ? null : level;
  for (let q = 0; q < c.k; q++) { const m = c.n[q * L + (each ? each[q] : level as number)]; if (m && inside(c.box, q * 6)) add(c.at[q], m); } done(r, geo, fill);
}

// ------------------------------------------------------------------ a car: the half of it that faces away
/**
 * The full body of a car has 40,000 triangles, and the graphics chip throws away the half that shows its back, after all its corners were worked out. Seen from the car the camera hardly moves, so a list of those that
 * could show their front to an eye within SLACK metres holds for a while: 60 to 65 % of them. Wheels turn and are always in it, and so is every other part that is not where it was made (an open door). No dot changes.
 */
export interface Planes { /** Direction (32767 = 1) and distance (in millimetres) of every triangle, four numbers each. */ p: Int16Array; part: Uint8Array }
const SLACK = .4, ONE = 32767, MM = 1000;
export function planesOf(I: ArrayLike<number>, first: number, count: number, P: ArrayLike<number>, partOf: (v: number) => number, old?: Planes): Planes {
  const T = count / 3, o = { p: new Int16Array(T * 4), part: old?.part ?? new Uint8Array(T) }, p = o.p; for (let t = 0; t < T; t++) {
    const i = first + t * 3, a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z);
    if (l > 1e-12) { p[t * 4] = Math.round((x / l) * ONE); p[t * 4 + 1] = Math.round((y / l) * ONE); p[t * 4 + 2] = Math.round((z / l) * ONE); p[t * 4 + 3] = Math.max(-ONE, Math.min(ONE, Math.floor(((x * P[a] + y * P[a + 1] + z * P[a + 2]) / l) * MM))); } /* else four zeros: too thin to say, always drawn */ if (!old) o.part[t] = partOf(I[i]);
  } return o;
}
const EYE = new THREE.Vector3(), WM = new THREE.Matrix4();
export class Front {
  index: THREE.BufferAttribute = null!; /** Solid triangles in the list, times three. */ solid = 0; private from: Planes | null = null; private at = new THREE.Vector3(1e9, 0, 0); private moved = 0; private age = 99;
  constructor(private kind: Uint16ArrayConstructor | Uint32ArrayConstructor) {}
  /** Brings the list up to date for this camera. `I` from `first` on = the solid ones and then `panes` more, which go to the end. parts = matrices of the moving parts, as the shader has them. false = things move too fast, draw everything. */
  see(cam: THREE.Camera, world: THREE.Matrix4, parts: Float32Array, P: Planes, I: ArrayLike<number>, first: number, panes: number): boolean {
    EYE.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(WM.copy(world).invert()); let m = 0x3c00 /* the four wheels */; for (let q = 0, o = 0; o < parts.length; q++, o += 16) { let d = 0; for (let e = 0; e < 15; e++) d += Math.abs(parts[o + e] - (e % 5 ? 0 : 1)); if (d > 1e-4) m |= 1 << q; }
    this.age++; if (P !== this.from) { this.from = P; this.at.x = 1e9; this.age = 99; const room = P.part.length * 3 + panes; if (!this.index || this.index.count < room) this.index = new THREE.BufferAttribute(new this.kind(room), 1).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute; } /* another step, or new dents */ if (m === this.moved && this.at.distanceToSquared(EYE) < SLACK * SLACK * .9) return true; if (this.age < 4) return false; this.age = 0; this.at.copy(EYE); this.moved = m;
    const T = P.part.length, p = P.p, part = P.part, O = this.index.array, x = EYE.x, y = EYE.y, z = EYE.z, K = ONE / MM, S = -SLACK * ONE; let w = 0; for (let t = 0, o = 0, i = first; t < T; t++, o += 4, i += 3) if (p[o] * x + p[o + 1] * y + p[o + 2] * z - p[o + 3] * K > S || (m >>> part[t]) & 1) { O[w++] = I[i]; O[w++] = I[i + 1]; O[w++] = I[i + 2]; }
    this.solid = w; for (let i = first + T * 3, e = i + panes; i < e; i++) O[w++] = I[i]; this.index.clearUpdateRanges(); this.index.addUpdateRange(0, w); this.index.needsUpdate = true; return true;
  }
}
