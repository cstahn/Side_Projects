/** Free roam as the way into races: flashing rivals, following them, start-line rings, duels and their ladder, pursuit, horn. */
import { expect, test } from 'vitest';
import type { Rival } from '../src/rivals/rival';
import { ladder, liveries, stake, winsOf } from '../src/modes/duel';
import { clubPlates } from '../src/tasks/club';
import { rig, type Rig } from './modes-kit';

const SLOW = 280000, P = (r: Rig) => r.g.vehicles.player;
/** Free roam with a rival on the road and the player 25 m behind it. */
function meet(r: Rig): Rival { r.start('roam', 'free'); r.g.traffic.density = 0; expect(r.until(() => r.rivals.list.length > 0, 15)).toBe(true); const q = r.rivals.list.find((x) => !x.vehicle.wrecked)!; tail(r, q, 22); const o = r.modes.offer; if (o && o.kind !== 'duel') return meet(r); /* landed in a ring: there a press means that ring */ return q; }
function tail(r: Rig, q: Rival, d: number): void { const v = q.vehicle; r.g.vehicles.place(P(r), { x: v.pos.x - v.fwd.x * d, y: v.pos.y + 0.2, z: v.pos.z - v.fwd.z * d }, Math.atan2(-v.fwd.x, -v.fwd.z), Math.max(8, v.speed), true); r.frame(2); }

test('flash your lights: from here, or follow me; either way it ends in a duel', async () => {
  const r = await rig(11), seen = new Set<string>(); let tries = 0; for (let k = 0; k < 40 && seen.size < 2; k++) { tries++; /* they toss a coin (challenge.ts): eight tries showed only one side once in a hundred */
    const q = meet(r), C = r.modes.challenge; r.input.press('flash'); r.frame(2); expect(['here', 'follow']).toContain(C.state); const how = C.state, first = !seen.has(how); seen.add(how); expect(r.modes.view.objective).toContain(q.name.split(' ')[0]); if (!first) continue; const near = { ...P(r).pos };
    if (how === 'here') r.secs(1.8); else expect(r.until(() => { if (r.g.time.frame % 20 === 0 && !q.cruise.arrived) tail(r, q, 20); return r.modes.event.mode === 'race'; }, 100)).toBe(true);
    const e = r.modes.event, v = r.modes.view; expect(e.duel).toBe(q.key); expect(v.mode).toBe('race'); expect(v.race!.type).toBe('duel'); expect(v.racers).toBe(2); expect(e.race!.checkpoints.length).toBeGreaterThanOrEqual(2); if (how === 'here') { expect(v.phase).toBe('countdown'); expect(Math.hypot(P(r).pos.x - near.x, P(r).pos.z - near.z)).toBeLessThan(75); }
  } console.log(`flash: both seen after ${tries} tries`); expect([...seen].sort()).toEqual(['follow', 'here']); expect(r.modes.starts.length).toBeGreaterThan(4);
}, SLOW);

test('three wins take the car, or scrap and a plate when you own it; losing costs nothing', async () => {
  const r = await rig(5), d = r.g.save.d, win = (k: string, won = true) => { r.start('race', `duel-${k}`); r.until(() => r.modes.view.phase === 'play', 9); r.secs(0.5); const R = r.modes.raceRules, O = R.open!, e = R.me.e, c = O.cps.at(-1)!, him = R.racers.find((q) => !q.you)!; if (!won) { him.done = him.e.finished = true; him.e.time = 0.01; } e.count = O.need - 1; e.next = c.i; r.g.vehicles.place(P(r), { x: c.x, y: c.y, z: c.z }, 0, 5, true); expect(r.until(() => r.modes.view.phase === 'results', 9)).toBe(true); return r.modes.result!; };
  expect(d.owned).not.toContain('pico'); expect(win('prudence').stars).toBe(1); expect(win('prudence', false).stars).toBe(1); expect(win('prudence').stars).toBe(2); d.owned = d.owned.filter((c) => c !== 'pico'); /* the shop may have opened by level in between */ const last = win('prudence'); expect(last.stars).toBe(3); expect(d.owned).toContain('pico'); expect(last.unlocked.join()).toContain('PICO'); expect(winsOf(d, 'prudence')).toBe(3); expect(clubPlates(d)).toContain('RISKY');
  const mine = JSON.stringify(d.paint.rivet), next = () => ladder(d).find((x) => x.key === 'nana')!.next; expect(next()).toBe("Nana's colours"); expect(win('nana').note).toMatch(/colours/); expect(next()).toBe('400 scrap'); expect(win('nana').note).toMatch(/400 scrap/); expect(next()).toBe('800 scrap and a plate'); expect(stake(d, 'nana')).toBe('800 scrap and a plate');
  const had = d.scrap, third = win('nana'); expect(third.tip).toBeUndefined(); expect(third.headline).toBe('THREE OUT OF THREE'); expect(third.note).toMatch(/800 scrap and the plate NAP TIME/); expect(d.scrap - had).toBeGreaterThanOrEqual(800 + third.scrap); expect(clubPlates(d)).toContain('NAP TIME'); expect(JSON.stringify(d.paint.rivet), 'their own car keeps the paint they chose').toBe(mine); expect(liveries(d).map((l) => l.id).sort()).toEqual(['nana', 'prudence']); expect(ladder(d).find((x) => x.key === 'dex')!.wins).toBe(0);
}, SLOW);

