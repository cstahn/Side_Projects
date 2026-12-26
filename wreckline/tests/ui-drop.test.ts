/** The grey DROP IT (src/ui/hud/drop.ts): it comes up where the pink one would, if only the diamonds were there. */
import { expect, test } from 'vitest';
import { tooDear } from '../src/ui/hud/drop';
const game = (mayhem: number, o: { z?: number; fired?: boolean; wall?: boolean; speed?: number } = {}): any => ({ playing: true, score: { mayhem }, physics: { ray: () => (o.wall ? { dist: 5 } : null) }, vehicles: { player: { pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, speed: o.speed ?? 30, wrecked: false } }, setpieces: { list: [{ id: 'a', name: 'OVERKILL & SONS', cost: 3, fired: o.fired ?? false, radius: 120, pos: { x: 0, y: 0, z: o.z ?? -100 } }] } });
test('says what is missing for the thing ahead, and nothing when it can be paid, is down, is behind, too near or out of sight', () => {
  expect(tooDear(game(2))?.name).toBe('OVERKILL & SONS'); expect(tooDear(game(0))?.cost).toBe(3); expect(tooDear(game(3))).toBeNull(); expect(tooDear(game(2, { fired: true }))).toBeNull(); expect(tooDear(game(2, { z: 100 }))).toBeNull(); expect(tooDear(game(2, { z: -20 }))).toBeNull(); expect(tooDear(game(2, { z: -400 }))).toBeNull(); expect(tooDear(game(2, { wall: true }))).toBeNull(); expect(tooDear(game(2, { speed: 1 }))).toBeNull();
});
