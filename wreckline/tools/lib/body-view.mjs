/* A small picture machine for car bodies, without a browser: what does a list of triangles look like from so many metres away?
   tools/car-mids.mjs and tests/car-mids.test.ts lay the full body and the middle one side by side with it. */
/** Lamps, neon, glass and wheels: what a car is known by from afar. The middle version keeps every triangle of them. */ export const KEPT = (kind, part) => kind === 3 || (kind >= 5 && kind <= 8) || (part >= 10 && part <= 13);
/** What does not look the same in a middle version, '' = nothing. From the shares of compare() below. */ export const wrong = (d) => (d.outline > .02 ? 'outline' : d.lamps > .1 || d.lampsAll > .03 ? 'lamps' : d.glass > .1 ? 'glass' : d.rest > .05 ? 'colours' : '');
const W = 460, H = 300;
/** Body as the pack stores it: P metres x3, N int8 x4, C uint8 x4, M uint8 x4 (x = kind, w = part). turn, up = where the eye stands (radians round the car, metres above the road), dist = metres from it,
 *  ppm = pixels per metre at the car. Returns for every pixel the triangle seen there (-1 = none) and a plain shaded colour. */
export function look(P, N, C, M, I, turn, up, dist, ppm) {
  const id = new Int32Array(W * H).fill(-1), z = new Float32Array(W * H).fill(1e9), rgb = new Uint8Array(W * H * 3), eye = [Math.sin(turn) * dist, up, Math.cos(turn) * dist], at = [0, 1, 0];
  let f = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]]; const fl = Math.hypot(...f); f = f.map((x) => x / fl); const r = [-f[2], 0, f[0]], rl = Math.hypot(...r); r[0] /= rl; r[2] /= rl; const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], k = ppm * fl, n = P.length / 3, S = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const x = P[i * 3] - eye[0], y = P[i * 3 + 1] - eye[1], q = P[i * 3 + 2] - eye[2], d = x * f[0] + y * f[1] + q * f[2]; S[i * 3] = W / 2 + (x * r[0] + y * r[1] + q * r[2]) / d * k; S[i * 3 + 1] = H / 2 - (x * u[0] + y * u[1] + q * u[2]) / d * k; S[i * 3 + 2] = d; }
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = S[a], ay = S[a + 1], bx = S[b], by = S[b + 1], cx = S[c], cy = S[c + 1], area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (area >= 0) continue; // turned away
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)), x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - .5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - .5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + .5, py = y + .5, wa = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, wb = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, wc = 1 - wa - wb; if (wa < 0 || wb < 0 || wc < 0) continue; const d = 1 / (wa / S[a + 2] + wb / S[b + 2] + wc / S[c + 2]), o = y * W + x; if (d >= z[o]) continue; z[o] = d; id[o] = t / 3;
      const v = [a / 3 * 4, b / 3 * 4, c / 3 * 4], w = [wa, wb, wc]; let nx = 0, ny = 0, nz = 0, R = 0, G = 0, B = 0; for (let j = 0; j < 3; j++) { nx += N[v[j]] * w[j]; ny += N[v[j] + 1] * w[j]; nz += N[v[j] + 2] * w[j]; R += C[v[j]] * w[j]; G += C[v[j] + 1] * w[j]; B += C[v[j] + 2] * w[j]; } const l = Math.hypot(nx, ny, nz) || 1, kind = M[v[0]], lamp = kind >= 5 && kind <= 7, s = lamp ? 1 : .45 + .3 * Math.max(0, ny / l) + .3 * Math.max(0, (nx * .5 + ny * .6 - nz * .62) / l); rgb[o * 3] = Math.min(255, R * s); rgb[o * 3 + 1] = Math.min(255, G * s); rgb[o * 3 + 2] = Math.min(255, B * s); }
  }
  return { id, rgb, W, H };
}
/** Eyes all round: from a car that follows, from one that comes towards it, and from the crash camera above. */ export const EYES = [...[0, .35, .8, 1.57, 2.3, 2.8, 3.14, 3.5, 4, 4.71, 5.5, 5.95].map((a) => [a, 2.2]), [.6, 9], [2.6, 9], [3.9, 9], [5.6, 9]];
/** How far the list `B` is from the full list `A` in the picture, 0 = the same. outline, rest: worst eye, share of the body. lamps, glass: worst eye that sees more than 150 dots of them, share of their own surface; lampsAll: over all eyes together. */
export function compare(P, N, C, M, A, B, dist = 16.5, ppm = 37) {
  const out = { outline: 0, lamps: 0, lampsAll: 0, glass: 0, rest: 0, mean: 0 }; let sum = 0, L = 0, LO = 0; const kinds = (I, v) => { const t = v.id, K = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) if (t[i] >= 0) K[i] = M[I[t[i] * 3] * 4] + 1; return K; };
  for (const [turn, up] of EYES) { const a = look(P, N, C, M, A, turn, up, dist, ppm), b = look(P, N, C, M, B, turn, up, dist, ppm), ka = kinds(A, a), kb = kinds(B, b); let body = 0, edge = 0, lamp = 0, lampOff = 0, glass = 0, glassOff = 0, off = 0;
    for (let i = 0; i < ka.length; i++) { const x = ka[i] - 1, y = kb[i] - 1; if (x < 0 && y < 0) continue; body++; if (x < 0 !== y < 0) { edge++; continue; } const la = x >= 5 && x <= 7, lb = y >= 5 && y <= 7; if (la) lamp++; if (la !== lb) lampOff++; if (x === 3) glass++; if ((x === 3) !== (y === 3)) glassOff++; const j = i * 3; if (Math.abs(a.rgb[j] - b.rgb[j]) + Math.abs(a.rgb[j + 1] - b.rgb[j + 1]) + Math.abs(a.rgb[j + 2] - b.rgb[j + 2]) > 75) off++; }
    L += lamp; LO += lampOff; out.outline = Math.max(out.outline, edge / body); if (lamp > 150) out.lamps = Math.max(out.lamps, lampOff / lamp); if (glass > 150) out.glass = Math.max(out.glass, glassOff / glass); out.rest = Math.max(out.rest, off / body); sum += off / body; } out.mean = sum / EYES.length; out.lampsAll = L ? LO / L : 0; return out;
}
/** Dots of the best eye for every triangle, seen from all sides (also from below: wrecks roll over), whole and after all its loose parts are gone. */
export function seen(P, N, C, M, I, dist = 16.5, ppm = 37) {
  const best = new Uint32Array(I.length / 3), wheel = (p) => p >= 10 && p <= 13; for (const bare of [false, true]) { const J = [], from = []; for (let i = 0; i < I.length; i += 3) { const p = M[I[i] * 4 + 3]; if (bare && p && !wheel(p)) continue; J.push(I[i], I[i + 1], I[i + 2]); from.push(i / 3); }
    for (const up of [-12, -4, .6, 2.5, 6, 12, 20]) for (let a = 0; a < 12; a++) { const r = look(P, N, C, M, J, a * Math.PI / 6 + (up + 12) * .13, up, dist, ppm), n = new Uint32Array(from.length); for (const t of r.id) if (t >= 0) n[t]++; for (let t = 0; t < n.length; t++) if (n[t] > best[from[t]]) best[from[t]] = n[t]; } }
  return best;
}