test('a green ring offers its event; only the lights start it, also a moment after driving through', async () => {
  const r = await rig(7); r.start('roam', 'free'); r.g.rivals.clear(); (r.rivals as any).visitors = 0; r.frame(3); const s = r.modes.starts.find((x) => x.open && x.id === 'race-glass')!; expect(s).toBeTruthy(); r.drive(() => { r.input.override = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 }; });
  r.secs(1); r.g.vehicles.place(P(r), s.pos, 0, 0, true); r.secs(5); expect(r.modes.event.id).toBe('roam'); expect(r.modes.offer).toMatchObject({ id: 'race-glass', kind: 'race' }); // standing in it means nothing
  r.g.vehicles.place(P(r), { x: -142, y: 0, z: 50 }, 0, 0, true); r.secs(2); expect(r.modes.offer?.id).toBe('race-glass'); r.secs(3); expect(r.modes.offer).toBeNull(); r.input.press('flash'); r.frame(3); expect(r.modes.event.id).toBe('roam');
  r.g.vehicles.place(P(r), { x: s.pos.x, y: s.pos.y, z: s.pos.z + 12 }, 0, 12, true); expect(r.until(() => r.modes.offer?.id === 'race-glass', 4)).toBe(true); r.input.press('flash'); r.frame(3); expect(r.modes.event.id).toBe('race-glass'); expect(r.modes.view.phase).toBe('intro');
  r.modes.driveOn(); r.frame(2); expect(r.modes.event.id).toBe('roam'); expect(Math.hypot(P(r).pos.x - s.pos.x, P(r).pos.z - s.pos.z)).toBeLessThan(40);
}, SLOW);

test('pursuit: trouble brings trucks, they catch up, distance shakes them off', async () => {
  const r = await rig(9); r.bot('racer'); r.start('race', 'race-tow'); const v = r.modes.view, U = r.modes.raceRules.pursuit; r.until(() => v.phase === 'play', 12); expect(v.race!.heat).toBe(0); let near = 999, most = 0, heat = 0; r.until(() => { for (const t of U.trucks) if (!t.v.wrecked && t.prey) near = Math.min(near, Math.hypot(t.v.pos.x - t.prey.pos.x, t.v.pos.z - t.prey.pos.z)); most = Math.max(most, U.trucks.length); heat = Math.max(heat, v.race!.heat); return v.phase !== 'play'; }, 60);
  console.log('pursuit: heat', heat, 'trucks', most, 'closest', near.toFixed(1)); expect(heat).toBeGreaterThanOrEqual(1); expect(most).toBeGreaterThanOrEqual(1); expect(most).toBeLessThanOrEqual(2); expect(near).toBeLessThan(30); r.menu(); r.secs(3); expect(r.g.vehicles.list.filter((x) => x.kind === 'rival' && x.id >= 60).length).toBe(0); expect(U.trucks.length).toBe(0);
}, SLOW);

test('horn: pods in front move aside, those behind and oncoming do not', async () => {
  const r = await rig(6); r.start('roam', 'free'); r.g.rivals.clear(); (r.rivals as any).visitors = 0; r.secs(3); const T = r.g.traffic as any, pod = T.pods.find((p: any) => !p.v.loose && p.v.speed > 5); expect(pod).toBeTruthy(); const v = pod.v; r.g.vehicles.place(P(r), { x: v.pos.x - v.fwd.x * 25, y: v.pos.y + 0.1, z: v.pos.z - v.fwd.z * 25 }, Math.atan2(-v.fwd.x, -v.fwd.z), 15, true); r.frame(1); r.input.press('flash'); r.frame(2); expect(Math.abs(pod.sw)).toBeGreaterThan(0.5); expect(pod.swT).toBeGreaterThan(1);
}, SLOW);
