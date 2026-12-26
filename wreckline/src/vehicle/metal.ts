/**
 * How the body of a car gives way.
 *
 *  - `shapeOf(model)` looks at a body once: which of its pieces are sheet metal and trim that bend, which are stiff (crash bar, lamps, engine, exhaust, seats, brakes) and move as a whole,
 *    how fine its triangles are at every place, and where wheels, panes and lamps keep the metal calm.
 *  - `Metal` is one bent body: `dent()` presses corners in, `settle()` works out the light on what has moved, `restore()` makes it new.
 *
 *  - `sag()` breaks the back of a bus or a lorry: the middle goes down between the axles.
 *
 * A hard blow does not leave a bowl but moves the whole end of the car: it reaches further across the car than into it and its middle gives way as one (`WIDE`), what lies above it comes down with it. Folds run round the hit
 * (`RING`), their length and place drift from spot to spot, and a few long ones cross them, so there is no pattern.
 *
 * Rules that always hold (tests/vehicle-metal.test.ts): metal goes towards the middle of the car, never away from it (a fold may stand up to BULGE proud beside its crease); folds stay near the hit and
 * do not add up from hit to hit; nothing goes through a wheel; stiff pieces keep their shape. Where triangles are large the folds are longer or there are none: one bent triangle alone looks like foil.
 */
import type { Dent } from '../core/types';
import { clamp, clamp01, smooth } from '../core/math';
import { Kind } from '../render/kinds';

/** Metres a fold may stand proud of the untouched body. */ export const BULGE = 0.02;
/** Three sets of folds that cross at odd angles: direction, folds per metre, share. Sheet metal keeps flat faces and gets sharp lines between them. */
const FOLD = [[.80, .33, .50, 1.5, .52], [-.55, .62, .56, 2.6, .34], [.28, -.74, .61, 5.6, .14]] as const;
/** The folds that run round a hit: per metre, and how much of all folds they are. */ const RING = 2.5, ROUND = .62;
/** So close to the middle plane of the car (sideways, up, along) metal gives way less and less: both sides never fold into each other. */ const CORE = [.42, .34, .7] as const;
const DOOR_L = 5, DOOR_R = 6, WHEEL = 10, GLASS_L = 16, GLASS_RT = 17;

/** A stiff piece: its corners, middle, the ones it is weighed by. lag 1 = it sits inside and yields until nothing in front of it is pushed through it; 0 = lamps, handles and mirrors sit on the skin and go where it goes (`anchor` = corners of the skin under it, about `mid`); -1 = plates and badges lie flat on the skin and never sink into it. */
interface Stiff { v: Uint32Array; c: [number, number, number]; r: number; probe: Uint32Array; inv: Float64Array | null; lag: number; anchor: Uint32Array; mid: [number, number, number]; hold: Float64Array | null; /** It reaches across the car (dashboard, crash bar, engine bay), so far to either side; else 0. A hit from the side cannot shift it, it makes it shorter. */ wide: number; /** The same from front to back: floors, exhausts, handrails. */ long: number }
export interface Shape {
  /** Corners. */ n: number; rest: Float32Array; restN: Int8Array | Int16Array | Float32Array; stride: number;
  /** 0 = bends, 1 = held (wheels, hubs, brakes), else stiff piece k - 2. */ role: Uint16Array; stiff: Stiff[];
  /** The folds that cross a dent at every corner, -127..127; 0 where they would show single triangles or run through lamps and glass. */ wave: Int8Array;
  /** The same two rules for the folds round a hit, 0..255. */ give: Uint8Array; /** How far their place has drifted here, in 127ths of a fold. */ drift: Int8Array;
  /** Triangles, and the group of every corner: same place, same direction, same piece = one smooth surface. */ index: ArrayLike<number>; group: Uint32Array; groups: number; g0: Float32Array;
  /** Wheels: middle x (outside positive), y, z, radius, inner and outer side; for front/rear and left/right alike. */ wheels: { y: number; z: number; r: number; x0: number; x1: number }[];
  /** Height of the middle of the car. */ mid: number; /** How much longer than usual the folds of this body are. */ len: number;
  /** Panes that hang in a door: index = door part, corners. `tied` = they turn with it; else the pane reaches far beyond the door and breaks when it opens. */ panes: { door: number; glass: number; tied: boolean; v: Uint32Array }[];
  /** What the numbers were, for tests and tools. */ info: { edge: number; pieces: { part: number; role: 'soft' | 'stiff' | 'held'; kinds: number; share: number; size: number; tris: number; c: number[] }[] };
}

const known = new WeakMap<object, Shape>(); /** Worked out again when somebody drives this body again. */ export const forgetShape = (m: object): void => { known.delete(m); };
/** One fold after the other, -1..1: a long flank, a short one and a sharp line where they meet. */
const zig = (t: number): number => { t -= Math.floor(t); return t < .38 ? t / .38 * 2 - 1 : 1 - (t - .38) / .62 * 2; };
/** Slow and without a period one could see, -1..1: how far the folds are shifted at a place. */
const drifting = (x: number, y: number, z: number): number => .42 * Math.sin(x * 3.1 + y * 4.3 + .7) + .34 * Math.sin(z * 2.7 - y * 3.9 + x * 1.7) + .24 * Math.sin(z * 6.1 + x * 5.3 - y * 2.9 + 2.1);
/** The folds of a plain body without any further knowledge. `len` = how much longer than usual they are. */
const foldAt = (x: number, y: number, z: number, len: number, edge: number, drift: number): number => {
  const place = 1 + .55 * Math.sin(x * 2.3 - z * 1.9 + y * 3.1 + 1.3); let c = 0; // here twice as long as there
  for (const [dx, dy, dz, f0, a] of FOLD) { const f = f0 / len; c += a * zig((x * dx + y * dy + z * dz) * f + drift * .62 * place + drift * drift * .3) * (f0 > 5 ? 1 - smooth(.05, .075, edge) : 1 - smooth(.30, .62, edge * f)); }
  return clamp(c * (.62 + .38 * place), -1, 1);
};

