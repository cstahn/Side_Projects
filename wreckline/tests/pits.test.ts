import { describe, expect, test } from 'vitest';
import { rig } from './modes-kit';

/** Whatever falls down must leave a way out: nobody sits in a hole until they find the RESET button. */
describe('holes', () => {
  test('the forecourts of the pier: a car that falls in with the deck drives out over the fallen deck', async () => {
    const r: any = await rig(5), g = r.g; r.start('roam', 'free'); r.secs(1); const P = g.vehicles.player;
    for (const [side, cx] of [['east', 92.5], ['west', 27.5]] as const) {
      g.setpieces.fire(`boardwalk-${side}`, 'player'); r.secs(6);
      for (const [x, z, v] of [[cx - 8, 770, 22], [cx + 12, 772, 14], [cx, 768, 30]]) {
        const h = Math.PI; P.body.setTranslation({ x, y: 4.9, z }, true); P.body.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true); P.body.setLinvel({ x: 0, y: 0, z: v }, true); P.body.setAngvel({ x: 0, y: 0, z: 0 }, true); r.secs(3); expect(P.pos.y).toBeLessThan(3);
        let stage = 0, out = false; r.drive(() => { const I = r.input.drive, dx = cx - P.pos.x, dz = (stage ? 770 : 801) - P.pos.z, w0 = Math.atan2(-dx, -dz) - Math.atan2(-P.fwd.x, -P.fwd.z), w = Math.atan2(Math.sin(w0), Math.cos(w0)), back = Math.abs(w) >= 1.2; I.throttle = !back && P.speed < 9 ? 0.6 : 0; I.brake = back && P.speed < 5 ? 0.7 : 0; I.steer = back ? Math.sign(w) : Math.max(-1, Math.min(1, -w * 1.5)); if (!stage && Math.hypot(dx, dz) < 4) stage = 1; });
        for (let t = 0; t < 40 && !out; t += 0.2) { r.secs(0.2); out = P.pos.y > 3.8 && P.pos.z < 782; } expect(out, `${side} from ${x}, ${z}`).toBe(true);
      }
    }
  }, 120_000);
});
