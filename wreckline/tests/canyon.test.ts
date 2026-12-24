/** The canyon walls you see (public/assets/map_canyon.bin, carved in Blender) against the ones you drive into (wallShape). If this fails after a change to the land or the walls: node tools/canyon-walls.mjs, then tools/blender/map_canyon.py. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import type { V3 } from '../src/core/types';
import { FAR_TILE, type WorldBuilder } from '../src/world/builder';
import { GULLIES, WALLS, wallShape, type Shape, type Wall } from '../src/world/districts/redrock-land';
import { CANYON } from '../src/world/districts/redrock-walls';
import { buildMap } from '../src/world/world';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
interface Piece { P: V3[]; I: number[] }
const pack = new Map<string, Piece>(), shapes = new Map<string, Shape>(); let b: WorldBuilder;
beforeAll(() => {
  const d = readFileSync('public/assets/map_canyon.bin'), n = d.readUInt32LE(4), h = JSON.parse(d.toString('utf8', 8, 8 + n)).meshes as Record<string, { vc: number; ic: number; i32: boolean; lo: number[]; ext: number[]; pos: number; idx: number }>;
  for (const [name, x, y, z] of CANYON) for (const tail of ['', '_lo']) { const e = h[name + tail]; if (!e) continue; const at = 8 + n, P: V3[] = [], q = (i: number, k: number): number => (d.readUInt16LE(at + e.pos + i * 8 + k * 2) / 65535) * e.ext[k] + e.lo[k]; for (let i = 0; i < e.vc; i++) P.push({ x: q(i, 0) + x, y: q(i, 1) + y, z: q(i, 2) + z }); pack.set(name + tail, { P, I: Array.from({ length: e.ic }, (_, i) => (e.i32 ? d.readUInt32LE(at + e.idx + i * 4) : d.readUInt16LE(at + e.idx + i * 2))) }); }
  b = buildMap().b; /* all of it: the land at the ends of the walls depends on the neighbours */ for (const w of WALLS) shapes.set(w.id, wallShape(b, w));
});
/** Which pieces show a wall: the three quarry faces are one mesh. */
const mine = (name: string, w: Wall): boolean => name.startsWith(w.cut ? `rr_wall_${w.id}_` : 'rr_wall_bench');
/** Distance to the solid wall, square to its face, in front of it positive and behind it negative, and the height above the ground. null = beside the wall. */
function before(s: Shape, p: V3): { off: number; h: number } | null {
  let best = 1e9, i = 0, t = 0; for (let k = 0; k + 1 < s.C.length; k++) { const a = s.rows[k][0], c = s.rows[k + 1][0], dx = c.x - a.x, dz = c.z - a.z, u = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), v = Math.max(0, Math.min(1, u)), d = Math.hypot(p.x - a.x - dx * v, p.z - a.z - dz * v); if (d < best) { best = d; i = k; t = u; } } if (t < 0.02 || t > 0.98 || best > (s.cut ? 2.2 : 4)) return null;
  if (s.calm[i] < 0.9 || s.calm[i + 1] < 0.9) return null; const mix = (k: number): V3 => { const a = s.rows[i][k], c = s.rows[i + 1][k]; return { x: a.x + (c.x - a.x) * t, y: a.y + (c.y - a.y) * t, z: a.z + (c.z - a.z) * t }; }, a = s.rows[i][0], c = s.rows[i + 1][0], l = Math.hypot(c.x - a.x, c.z - a.z), nx = (c.z - a.z) / l, nz = -(c.x - a.x) / l;
  let off = 1e9, x0 = 0, z0 = 0; for (let k = 0; k + 2 < s.rows[0].length; k++) { const lo = mix(k), hi = mix(k + 1); if (p.y < lo.y - (k ? 0.02 : 9) || p.y > hi.y + 0.02) continue; const f = Math.max(0, Math.min(1, (p.y - lo.y) / (hi.y - lo.y || 1))), x = lo.x + (hi.x - lo.x) * f, z = lo.z + (hi.z - lo.z) * f, o = -((p.x - x) * nx + (p.z - z) * nz) / Math.hypot(1, Math.hypot(hi.x - lo.x, hi.z - lo.z) / Math.max(0.1, hi.y - lo.y)); if (Math.abs(o) < Math.abs(off)) { off = o; x0 = x; z0 = z; } }
  return off > 1e8 ? null : { off, h: p.y - b.terrain!.groundY(x0 - nx, z0 - nz) };
}
describe('canyon walls', () => {
  test('every piece is in the pack, near and far, and small enough', () => { for (const [n] of CANYON) { const a = pack.get(n), c = pack.get(n + '_lo'); expect(a, n).toBeTruthy(); expect(c, n + '_lo').toBeTruthy(); expect(a!.I.length / 3, n).toBeLessThan(4600); expect(c!.I.length, n).toBeLessThan(a!.I.length * 0.4); } });
  test('up to 2.6 m above the ground the rock is where the car meets it', () => {
    for (const w of WALLS) { const s = shapes.get(w.id)!; let n = 0, out = 0, deep = 0, worst = 0; for (const [name, m] of pack) if (mine(name, w) && !name.endsWith('_lo')) for (let k = 0; k < m.I.length; k += 3) { const T = [m.P[m.I[k]], m.P[m.I[k + 1]], m.P[m.I[k + 2]]], q = (a: number, c: number, e: number): V3 => ({ x: T[0].x * a + T[1].x * c + T[2].x * e, y: T[0].y * a + T[1].y * c + T[2].y * e, z: T[0].z * a + T[1].z * c + T[2].z * e }); for (const p of [T[0], T[1], T[2], q(1 / 3, 1 / 3, 1 / 3), q(0.5, 0.5, 0), q(0, 0.5, 0.5)]) { const r = before(s, p); if (!r || r.h < 0 || r.h > 2.6) continue; n++; if (r.off > 0.15) out++; if (r.off < -0.15) deep++; worst = Math.max(worst, Math.abs(r.off)); } }
      console.log(w.id, `${n} places, ${((out / n) * 100).toFixed(1)} % more than 15 cm in front, ${((deep / n) * 100).toFixed(1)} % more than 15 cm behind (joints), worst ${worst.toFixed(2)} m`); expect(n, w.id).toBeGreaterThan(200); expect(out / n, w.id).toBeLessThan(0.02); expect(deep / n, w.id).toBeLessThan(0.12); expect(worst, w.id).toBeLessThan(0.9); }
  });
  test('the pieces belong to these walls: every metre of rim and foot is covered', () => { for (const w of WALLS) { const s = shapes.get(w.id)!, P = [...pack].filter(([n]) => mine(n, w) && !n.endsWith('_lo')).flatMap(([, m]) => m.P); for (let i = 1; i < s.C.length - 1; i += 3) for (const k of [0, s.rows[0].length - 2]) { const c = s.rows[i][k]; let d = 1e9; for (const p of P) d = Math.min(d, Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z)); expect(d, `${w.id} at ${c.x | 0},${c.z | 0} row ${k}`).toBeLessThan(6.5); } } });
  test('no two places alike: the terraces have heights and depths of their own', () => { for (const w of WALLS) if (w.cut) { const s = shapes.get(w.id)!, mid = s.rows.slice(4, -4), sd = (f: (r: V3[], i: number) => number): number => { const v = mid.map(f), m = v.reduce((a, c) => a + c, 0) / v.length; return Math.sqrt(v.reduce((a, c) => a + (c - m) ** 2, 0) / v.length); }; for (const k of [2, 5]) { expect(sd((r) => (r[k].y - r[0].y) / (r[9].y - r[0].y)), `${w.id} height ${k}`).toBeGreaterThan(0.04); expect(sd((r) => Math.hypot(r[k + 1].x - r[k].x, r[k + 1].z - r[k].z)), `${w.id} terrace ${k}`).toBeGreaterThan(1.4); } } });
  test('gullies lie on open rock', () => { expect(GULLIES.length).toBeGreaterThanOrEqual(6); for (const g of GULLIES) { const s = shapes.get(g.wall)!; let i = 0; s.C.forEach((c, k) => { if (Math.abs(c.x - g.x) < Math.abs(s.C[i].x - g.x)) i = k; }); expect(s.calm[i], `${g.wall} ${g.x}`).toBeGreaterThan(0.95); } expect(FAR_TILE).toBe(480); });
});
