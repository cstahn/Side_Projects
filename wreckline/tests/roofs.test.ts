import { expect, test } from 'vitest';
import { Events } from '../src/core/events';
import { Layer } from '../src/core/contracts';
import { initRapier, Physics } from '../src/physics/physics';
import { buildMap } from '../src/world/world';

/** Where the road itself runs through a building or a hill: the Northgate, Hillcut. */
const TUNNELS = [[-14, -239, 14, -179], [548, 45, 580, 215]] as const;
/** Playtest 3, W8: street lamps and a phone box stood in the Northgate tunnel. */
test('no street furniture in tunnels, no lamp with its head through a roof', async () => {
  await initRapier(); const m = buildMap(), ph = new Physics(new Events()); m.terrain.colliders(ph); m.b.colliders(ph); ph.step(1 / 60); const bad: string[] = [];
  const tall = new Map([['lamp', 8.4], ['lamp_double', 8.4], ['trafficlight', 6.4], ['tree', 5.8], ['palm', 7.8], ['neon_sign_post', 6.2]]), low = new Set(['phonebox', 'bench', 'bin', 'mailbox', 'newsbox', 'hydrant', 'parking_meter', 'planter', 'bus_shelter']);
  for (const p of m.b.props) {
    const h = tall.get(p.type), bore = TUNNELS.some(([x0, z0, x1, z1]) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1); if (!h && !(bore && low.has(p.type))) continue; const n = m.graph.nearestLane({ x: p.x, y: p.y, z: p.z }, 16, undefined, true); if (!n) continue;
    const roof = ph.ray({ x: p.x, y: p.y + 1.7, z: p.z }, { x: 0, y: 1, z: 0 }, h ? h - 1.7 : 9, Layer.WORLD); if (roof && roof.dist > 0.2) bad.push(`${p.type} ${p.x.toFixed(0)},${p.z.toFixed(0)} under ${(roof.dist + 1.7).toFixed(1)} m on ${n.lane.road}`);
  }
  expect(bad).toEqual([]);
}, 60_000);
