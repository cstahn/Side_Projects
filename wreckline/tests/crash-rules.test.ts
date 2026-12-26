/** The rules of a crash, as the testers of round 5 asked for them: who did it, what it pays, how a run ends, what the city keeps. */
import { describe, expect, test } from 'vitest';
import { crashRig, playSite, type CrashRig } from './crash-kit';
import { rig } from './modes-kit';
import { glasshouse } from '../src/world/districts/glasshouse';
import { DISTRICTS } from '../src/world/districts/index';
import { Bill } from '../src/modes/crash/bill';
import { Deeds } from '../src/modes/crash/deeds';
import { allSites, siteCards } from '../src/modes/crash/list';
import { ITEM } from '../src/modes/crash/officer';
import { BILL, PRICE, RUN } from '../src/modes/crash/prices';
import { PROPS } from '../src/world/propdefs';
import type { Vehicle } from '../src/core/types';

const SLOW = 300_000, GAS = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 }, REST = { ...GAS, throttle: 0, boost: false }, ALL = [...DISTRICTS];
/** The whole map again, or only downtown: a rig is made once for every set of districts. */
const city = () => crashRig({ districts: ALL }), town = () => crashRig({ districts: [glasshouse] });
const press = (r: CrashRig, a: Parameters<CrashRig['pad']['press']>[0]) => { r.pad.press(a); const n = r.steps; for (let i = 0; i < 12 && r.steps < n + 1; i++) r.frame(); r.frame(); };
/** Rolling at a site, then a first hit where the car is. The traffic stays away, so that nothing happens that the test does not do. */
async function crash(r: CrashRig, id: string, at?: { x: number; y?: number; z: number }): Promise<void> {
  r.bot.stop(); r.start('crash-' + id, 1, true); r.pad.override = { ...REST }; r.frame(20); r.crash.feed.clear(); const P = r.g.vehicles.player; if (at) r.g.vehicles.place(P, { x: at.x, y: at.y ?? r.g.world.groundY(at.x, at.z) + 0.3, z: at.z }, 0, 1, true); r.frame(2); (r.crash as any).hit = true; r.frame(2); expect(r.crash.phase).toBe('crash');
}
/** So many steps of the game, however slowly time runs. */
const steps = (r: CrashRig, n = 3) => { const to = r.steps + n; for (let i = 0; i < 400 && r.steps < to; i++) r.frame(); };
/** Nobody has touched anything for a while. */
const idle = (r: CrashRig) => { const w = (r.crash as any).work as Deeds; w.led = -9; (w as any).last = -99; (w as any).thrown.clear(); };
const parked = (r: CrashRig, def: string) => r.g.vehicles.list.filter((v) => v.def.id === def && r.crash.waits(v.id));

