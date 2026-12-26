/**
 * No tree grows through a bridge: whatever stands under something solid that hangs lower than its top is taken out again. Asked of the colliders and not of the roads, because half the decks of the city are no road for traffic.
 * Runs over the finished lists after all districts have planted, so no dice shift and nothing else moves.
 */
import type { ColliderDef, PropPlacement, WorldBuilder } from './builder';

/** Height of a plant and radius of its crown at scale 1, metres (tools/blender/map_nature.py). */
export const CROWN: Record<string, readonly [number, number]> = { tree: [7.6, 2.4], palm: [10.6, 3.2], pine_a: [11.6, 2.2], pine_b: [8, 1.8], pine_c: [15.5, 2.4], tree_oak: [7.2, 2.7], tree_cypress: [9, 0.9] };
const CELL = 16, key = (x: number, z: number): number => (Math.floor(x / CELL) + 2048) * 4096 + Math.floor(z / CELL) + 2048;

export function headroom(b: WorldBuilder): number {
  const grid = new Map<number, PropPlacement[]>(), under = new Set<PropPlacement>(); let low = 1e9; for (const p of b.props) { if (!CROWN[p.type]) continue; const k = key(p.x, p.z), l = grid.get(k); if (l) l.push(p); else grid.set(k, [p]); low = Math.min(low, p.y); }
  // several things may hang over one crown (a deck is many pieces), so the points it is seen by are collected per tree: the trunk and six places in the crown
  const seen = new Map<PropPlacement, number>(), I = new Float64Array(6);
  for (const c of b.colliderDefs) {
    box(c, I); if (I[4] < low + 2) continue;
    for (let i = Math.floor((I[0] - 4) / CELL); i <= Math.floor((I[3] + 4) / CELL); i++) for (let j = Math.floor((I[2] - 4) / CELL); j <= Math.floor((I[5] + 4) / CELL); j++) for (const p of grid.get((i + 2048) * 4096 + j + 2048) ?? []) {
      if (under.has(p)) continue; const [h, r] = CROWN[p.type], k = p.scale ?? 1, top = p.y + h * k + .3; if (I[1] > top || I[4] < p.y + 2 || p.x + r * k < I[0] || p.x - r * k > I[3] || p.z + r * k < I[2] || p.z - r * k > I[5]) continue;
      let bits = seen.get(p) ?? 0; for (let n = 0; n < 7; n++) { if (bits & 1 << n) continue; const a = n * Math.PI / 3, o = n ? r * k * .72 : 0, y = bottom(c, p.x + Math.cos(a) * o, p.z + Math.sin(a) * o, I); if (y > p.y + 2 && y < top - (n ? h * k * .12 : 0)) bits |= 1 << n; }
      seen.set(p, bits); if (bits & 1 || (bits & bits - 1) !== 0) under.add(p);
    }
  }
  for (let i = b.props.length - 1; i >= 0; i--) { const p = b.props[i]; if (!under.has(p)) continue; b.props.splice(i, 1); for (const l of p.lights ?? []) { const n = b.lamps.indexOf(l); if (n >= 0) b.lamps.splice(n, 1); } }
  return under.size;
}
/** The room a collider takes: least and greatest x, y, z. */
function box(c: ColliderDef, o: Float64Array): void {
  if (c.t === 'box') { const [x, y, z, w] = c.q, ex = Math.abs(1 - 2 * (y * y + z * z)) * c.hx + Math.abs(2 * (x * y - z * w)) * c.hy + Math.abs(2 * (x * z + y * w)) * c.hz, ey = Math.abs(2 * (x * y + z * w)) * c.hx + Math.abs(1 - 2 * (x * x + z * z)) * c.hy + Math.abs(2 * (y * z - x * w)) * c.hz, ez = Math.abs(2 * (x * z - y * w)) * c.hx + Math.abs(2 * (y * z + x * w)) * c.hy + Math.abs(1 - 2 * (x * x + y * y)) * c.hz; o[0] = c.x - ex; o[1] = c.y - ey; o[2] = c.z - ez; o[3] = c.x + ex; o[4] = c.y + ey; o[5] = c.z + ez; return; }
  o[0] = o[1] = o[2] = 1e9; o[3] = o[4] = o[5] = -1e9; for (let i = 0; i < c.pts.length; i++) { const k = i % 3; if (c.pts[i] < o[k]) o[k] = c.pts[i]; if (c.pts[i] > o[k + 3]) o[k + 3] = c.pts[i]; }
}
/** How high the lower side of a collider is over a place, or -1e9 where there is none of it. */
function bottom(c: ColliderDef, X: number, Z: number, I: Float64Array): number {
  if (X < I[0] || X > I[3] || Z < I[2] || Z > I[5]) return -1e9;
  if (c.t === 'box') { // the upright line in the box's own axes
    const [x, y, z, w] = c.q, dx = X - c.x, dz = Z - c.z; let lo = -1e9, hi = 1e9;
    for (const [h, a, u, d] of [[c.hx, 1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [c.hy, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [c.hz, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]]) { const p = dx * a + dz * d; if (Math.abs(u) < 1e-6) { if (Math.abs(p) > h) return -1e9; continue; } const s = (-h - p) / u, t = (h - p) / u; lo = Math.max(lo, Math.min(s, t)); hi = Math.min(hi, Math.max(s, t)); }
    return hi > lo ? c.y + lo : -1e9;
  }
  if (c.t === 'hull') { // a short piece of deck: is the place inside its outline seen from above? Any line through the place must have corners on both sides
    const P = c.pts; for (let a = 0; a < 12; a++) { const s = Math.sin(a * Math.PI / 12), k = Math.cos(a * Math.PI / 12); let l = 1e9, h = -1e9; for (let i = 0; i < P.length; i += 3) { const d = (P[i] - X) * s + (P[i + 2] - Z) * k; if (d < l) l = d; if (d > h) h = d; } if (l > 0 || h < 0) return -1e9; } return I[1];
  }
  let y = 1e9; const P = c.pts; for (let t = 0; t < c.idx.length; t += 3) {
    const a = c.idx[t] * 3, b = c.idx[t + 1] * 3, e = c.idx[t + 2] * 3, D = (P[b + 2] - P[e + 2]) * (P[a] - P[e]) + (P[e] - P[b]) * (P[a + 2] - P[e + 2]); if (Math.abs(D) < 1e-9) continue;
    const u = ((P[b + 2] - P[e + 2]) * (X - P[e]) + (P[e] - P[b]) * (Z - P[e + 2])) / D, v = ((P[e + 2] - P[a + 2]) * (X - P[e]) + (P[a] - P[e]) * (Z - P[e + 2])) / D; if (u < 0 || v < 0 || u + v > 1) continue; y = Math.min(y, u * P[a + 1] + v * P[b + 1] + (1 - u - v) * P[e + 1]);
  }
  return y < 1e8 ? y : -1e9;
}
