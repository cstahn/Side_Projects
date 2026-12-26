import { expect, test } from 'vitest';
import { buildMap } from '../src/world/world';
import { DISTRICTS } from '../src/world/districts/index';

/** A leg one car's width from the next solid thing is a trap (playtest 2, M8). Rustwater closes such slots with concrete blocks. */
test('Rustwater has no slot beside its roads where a car gets wedged', () => {
  const m = buildMap(1203, DISTRICTS), low = (d: any) => { const y = m.b.groundY(d.x, d.z); return d.y + d.hy > y + 0.8 && d.y - d.hy < y + 1.2 && d.hy > 0.4; }, cs = (m.b.colliderDefs as any[]).filter((d) => d.t === 'box' && d.x < -500 && d.x > -930 && d.z > -330 && d.z < 700 && low(d));
  const K = cs.map((d) => { const h = 2 * Math.atan2(d.q[1], d.q[3]), c = Math.cos(h), s = Math.sin(h); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const x = a * d.hx, z = b * d.hz; return [d.x + x * c + z * s, d.z - x * s + z * c]; }); });
  const near = (p: number[], Q: number[][]): number[] => { let best = Q[0], e = 1e9; for (let i = 0; i < 4; i++) { const a = Q[i], b = Q[(i + 1) % 4], x = b[0] - a[0], z = b[1] - a[1], t = Math.min(1, Math.max(0, ((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z || 1))), k = [a[0] + x * t, a[1] + z * t], l = Math.hypot(k[0] - p[0], k[1] - p[1]); if (l < e) { e = l; best = k; } } return best; };
  const out: string[] = []; for (let i = 0; i < cs.length; i++) for (let j = 0; j < cs.length; j++) {
    const a = cs[i], b = cs[j]; if (i === j || (a.hy === 0.9 && a.hx === 0.3) /* the blocks themselves */ || Math.max(a.hx, a.hz) >= 0.95 || Math.abs(a.x - b.x) + Math.abs(a.z - b.z) > 60) continue; const q = near([a.x, a.z], K[j]), p = near(q, K[i]), g = Math.hypot(q[0] - p[0], q[1] - p[1]); if (g < 1.6 || g > 4) continue; const x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2;
    if (K.some((f, k) => { const n = near([x, z], f); return (k !== i && k !== j && Math.hypot(n[0] - x, n[1] - z) < 0.7); })) continue; const n = m.graph.nearestLane({ x, y: 1, z }, 30, undefined, true); if (!n || n.dist > 16) continue; out.push(`${n.lane.road} gap ${g.toFixed(1)} at ${x.toFixed(0)},${z.toFixed(0)} clear ${m.b.isClear(x, z, 0.5)}`);
  }
  expect([...new Set(out)]).toEqual([]);
}, 60_000);
