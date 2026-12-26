import { expect, test } from 'vitest';
import { rig } from './modes-kit';
/** A sunk car with air left can be steered. The quays have no stones below the surface: src/world/horizon.ts keeps it out of them. */
test('a diving car never drives into the quay', async () => {
  const r = (await rig(7)) as any, g = r.g, H = g.world.horizon; r.start('roam', 'free'); g.traffic?.setEnabled?.(false); let deep = 0;
  for (const [x, z, h] of [[-768.9, 215, 0], [-790, 215, 0], [-768.9, 275, 0]] as const) for (const s of [0, 0.5]) {
    const P = g.vehicles.player; g.vehicles.place(P, { x, y: 3, z }, h, 24, true); let inside = 0;
    for (let i = 0; i < 60 * 7; i++) { r.input.override = { steer: Math.sin(i / 60) * s, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0 }; r.frame(1); const p = g.vehicles.player.pos; if (p.y < -1.5) { deep++; if (H.shut(p.x, p.z)) inside++; } }
    expect(inside, `from ${x}, ${z}`).toBeLessThan(6); r.input.press('reset'); r.frame(120);
  }
  expect(deep).toBeGreaterThan(600); r.input.override = null;
}, 120_000);