describe('who did it', () => {
  test('thrown cars count, what they hit counts once, and nobody else hands anything on', () => {
    const W = new Deeds(), car = (id: number) => ({ id, kind: 'traffic', instigator: 1, instigatorUntil: 99 }) as unknown as Vehicle, [a, b, c, d] = [1, 2, 3, 4].map((i) => car(100 + i)); W.lead(1); expect(W.hand).toBe(true);
    W.threw(a); expect(W.met(a, b)).toBe(b); expect(W.owns(b)).toBe(true); expect(b.instigator).toBe(0); W.settled(); expect(W.owns(b)).toBe(false); expect(W.met(b, c)).toBeNull(); expect(W.owns(c)).toBe(false); expect(W.met(c, d)).toBeNull(); expect(d.instigator).toBe(0);
    for (let i = 0; i < 100; i++) W.step(1 / 60); expect(W.hand).toBe(false); expect(W.owns(a), 'it lies still by now').toBe(false); for (let i = 0; i < 180; i++) W.step(1 / 60); expect(W.warm).toBe(false);
  });
  test('Four-Way Stop: a tanker that goes up by itself is no tick, and a lucky bonus only on the bill; hit by the wreck, by the BOOM or by a thrown car it is step 2', async () => {
    const r = await town(), C = r.crash.crash, tanker = () => parked(r, 'tanker')[0]; await crash(r, 'four-way', { x: 0, z: 20 }); idle(r); const b0 = C.bill, m0 = C.mult; r.g.vehicles.wreck(tanker(), 0, 'pileup', 2); steps(r, 20);
    expect(C.plan[1].done).toBe(false); expect(C.plan[1].lucky, 'it can still be hit').toBe(0); expect(C.mult).toBe(m0); expect(C.bill - b0).toBeLessThan(PRICE.tanker * BILL.luck * m0 + 900_000); expect(C.lines).toEqual([]); (r.crash as any).toBill(); expect(C.plan[1].done).toBe(false); expect(C.plan[1].lucky).toBe(75_000); expect(r.crash.bill.lines().find((l) => l.text === 'Lucky bonus')!.amount).toBe(75_000); expect(r.calls.join()).not.toMatch(/lucky/i);
    // the wreck itself, steered
    await crash(r, 'four-way', { x: 0, z: 20 }); const t = tanker(), P = r.g.vehicles.player; idle(r); r.g.events.emit('impact', { a: t, b: P, point: { ...t.pos }, normal: { x: 0, y: 0, z: 1 }, speed: 9, force: 1, instigator: 0 }); steps(r); expect(C.plan[1].done, 'it drove into a wreck that nobody steers').toBe(false);
    (r.crash as any).work.lead(1); r.g.events.emit('impact', { a: P, b: t, point: { ...t.pos }, normal: { x: 0, y: 0, z: 1 }, speed: 9, force: 1, instigator: 1 }); steps(r); expect(C.plan[1].done).toBe(true);
    // a car the wreck threw
    await crash(r, 'four-way', { x: 0, z: 20 }); const cab = parked(r, 'taxi')[0]; (r.crash as any).work.threw(cab); r.g.events.emit('impact', { a: cab, b: tanker(), point: { ...tanker().pos }, normal: { x: 0, y: 0, z: 1 }, speed: 9, force: 1, instigator: 1 }); steps(r); expect(C.plan[1].done).toBe(true);
    // the BOOM
    await crash(r, 'four-way', { x: 22, z: 2 }); (r.crash as any).blast(r.g.vehicles.player); steps(r); expect(C.plan[1].done).toBe(true); r.pad.override = null;
  }, SLOW);
  test('a set piece ticks only when the player brings it down, and nobody takes it from them: the fire burns round it until their part is over', async () => {
    const r = await town(), C = r.crash.crash, crane = () => r.g.setpieces.list.find((q) => q.id === 'crane')!; await crash(r, 'four-way', { x: 0, z: 0 }); idle(r); expect(r.g.setpieces.fire('crane', 0), 'traffic does not take it away from the player').toBe(false); (r.crash as any).done(0); (r.crash as any).done(1); idle(r); let hot = 0, left = 1, secs = 0;
    expect(r.until(() => { secs += 1 / 60; if (C.phase === 'crash' && !C.last) { expect(crane().fired, `${secs.toFixed(1)} s after the hit`).toBe(false); expect(C.plan[2].lucky).toBe(0); } if (C.mark?.left !== undefined) { hot ||= secs; expect(C.mark.left).toBeLessThanOrEqual(left + 1e-6); left = C.mark.left; } return C.phase === 'bill'; }, 30)).toBe(true);
    expect(hot, 'the fire gets there').toBeGreaterThan(4); expect(hot).toBeLessThan(10); expect(left, 'the marker says how long').toBeLessThan(0.05); expect(r.calls.join()).toMatch(/Hurry \| \d seconds, then the fire takes the crane/); expect(crane().fired, 'the finale has it').toBe(true); expect(C.plan[2].lucky).toBe(150_000); expect(C.plan[2].done).toBe(false); expect(r.calls.join()).toMatch(/Lucky bonus \| The fire got the crane, \+\$150,000/); expect(secs).toBeGreaterThan(14.8); expect(secs).toBeLessThan(17.6);
    await crash(r, 'four-way', { x: 20, z: -45 }); (r.crash as any).blast(r.g.vehicles.player); steps(r); expect(C.plan[2].done).toBe(true); r.pad.override = null;
  }, SLOW);
  test('"Land on the queue": out of the air at once, or steered into any car of it later. A queue that goes up by itself is nobody\'s landing', async () => {
    const r = await city(), C = r.crash.crash, P = r.g.vehicles.player; const q = () => parked(r, 'sedan'); await crash(r, 'mind-the-gap', { x: -870, z: 262 }); expect(C.plan[1].text).toBe('Land on the queue'); expect(q().length).toBe(8);
    idle(r); r.g.vehicles.wreck(q()[2], 0, 'pileup', 2); r.g.physics.explode({ ...q()[4].pos }, 9, 10, 0); steps(r); expect(C.plan[1].done, 'the queue went up by itself').toBe(false); expect(C.plan[1].lucky).toBe(0); (r.crash as any).roundUp(); expect(C.plan[1].lucky, 'nobody lands by luck').toBe(0);
    const a = q()[5], roll = () => { (r.crash as any).work.lead(1); r.g.events.emit('impact', { a: P, b: a, point: { ...a.pos }, normal: { x: 0, y: 0, z: 1 }, speed: 8, force: 1, instigator: 1 }); steps(r); }; r.g.vehicles.place(P, { x: a.pos.x + 9, y: r.g.world.groundY(a.pos.x + 9, a.pos.z) + 0.1, z: a.pos.z }, 0, 0, false); r.secs(3); (r.crash as any).bill.lit = false; roll(); expect(C.plan[1].done, 'slid into it, nobody has touched the stick').toBe(false); (r.crash as any).bill.lit = true; roll(); expect(C.plan[1].done, 'steered into one of them').toBe(true); C.plan[1].done = (r.crash as any).bill.lit = false;
    P.body.setTranslation({ x: a.pos.x, y: a.pos.y + 6, z: a.pos.z }, true); P.body.setLinvel({ x: 0, y: -4, z: 0 }, true); (r.crash as any).work.lead(9); expect(r.until(() => C.plan[1].done, 4), 'fell on it').toBe(true); r.pad.override = null;
  }, SLOW);
  test('a jump is made with the car, not by a wreck that a blast throws about', async () => {
    const r = await town(), C = r.crash.crash; await crash(r, 'level-five', { x: 94, z: -20 }); r.g.vehicles.player.body.setLinvel({ x: 0, y: 13, z: 0 }, true); (r.crash as any).work.lead(9); r.secs(3); expect(C.plan[0].done).toBe(false);
    r.start('crash-level-five', 1, true); r.pad.override = { ...GAS }; expect(r.until(() => C.plan[0].done, 14), 'off the roof').toBe(true); r.pad.override = null;
  }, SLOW);
  test('every step names something that is there: a queue has cars waiting, a set piece stands, landing comes after a jump', async () => {
    const r = await city(); for (const s of allSites()) s.plan.forEach((p, i) => {
      const at = `${s.id} ${i + 1}: ${p.text}`; if (/land on/i.test(p.text)) expect(p.land && s.plan[i - 1]?.kind === 'jump', at).toBe(true); if (/queue|sideways|coach|lorr|two buses/i.test(p.text + p.name)) expect(p.queue, at).toBe(true);
      if (p.queue) expect(s.parked.some((q) => (!p.ref || q.def === p.ref) && (q.count ?? 1) > 0), at).toBe(true); if (p.ref && p.kind === 'hit' && !r.g.vehicles.defs[p.ref]) expect(PROPS[p.ref], at).toBeTruthy(); if (p.kind === 'setpiece') expect(r.g.setpieces.list.some((q) => q.id === p.ref), at).toBe(true);
    });
  }, SLOW);
});