export interface BodyData { rest: Float32Array; restN: Int8Array | Int16Array | Float32Array; stride: number; /** kind, gloss, glow, part of every corner. */ mat: ArrayLike<number>; index: ArrayLike<number> }
// The loops over all corners stand on their own: a browser makes a small function fast after its first body, a long one never.
/** Numbers the places where corners sit (corners at one place get the same number). Returns how many there are. */
function weldUp(P: Float32Array, weld: Int32Array): number {
  const n = weld.length; let size = 1, places = 0; while (size < n * 2) size *= 2; const table = new Int32Array(size).fill(-1), next = new Int32Array(n), Q = new Int32Array(n * 3);
  for (let i = 0, o = 0; i < n; i++, o += 3) { const x = (Q[o] = Math.round(P[o] * 5e3)), y = (Q[o + 1] = Math.round(P[o + 1] * 5e3)), z = (Q[o + 2] = Math.round(P[o + 2] * 5e3)), h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1); let j = table[h]; while (j >= 0 && (Q[j * 3] !== x || Q[j * 3 + 1] !== y || Q[j * 3 + 2] !== z)) j = next[j]; if (j >= 0) weld[i] = weld[j]; else { next[i] = table[h]; table[h] = i; weld[i] = places++; } }
  return places;
}
function root(U: Int32Array, i: number): number { while (U[i] !== i) { U[i] = U[U[i]]; i = U[i]; } return i; }
/** Corners that hang together through triangles or sit at one place in the same part have the same root(). */
function join(I: ArrayLike<number>, A: ArrayLike<number>, weld: Int32Array, places: number): Int32Array {
  const n = weld.length, U = new Int32Array(n), at = new Int32Array(places).fill(-1); for (let i = 0; i < n; i++) U[i] = i;
  for (let i = 0; i < n; i++) { const w = weld[i], j = at[w]; if (j < 0) at[w] = i; else if (A[j * 4 + 3] === A[i * 4 + 3]) U[root(U, i)] = root(U, j); } for (let t = 0; t < I.length; t += 3) { const a = root(U, I[t]); U[root(U, I[t + 1])] = a; U[root(U, I[t + 2])] = a; } return U;
}
/** Marks the small cubes (side q) the skin runs through, and adds up area and length of its triangles on the coarse grid (side G). Returns both sums. */
function skinField(P: Float32Array, I: ArrayLike<number>, piece: Int32Array, skin: boolean[], lo: number[], cube: Uint8Array, X: number, Y: number, q: number, gA: Float32Array, gL: Float32Array, gx: number, gy: number, G: number): [number, number] {
  const [x0, y0, z0] = lo; let sumA = 0, sumL = 0; for (let i = 0, o = 0; i < piece.length; i++, o += 3) if (skin[piece[i]]) cube[(Math.floor((P[o] - x0) / q) + 1) + X * (Math.floor((P[o + 1] - y0) / q) + 1 + Y * (Math.floor((P[o + 2] - z0) / q) + 1))] = 1;
  for (let t = 0; t < I.length; t += 3) {
    const i0 = I[t], a = i0 * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; if (!skin[piece[i0]]) continue; const ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az, wx = ux - vx, wy = uy - vy, wz = uz - vz;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, area = Math.sqrt(nx * nx + ny * ny + nz * nz) / 2, len = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz)), m = Math.min(9, Math.ceil(len / .075)); sumA += area; sumL += area * len;
    if (m < 2) { const g = Math.round((ax - x0) / G) + gx * (Math.round((ay - y0) / G) + gy * Math.round((az - z0) / G)); gA[g] += area; gL[g] += area * len; continue; } const share = area / ((m + 1) * (m + 2) / 2);
    for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) { const s = i / m, r = j / m, x = ax + ux * s + vx * r - x0, y = ay + uy * s + vy * r - y0, z = az + uz * s + vz * r - z0, g = Math.round(x / G) + gx * (Math.round(y / G) + gy * Math.round(z / G)); cube[(Math.floor(x / q) + 1) + X * (Math.floor(y / q) + 1 + Y * (Math.floor(z / q) + 1))] = 1; gA[g] += share; gL[g] += share * len; }
  }
  return [sumA, sumL];
}
/** The corner of the skin nearest to the one whose numbers start at P[o], no further than a cube (H) away; -1 = none. */
function nearest(P: Float32Array, o: number, lo: number[], H: number, hx: number, hy: number, hz: number, nest: Int32Array, chain: Int32Array): number {
  const X = P[o], Y = P[o + 1], Z = P[o + 2], gx = Math.floor((X - lo[0]) / H), gy = Math.floor((Y - lo[1]) / H), gz = Math.floor((Z - lo[2]) / H); let best = -1, bd = H * H;
  for (let z = Math.max(0, gz - 1); z <= Math.min(hz - 1, gz + 1); z++) for (let y = Math.max(0, gy - 1); y <= Math.min(hy - 1, gy + 1); y++) for (let x = Math.max(0, gx - 1); x <= Math.min(hx - 1, gx + 1); x++) for (let j = nest[x + hx * (y + hy * z)]; j >= 0; j = chain[j]) { const a = P[j * 3] - X, b = P[j * 3 + 1] - Y, c = P[j * 3 + 2] - Z, q = a * a + b * b + c * c; if (q < bd) { bd = q; best = j; } }
  return best;
}
/** The folds at every corner that bends: long ones or none where triangles are large, faint ones near lamps, panes and plates (C). */
function waves(P: Float32Array, weld: Int32Array, places: number, role: Uint16Array, lo: number[], A: Float32Array, L: Float32Array, C: Float32Array, gx: number, gy: number, gz: number, G: number, len: number, edge: number): [Int8Array, Uint8Array, Int8Array] {
  const n = weld.length, wave = new Int8Array(n), give = new Uint8Array(n), drift = new Int8Array(n), known = new Int32Array(places).fill(-1);
  for (let i = 0; i < n; i++) {
    if (role[i]) continue; const w = weld[i], j = known[w]; if (j >= 0) { wave[i] = wave[j]; give[i] = give[j]; drift[i] = drift[j]; continue; } known[w] = i; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], fx = clamp((x - lo[0]) / G, 0, gx - 1.001), fy = clamp((y - lo[1]) / G, 0, gy - 1.001), fz = clamp((z - lo[2]) / G, 0, gz - 1.001), ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), g = ix + gx * (iy + gy * iz), tx = fx - ix, ty = fy - iy, tz = fz - iz; let a = 0, l = 0, c = 0;
    for (let k = 0; k < 8; k++) { const o = g + (k & 1) + gx * ((k >> 1 & 1) + gy * (k >> 2)), v = (k & 1 ? tx : 1 - tx) * (k & 2 ? ty : 1 - ty) * (k & 4 ? tz : 1 - tz); a += A[o] * v; l += L[o] * v; c += C[o] * v; }
    const e = a > 1e-6 ? l / a : edge, calm = 1 - .8 * smooth(.12, .7, c), q = drifting(x, y, z); wave[i] = Math.round(foldAt(x, y, z, len, e, q) * calm * 127); give[i] = Math.round((1 - smooth(.30, .62, e * RING / len)) * calm * (.55 + .45 * Math.abs(q)) * 255); drift[i] = Math.round(q * 127);
  }
  return [wave, give, drift];
}
/** Corners at one place that look the same way and hang together share the light: one group. Returns how many groups there are. */
function surfaces(N: ArrayLike<number>, ns: number, nk: number, weld: Int32Array, places: number, piece: Int32Array, group: Uint32Array): number {
  const n = weld.length, more = new Int32Array(n).fill(-1), head = new Int32Array(places).fill(-1), same = .985 / (nk * nk); let groups = 0;
  for (let i = 0; i < n; i++) { const w = weld[i], a = i * ns, x = N[a], y = N[a + 1], z = N[a + 2]; let j = head[w]; while (j >= 0) { const b = j * ns; if (piece[j] === piece[i] && x * N[b] + y * N[b + 1] + z * N[b + 2] > same) break; j = more[j]; } if (j >= 0) group[i] = group[j]; else { group[i] = groups++; more[i] = head[w]; head[w] = i; } } return groups;
}
/** Look a body over, once: about 30 ms for 35,000 corners on a computer, so it is done behind the loading bar (view.ts, prime). */
export function shapeOf(key: object, B: BodyData): Shape {
  let S = known.get(key); if (S) return S; const { rest: P, restN: N, stride: ns, mat: A, index: I } = B, n = P.length / 3, nk = N instanceof Int8Array ? 1 / 127 : N instanceof Int16Array ? 1 / 32767 : 1;
  // corners at one place
  const weld = new Int32Array(n), places = weldUp(P, weld);
  // pieces: triangles that hang together and belong to the same part
  const U = join(I, A, weld, places);
  interface Piece { part: number; kinds: number; lo: number[]; hi: number[]; n: number; tris: number; near: number; size: number; thin: number }
  const of = new Int32Array(n).fill(-1), L: Piece[] = []; for (let i = 0; i < n; i++) { const r = root(U, i); let k = of[r]; if (k < 0) { of[r] = k = L.length; L.push({ part: A[i * 4 + 3], kinds: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], n: 0, tris: 0, near: 0, size: 0, thin: 0 }); } const p = L[k]; p.n++; p.kinds |= 1 << A[i * 4]; for (let c = 0; c < 3; c++) { const x = P[i * 3 + c]; if (x < p.lo[c]) p.lo[c] = x; if (x > p.hi[c]) p.hi[c] = x; } }
  const piece = new Int32Array(n); for (let i = 0; i < n; i++) piece[i] = of[root(U, i)]; for (let t = 0; t < I.length; t += 3) L[piece[I[t]]].tris++; for (const p of L) { const a = p.hi[0] - p.lo[0], b = p.hi[1] - p.lo[1], c = p.hi[2] - p.lo[2]; p.size = Math.max(a, b, c); p.thin = Math.min(a, b, c); }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of L) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], p.lo[c]); hi[c] = Math.max(hi[c], p.hi[c]); }
  // wheels
  const wheels: Shape['wheels'] = []; for (let w = 0; w < 4; w++) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; let any = false; for (const p of L) if (p.part === WHEEL + w && p.tris) { any = true; for (let c = 0; c < 3; c++) { a[c] = Math.min(a[c], p.lo[c]); b[c] = Math.max(b[c], p.hi[c]); } } if (any) wheels[w] = { y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, r: Math.max(b[1] - a[1], b[2] - a[2]) / 2, x0: Math.min(Math.abs(a[0]), Math.abs(b[0])), x1: Math.max(Math.abs(a[0]), Math.abs(b[0])) }; }
  // the skin, as small cubes: what lies on it follows it
  const SKIN = (1 << Kind.PAINT) | (1 << Kind.PAINT2) | (1 << Kind.CARBON), rim = envelope(P, I, piece, L, lo, hi), skin = L.map((p, k) => ((p.kinds & SKIN) !== 0 && p.size >= .3 && !(p.part >= WHEEL && p.part < WHEEL + 4)) || (rim[k] > .55 && !(p.kinds & 1 << Kind.GLASS)) || (p.part > 0 && p.part < 7 && p.size > .9 && p.kinds === 1 << Kind.MATTE)) /* walls of a lorry are bare metal, bumpers black plastic */, q = .05, X = Math.ceil((hi[0] - lo[0]) / q) + 3, Y = Math.ceil((hi[1] - lo[1]) / q) + 3, Z = Math.ceil((hi[2] - lo[2]) / q) + 3, cube = new Uint8Array(X * Y * Z), cell = (x: number, y: number, z: number): number => (Math.floor((x - lo[0]) / q) + 1) + X * (Math.floor((y - lo[1]) / q) + 1 + Y * (Math.floor((z - lo[2]) / q) + 1));
  // how long the triangles are, place by place, on a coarser grid; and where lamps, panes and plates are
  const G = Math.max(.12, (hi[2] - lo[2]) / 48), gx = Math.ceil((hi[0] - lo[0]) / G) + 2, gy = Math.ceil((hi[1] - lo[1]) / G) + 2, gz = Math.ceil((hi[2] - lo[2]) / G) + 2, gn = gx * gy * gz; let gA: Float32Array = new Float32Array(gn), gL: Float32Array = new Float32Array(gn), gC: Float32Array = new Float32Array(gn); const gat = (x: number, y: number, z: number): number => Math.round((x - lo[0]) / G) + gx * (Math.round((y - lo[1]) / G) + gy * Math.round((z - lo[2]) / G));
  const [sumA, sumL] = skinField(P, I, piece, skin, lo, cube, X, Y, q, gA, gL, gx, gy, G);
  const edge = sumA ? sumL / sumA : .1, len = clamp(edge / .085, 1, 2.4);
  const from = new Int32Array(L.length + 1), sorted = new Int32Array(n); for (let k = 0; k < L.length; k++) from[k + 1] = from[k] + L[k].n; { const at = from.slice(); for (let i = 0; i < n; i++) sorted[at[piece[i]]++] = i; } const corners = (k: number): Int32Array => sorted.subarray(from[k], from[k + 1]);
  L.forEach((p, k) => { if (skin[k]) return; const l = corners(k), step = Math.max(1, Math.floor(l.length / 40)); let near = 0, asked = 0; for (let j = 0; j < l.length; j += step) { const o = l[j] * 3, g = cell(P[o], P[o + 1], P[o + 2]); let hit = 0; for (let z = -1; z <= 1 && !hit; z++) for (let y = -1; y <= 1 && !hit; y++) { const c = g + X * (y + Y * z); if (cube[c] | cube[c - 1] | cube[c + 1]) hit = 1; } near += hit; asked++; } p.near = near / asked; });
  // every piece gets its role
  const CALM = (1 << Kind.GLASS) | (1 << Kind.LENS) | (1 << Kind.HEAD) | (1 << Kind.TAIL), role = new Uint16Array(n), what = new Uint16Array(L.length), stiff: Stiff[] = [], calm = new Uint8Array(L.length), info: Shape['info'] = { edge, pieces: [] };
  const flat = (k: number): boolean => { if (L[k].size < .12) return false; for (let a = -.6; a < .61; a += .1) { const c = Math.cos(a), s = Math.sin(a); let l0 = 1e9, h0 = -1e9, l1 = 1e9, h1 = -1e9; for (const i of corners(k)) { const u = P[i * 3 + 1] * s + P[i * 3 + 2] * c, v = P[i * 3] * s + P[i * 3 + 2] * c; if (u < l0) l0 = u; if (u > h0) h0 = u; if (v < l1) l1 = v; if (v > h1) h1 = v; } if (h0 - l0 < .03 || h1 - l1 < .03) return true; } return false; }; // a plate that leans or stands askew
  const share_ = (k: number): number => (skin[k] ? 1 : L[k].near), thin = L.map((p, k) => !skin[k] && p.part !== 18 && !(p.kinds & CALM) && p.size < .8 && (share_(k) > (p.part ? .8 : .95) || p.part === 1 || p.part === 2 /* also a plate on a bull bar */) && (p.thin < .03 || flat(k))), base = L.map((p, k) => { if (!thin[k]) return k; let b = k; for (let j = 0; j < L.length; j++) if (thin[j] && L[j].part === p.part && L[j].size > L[b].size && [0, 1, 2].every((i) => L[j].lo[i] < p.lo[i] + .02 && L[j].hi[i] > p.hi[i] - .02)) b = j; return b; }); /* number plates with their letters, badges */
  L.forEach((p, k) => {
    const c = [0, 1, 2].map((i) => (p.lo[i] + p.hi[i]) / 2), share = share_(k), w = wheels[(c[2] > 0 ? 2 : 0) + (c[0] > 0 ? 1 : 0)], hub = !!w && Math.abs(c[0]) > w.x0 - .1 && Math.hypot(c[1] - w.y, c[2] - w.z) < w.r * .8 && p.size < w.r * 2 && !skin[k];
    /* Everything screwed to a panel that comes off bends with it. On the car itself only what lies right on the skin does (window frames, sills), and the liners of the wheel arches: the rest is frame, engine, seats */
    const liner = p.part === 0 && p.kinds === 1 << Kind.MATTE && !!w && p.size > .5 && p.size < w.r * 3.4 && Math.abs(c[2] - w.z) < w.r * .5 && Math.abs(c[0]) > w.x0 * .7, bends = skin[k] || (p.kinds & (1 << Kind.GLASS)) !== 0 || (!thin[k] && p.size > .3 && !(p.part === 19 && share < .6 && p.size < 1) /* a sign on the roof */ && (p.part > 0 || liner || share > (p.kinds & (1 << Kind.METAL | 1 << Kind.GRILLE) ? .9 : .8)));
    what[k] = (p.part >= WHEEL && p.part < WHEEL + 4) || hub ? 1 : bends ? 0 : 2 + stiff.length; calm[k] = what[k] !== 1 && !skin[k] && ((p.kinds & CALM) || (thin[k] && p.size > .04)) ? 1 : 0; info.pieces.push({ part: p.part, role: what[k] === 0 ? 'soft' : what[k] === 1 ? 'held' : 'stiff', kinds: p.kinds, share, size: p.size, tris: p.tris, c });
    const inside = p.part < 7 /* mirrors, wings, lamps and signs are outside */ && share <= (p.part ? .35 : .95); if (what[k] > 1) stiff.push({ v: new Uint32Array(p.n), c: c as [number, number, number], r: Math.hypot(p.hi[0] - p.lo[0], p.hi[1] - p.lo[1], p.hi[2] - p.lo[2]) / 2, probe: new Uint32Array(0), inv: null, anchor: new Uint32Array(0), mid: [0, 0, 0], hold: null, wide: inside && p.lo[0] < -.4 && p.hi[0] > .4 ? Math.max(-p.lo[0], p.hi[0]) : 0, long: inside && p.lo[2] < -.8 && p.hi[2] > .8 ? Math.max(-p.lo[2], p.hi[2]) : 0, lag: thin[k] ? -1 : inside ? 1 : 0 });
  });
  L.forEach((p, k) => { if (what[k] < 2 || base[k] !== k || p.part === 0 || p.part === 18) return; let b = k; for (let j = 0; j < L.length; j++) if (what[j] > 1 && base[j] === j && L[j].part === p.part && L[j].size > L[b].size && [0, 1, 2].every((i) => (p.part === 19 && i === 1 ? L[j].lo[1] < p.hi[1] + .03 && L[j].hi[1] > p.lo[1] - .03 : L[j].lo[i] < p.lo[i] + .025 && L[j].hi[i] > p.hi[i] - .025))) b = j; base[k] = b; }); for (let k = 0; k < base.length; k++) while (base[base[k]] !== base[k]) base[k] = base[base[k]]; // a mirror and its glass, a sign with its letters and its lid
  const sum = new Map<number, number[]>(); base.forEach((b, k) => { if (b !== k && what[k] > 1 && what[b] > 1) { const l = sum.get(b); if (l) l.push(k); else sum.set(b, [k]); } }); for (const [b, l] of sum) { const s = stiff[what[b] - 2], a = L[b]; s.v = new Uint32Array(a.n + l.reduce((n, k) => n + L[k].n, 0)); for (const k of l) { stiff[what[k] - 2].v = new Uint32Array(0); what[k] = what[b]; } } // one plate, one piece
  const fill = new Int32Array(stiff.length);
  for (let i = 0; i < n; i++) { const k = piece[i], r = (role[i] = what[k]); if (r > 1) stiff[r - 2].v[fill[r - 2]++] = i; if (calm[k]) { const g = gat(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); gC[g] = 1; } }
  // the skin's corners in cubes of 8 cm, to find what lies under a plate or a lamp
  const H = .08, hx = Math.ceil((hi[0] - lo[0]) / H) + 1, hy = Math.ceil((hi[1] - lo[1]) / H) + 1, hz = Math.ceil((hi[2] - lo[2]) / H) + 1, nest = new Int32Array(hx * hy * hz).fill(-1), chain = new Int32Array(n); for (let i = 0; i < n; i++) if (role[i] === 0 && L[piece[i]].tris > 0) { const c = Math.floor((P[i * 3] - lo[0]) / H) + hx * (Math.floor((P[i * 3 + 1] - lo[1]) / H) + hy * Math.floor((P[i * 3 + 2] - lo[2]) / H)); chain[i] = nest[c]; nest[c] = i; }
  for (const s of stiff) {
    if (!s.v.length) continue; const m = Math.min(28, s.v.length), pr = (s.probe = new Uint32Array(m)); for (let i = 0; i < m; i++) pr[i] = s.v[Math.floor(i * s.v.length / m)]; let mx = 0, my = 0, mz = 0; for (const i of pr) { mx += P[i * 3]; my += P[i * 3 + 1]; mz += P[i * 3 + 2]; } s.c = [mx / m, my / m, mz / m];
    if (s.r >= .12) s.inv = inverse(P, pr, s.c); /* so small: it only shifts */
    if (s.lag > 0) continue; const hold: number[] = []; for (let i = 0; i < m; i += Math.max(1, Math.floor(m / (s.r > .1 ? 8 : 3)))) { const best = nearest(P, pr[i] * 3, lo, H, hx, hy, hz, nest, chain); if (best >= 0 && !hold.includes(best)) hold.push(best); }
    if (hold.length) { const k = (s.anchor = Uint32Array.from(hold)); s.mid = [0, 1, 2].map((c) => hold.reduce((n, i) => n + P[i * 3 + c], 0) / hold.length) as [number, number, number]; if (s.r > .05 && hold.length > 2) s.hold = inverse(P, k, s.mid); }
  }
  // both grids a little softer, so that nothing changes from one corner to the next
  const soften = (F: Float32Array, wide: number): Float32Array => { for (const [step, m] of [[1, gx], [gx, gy], [gx * gy, gz]] as const) { const O = new Float32Array(gn); for (let i = 0; i < gn; i++) { const at = Math.floor(i / step) % m; O[i] = F[i] * (1 - wide) + ((at > 0 ? F[i - step] : F[i]) + (at < m - 1 ? F[i + step] : F[i])) * wide / 2; } F = O; } return F; };
  gA = soften(gA, .6); gL = soften(gL, .6); gC = soften(soften(gC, .4), .4); const [wave, give, drift] = waves(P, weld, places, role, lo, gA, gL, gC, gx, gy, gz, G, len, edge);
  // smooth surfaces: corners at one place that look the same way and hang together
  const group = new Uint32Array(n), groups = surfaces(N, ns, nk, weld, places, piece, group);
  const g0 = new Float32Array(groups * 3); faces(P, I, group, g0, null); unit(g0, null);
  // panes that belong to a door
  const panes: Shape['panes'] = []; for (const [door, glass] of [[DOOR_L, GLASS_L], [DOOR_R, GLASS_RT]]) { let z0 = 1e9, z1 = -1e9, y1 = -1e9; for (const p of L) if (p.part === door && p.tris) { z0 = Math.min(z0, p.lo[2]); z1 = Math.max(z1, p.hi[2]); y1 = Math.max(y1, p.hi[1]); } if (z1 < z0) continue; const near = L.map((p) => p.part === glass && Math.min(z1, p.hi[2]) - Math.max(z0, p.lo[2]) > (p.hi[2] - p.lo[2]) * .3 && p.lo[1] < y1 + .25), tied = !near.some((yes, k) => yes && L[k].hi[2] - L[k].lo[2] - Math.min(z1, L[k].hi[2]) + Math.max(z0, L[k].lo[2]) >= .26) /* all of one window go the same way */, v: number[] = []; for (let i = 0; i < n; i++) if (near[piece[i]]) v.push(i); if (v.length) panes.push({ door, glass, tied, v: Uint32Array.from(v) }); }
  S = { n, rest: P, restN: N, stride: ns, role, stiff, wave, give, drift, len, index: I, group, groups, g0, wheels, mid: lo[1] + (hi[1] - lo[1]) * .46, panes, info }; known.set(key, S); return S;
}
/** Large sheets that are not painted, the walls of a lorry and the face of a bus: how much of each lies on the outside of the car, seen from both sides, from the front, the back and above. */
function envelope(P: Float32Array, I: ArrayLike<number>, piece: Int32Array, L: readonly { part: number; kinds: number; size: number }[], lo: number[], hi: number[]): Float32Array {
  const C = .15, out = new Float32Array(L.length), n = new Float32Array(L.length), ask = L.map((p) => p.part === 0 && p.size > 1.2 && (p.kinds & (1 << Kind.MATTE | 1 << Kind.METAL)) !== 0); if (!ask.some(Boolean)) return out;
  const [x0, y0, z0] = lo, X = Math.ceil((hi[0] - x0) / C) + 1, Y = Math.ceil((hi[1] - y0) / C) + 1, Z = Math.ceil((hi[2] - z0) / C) + 1, R = new Float32Array(Y * Z).fill(-1e9), Le = R.slice(), T = new Float32Array(X * Z).fill(-1e9), B = new Float32Array(X * Y).fill(-1e9), F = B.slice();
  for (const look of [false, true]) for (let t = 0; t < I.length; t += 3) {
    const k = piece[I[t]], p = L[k].part; if (look ? !ask[k] : p >= WHEEL - 3 && p < WHEEL) continue; /* mirrors and wings stand out alone */ const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az;
    const m = Math.min(24, Math.floor(.6 + Math.max(Math.abs(ux), Math.abs(uy), Math.abs(uz), Math.abs(vx), Math.abs(vy), Math.abs(vz)) / C)); for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) {
      const s = m ? i / m : 1 / 3, r = m ? j / m : 1 / 3, x = ax + ux * s + vx * r, y = ay + uy * s + vy * r, z = az + uz * s + vz * r, ix = Math.floor((x - x0) / C), iy = Math.floor((y - y0) / C), iz = Math.floor((z - z0) / C), side = iy + Y * iz, top = ix + X * iz, end = ix + X * iy;
      if (look) { n[k]++; if (x > R[side] - .05 || -x > Le[side] - .05 || y > T[top] - .05 || z > B[end] - .05 || -z > F[end] - .05) out[k]++; } else { if (x > R[side]) R[side] = x; if (-x > Le[side]) Le[side] = -x; if (y > T[top]) T[top] = y; if (z > B[end]) B[end] = z; if (-z > F[end]) F[end] = -z; } }
  }
  for (let k = 0; k < L.length; k++) if (n[k]) out[k] /= n[k]; return out;
}
/** How hard a set of points is to turn about each axis, the other way round (least squares: what turn fits best to how they were moved). Null = they lie in a line. */
function inverse(P: Float32Array, at: Uint32Array, [cx, cy, cz]: [number, number, number]): Float64Array | null {
  let xx = .002 * at.length, yy = xx, zz = xx, xy = 0, xz = 0, yz = 0; for (const i of at) { const x = P[i * 3] - cx, y = P[i * 3 + 1] - cy, z = P[i * 3 + 2] - cz; xx += y * y + z * z; yy += x * x + z * z; zz += x * x + y * y; xy -= x * y; xz -= x * z; yz -= y * z; }
  const a = yy * zz - yz * yz, b = xz * yz - xy * zz, c = xy * yz - xz * yy, d = xx * a + xy * b + xz * c; return d > 1e-12 ? Float64Array.of(a / d, b / d, c / d, b / d, (xx * zz - xz * xz) / d, (xy * xz - xx * yz) / d, c / d, (xy * xz - xx * yz) / d, (xx * yy - xy * xy) / d) : null;
}
/** Adds the direction of every triangle to its three groups; `only` = groups that are asked for. */
function faces(P: Float32Array, I: ArrayLike<number>, group: Uint32Array, out: Float32Array, only: Uint8Array | null): void {
  for (let t = 0, m = I.length; t < m; t += 3) {
    const i = I[t], j = I[t + 1], k = I[t + 2], a = group[i], b = group[j], c = group[k]; if (only && !(only[a] | only[b] | only[c])) continue;
    const A = i * 3, B = j * 3, C = k * 3, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    out[a * 3] += x; out[a * 3 + 1] += y; out[a * 3 + 2] += z; out[b * 3] += x; out[b * 3 + 1] += y; out[b * 3 + 2] += z; out[c * 3] += x; out[c * 3 + 1] += y; out[c * 3 + 2] += z;
  }
}
function unit(G: Float32Array, only: Uint8Array | null): void { for (let g = 0, o = 0; o < G.length; g++, o += 3) { if (only && !only[g]) continue; const l = Math.sqrt(G[o] * G[o] + G[o + 1] * G[o + 1] + G[o + 2] * G[o + 2]); if (l > 1e-12) { G[o] /= l; G[o + 1] /= l; G[o + 2] /= l; } } }

