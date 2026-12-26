import { describe, expect, it } from 'vitest';
import { QUICK, Sprites, T, WHITE } from '../src/fx/sprites';
import { flare } from '../src/render/gfx';

/** Seconds on the player's clock until the sprite is gone (or its white part is over), at this slow motion. */
function gone(kind: number, life: number, heat: number, scale: number, part = 1): number {
  const s = new Sprites(8, () => 0), i = s.add(kind, 0, 5, 0, 0, 0, 0, life, 1, 2, 1, 1, 1, 1, 0, 0, heat), age = (s as unknown as { t: Float32Array; max: Float32Array }); let t = 0;
  while (age.max[i] > 0 && age.t[i] < life * part && t < 20) { s.sim(scale / 60, 0, 0, undefined, 1 / 60); t += 1 / 60; } return t;
}
describe('the flash of a crash in slow motion', () => {
  it('a flash is over after a moment, however slow the crash is', () => { expect(gone(T.FLASH, .12, 0, 1)).toBeLessThan(.14); expect(gone(T.FLASH, .12, 0, .24)).toBeLessThan(.12 / QUICK + .04); });
  it('a fireball is white only for a moment and then burns in slow motion', () => { expect(gone(T.BALL, .8, 1.5, .24, WHITE)).toBeLessThan(.8 * WHITE / QUICK + .04); expect(gone(T.BALL, .8, 1.5, .24)).toBeGreaterThan(2); });
  it('smoke, sparks and dark fire keep the slow motion', () => { for (const [k, h] of [[T.SMOKE, 0], [T.STREAK, 0], [T.BALL, .5]] as const) expect(gone(k, .3, h, .24)).toBeGreaterThan(1.1); });
  it('nothing moves while the game is paused', () => { const s = new Sprites(8, () => 0), i = s.add(T.FLASH, 0, 5, 0, 0, 0, 0, .12, 1, 2, 1, 1, 1, 1); for (let n = 0; n < 60; n++) s.sim(0, 0, 0, undefined, 1 / 60); expect((s as unknown as { t: Float32Array }).t[i]).toBe(0); });
  it('three lights of one crash close to the lens share one budget, a blast down the street keeps all its light', () => {
    const sum = (d: number, ks: number[]): number => { let spent = 0; for (const k of ks) spent += flare(k, spent, d); return spent; };
    expect(sum(6, [9.5, 9, 3])).toBeLessThan(9.6); expect(sum(6, [2, 1.5])).toBe(3.5); expect(sum(20, [10, 7.5])).toBe(17.5);
  });
});
