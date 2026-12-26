import { beforeAll, describe, expect, test } from 'vitest';
import { bench, SHORT, type Bench } from '../src/rivals/bench';
import { RIVAL_KEYS, type RivalKey } from '../src/rivals/drivers';
import { createRivals, type Rivals } from '../src/rivals/rivals';
import type { Vehicle } from '../src/core/types';

const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
async function field(keys: RivalKey[], o: Parameters<typeof bench>[0] = {}, laps = 3): Promise<{ b: Bench; R: Rivals; of: (k: RivalKey) => Rivals['list'][number] }> {
  const b = await bench({ ...SHORT, ...o }), R = createRivals(b.g); (b.g as any).rivals = R; b.add(R); R.setCourse({ ...b.course, laps }); R.spawnGrid(keys, R.track!.grid(keys.length)); return { b, R, of: (k) => R.list.find((r) => r.key === k)! };
}
/** Nobody drives the player's car in here: it hovers over the middle of the field, so that the traffic system keeps the streets around the race busy. */
function hover(b: Bench, R: Rivals): void { const m = R.list[R.list.length >> 1], P = b.player; m.at.strip.place(m.at.s - 50, 0, P.pos); P.body.setTranslation({ x: P.pos.x, y: 60, z: P.pos.z }, false); P.body.setLinvel({ x: 0, y: 0, z: 0 }, false); P.body.setGravityScale(0, false); }

describe('a full race: 6 rivals, 2 laps, busy streets', () => {
  let b: Bench, R: Rivals, longest = 0, bad = 0; const places: number[] = [], toasts: string[] = [], lapEvents: number[] = [];
  beforeAll(async () => {
    ({ b, R } = await field(RIVAL_KEYS, { density: 1, seed: 21 }, 2)); R.referee = true; b.events.on('raceFinish', (e) => { if (e.v.kind === 'rival') places.push(e.place); }); b.events.on('raceLap', (e) => { if (e.v.kind === 'rival') lapEvents.push(e.lap); }); b.events.on('toast', (t) => toasts.push(`${t.text}: ${t.sub}`));
    const slow = new Map<number, number>(); b.ms.each.length = 0;
    while (b.now() < 260 && !R.list.every((r) => r.finished)) { hover(b, R); b.step(1); for (const r of R.list) { const v = r.vehicle, s = v.speed < 3 && !r.finished ? (slow.get(r.id) ?? 0) + 1 / 60 : 0; slow.set(r.id, s); longest = Math.max(longest, s); if (!Number.isFinite(v.pos.x + v.pos.y + v.vel.x)) bad++; } }
  }, 240000);
  test('everybody finishes, each in a different place', () => { expect(R.list.map((r) => r.finished)).toEqual(Array(6).fill(true)); expect(new Set(places).size).toBe(6); expect(Math.max(...places)).toBeLessThanOrEqual(7); expect(bad).toBe(0); });
  test('two laps each, and the list is sorted by finishing time', () => { for (const r of R.list) expect(r.stats.laps.length, r.key).toBe(2); expect(lapEvents.filter((l) => l === 2).length).toBe(6); const t = R.list.map((r) => r.finishT); expect(t).toEqual([...t].sort((x, y) => x - y)); });
  test('nobody is stuck for long', () => { expect(longest).toBeLessThan(8); });
  test('they stay in the same race: last is home within a third of the winner\'s time', () => { expect(R.list[5].finishT / R.list[0].finishT).toBeLessThan(1.34); });
  test('mistakes happen, and not only one kind', () => { const kinds = new Set(R.list.flatMap((r) => Object.keys(r.stats.kinds))); expect(R.list.reduce((n, r) => n + r.stats.mistakes, 0)).toBeGreaterThan(3); expect(kinds.size).toBeGreaterThanOrEqual(2); const of = (k: string) => R.list.find((r) => r.key === k)!.stats.mistakes; expect(of('nana')).toBeLessThan(of('moose')); });
  test('they fight each other', () => { expect(R.list.reduce((n, r) => n + r.stats.attacks, 0)).toBeGreaterThan(2); });
  test('somebody has something to say', () => { expect(toasts.length).toBeGreaterThan(0); });
  test('the thinking costs under 0.25 ms per step for all six', () => { expect(median(b.ms.each)).toBeLessThan(0.25); });
});