export interface DentOptions { /** Furthest any corner may move, metres. */ maxDepth?: number; /** 0 = smooth bowl, 1 = very crumpled. By itself it grows with the depth of the dent. */ noise?: number }
/** What `settle` has to send to the graphics chip: `n` pairs of [first corner, how many] each. Reused. */
export interface Ranges { n: number; list: number[] }
const collect = (mark: Uint8Array, bit: number, R: Ranges): Ranges => { R.n = 0; let start = -1, last = -100; for (let i = 0, n = mark.length; i < n; i++) { if (!(mark[i] & bit)) continue; if (i - last > 96) { if (start >= 0) { R.list[R.n * 2] = start; R.list[R.n * 2 + 1] = last - start + 1; R.n++; } start = i; } last = i; } if (start >= 0) { R.list[R.n * 2] = start; R.list[R.n * 2 + 1] = last - start + 1; R.n++; } return R; };
/** How much further than into the car a hard blow reaches across it. */ const WIDE = .5; /** What stands over a hard blow comes down by this share of it: bonnets, roof rails. */ const SAG = .30;
/** So much higher than in the model a wheel sits in its arch on average (it goes up 13 cm and more in a hard bend). */ const SITS = .12;
/** Roofs come down less far than noses go in: the pillars hold, and somebody sits there. */ const ROOF = .66;
const D3 = new Float64Array(3), PUSH = new Float64Array(28); let scratchG: Float32Array = new Float32Array(0), scratchM = new Uint8Array(0);

