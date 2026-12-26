/** 'Fair': whole races of the robot against six rivals, everybody with rockets, and the same races without. RACES=60 for the long measurement (half an hour), the test itself runs a few. */
import { expect, test } from 'vitest';
import { PLAYER } from '../src/core/types';
import { Harm } from '../src/world/harm';
import { FOE } from '../src/weapons/foes';
import { Weapons } from '../src/weapons/weapons';
import { rig } from './modes-kit';

const N = +(process.env.RACES ?? 4), IDS = ['race-glass', 'race-candy', 'race-rust', 'race-red'];
test(`${N} races with rockets and ${N} without: the middle place moves by less than one, no rocket takes the player's car, eleven seconds of peace`, async () => {
  const r = await rig(5), G = r.g as any, v = r.modes.view; G.assets ??= { has: () => false, add() {}, names: () => [] }; G.settings.v.rivalsShoot = true; const harm = (G.harm = new Harm(r.g)), w = (G.weapons = new Weapons(r.g)), V = G.vehicles, fix = V.fixedUpdate.bind(V), post = V.postPhysics.bind(V); let armed = true, shots = 0, theirs = 0, killed = 0, gone = 0; const place = (w as any).place.bind(w); (w as any).place = () => (armed ? place() : 'none');
  V.fixedUpdate = (dt: number) => { if (r.input.pressed('powerup')) w.fire(G.vehicles.player); w.fixedUpdate(dt); fix(dt); harm.fixedUpdate(dt); }; V.postPhysics = (dt: number) => { w.postPhysics(dt); post(dt); }; G.events.on('shot', (e: any) => { if (e.v.kind === 'player') shots++; else theirs++; }); G.events.on('wreck', (e: any) => { if (e.victim.kind === 'player') { gone++; if (e.cause === 'weapon' || e.cause === 'blast') killed++; } });
  const P: Record<string, number[]> = { with: [], without: [] }, T: Record<string, number[]> = { with: [], without: [] }, ends: string[] = [], gaps: number[] = [], late: number[] = [];
  for (let i = 0; i < N; i++) for (const k of ['with', 'without'] as const) {
    armed = k === 'with'; r.g.save.d.form = 0.18; G.settings.v.autoDrive = false; w.reset(); harm.reset(); (r as any).renew(100 + i * 7); r.g.save.d.form = 0.18; r.bot('racer', 5 + i); r.start('race', IDS[i % IDS.length]); w.reset(); harm.reset(); const seen = new Set<object>(); let last = -99;
    r.until(() => { for (const a of w.foes.log) if (!seen.has(a)) { seen.add(a); if (last > -90) gaps.push(a.t - last); last = a.t; if (v.timeUsed < FOE.truce) late.push(v.timeUsed); } if (v.phase === 'results') for (const a of w.foes.log) ends.push(a.end || 'missed'); return v.phase === 'results'; }, 260); P[k].push(r.modes.result?.dnf ? 7 : r.modes.result?.place ?? 7); T[k].push(Math.round(v.timeUsed));
  }
  const mid = (a: number[]): number => { const b = [...a].sort((x, y) => x - y); return (b[(b.length - 1) >> 1] + b[b.length >> 1]) / 2; }, mean = (a: number[]): number => a.reduce((s, x) => s + x, 0) / a.length;
  console.log(`with ${P.with.join(' ')} | without ${P.without.join(' ')} | middle ${mid(P.with)} / ${mid(P.without)}, mean ${mean(P.with).toFixed(2)} / ${mean(P.without).toFixed(2)}, seconds ${mean(T.with).toFixed(0)} / ${mean(T.without).toFixed(0)}`); console.log(`player ${shots} shots, rivals ${theirs}; attacks on the player ${ends.length}: ${['hit', 'shaken', 'missed'].map((q) => q + ' ' + ends.filter((e) => e === q).length).join(', ')}; shortest peace ${gaps.length ? Math.min(...gaps).toFixed(1) : '-'} s; wrecks of the player ${gone}, by rockets ${killed}, player id ${PLAYER}`);
  expect(killed).toBe(0); expect(late).toEqual([]); for (const q of gaps) expect(q).toBeGreaterThanOrEqual(FOE.peace); if (N >= 20) expect(Math.abs(mid(P.with) - mid(P.without))).toBeLessThan(1); expect(shots).toBeGreaterThan(0); expect(theirs).toBeGreaterThan(0);
}, 3.6e6);