describe('personality on the clock', () => {
  let R: Rivals; const slide = new Map<string, number>(), mean = new Map<string, number>();
  beforeAll(async () => {
    for (const seed of [5, 6, 7, 8]) { // four nights: with one, three unlucky throws of the dice make a drifter of Nana, and with two the slowest and the fastest differ by luck more than by nature
      const f = await field(RIVAL_KEYS, { seed }, 3), { b } = f; R = f.R; (b.vehicles as any).nearby = (_p: unknown, _r: number, out: Vehicle[]) => { out.length = 0; return out; }; // ghosts: a time trial, all six at once
      for (const r of R.list) r.vehicle.collider.setCollisionGroups(b.g.physics.groups(2, 1));
      while (b.now() < 230 && !R.list.every((r) => r.finished)) { b.step(1); for (const r of R.list) if (r.vehicle.drifting) slide.set(r.key, (slide.get(r.key) ?? 0) + 1 / 60); }
      for (const r of R.list) { const l = r.stats.laps.slice(1); mean.set(r.key, (mean.get(r.key) ?? 0) + l.reduce((a, x) => a + x, 0) / l.length); }
    }
  }, 480000);
  test('average flying laps differ, but by no more than about 8%', () => { const t = [...mean.values()], lo = Math.min(...t), hi = Math.max(...t); expect(R.list.every((r) => r.finished)).toBe(true); expect(hi / lo).toBeLessThan(1.085); expect(hi / lo).toBeGreaterThan(1.015); expect(new Set(t.map((x) => x.toFixed(1))).size).toBeGreaterThanOrEqual(5); });
  test('Kid Static goes sideways, Prudence never does', () => { expect(slide.get('kid') ?? 0).toBeGreaterThan(7); expect(slide.get('prudence') ?? 0).toBeLessThan(0.5); expect(slide.get('kid')!).toBeGreaterThan(4 * (slide.get('nana') ?? 0)); });
  test('Dex takes the alley, Prudence does not', () => { const n = (k: string) => R.list.find((r) => r.key === k)!.stats.shortcuts; expect(n('dex')).toBeGreaterThanOrEqual(1); expect(n('prudence')).toBe(0); });
  test('the tiers are really different', async () => {
    const lap = async (tier: 'easy' | 'hard') => { const f = await field(['nana'], { seed: 5 }, 2); f.R.tier = tier; f.R.spawnGrid(['nana'], f.R.track!.grid(1)); while (!f.R.list[0].finished && f.b.now() < 150) f.b.step(1); return f.R.list[0].stats.laps[1]; };
    const e = await lap('easy'), h = await lap('hard'); expect(e / h).toBeGreaterThan(1.08); expect(e / h).toBeLessThan(1.35);
  }, 120000);
});