describe('nobody takes an open step away', () => {
  test('played: as long as the stick works or a BOOM is at work, only the player brings down what the plan is about', async () => {
    const r = await town(), C = r.crash.crash, secs: number[] = []; let own = 0, fire = 0; for (const [id, seed, who] of [['four-way', 1, 'decent'], ['window-shopping', 2, 'decent'], ['level-five', 3, 'great'], ['off-ramp', 1, 'great'], ['window-shopping', 5, 'clumsy'], ['four-way', 4, 'great']] as const) {
      r.pad.override = null; r.start('crash-' + id, seed, true); r.bot.start(who, seed * 31 + 5); expect(r.until(() => C.phase === 'crash', 20)).toBe(true); let n = 0, open = 0; const q = r.g.setpieces.list.find((x) => x.id === r.crash.site!.plan[2].ref)!;
      expect(r.until(() => { n++; if (C.phase !== 'crash') return true; if (q.fired && !C.plan[2].done) { open++; if (open > 6) expect(C.last, `${id} #${seed}: down without the player at ${(n / 60).toFixed(1)} s`).toBe(true); } if (C.last) expect(C.mark).toBeNull(); return false; }, 30)).toBe(true); secs.push(n / 60); if (C.plan[2].done) own++; else if (q.fired) fire++;
    } r.bot.stop(); expect(own + fire).toBeGreaterThanOrEqual(5); expect(own, 'and they do').toBeGreaterThan(0); expect(Math.max(...secs), secs.map((s) => s.toFixed(1)).join()).toBeLessThan(17.8); expect(Math.min(...secs)).toBeGreaterThan(14); expect(secs.reduce((a, b) => a + b) / secs.length).toBeLessThan(16.9);
  }, SLOW);
  test('when the last blast has gone off nobody steers and nobody fires: the player\'s part is over before the fire takes anything', async () => {
    const r = await town(), C = r.crash.crash; await crash(r, 'four-way', { x: 0, z: 0 }); expect(r.until(() => !!C.last, 20)).toBe(true); expect(r.g.setpieces.list.find((q) => q.id === 'crane')!.fired).toBe(false); expect(C.finish).toBe(false); C.detonator.ready = true; const n = C.detonator.blasts; press(r, 'detonate'); expect(C.detonator.blasts).toBe(n); C.detonator.ready = false;
    const W = (r.crash as any).work as Deeds; W.led = 0; r.pad.override = { ...REST, steer: 1 }; steps(r, 3); expect(W.hand, 'the stick is dead').toBe(false); r.pad.override = null;
  }, SLOW);
  test('a BOOM that is still loaded when time is up goes off as the player\'s own, if somebody is there', async () => {
    const r = await town(), C = r.crash.crash, go = async (busy: boolean) => { await crash(r, 'four-way', { x: 20, z: -45 }); idle(r); (r.crash.show as any).real = RUN.longest - 0.05; C.detonator.ready = true; r.g.vehicles.place(r.g.vehicles.player, { x: 20, y: 0.6, z: -45 }, 0, 0, false); if (busy) (r.crash as any).work.lead(1); expect(r.until(() => !!C.last, 3)).toBe(true); steps(r, 4); return C.plan[2].done; };
    expect(await go(true), 'hands on').toBe(true); expect(r.calls.join()).toMatch(/KABOOM/); expect(await go(false), 'hands off: waiting does not pay').toBe(false); r.pad.override = null;
  }, SLOW);
  test('the fuse belongs to the player too: nobody else blows up what the marker stands on, and a BOOM there always works, also when the rest of the fuse has burnt', async () => {
    const r = await city(), C = r.crash.crash, P = r.g.props as any; await crash(r, 'level-five', { x: 60, z: 0 }); idle(r); const m = r.crash.site!.plan[2].mark!, near = () => (P.explosives(m.x, m.z, 6.5) as number[]).length, n = near(); expect(n).toBeGreaterThan(3);
    r.g.physics.explode({ x: m.x + 3, y: 1, z: m.z }, 9, 14, 0); r.g.props.smashInRadius({ x: m.x, y: 1, z: m.z }, 9, 18, 0); steps(r, 30); expect(near(), 'the traffic and the fire leave it alone').toBe(n);
    // the barrels between the marker and the crane are gone: the crane still comes down
    P.hold = null; for (const i of P.explosives(m.x, m.z, 60) as number[]) P.fell(i, { x: 0, y: 0, z: 0 }, 1, 0, true); steps(r, 5); expect(near()).toBe(0); r.g.vehicles.place(r.g.vehicles.player, { x: m.x + 6, y: 0.6, z: m.z }, 0, 0, false); expect(C.plan[2].done).toBe(false); (r.crash as any).blast(r.g.vehicles.player); steps(r, 80); expect(C.plan[2].done).toBe(true); r.pad.override = null;
  }, SLOW);
  test('LUCKY is never called for steering, landing or jumping, nor within three seconds of a BOOM', async () => {
    const r = await city(), C = r.crash.crash; for (const s of allSites()) { r.start('crash-' + s.id, 1, true); const c = r.crash as any; c.enter('crash'); for (const p of s.plan) c.gone.push({ def: p.ref ?? 'sedan', id: p.kind === 'setpiece' ? -2 : 1, at: { x: p.at?.x ?? s.focus.x, y: 0, z: p.at?.z ?? s.focus.z }, r: 0 }, { def: '', id: -1, at: { x: p.at?.x ?? s.focus.x, y: 0, z: p.at?.z ?? s.focus.z }, r: 14 }); c.causes(); expect(C.plan.every((p) => !p.lucky), 'not while it can be done').toBe(true); c.roundUp(); s.plan.forEach((p, i) => { if (C.plan[i].lucky) { expect(['setpiece', 'hit'], `${s.id} ${p.text}`).toContain(p.kind); expect(p.land || p.self, `${s.id} ${p.text}`).toBeFalsy(); } }); }
    await crash(r, 'four-way', { x: 0, z: 0 }); idle(r); let boom = -9, at = -9, t = 0; r.until(() => { t += 1 / 60; if (C.detonator.blasts && boom < 0) boom = t; if (at < 0 && r.calls.some((q) => /lucky/i.test(q))) at = t; return C.phase === 'bill'; }, 30); expect(at).toBeGreaterThan(boom + 2); r.pad.override = null;
  }, SLOW);
  test('a tanker is called out with what it earned, or not at all', async () => {
    const r = await town(); await crash(r, 'four-way', { x: 0, z: 20 }); idle(r); r.g.vehicles.wreck(parked(r, 'tanker')[0], 0, 'pileup', 2); steps(r, 40); expect(r.calls.join()).not.toMatch(/TANKER/);
    await crash(r, 'four-way', { x: 0, z: 20 }); const m = r.crash.bill.mult; (r.crash as any).work.threw(parked(r, 'tanker')[0]); r.g.vehicles.wreck(parked(r, 'tanker')[0], 1, 'pileup', 2); steps(r, 40); expect(r.calls.find((q) => /^TANKER/.test(q))).toBe(`TANKER | +$3,000,000, Bill x${m + 1}`); r.pad.override = null;
  }, SLOW);
});

