import { it, vi } from 'vitest';
import { buildMap } from '../src/world/world';
import { redrock } from '../src/world/districts/redrock';
import { BOWLWAY, HAUL, RIVER, MINE, MINE_IN, TRACKS } from '../src/world/districts/redrock-roads';
import { arc, at } from '../src/world/districts/redrock-land';
vi.setConfig({ testTimeout: 600000 });
it('prof', () => { const { b, graph } = buildMap(1203, [redrock]); const L = arc(BOWLWAY).at(-1)!; for (let s = 0; s <= L; s += 3) { const p = at(BOWLWAY, s), g = b.groundY(p.x, p.z); console.log(s, p.x.toFixed(1), p.z.toFixed(1), 'line', p.y.toFixed(1), 'ground', g.toFixed(1), Math.abs(g - p.y) > 0.7 ? '<<<' : ''); }
  for (const [n, l] of Object.entries({ HAUL, RIVER, MINE })) { let w = 0, ws = 0; const T = arc(l).at(-1)!; for (let s = 0; s < T; s += 2) { if (n === 'MINE' && s > MINE_IN.from - 2 && s < MINE_IN.to + 2) continue; const p = at(l, s), d = Math.abs(b.groundY(p.x, p.z) - p.y); if (d > w) { w = d; ws = s; } } console.log(n, 'worst', w.toFixed(2), 'at', ws, 'of', T.toFixed(0)); } void TRACKS;
  void graph; const G = (x: number, z: number) => b.groundY(x, z); for (let z = -585; z <= -536; z += 4) console.log(z, [560, 565, 570, 574, 578, 582, 586, 590, 595, 600, 610].map((x) => G(x, z).toFixed(1)).join(' '));
  const steep: string[] = []; for (let x = 470; x <= 700; x += 4) for (let z = -585; z <= -400; z += 4) { if (Math.hypot((x - 592) / 66, (z + 482) / 58) < 1) continue; const d = Math.max(Math.abs(G(x + 3, z) - G(x, z)), Math.abs(G(x, z + 3) - G(x, z))); if (d > 2.2) steep.push(`${x},${z}:${d.toFixed(1)}`); } console.log('steep', steep.length, steep.slice(0, 80).join(' '));
});
