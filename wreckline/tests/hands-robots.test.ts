/**
 * "Automatic driving" off, driven by a person made of numbers (Hands in src/debug/bot.ts): sees everything 0.2 s late, does what the sign says, turns in with an error in time, moves the thumb across in a tenth of a second.
 * Four real races. For tables:  C=sign,flat,turbo S=23 TR=0.5 RI=1 FORM=0.18 HELP=0 CAR=tusk R=race-glass BAD=1 npx vitest run tests/hands-robots.test.ts --silent=false
 */
import { describe, expect, test } from 'vitest';
import type { HandsWay } from '../src/debug/bot';
import { FORM } from '../src/modes/form';
import type { Car } from '../src/vehicle/sim';
import { lap, line, share, type Lap } from './corner-kit';
import { rig, type Rig } from './modes-kit';

const E = process.env, SLOW = 900000, FOUR = ['race-glass', 'race-candy', 'race-lumen', 'race-rust'];
const WAYS: Record<string, HandsWay> = { sign: { sig: 0.14 }, exact: { sig: 0.04 }, nobrake: { sig: 0.14, brake: false }, flat: { sig: 0.14, flat: true }, nerve: { sig: 0.14, nerve: 1.12 }, calm: { sig: 0.14, nerve: 0.9 }, turbo: { sig: 0.14, turbo: true }, drift: { sig: 0.14, drift: true }, driftflat: { sig: 0.14, drift: true, flat: true }, slow: { sig: 0.14, react: 18 }, late: { sig: 0.1, late: 0.12 }, early: { sig: 0.1, late: -0.12 }, clumsy: { sig: 0.25, react: 18, nerve: 0.92 } };
interface Run { races?: string[]; seed?: number; help?: boolean; traffic?: number; rivals?: boolean; form?: number; car?: string; watch?: (r: Rig) => void }
async function drive(way: string, o: Run = {}): Promise<Lap[]> {
  const r = await rig(4), L: Lap[] = []; if (o.car) (r.g.vehicles as any).setPlayerCar(o.car); for (const id of o.races ?? FOUR) L.push(await lap(r, id, 'letgo', { by: { ...WAYS[way], seed: o.seed ?? 11 }, help: o.help, traffic: o.traffic ?? 0, rivals: o.rivals, form: o.form, watch: o.watch && (() => o.watch!(r)) }));
  const q = L.map((l) => l.thumbs!.n), sum = (k: keyof (typeof q)[0]) => q.reduce((s, x) => s + x[k], 0), m = sum('secs') / 60; if (E.BAD) for (const l of L) for (const t of l.took) if (!t.ok) console.log('  ', l.id, t.key, 'into', t.into.toFixed(0), 'a', t.angle.toFixed(1), t.why, t.hit);
  console.log(`${line(o.car ?? way, L)}\n   a minute: lifts ${(sum('lifts') / m).toFixed(1)} brakes ${(sum('brakes') / m).toFixed(1)}, gas off ${((sum('off') / sum('secs')) * 100).toFixed(0)} %, brake ${((sum('brakeT') / sum('secs')) * 100).toFixed(0)} %, mean ${((sum('metres') / sum('secs')) * 2.237).toFixed(0)} mph, turbos ${sum('turbos')} ${sum('turboT').toFixed(0)} s, resets ${sum('resets')}, places ${L.map((l) => l.place)}, others quicker by s: ${L.map((l) => l.rel.join(' ') || '-').join(' | ')}`); return L;
}
const time = (L: Lap[]): number => L.reduce((s, l) => s + l.time, 0);

if (E.C) for (const n of E.C.split(',')) test(n, async () => { await drive(n, { races: E.R?.split(','), seed: +(E.S ?? 11), help: E.HELP !== '0', traffic: +(E.TR ?? 0), rivals: !!E.RI, form: E.FORM ? +E.FORM : undefined, car: E.CAR }); }, SLOW);
else describe('by hand', () => {
  test('who does what the sign says takes at least 93 % of the corners, with and without the brake; and nobody else touches wheel or pedals', async () => {
    const bad: string[] = [], L = await drive('sign', { watch: (r) => { const p = r.g.vehicles.player as Car, I = r.input.drive, i = p.input; if (r.modes.view.phase !== 'play' || p.wrecked) return; expect(p.hand).toBe(1); if (i.steer !== I.steer || i.throttle !== I.throttle || i.brake !== I.brake) bad.push(`${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)}`); } });
    expect(bad).toEqual([]); expect(share(L)).toBeGreaterThanOrEqual(0.93); expect(L.every((l) => l.time < 149)).toBe(true); expect(share(await drive('nobrake'))).toBeGreaterThanOrEqual(0.93);
  }, SLOW);
  test('a slow and clumsy one still takes nine out of ten, and so does one without any steering help', async () => { expect(share(await drive('clumsy'))).toBeGreaterThan(0.9); expect(share(await drive('sign', { help: false }))).toBeGreaterThan(0.9); }, SLOW);
  test('lifting matters: full gas all the time misses a good part of them and takes far longer, sliding as well', async () => { for (const way of ['flat', 'driftflat']) { const L = await drive(way, { races: ['race-glass', 'race-rust'] }), k = await drive('sign', { races: ['race-glass', 'race-rust'] }); expect(share(L), way).toBeLessThan(0.8); expect(time(L), way).toBeGreaterThan(time(k) * 1.25); } }, SLOW);
  for (const car of ['tusk', 'ballast', 'nightbus', 'premium']) test(`heavy ones get round as well: ${car}`, async () => { const L = await drive('sign', { car, races: ['race-glass', 'race-rust'] }); expect(share(L)).toBeGreaterThanOrEqual(0.9); }, SLOW);
  test('with traffic and the others at the form of a new player: in the first half of the field on average', async () => {
    const P: number[] = []; let n = 0; for (const [way, seed] of [['turbo', 11], ['sign', 23]] as const) for (const l of await drive(way, { seed, traffic: 0.5, rivals: true, form: FORM })) { P.push(l.place); n += l.racers; } const mean = P.reduce((s, x) => s + x, 0) / P.length, half = (n / P.length + 1) / 2; console.log(`places ${P.join(' ')}: ${mean.toFixed(2)} on average, the middle is ${half.toFixed(2)}`); expect(mean).toBeLessThan(half);
  }, SLOW);
});
