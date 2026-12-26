/** When a run is over nothing of a power-up may be left on the results picture: no strip of lamps, no magnet, no light, no warning. */
import { beforeEach, describe, expect, test } from 'vitest';
import { IDS } from '../src/powerups/defs';
import { census, rig, type Rig } from './powerups-rig';

let r: Rig; beforeEach(async () => { r = await rig(); });
const crowd = (): void => { r.v.place(r.me, { x: 0, y: 0, z: 200 }, 0, 20, true); r.cruise(r.me, 20); r.car('rivet', 'rival', 3, 160); for (const [x, z] of [[-3, 172], [3, 140], [-4, 120]]) r.car('sedan', 'traffic', x, z); };

describe('the end of a run', () => {
  test("'runEnd' ends every effect, its lights and its warnings, and empties the pockets", () => {
    for (const id of IDS) {
      crowd(); r.step(); const before = census(r); r.p.give(r.me, id); expect(r.p.use(r.me), id).toBe(true); r.p.give(r.me, 'pinball'); r.secs(0.7); r.g.events.emit('runEnd', { mode: 'race' }); r.p.update!(1 / 60, 1 / 60, 1);
      const c = census(r); expect(r.p.effects.length, id).toBe(0); expect(c.out, id).toBe(0); expect(c.lights, id).toBe(0); expect(c.joints, id).toBe(0); expect(c.bodies, id).toBeLessThanOrEqual(before.bodies); expect(r.p.held(r.me), id).toBeNull(); expect(r.me.mods.scale, id).toBe(1); expect(r.hints[r.hints.length - 1] ?? null, id).toBeNull();
      for (const v of [...r.v.list]) if (v !== r.me) r.v.despawn(v); r.p.reset!(); r.auto.clear(); (r.g.rivals.list as unknown[]).length = 0;
    }
  });
  test('stopAll() in the middle of a wrecked race is quiet: no last bang, no end sound', () => {
    crowd(); r.p.give(r.me, 'hotpotato'); r.p.use(r.me); r.secs(0.8); r.log.length = 0; r.p.stopAll(); r.secs(0.5); expect(r.of('explosion').length).toBe(0); expect(r.of('powerupEnd').length).toBe(0); expect(r.p.effects.length).toBe(0);
  });
  test('what is fixed to a car is gone when the car is a wreck', () => {
    for (const id of ['pinball', 'lovetrap', 'snowplow', 'moonboots'] as const) { r.v.place(r.me, { x: 0, y: 0, z: 0 }, 0, 0, true); r.me.wrecked = false; r.p.give(r.me, id); r.p.use(r.me); r.secs(0.3); r.v.wreck(r.me, 0, 'wall', 1); r.secs(0.2); expect(r.p.effects.length, id).toBe(0); expect(census(r).lights, id).toBe(0); r.p.reset!(); }
  });
});