describe('what the second round of testers found', () => {
  test('nobody is lost on the way to an open step, with a step done or with money on the bill', async () => {
    const r = await town(), C = r.crash.crash, P = r.g.vehicles.player, wait = (n: number) => { let seen = false; for (let i = 0; i < n * 60; i++) { r.frame(); seen ||= !!C.again; } return seen; };
    const out = async (x: number, z: number) => { await crash(r, 'off-ramp', { x: 0, z: 60 }); r.crash.feed.clear(); r.crash.feed.on = false; for (const v of [...r.g.vehicles.list]) if (v !== P) r.g.vehicles.despawn(v); r.g.vehicles.place(P, { x, y: r.g.world.groundY(x, z) + 0.5, z }, 0, 0, false); C.plan.forEach((p) => (p.done = false)); r.frame(3); };
    await out(0, 160); expect(wait(2.5), 'far out, nothing to hit, nothing done').toBe(true); await out(0, 160); (r.crash as any).done(1); expect(wait(2.5), 'a step is done').toBe(false); await out(0, 160); r.crash.bill.raw = 4e6; expect(wait(2.5), 'money on the bill').toBe(false);
    await out(20, -45); C.plan[0].done = C.plan[1].done = true; r.frame(2); expect(C.mark!.name).toBe('CRANE'); C.plan[0].done = C.plan[1].done = false; (r.crash as any).open = (i: number) => i === 2; r.frame(2); expect(C.mark!.name).toBe('CRANE'); expect(wait(2.5), 'at the crane, where step 3 sends them').toBe(false); delete (r.crash as any).open; r.pad.override = null;
  }, SLOW);
  test('Rush Hour: a ramp that was missed is crossed off, and the marker goes on to what a wreck can still do', async () => {
    const r = await city(), C = r.crash.crash, s = allSites().find((q) => q.id === 'rush-hour')!; await crash(r, 'rush-hour', { x: s.focus.x, y: s.focus.y, z: s.focus.z }); expect(C.plan[0].done).toBe(false); expect(C.plan[0].gone).toBe(true); expect(C.plan[0].now).toBe(false); expect(C.plan[1].now).toBe(true); expect(C.mark!.name).toBe('TANKER'); (r.crash as any).done(1); r.frame(2); expect(C.mark!.name).toMatch(/ONCOMING/); r.pad.override = null;
  }, SLOW);
  test('Window Shopping: "Break the shop windows" is done by the wreck in the glass or by a BOOM of the player, not by what they have thrown and not without them', async () => {
    const r = await town(), C = r.crash.crash, P = r.g.vehicles.player, pane = (far: number) => { r.g.events.emit('smash', { type: 'shop_window', value: 190, force: 1, pos: { x: P.pos.x + far, y: 1, z: P.pos.z }, vel: { x: 0, y: 0, z: 0 }, material: 'glass', big: true, instigator: 1 } as never); steps(r); };
    await crash(r, 'window-shopping', { x: 0, z: -108 }); steps(r, 30); (r.crash as any).work.lead(1); pane(15); expect(C.plan[1].done, 'something it threw').toBe(false); (r.crash as any).work.lead(1); pane(3); expect(C.plan[1].done, 'nobody has touched the stick').toBe(false); r.crash.bill.lit = true; (r.crash as any).work.lead(1); pane(3); expect(C.plan[1].done).toBe(true);
    C.plan[1].done = false; r.crash.bill.lit = false; (r.crash as any).work.led = -9; (r.crash as any).ownBoom = true; (r.crash as any).boomAt = r.crash.since; pane(25); expect(C.plan[1].done, 'the BOOM, from across the street').toBe(true); r.pad.override = null;
  }, SLOW);
  test('Pier Pressure: what the first hit has set burning does no step for somebody who only watches', async () => {
    const r = await city(), C = r.crash.crash, P = r.g.vehicles.player; await crash(r, 'pier-pressure', { x: 60, y: 4.8, z: 790 }); steps(r, 40); (r.crash as any).work.lead(1); expect(Math.hypot(P.pos.x - 60, P.pos.z - 850)).toBeGreaterThan(30); expect(r.g.setpieces.fire('wheel-candy', 1), 'a chain that runs on by itself').toBe(false); expect(C.plan[2].done).toBe(false);
    (r.crash as any).boomAt = r.crash.since; expect(r.g.setpieces.fire('wheel-candy', 1), 'a chain from their BOOM').toBe(true); steps(r); expect(C.plan[2].done).toBe(true); r.pad.override = null;
  }, SLOW);
  test('gas and BOOST from the start line, then hands off at the first hit: hardly ever more than bronze at all 14 sites, never gold, and never the whole plan', async () => {
    // a pile-up is chance: over 98 runs 86 brought no medal, 11 bronze and one silver. So three seeds a site and at most two silver ones, instead of one seed and a coin
    const r = await city(), C = r.crash.crash, lucky: string[] = []; r.bot.stop(); for (const [id, seed] of allSites().flatMap((s) => [1, 2, 3].map((k) => [s.id, k] as const))) {
      r.start('crash-' + id, seed, true); r.pad.override = { ...GAS }; r.until(() => C.phase !== 'launch', 20); r.pad.override = { ...REST }; expect(r.until(() => C.phase === 'bill', 30), id).toBe(true); const what = `${id} #${seed}: $${(C.bill / 1e6).toFixed(1)}M`; expect(C.medal, what).toBeLessThanOrEqual(2); if (C.medal > 1) lucky.push(what); expect(C.plan.every((p) => p.done), `${id} #${seed}`).toBe(false);
    } r.pad.override = null; expect(lucky.length, lucky.join(', ')).toBeLessThanOrEqual(2);
  }, SLOW);
  test('an old save: banner, list and save show the same medal, none is taken away, and a best bill over a line of today counts', async () => {
    const r = await town(), d = r.g.save.d, C = r.crash.crash, s = allSites().find((q) => q.id === 'four-way')!, had = d.events; const look = (stars: number, best: number) => { d.events = { 'crash-four-way': { stars, best } }; r.start('crash-four-way', 1, false); const list = siteCards(r.g).find((q) => q.id === 'four-way')!.medal; return [C.won, list, d.events['crash-four-way'].stars, C.sites.find((q) => q.id === 'four-way')?.medal ?? list]; };
    expect(look(3, s.medals[1] + 1), 'an old gold under the line of today').toEqual([3, 3, 3, 3]); expect(look(2, s.medals[2] + 1), 'an old silver over the gold line of today').toEqual([3, 3, 3, 3]); expect(look(1, s.medals[0] - 1)).toEqual([1, 1, 1, 1]); expect(look(0, 100)).toEqual([0, 0, 0, 0]); d.events = had; r.crash.clear();
  }, SLOW);
  test('a BOOM raises the bill only when the wreck was steered into something before it, and says so', async () => {
    const r = await town(), c = r.crash as any, P = r.g.vehicles.player; await crash(r, 'four-way', { x: 0, z: 88 }); /* v0.4: the BOOM for the crane reaches a third farther, so from here it is out of the question */ c.sure = false; const m = c.bill.mult; c.blast(P); expect(c.bill.mult).toBe(m); expect(r.calls.at(-1)).toMatch(/^KABOOM \| It pays more when you steer into something first/);
    await crash(r, 'four-way', { x: 0, z: 34 }); const cab = parked(r, 'taxi')[0]; /* v0.3: and it wants three cars in it, here the row of taxis */ parked(r, 'taxi').forEach((q, i) => r.g.vehicles.place(q, { x: 4 * i - 4, y: 0.4, z: 25 }, 0, 0, true)); c.leanAt = c.since; c.work.lead(1); r.g.events.emit('impact', { a: P, b: cab, point: { ...cab.pos }, normal: { x: 0, y: 0, z: 1 }, speed: 6, force: 1, instigator: 1 }); steps(r); const n = c.bill.mult; c.blast(P); expect(c.bill.mult).toBe(n + 1); expect(r.calls.some((q) => q.startsWith(`KABOOM | Bill x${n + 1}`))).toBe(true); r.pad.override = null;
  }, SLOW);
  test('a BOOM throws the wreck far only where the stick points; it jumps high once and then comes down to where the cars are', async () => {
    const r = await town(), c = r.crash as any, P = r.g.vehicles.player, go = async (steer: number) => { await crash(r, 'four-way', { x: 0, z: 10 }); steps(r, 60); r.g.vehicles.place(P, { x: 0, y: 0.6, z: 10 }, 0, 0, false); c.stick.steer = steer; c.blast(P); const v = P.body.linvel(); return { along: Math.hypot(v.x, v.z), up: v.y }; };
    const lazy = await go(0), led = await go(1); expect(led.along).toBeGreaterThan(14); expect(lazy.along).toBeLessThan(6); expect(led.up).toBeGreaterThan(10); let top = 0, from = r.steps; r.until(() => { top = Math.max(top, P.pos.y); return r.steps - from > 90; }, 8); expect(top, 'the big jump').toBeGreaterThan(2.5);
    r.g.vehicles.place(P, { x: 0, y: 16, z: 10 }, 0, 0, false); c.boomAt = -9; from = r.steps; expect(r.until(() => c.height < 5, 8)).toBe(true); expect((r.steps - from) / 60, 'down from 16 m').toBeLessThan(1); r.pad.override = null;
  }, SLOW);
});

