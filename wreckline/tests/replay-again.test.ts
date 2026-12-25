/** Again and again: every replay begins with a car as new, however smashed it was at the end of the run before, and closing it gives the wreck back. */
import { expect, test } from 'vitest';
import { crashRig } from './crash-kit';
import { film, filmer } from './replay-kit';
import { Tape } from '../src/replay/tape';
import { box, drive, lab, play, step } from '../tools/telemetry/harness';

/** Dents, burns and missing parts of everybody on the tape at a note. */
const worn = (q: any, f: number): { me: string; others: number } => { q.at = f; q.show(); const T = q.tape, bent = (v: any): number => v.dents.filter((i: number) => T.dentF[i] <= f && T.dentK[i] !== 2).length, off = (v: any): number => [...v.parts].filter((p) => p).length; return { me: `${bent(q.hero)} dents, ${off(q.hero)} parts, ${q.hero.wrecked ? 'a wreck' : 'whole'}`, others: q.cast.filter((v: any) => v !== q.hero && (bent(v) || off(v) || v.wrecked)).length }; };
const NEW = '0 dents, 0 parts, whole';

test('the same site three times, then another one: a car as new on the run-up, every time', async () => {
  const R = await crashRig(), g = R.g as any; for (const [site, seed] of [['four-way', 1], ['four-way', 2], ['four-way', 3], ['mind-the-gap', 1]] as const) {
    const F = await film(site, 'great', seed), q = filmer(), P = g.vehicles.player; expect(F.wrecks).toBeGreaterThan(5); expect(worn(q, q.start), `${site} #${seed}, first note`).toEqual({ me: NEW, others: 0 }); expect(worn(q, q.story.hit.f - 3), `${site} #${seed}, just before the first hit`).toMatchObject({ me: NEW }); expect(worn(q, q.end).me).toMatch(/^[1-9]\d* dents.* a wreck/); expect(P.wrecked && P.rig.dentCount > 0, 'the real one is still the wreck').toBe(true);
  }
}, 300000);

test('RESET half way down the run-up and out of a lost crash: the drive before is not in the film', async () => {
  const R = await crashRig(), g = R.g as any, C = R.crash; await film('four-way', 'decent', 1); const T = filmer().tape as Tape; g.playing = true; R.start('four-way', 1, true); R.secs(1); expect(C.phase).toBe('launch'); const n = T.length; expect(n).toBeGreaterThan(20); R.pad.press('reset'); R.secs(.2); expect(C.phase).toBe('launch'); expect(T.length, 'back on the line').toBeLessThan(10);
  R.until(() => C.phase === 'crash', 20); R.secs(1); expect(C.phase).toBe('crash'); (C as any).want = 'again'; R.secs(.2); expect(C.phase).toBe('launch'); expect(T.length, 'a crash that was given up').toBeLessThan(10);
}, 300000);

test('a race after a race, a wreck in the open city and a racer of the grid: what was repaired stays repaired', async () => {
  const L = await lab({ car: 'rivet' }), g = L.g as any; play(L, 'race'); box(L, 0, 2, -120, 30, 2, 1); Object.assign(g, { props: null, setpieces: null }); const t = new Tape(g), foe = L.vs.spawn('sedan', 'rival', { x: .5, y: 0, z: -60 }, .5) as any, go = (): void => { L.vs.place(L.car, { x: 0, y: 0, z: 0 }, 0, 30, true); L.vs.place(foe, { x: .5, y: 0, z: -60 }, .5, 0, true); }; const dents = (): number => { let n = 0; for (let i = 0; i < t.dents; i++) if (t.dentK[i] < 2) n++; return n; };
  go(); drive(L.car, { throttle: 1 }); step(L, 360, () => t.step()); expect(L.car.rig.dentCount).toBeGreaterThan(3); expect(foe.rig.dentCount).toBeGreaterThan(0); expect(dents()).toBeGreaterThan(3);
  go(); t.clear(); drive(L.car, {}); step(L, 10, () => t.step()); expect(dents(), 'a new run: startRun() puts the car on the line and then empties the tape').toBe(0);
  t.clear(); step(L, 10, () => t.step()); expect(dents(), 'emptied twice').toBe(0); drive(L.car, { throttle: 1 }); step(L, 360, () => t.step()); const n = dents(); expect(n).toBeGreaterThan(3); t.clear(); step(L, 4, () => t.step()); expect(dents(), 'not repaired: still bent, as in the open city').toBeGreaterThan(3); go(); step(L, 4, () => t.step()); let after = 0; for (let i = 0, whole = false; i < t.dents; i++) if (t.dentK[i] === 2) whole = true; else if (whole) after++; expect(after, 'towed away and repaired while the tape runs').toBe(0);
});
