import { describe, expect, test } from 'vitest';
import { Layer } from '../src/core/contracts';
import { rig } from './modes-kit';

const gas = (o: object = {}) => ({ steer: 0, throttle: 1, brake: 0, drift: false, boost: false, pitch: 0, ...o });
/** Playtest 5: "pinned at 0 mph against a low wall", "a truck should not be a parking brake". */
describe('never pinned', () => {
  test('nose against a wall with the gas on: rolling again within two and a half seconds, wherever the wheel is', async () => {
    const r: any = await rig(4), g = r.g, W = g.world; await r.thumb(true); r.start('roam', 'free'); r.secs(1); g.traffic.density = 0; g.rivals.visitors = 0; const p = g.vehicles.player; let n = 0, late = 0; const o: any = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
    for (let k = 0; k < 900 && n < 14; k++) {
      const L = W.lanes[(k * 37) % W.lanes.length]; if (L.len < 60) continue; W.laneAt(L, L.len * 0.5, o); const sd = k % 2 ? 1 : -1, x = o.dir.z * sd, z = -o.dir.x * sd, h = g.physics.ray({ x: o.pos.x, y: o.pos.y + 0.7, z: o.pos.z }, { x, y: 0, z }, 30, Layer.WORLD); if (!h || h.dist < 8) continue;
      g.vehicles.place(p, { x: o.pos.x + x * (h.dist - 5), y: o.pos.y + 0.15, z: o.pos.z + z * (h.dist - 5) }, Math.atan2(-x, -z), 9, true); r.drive(() => Object.assign(r.input.drive, gas({ steer: [0, 1, -1][n % 3] })));
      let stop = -1, t = 0; for (; t < 400; t++) { r.frame(); if (stop < 0 && p.speed < 3) stop = t; if (stop < 0 && t > 90) break; if (stop >= 0 && t > stop + 5 && p.fwdSpeed > 8) break; } if (stop < 0) continue; n++; if (t - stop > 150) late++;
    }
    expect(n).toBeGreaterThan(8); expect(late).toBeLessThanOrEqual(1);
  }, 90_000);
  test('behind a standing lorry: the gas pushes it, boost sends it up', async () => {
    const r: any = await rig(4), g = r.g; await r.thumb(true); r.start('roam', 'free'); r.secs(1); g.traffic.density = 0; g.rivals.visitors = 0; const p = g.vehicles.player, o: any = { pos: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }, L = g.world.lanes.filter((l: any) => l.len > 150)[3];
    for (const boost of [false, true]) {
      g.world.laneAt(L, 40, o); const h = Math.atan2(-o.dir.x, -o.dir.z); g.vehicles.place(p, { x: o.pos.x, y: o.pos.y + 0.1, z: o.pos.z }, h, 0, true); g.world.laneAt(L, 50, o); const t = g.vehicles.spawn('tanker', 'traffic', { x: o.pos.x, y: o.pos.y + 0.2, z: o.pos.z }, h), x = t.pos.x, z = t.pos.z;
      r.drive(() => { p.boost = 1; Object.assign(r.input.drive, gas({ boost })); }); let up = false; for (let i = 0; i < 180; i++) { r.frame(); t.input.throttle = 0; up ||= t.wrecked; }
      expect(Math.hypot(p.pos.x - x, p.pos.z - z), boost ? 'boost' : 'gas').toBeGreaterThan(boost ? 8 : 5); if (boost) expect(up).toBe(true); g.vehicles.despawn(t);
    }
  }, 60_000);
});