describe('grudges on the road', () => {
  /** Puts a car on the course at `total` metres, rolling. */
  const put = (R: Rivals, b: Bench, r: Rivals['list'][number], total: number, side: number, speed: number) => { const T = R.track!, S = T.strip(-1), s = S.fromMain(((total % T.len) + T.len) % T.len), p = S.place(s, side, { x: 0, y: 0, z: 0 }); b.vehicles.place(r.vehicle, p, S.heading(s), speed, true); T.jump(r.at, total); r.fresh = 0; r.pilot.reset(); r.calm(); r.take(S); };
  /** The next stretch at or after d where the line has been straight for 40 m and stays so for 30. */
  const straight = (r: Rivals['list'][number], d: number) => { const L = r.pilot.line, S = L.strip; for (;; d += 6) { let ok = true; for (let x = -40; x <= 30; x += 6) if (Math.abs(S.read(L.k, d + x)) > 0.003) ok = false; if (ok) return d; } };
  test('Dex rams Moose: Moose takes it personally and goes after Dex', async () => {
    const { b, R, of } = await field(['moose', 'dex'], { seed: 9 }, 9), moose = of('moose'), dex = of('dex'); b.step(60); dex.fight.cool = 999; moose.fight.cool = 999; put(R, b, moose, 300, 0, 26); put(R, b, dex, 291.5, 0, 48); b.step(45);
    expect(moose.book.heat(dex.id)).toBeGreaterThan(0.25); moose.fight.cool = 0; let who = 0; for (let i = 0; i < 60 * 60 && !who; i++) { b.step(1); if (moose.fight.on && moose.fight.why === 'grudge') who = moose.fight.target!.id; } expect(who).toBe(dex.id); expect(moose.stats.revenge).toBeGreaterThan(0);
  }, 90000);
  test('Nana\'s PIT: indicator, match speed, one tap at the back wheel, and the other car loses out', async () => {
    const { b, R, of } = await field(['prudence', 'nana'], { seed: 4 }, 99), nana = of('nana'), pru = of('prudence'); b.step(60); pru.fight.choose = () => {}; nana.fight.choose = () => {}; let landed = 0, blinked = 0, calm = 0, taps = 0, spin = 0; const gained: number[] = [], lead = () => nana.at.total - pru.at.total;
    for (let k = 0; k < 10 && landed < 3; k++) {
      const d = straight(nana, 100 + k * 220); put(R, b, pru, d, 2, 40); put(R, b, nana, d - 12, 0, 42); nana.vehicle.boost = 0.6; nana.fight.stop(0); nana.fight.begin('pit', pru.vehicle, 'grudge'); const was = nana.stats.landed;
      for (let i = 0; i < 60 * 24 && nana.fight.on; i++) { b.step(1); const f = nana.fight; if (f.move === 'pit' && f.phase === 0 && nana.vehicle.rig.indicator) blinked++; if (f.phase === 1 && f.pt < 0.03) { taps++; if (Math.abs(nana.vehicle.speed - pru.vehicle.speed) < 4) calm++; } if (nana.stats.landed > was) { const l = lead(); for (let j = 0; j < 180; j++) { b.step(1); if (j < 20) spin = Math.max(spin, Math.abs(pru.vehicle.ang.y)); } gained.push(lead() - l); break; } } landed += nana.stats.landed - was;
    }
    expect(landed).toBeGreaterThanOrEqual(2); expect(blinked).toBeGreaterThan(30); expect(calm / taps).toBeGreaterThan(0.7); expect(spin).toBeGreaterThan(1.2); expect(gained.reduce((x, y) => x + y, 0) / gained.length, `metres won in the 3 s after each tap: ${gained.map((x) => x.toFixed(0))}`).toBeGreaterThan(4); expect(nana.stats.wrecked).toBe(0);
  }, 120000);
  test('the Accountant goes after whoever carries the biggest unbanked chain', async () => {
    const { b, R, of } = await field(['kid', 'accountant', 'dex'], { seed: 3 }, 9), a = of('accountant'), kid = of('kid'); b.step(60 * 9); kid.pot = 3000; kid.mult = 4; kid.potT = 60; kid.bankTick = () => {}; b.step(60); expect(a.audit).toBe(kid.id); expect(of('dex').audit).toBe(0);
  }, 60000);
  test('a wrecked rival is ejected, sits out three seconds and comes back further down the road', async () => {
    const { b, R, of } = await field(['moose', 'kid'], { seed: 3 }, 9), kid = of('kid'), said: string[] = []; b.events.on('toast', (t) => said.push(t.text)); b.step(60 * 6); b.vehicles.place(b.player, { x: kid.vehicle.pos.x, y: 0, z: kid.vehicle.pos.z + 40 }, 0, 0, true); const at = kid.at.total; b.vehicles.wreck(kid.vehicle, 1, 'ram', 2); expect(said).toContain('Kid Static ejected');
    let t = 0; while (kid.vehicle.wrecked && t < 8) { b.step(1); t += 1 / 60; } expect(t).toBeGreaterThan(2.9); expect(t).toBeLessThan(6.5); expect(kid.at.total).toBeLessThan(at - 5); expect(kid.at.total).toBeGreaterThan(at - 230); expect(kid.vehicle.speed).toBeGreaterThan(15); expect(kid.skew).toBeLessThan(0.3); expect(kid.book.heat(1)).toBeGreaterThan(0); void R;
  }, 60000);
  test('put down backwards, sideways against a wall or on the roof, they find their own way back', async () => {
    const { b, R, of } = await field(['nana', 'moose', 'accountant'], { seed: 8 }, 9); b.step(30); const S = R.track!.strip(-1), go = [['nana', Math.PI, 0, 12], ['moose', Math.PI / 2, 8.5, 0], ['accountant', -Math.PI / 2, -8.5, 0]] as const;
    go.forEach(([k, turn, side, sp], i) => { const r = of(k), p = S.place(250 + i * 70, side, { x: 0, y: 0, z: 0 }); b.vehicles.place(r.vehicle, p, S.heading(250 + i * 70) + turn, sp, true); R.track!.jump(r.at, 250 + i * 70); r.pilot.reset(); r.calm(); }); b.step(60 * 7);
    for (const [k] of go) { const r = of(k); expect(r.vehicle.speed, k).toBeGreaterThan(12); expect(r.skew, k).toBeLessThan(0.9); }
    const n = of('nana').vehicle; n.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); n.body.setTranslation({ x: n.pos.x, y: 1.6, z: n.pos.z }, true); n.body.setLinvel({ x: 0, y: 0, z: 0 }, true); b.step(60 * 6); expect(n.up.y).toBeGreaterThan(0.8); expect(n.speed).toBeGreaterThan(8);
  }, 60000);
});