export class Metal {
  readonly pos: Float32Array; readonly nrm: Int8Array | Int16Array | Float32Array;
  /** How deep the folds are already, millimetres: a second hit at the same place deepens them only if it is a harder one. */ private fold: Uint8Array;
  /** 1 = moved since the last settle, 2 = its light changed. */ private mark: Uint8Array; /** Of every stiff piece: shift, turn, how much shorter on the left, on the right, in front and behind. */ private pose: Float32Array; /** Panes that are gone. */ private gone: Uint32Array[] = []; private dirty = false;
  readonly moved: Ranges = { n: 0, list: [] }; readonly lit: Ranges = { n: 0, list: [] };
  constructor(/** Another one of the same body only before restore() (plates.ts). */ public shape: Shape) { this.pos = shape.rest.slice(); this.nrm = shape.restN.slice() as Int16Array; this.fold = new Uint8Array(shape.n); this.mark = new Uint8Array(shape.n); this.pose = new Float32Array(shape.stiff.length * 10); }

  /** How far the sheet metal at (x, y, z) is pushed: along the dent, but only as far as that is towards the middle of the car. */
  private push(x: number, y: number, z: number, dx: number, dy: number, dz: number, k: number): void {
    const h = y - this.shape.mid; D3[0] = dx * x < 0 ? dx * k * ease(Math.abs(x) / CORE[0]) : 0; D3[1] = dy * h < 0 ? dy * k * ease(Math.abs(h) / CORE[1]) : 0; D3[2] = dz * z < 0 ? dz * k * ease(Math.abs(z) / CORE[2]) : 0;
  }
  /** Press one dent in. Returns how many corners moved. Call settle() after the last one. */
  dent(d: Dent, o: DentOptions = {}): number {
    const S = this.shape, P = this.pos, R = S.rest, { r, depth } = d; if (!(r > 0) || !(depth > 0)) return 0;
    const max = o.maxDepth ?? .5, noise = o.noise ?? .45 + .4 * smooth(.2, .5, depth) /* a tap leaves a bowl, a crash a crumpled end */, l = Math.hypot(d.dx, d.dy, d.dz) || 1, dx = d.dx / l, dy = d.dy / l, dz = d.dz / l, r2 = r * r, cx = d.x, cy = d.y, cz = d.z, role = S.role, { wave, give, drift } = S, ring = RING / S.len, mark = this.mark, fold = this.fold, mid = S.mid; let touched = 0;
    const big = smooth(.16, .42, depth / Math.max(1, r)), ax = dx * dx, ay = dy * dy, az = dz * dz, sx = 1 - WIDE * big * (az + ay * .8), sy = 1 - WIDE * big * (az + ax * .8), sz = 1 - WIDE * .5 * big * ax, rx = r / sx, rz = r / sz, down = SAG * big * (ax + az), T = this.low;
    for (let i = 0, k = 0, n = S.n; i < n; i++, k += 3) {
      const x = R[k], ex = x - cx; if (ex > rx || ex < -rx) continue; const z = R[k + 2], ez = z - cz; if (ez > rz || ez < -rz) continue; const y = R[k + 1], ey = y - cy, d2 = ex * ex * sx + ey * ey * sy + ez * ez * sz; if (d2 >= r2 || role[i]) continue;
      const q = 1 - d2 / r2, full = depth * q * q * (1 + big * 2 * (1 - q)) /* flat in the middle, steep at the edge */, lower = T ? this.sagAt(z) : 0; this.push(x, y, z, dx, dy, dz, full); if (down && y > mid) D3[1] -= down * full * ease((y - mid) / .34); const ux = P[k] - x, uy = P[k + 1] - y + lower, uz = P[k + 2] - z, most = max * (.80 + drift[i] / 127 * .16) /* not everywhere alike, or a nose that is hit often would end as a flat plate */, held = max > 0 ? clamp01(1.15 - Math.sqrt(ux * ux + uy * uy + uz * uz) / most) : 0 /* what is crushed already gives way less and less, so the folds stay */; let mx = ux + D3[0] * Math.min(1, held * 1.6), my = uy + D3[1] * Math.min(1, held * 1.6), mz = uz + D3[2] * Math.min(1, held * 1.6); { const m = Math.sqrt(mx * mx + my * my + mz * mz), top = Math.max(most, Math.sqrt(ux * ux + uy * uy + uz * uz)); if (m > top) { const s = top / m; mx *= s; my *= s; mz *= s; } }
      if (noise && (wave[i] || give[i])) { const D = drift[i] / 127, c = clamp(wave[i] / 127 * (1 - ROUND) * 1.25 + give[i] / 255 * ROUND * zig(Math.sqrt(d2) * ring * (1 + .28 * D) + D * .75), -1, 1); /* folds are deepest a hand's breadth from the hit and gone at the edge of the dent */ const a = Math.min(.25, depth * noise * (.45 * q * q + 3.4 * q * q * (1 - q))), was = fold[i] / 1000; if (a > was) { const f = (a - was) * c; fold[i] = Math.round(a * 1000); mx += dx * f; my += dy * f; mz += dz * f; } }
      const m = Math.sqrt(mx * mx + my * my + mz * mz); if (m > max) { const s = max / m; mx *= s; my *= s; mz *= s; } if (my < -ROOF * max) my = -ROOF * max;
      // never proud of the body, never through the floor, the middle of the car or a wheel
      const h = y - mid; let px = x + (x > 0 ? Math.min(mx, BULGE) : Math.max(mx, -BULGE)), py = y + (h > 0 ? Math.min(my, BULGE) : Math.max(my, -BULGE)), pz = z + (z > 0 ? Math.min(mz, BULGE) : Math.max(mz, -BULGE)); if (px * x < 0) px = 0; if (pz * z < 0) pz = 0; if (py < .05 && y >= .05) py = .05;
      const w = S.wheels[(z > 0 ? 2 : 0) + (x > 0 ? 1 : 0)]; if (w) {
        const end = Math.abs(w.z) + w.r + .05 - .34 * smooth(w.x0, w.x0 - .5, Math.abs(px)); if (Math.abs(z) > end && Math.abs(pz) < end) pz = Math.sign(z) * end; /* the axle stops the nose: it wraps round the tyres and is pushed in deepest between them */
        const Xr = Math.abs(x), wy = w.y + SITS, uy = py - wy, uz = pz - w.z, gap = w.x1 + .03, rim = w.r + .14, hang = gap - Math.max(0, Math.sqrt(uy * uy + uz * uz) - w.r - .25) * .6 /* so wide, because a sheet is flat from corner to corner and would cut through the tyre between two of them */; if (Xr > w.x0) { /* the edge of the arch stays where it is, give or take 2 cm: the panel over it is narrower, and where that comes down or slides along the car the tyre would look out */ const e = smooth(.35, .14, Math.hypot(y - wy, z - w.z) - w.r); if (py > y) py += (y - py) * e; else if (py < y - .02) py += (y - .02 - py) * e; pz += (z - pz) * e; } if (Xr > w.x0 && Math.abs(px) < hang) px = Math.sign(x) * Math.min(Xr, hang); /* a panel pushed in beside the wheel hangs over the tyre like a cloth */ const X = Math.abs(px); if (X < gap && X > w.x0 - .02 && uy * uy + uz * uz < rim * rim) {
          const oy = y - wy, oz = z - w.z, o2 = oy * oy + oz * oz; if (Xr >= w.x1) px = Math.sign(x) * Math.min(Xr, gap); else { /* it stops where it meets the tyre */ const vx = px - x, vy = py - y, vz = pz - z, R1 = Math.min(rim, Math.sqrt(o2)), A = vy * vy + vz * vz, B = oy * vy + oz * vz, D = B * B - A * (o2 - R1 * R1), t = o2 < w.r * w.r ? 0 : B < 0 && D > 0 && A > 1e-12 ? clamp01((-B - Math.sqrt(D)) / A) : 1; px = x + vx * t; py = y + vy * t; pz = z + vz * t; } } }
      P[k] = px; P[k + 1] = lower ? Math.max(Math.min(.05, y), py - lower) : py; P[k + 2] = pz; mark[i] |= 1; touched++;
    }
    for (let s = 0; s < S.stiff.length; s++) { const B = S.stiff[s], ex = B.c[0] - cx, ey = B.c[1] - cy, ez = B.c[2] - cz, reach = r + B.r + (B.lag > 0 ? .4 : 0); if (ex * ex + ey * ey + ez * ez < reach * reach) touched += B.anchor.length ? this.follow(s, B) : this.shove(s, B, d, dx, dy, dz, max); }
    if (touched) this.dirty = true; return touched;
  }
  /** The middle of a sag, its half length and its depth; 0 = the back is straight. */ private low = 0; private lowZ = 0; private lowL = 1;
  private sagAt(z: number): number { const t = Math.abs(z - this.lowZ) / this.lowL; return t >= 1 ? 0 : this.low * (1 - t) * (t < .12 ? 1 - (.12 - t) * .8 : 1); }
  /** Breaks the back of a long body: between its axles it hangs down like a V, `deep` metres in the middle. Only ever deeper. Wheels and what stands over them stay where they are. */
  sag(deep: number): void {
    const S = this.shape, W = S.wheels, P = this.pos, R = S.rest; if (!(deep > this.low) || !W[0] || !W[2]) return; const was = this.low, z0 = Math.min(W[0].z, W[2].z), z1 = Math.max(W[0].z, W[2].z), L = (z1 - z0) / 2; if (L < 1.2) return;
    this.lowZ = (z0 + z1) / 2; this.lowL = L; for (let i = 0, k = 0; i < S.n; i++, k += 3) { if (S.role[i]) continue; const z = R[k + 2]; this.low = deep; const a = this.sagAt(z); if (!a) continue; this.low = was; const y = P[k + 1] - a + this.sagAt(z); P[k + 1] = Math.max(Math.min(.05, R[k + 1]), y); this.mark[i] |= 1; }
    this.low = deep; for (let s = 0; s < S.stiff.length; s++) if (S.stiff[s].v.length) this.stand(s, S.stiff[s]); this.dirty = true;
  }
  /** What sits on the skin goes where the skin under it has gone, folds, wheels and all, and lies as flat on it as it can. */
  private follow(s: number, B: Stiff): number {
    const P = this.pos, R = this.shape.rest, O = this.pose, o = s * 10, m = B.anchor.length, [cx, cy, cz] = B.mid; let tx = 0, ty = 0, tz = 0, ax = 0, ay = 0, az = 0; for (const i of B.anchor) { const k = i * 3, u = P[k] - R[k], v = P[k + 1] - R[k + 1] + (this.low ? this.sagAt(R[k + 2]) : 0), w = P[k + 2] - R[k + 2], X = R[k] - cx, Y = R[k + 1] - cy, Z = R[k + 2] - cz; tx += u; ty += v; tz += w; ax += Y * w - Z * v; ay += Z * u - X * w; az += X * v - Y * u; }
    tx /= m; ty /= m; tz /= m; const T = Math.hypot(tx, ty, tz); if (T < 1e-5) return 0; let wx = 0, wy = 0, wz = 0; if (B.hold) { const V = B.hold; wx = V[0] * ax + V[1] * ay + V[2] * az; wy = V[3] * ax + V[4] * ay + V[5] * az; wz = V[6] * ax + V[7] * ay + V[8] * az; const W = Math.hypot(wx, wy, wz); if (W > .45) { wx *= .45 / W; wy *= .45 / W; wz *= .45 / W; } }
    const ux = tx / T, uy = ty / T, uz = tz / T; let deep = 0; for (const i of B.anchor) { const k = i * 3, X = R[k] - cx, Y = R[k + 1] - cy, Z = R[k + 2] - cz; deep = Math.max(deep, (tx + wy * Z - wz * Y - P[k] + R[k]) * ux + (ty + wz * X - wx * Z - P[k + 1] + R[k + 1] - (this.low ? this.sagAt(R[k + 2]) : 0)) * uy + (tz + wx * Y - wy * X - P[k + 2] + R[k + 2]) * uz); } const back = Math.max(0, T - deep * (B.lag < 0 ? 1 : .5)); tx = ux * back; ty = uy * back; tz = uz * back;
    // the pose is kept about the middle of the piece, not of what it lies on
    const X = B.c[0] - cx, Y = B.c[1] - cy, Z = B.c[2] - cz; O[o] = tx + wy * Z - wz * Y; O[o + 1] = ty + wz * X - wx * Z; O[o + 2] = tz + wx * Y - wy * X; O[o + 3] = wx; O[o + 4] = wy; O[o + 5] = wz; this.stand(s, B); return B.v.length;
  }
  /** A stiff piece takes the push as a whole: it shifts and tilts, and keeps its shape. */
  private shove(s: number, B: Stiff, d: Dent, dx: number, dy: number, dz: number, max: number): number {
    const R = this.shape.rest, O = this.pose, o = s * 10, r2 = d.r * d.r, m = B.probe.length, [cx, cy, cz] = B.c; let tx = 0, ty = 0, tz = 0, ax = 0, ay = 0, az = 0, any = 0, left = 0, right = 0, front = 0, rear = 0; const slack = Math.min(.06, d.depth * .2);
    for (let j = 0; j < m; j++) {
      const k = B.probe[j] * 3, x = R[k], y = R[k + 1], z = R[k + 2]; let ex = x - d.x, ey = y - d.y, ez = z - d.z; if (B.lag > 0) { const a = clamp(ex * dx + ey * dy + ez * dz, 0, .4); ex -= dx * a; ey -= dy * a; ez -= dz * a; } /* pushed by what is in front of it */
      const q = 1 - (ex * ex + ey * ey + ez * ez) / r2; if (q <= 0) { PUSH[j] = 0; continue; } this.push(x, y, z, dx, dy, dz, d.depth * q * q); any++; let u = D3[0], w = D3[2]; const v = D3[1]; if (B.long) { const a = Math.abs(w) + slack; if (z > 0) rear = Math.max(rear, a); else front = Math.max(front, a); w = 0; } if (B.wide) { const a = Math.abs(u) + slack; if (x > 0) right = Math.max(right, a); else left = Math.max(left, a); u = 0; } const X = x - cx, Y = y - cy, Z = z - cz; tx += u; ty += v; tz += w; ax += Y * w - Z * v; ay += Z * u - X * w; az += X * v - Y * u; PUSH[j] = u * dx + v * dy + w * dz; }
    if (!any) return 0; O[o + 6] = Math.min(B.wide * .6, O[o + 6] + left); O[o + 7] = Math.min(B.wide * .6, O[o + 7] + right); O[o + 8] = Math.min(B.long * .6, O[o + 8] + front); O[o + 9] = Math.min(B.long * .6, O[o + 9] + rear); tx /= m; ty /= m; tz /= m; let wx = 0, wy = 0, wz = 0; if (B.inv) { const V = B.inv; wx = V[0] * ax + V[1] * ay + V[2] * az; wy = V[3] * ax + V[4] * ay + V[5] * az; wz = V[6] * ax + V[7] * ay + V[8] * az; if (B.lag > 0) { wx *= .5; wy *= .5; wz *= .5; } }
    // where it ends up along the push, against what the metal round it does; and no end of it swings outwards
    const mean = tx * dx + ty * dy + tz * dz; let least = 1e9, more = -1e9, less = 1e9, low = 1e9; for (let j = 0; j < m; j++) { const k = B.probe[j] * 3, X = R[k] - cx, Y = R[k + 1] - cy, Z = R[k + 2] - cz, a = mean + (wy * Z - wz * Y) * dx + (wz * X - wx * Z) * dy + (wx * Y - wy * X) * dz, e = PUSH[j] - a; if (a < least) least = a; if (e > more) more = e; if (e < less) less = e; if (PUSH[j] < low) low = PUSH[j]; }
    let add = Math.max(-least, 0); if (B.lag > 0) add = Math.max(add, more + slack); /* and a hand's breadth for the folds */ else if (B.lag < 0) { add = Math.min(0, less); if (add < -least) { wx = wy = wz = 0; add = low - mean; } }
    if (B.lag > 0) { if (dx * cx < 0 && !B.wide) tx += dx * add; if (dz * cz < 0 && !B.long) tz += dz * add; /* floors and seats are not lifted by a kerb that dents a sill */ } else if (mean > 1e-6) { const k = Math.max(0, 1 + add / mean); tx *= k; ty *= k; tz *= k; }
    O[o] += tx; O[o + 1] += ty; O[o + 2] += tz; const T = Math.hypot(O[o], O[o + 1], O[o + 2]); const top = B.lag > 0 ? max + .08 : max; if (T > top) { const k = top / T; O[o] *= k; O[o + 1] *= k; O[o + 2] *= k; } O[o + 3] += wx; O[o + 4] += wy; O[o + 5] += wz; const W = Math.hypot(O[o + 3], O[o + 4], O[o + 5]); const lean = B.lag > 0 ? .12 : .45; if (W > lean) { const k = lean / W; O[o + 3] *= k; O[o + 4] *= k; O[o + 5] *= k; }
    this.stand(s, B); return B.v.length;
  }
  private stand(s: number, B: Stiff): void {
    const O = this.pose, o = s * 10, S = this.shape, R = S.rest, N = S.restN, P = this.pos, M = this.nrm, ns = S.stride, [cx, cy, cz] = B.c, w = Math.hypot(O[o + 3], O[o + 4], O[o + 5]), c = Math.cos(w), sn = Math.sin(w), t = 1 - c, x = w > 1e-6 ? O[o + 3] / w : 1, y = w > 1e-6 ? O[o + 4] / w : 0, z = w > 1e-6 ? O[o + 5] / w : 0;
    /* what lies on the skin stands a few millimetres prouder than before: the sheet under it is flat from corner to corner and would swallow letters */ const T = Math.hypot(O[o], O[o + 1], O[o + 2]), out = B.lag > 0 || T < .004 ? 1 : 1 - Math.min(.007, T * .5) / T, tx = O[o] * out, ty = O[o + 1] * out, tz = O[o + 2] * out;
    const a = c + x * x * t, b = x * y * t - z * sn, e = x * z * t + y * sn, f = y * x * t + z * sn, g = c + y * y * t, h = y * z * t - x * sn, i0 = z * x * t - y * sn, j = z * y * t + x * sn, k0 = c + z * z * t;
    for (const v of B.v) { const k = v * 3, n = v * ns, x0 = R[k], X = (B.wide ? x0 * (1 - O[o + (x0 > 0 ? 7 : 6)] / B.wide) : x0) - cx, Y = R[k + 1] - cy, z0 = R[k + 2], Z = (B.long ? z0 * (1 - O[o + (z0 > 0 ? 9 : 8)] / B.long) : z0) - cz; P[k] = cx + tx + a * X + b * Y + e * Z; P[k + 1] = Math.max(Math.min(.05, R[k + 1]), cy + ty + f * X + g * Y + h * Z - (this.low ? this.sagAt(B.long ? z0 : cz) : 0)); P[k + 2] = cz + tz + i0 * X + j * Y + k0 * Z; const nx = N[n], ny = N[n + 1], nz = N[n + 2]; M[n] = a * nx + b * ny + e * nz; M[n + 1] = f * nx + g * ny + h * nz; M[n + 2] = i0 * nx + j * ny + k0 * nz; this.mark[v] |= 3; }
  }
  /** Panes that are no longer there: all their corners in one point. */
  hide(v: Uint32Array): void { if (this.gone.includes(v)) return; this.gone.push(v); this.close(v); for (const i of v) this.mark[i] |= 1; this.dirty = true; }
  private close(v: Uint32Array): void { const P = this.pos, a = v[0] * 3; for (const i of v) { P[i * 3] = P[a]; P[i * 3 + 1] = P[a + 1]; P[i * 3 + 2] = P[a + 2]; } }
  /** The light on everything that has moved since the last call: every corner turns as its surface has turned. False = nothing to do. `moved` and `lit` say what changed. */
  settle(): boolean {
    if (!this.dirty) return false; this.dirty = false; const S = this.shape, I = S.index, g = S.group, mark = this.mark, G = S.groups, N = S.restN, M = this.nrm, ns = S.stride, whole = N instanceof Int8Array ? 127 : N instanceof Int16Array ? 32767 : 0, g0 = S.g0; if (scratchM.length < G) { scratchM = new Uint8Array(G); scratchG = new Float32Array(G * 3); } const on = scratchM, F = scratchG; on.fill(0, 0, G); F.fill(0, 0, G * 3);
    for (const v of this.gone) this.close(v); // a later dent has pulled them apart
    for (let t = 0, m = I.length; t < m; t += 3) { const i = I[t], j = I[t + 1], k = I[t + 2]; if ((mark[i] | mark[j] | mark[k]) & 1) on[g[i]] = on[g[j]] = on[g[k]] = 1; }
    faces(this.pos, I, g, F, on); unit(F.subarray(0, G * 3), on);
    for (let i = 0, n = S.n; i < n; i++) {
      const q = g[i]; if (!on[q] || S.role[i] || (mark[i] & 2)) continue; const o = q * 3, ax = g0[o], ay = g0[o + 1], az = g0[o + 2], bx = F[o], by = F[o + 1], bz = F[o + 2], c = ax * bx + ay * by + az * bz, k = i * ns; mark[i] |= 2;
      if (bx * bx + by * by + bz * bz < .5 || ax * ax + ay * ay + az * az < .5) continue; /* slivers have no direction */ let x = N[k], y = N[k + 1], z = N[k + 2]; if (whole) { x /= whole; y /= whole; z /= whole; }
      if (c < -.4) { x = bx; y = by; z = bz; } else { const vx = ay * bz - az * by, vy = az * bx - ax * bz, vz = ax * by - ay * bx, e = (vx * x + vy * y + vz * z) / (1 + c), X = x * c + vy * z - vz * y + vx * e, Y = y * c + vz * x - vx * z + vy * e, Z = z * c + vx * y - vy * x + vz * e; x = X; y = Y; z = Z; }
      const l = (whole || 1) / (Math.sqrt(x * x + y * y + z * z) || 1); if (whole) { M[k] = Math.round(x * l); M[k + 1] = Math.round(y * l); M[k + 2] = Math.round(z * l); } else { M[k] = x * l; M[k + 1] = y * l; M[k + 2] = z * l; }
    }
    collect(mark, 1, this.moved); collect(mark, 2, this.lit); mark.fill(0); return true;
  }
  /** A copy of the bent state and the way back to it, or null if nothing is bent (replay). */
  keep(): (() => void) | null { let bent = this.gone.length > 0 || this.dirty; for (let i = 0; i < this.pose.length && !bent; i++) bent = this.pose[i] !== 0; if (!bent) { const P = this.pos, R = this.shape.rest; for (let i = 0; i < P.length; i++) if (P[i] !== R[i]) { bent = true; break; } } if (!bent) return null; const pos = this.pos.slice(), nrm = this.nrm.slice() as Float32Array, fold = this.fold.slice(), pose = this.pose.slice(), gone = [...this.gone], mark = this.mark.slice(), dirty = this.dirty, back = [this.low, this.lowZ, this.lowL]; return () => { [this.low, this.lowZ, this.lowL] = back; this.pos.set(pos); (this.nrm as Float32Array).set(nrm); this.fold.set(fold); this.pose.set(pose); this.gone.length = 0; this.gone.push(...gone); this.mark.set(mark); this.dirty = dirty; }; }
  restore(): void { this.pos.set(this.shape.rest); (this.nrm as Float32Array).set(this.shape.restN as Float32Array); this.fold.fill(0); this.mark.fill(0); this.pose.fill(0); this.gone.length = 0; this.low = 0; this.dirty = false; }
}
/** 0 at the middle plane of the car, 1 from its core outwards. */ const ease = (t: number): number => (t >= 1 ? 1 : clamp01(t) * (2 - t));