describe('what it pays', () => {
  test('the bill says what the crash earned: the scrap and the way to the next level that were booked', async () => {
    const r = await town(), C = r.crash.crash, d = r.g.save.d; await crash(r, 'four-way', { x: 0, z: 0 }); const a = d.scrap, b = d.notoriety; expect(C.paid).toBeUndefined(); expect(r.until(() => C.phase === 'bill', 30)).toBe(true); expect(C.paid!.scrap).toBeGreaterThan(0); expect(d.scrap - a).toBeGreaterThanOrEqual(C.paid!.scrap); expect(d.notoriety - b).toBe(C.paid!.fame); r.pad.override = null;
  }, SLOW);
  test('steps say first what to do, and no label ends in the middle of a sentence', async () => {
    await city(); for (const s of allSites()) { for (const p of s.plan) { if (p.kind === 'hit') expect(p.text, s.id).toMatch(/^(Hit|Ram|Break|Steer into|Land on|Turbo into)\b/); if (p.kind === 'setpiece') expect(p.text, s.id).toMatch(/\b(blast|bring|light)\b/i); } for (const t of s.targets) expect(`${t.label} ${t.note ?? ''}`, s.id).not.toMatch(/\b(to|the|a|and|of|with)$/i); }
  }, SLOW);
  test('every price on a label is what the bill pays, at every site', async () => {
    await city(); let n = 0; for (const s of allSites()) for (const t of s.targets) for (const m of `${t.label} ${t.note ?? ''}`.matchAll(/\$([\d,]+)/g)) {
      n++; const said = Number(m[1].replace(/,/g, '')), b = new Bill(), glass = PROPS[t.ref!]?.material === 'glass', paid = PRICE[t.ref!] ? b.car(t.ref!, true) : b.prop(PROPS[t.ref!].value, 1, glass); expect(paid, `${s.id}: ${t.label}, ${t.note}`).toBe(said);
      for (let i = 0; i < 5; i++) b.car('sedan', false); expect(PRICE[t.ref!] ? b.car(t.ref!, true) : b.prop(PROPS[t.ref!].value, 2, glass), 'later in the run as well').toBe(said);
    } expect(n).toBeGreaterThanOrEqual(5);
  }, SLOW);
  test('nobody talks about the night where the sun shines, and the bill never does', async () => {
    await city(); expect(Object.values(ITEM).join()).not.toMatch(/night/i); for (const s of allSites()) if ((s.hour ?? 12) > 6 && (s.hour ?? 12) < 20) for (const t of [s.blurb, ...s.targets.map((q) => `${q.label} ${q.note}`), ...s.plan.map((p) => `${p.text} ${p.name}`)]) expect(t, s.id).not.toMatch(/night|moon|midnight/i);
  }, SLOW);
  test('Window Shopping: one yellow generator by the street, and it is the one of the plan', async () => {
    const r = await town(); await crash(r, 'window-shopping'); const s = r.crash.site!, P = r.g.props as any, mark = s.plan[2].mark!; let n = 0; for (let i = 0; i < P.n; i++) { if (P.kinds[P.type[i]].def.id !== 'generator') continue; const x = P.pos[i * 4], z = P.pos[i * 4 + 2]; if (Math.hypot(x - s.focus.x, z - s.focus.z) > s.radius + 14) continue; n++; expect(Math.hypot(x - mark.x, z - mark.z)).toBeLessThan(3); } expect(n).toBe(1); r.pad.override = null;
  }, SLOW);
  test('hands off after the first hit: bronze at most, and less than half of what steering and BOOM make of the same hit', async () => {
    const r = await town(), sum = { none: 0, steer: 0 }; for (const id of ['four-way', 'level-five', 'off-ramp']) for (const seed of [1, 2]) for (const who of ['none', 'steer'] as const) {
      r.pad.override = null; r.start(id, seed, true); r.bot.start('decent', seed * 31 + 5); expect(r.until(() => r.crash.phase === 'crash', 20)).toBe(true); if (who === 'none') { r.bot.stop(); r.pad.override = { ...REST }; } expect(r.until(() => r.crash.phase === 'bill', 40)).toBe(true); sum[who] += r.crash.bill.total; if (who === 'none') expect(r.crash.crash.medal, `${id} #${seed}`).toBeLessThanOrEqual(1);
    } r.bot.stop(); r.pad.override = null; expect(sum.none).toBeLessThan(sum.steer * 0.5); /* 0.45 before v0.3: now every wreck of the pile-up counts, whoever did it */
  }, SLOW);
});

describe('how it ends', () => {
  test('FINISH works from the first moment, on a phone and with keys, and loses nothing that was on its way', async () => {
    const r = await town(), C = r.crash.crash; for (const wait of [0.3, 3]) {
      const go = (): void => { r.bot.stop(); r.start('crash-four-way', 2, true); r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 14)).toBe(true); r.pad.override = { ...REST }; r.secs(wait); }; go(); const had = C.bill; let n = 0; press(r, 'confirm'); expect(C.phase, 'nobody is cut off').toBe('crash'); expect(C.fast).toBe(true); expect(C.finish).toBe(false);
      expect(r.until(() => { n++; return C.phase === 'bill'; }, 8)).toBe(true); expect(n / 60, 'but it is quick').toBeLessThan(6); const paid = r.crash.bill.total, bangs = r.crash.show.bangs; expect(paid).toBeGreaterThan(had); expect(r.crash.show.act).toBe(2); expect(bangs).toBeGreaterThan(0); expect(C.fast).toBe(false);
      go(); expect(r.until(() => C.phase === 'bill', 40)).toBe(true); expect(paid, 'about what it would have come to').toBeGreaterThan(r.crash.bill.total * 0.5);
    } r.pad.override = null;
  }, SLOW);
  test('one name for it, no key on a phone, and R does not end anything', async () => {
    const r = await town(), C = r.crash.crash, ui = r.g.ui as any, was = ui.hint, hints: unknown[] = []; ui.hint = (t: unknown) => hints.push(t); for (const d of ['touch', 'keyboard', 'gamepad'] as const) { r.pad.device = d; r.start('crash-four-way', 3, true); r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 14)).toBe(true); r.pad.override = { ...REST }; hints.length = 0; r.frame(20); press(r, 'reset'); expect(C.phase).toBe('crash'); expect(C.fast).toBe(false); expect(hints).toEqual(d === 'touch' ? [] : [d === 'keyboard' ? 'ENTER: FINISH' : 'Y: FINISH']); }
    r.pad.device = 'keyboard'; ui.hint = was; r.pad.override = null;
  }, SLOW);
  test('a car that stops short: TRY AGAIN at once, one tap, back at the start', async () => {
    const r = await town(), C = r.crash.crash, P = r.g.vehicles.player; r.start('crash-four-way', 1, true); r.pad.override = { ...REST, brake: 1 }; r.frame(30); r.g.vehicles.place(P, { x: 13, y: 0.3, z: 70 }, 1.2, 0, true); let t = 0; expect(r.until(() => { t += 1 / 60; return !!C.again; }, 6)).toBe(true); expect(C.phase).toBe('launch'); expect(t).toBeLessThan(2.4); press(r, 'reset'); expect(C.phase).toBe('launch'); expect(C.again).toBe(false); expect(P.speed).toBeGreaterThan(20); expect(Math.hypot(P.pos.x - 2, P.pos.z - 176)).toBeLessThan(5);
    // a wreck far from everything: the same button, with ENTER too
    r.pad.override = { ...REST }; r.frame(20); r.g.vehicles.place(P, { x: 2, y: 0.3, z: 150 }, 0, 0, true); (r.crash as any).hit = true; t = 0; expect(r.until(() => { t += 1 / 60; return !!C.again; }, 8)).toBe(true); expect(C.phase).toBe('crash'); r.frame(2); expect(C.finish, 'one button').toBe(false); press(r, 'confirm'); expect(C.phase).toBe('launch'); expect(C.again).toBe(false); r.pad.override = null;
  }, SLOW);
  test('a first hit a little short of the site: the wreck is thrown on, into the crossing', async () => {
    const r = await town(), C = r.crash.crash, P = r.g.vehicles.player, F = { x: 0, z: -3 }; r.start('crash-four-way', 1, true); r.pad.override = { ...REST }; r.frame(20); r.g.vehicles.place(P, { x: 11, y: 0.3, z: 66 }, -0.9, 30, true); r.frame(2); (r.crash as any).hit = true; r.frame(2); expect(C.phase).toBe('crash'); let t = 0; expect(r.until(() => { t += 1 / 60; return Math.hypot(P.pos.x - F.x, P.pos.z - F.z) < 32; }, 12), `got to ${P.pos.x.toFixed(0)}, ${P.pos.z.toFixed(0)}`).toBe(true); expect(t).toBeLessThan(8); expect(C.again).toBe(false); r.pad.override = null;
  }, SLOW);
});

describe('what the city keeps', () => {
  test('DRIVE ON: the points from before the crash, no chain, not a point from the crash itself', async () => {
    const r = await rig(4), M = r.modes as any, S = r.g.score, C = () => r.g.modes.view.crash!; r.start('pileup', 'crash'); r.secs(1); S.action('air', 'TEST', 500); S.bank(); const had = S.total; expect(had).toBeGreaterThan(0); S.action('air', 'TEST', 400); const run = M.rules.pileup; run.jump('four-way', true); r.frame(3); expect(C().phase).toBe('guide'); const all = S.total; expect(all, 'the open chain is banked, not lost').toBeGreaterThan(had);
    r.input.press('confirm'); r.frame(4); expect(C().phase).toBe('launch'); run.hit = true; r.secs(3); S.action('smash', 'CRASH', 900); S.bank(); S.action('smash', 'CRASH', 900); expect(S.total).toBeGreaterThan(all); r.input.press('back'); r.frame(4); expect(C().phase).toBe('cruise'); expect(S.total).toBe(all); expect(S.chain.active).toBe(false); r.secs(6); expect(S.total).toBeLessThan(all + 400);
  }, SLOW);
});
void playSite; void RUN;
