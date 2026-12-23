/** The rules of a crash, as the testers of round 5 asked for them: who did it, what it pays, how a run ends, what the city keeps. */
import { describe, expect, test } from 'vitest';
import { crashRig, playSite, type CrashRig } from './crash-kit';
import { rig } from './modes-kit';
import { glasshouse } from '../src/world/districts/glasshouse';
import { DISTRICTS } from '../src/world/districts/index';
import { Bill } from '../src/modes/crash/bill';
import { Deeds } from '../src/modes/crash/deeds';
import { allSites } from '../src/modes/crash/list';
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
  test('Four-Way Stop: a tanker that goes up by itself is a lucky bonus and no tick; hit by the wreck, by the BOOM or by a thrown car it is step 2', async () => {
    const r = await town(), C = r.crash.crash, tanker = () => parked(r, 'tanker')[0]; await crash(r, 'four-way', { x: 0, z: 20 }); idle(r); const b0 = C.bill, m0 = C.mult; r.g.vehicles.wreck(tanker(), 0, 'pileup', 2); steps(r, 20);
    expect(C.plan[1].done).toBe(false); expect(C.plan[1].lucky).toBe(75_000); expect(C.mult).toBe(m0); expect(C.bill - b0).toBeLessThan(PRICE.tanker * BILL.luck * m0 + 75_000 + 900_000); expect(C.lines).toEqual([]);
    // the wreck itself, steered
    await crash(r, 'four-way', { x: 0, z: 20 }); const t = tanker(), P = r.g.vehicles.player; idle(r); r.g.events.emit('impact', { a: t, b: P, point: { ...t.pos }, normal: { x: 0, y: 0, z: 1 }, speed: 9, force: 1, instigator: 0 }); steps(r); expect(C.plan[1].done, 'it drove into a wreck that nobody steers').toBe(false);
    (r.crash as any).work.lead(1); r.g.events.emit('impact', { a: P, b: t, point: { ...t.pos }, normal: { x: 0, y: 0, z: 1 }, speed: 9, force: 1, instigator: 1 }); steps(r); expect(C.plan[1].done).toBe(true);
    // a car the wreck threw
    await crash(r, 'four-way', { x: 0, z: 20 }); const cab = parked(r, 'taxi')[0]; (r.crash as any).work.threw(cab); r.g.events.emit('impact', { a: cab, b: tanker(), point: { ...tanker().pos }, normal: { x: 0, y: 0, z: 1 }, speed: 9, force: 1, instigator: 1 }); steps(r); expect(C.plan[1].done).toBe(true);
    // the BOOM
    await crash(r, 'four-way', { x: 22, z: 2 }); (r.crash as any).blast(r.g.vehicles.player); steps(r); expect(C.plan[1].done).toBe(true); r.pad.override = null;
  }, SLOW);
  test('a set piece ticks only when the player brings it down', async () => {
    const r = await town(), C = r.crash.crash; await crash(r, 'four-way', { x: 0, z: 0 }); idle(r); expect(r.g.setpieces.fire('crane', 0), 'traffic does not take it away from the player').toBe(false); expect(r.until(() => !!C.plan[2].lucky || C.phase === 'bill', 30)).toBe(true); expect(C.plan[2].lucky, 'the fire of the show does, later').toBe(150_000); expect(C.plan[2].done).toBe(false); expect(r.crash.show.act).toBeGreaterThan(0);
    await crash(r, 'four-way', { x: 20, z: -45 }); (r.crash as any).blast(r.g.vehicles.player); steps(r); expect(C.plan[2].done).toBe(true); r.pad.override = null;
  }, SLOW);
  test('"Land on the queue" means landing on the queue', async () => {
    const r = await city(), C = r.crash.crash, P = r.g.vehicles.player; const q = () => parked(r, 'sedan'); await crash(r, 'mind-the-gap', { x: -870, z: 262 }); expect(C.plan[1].text).toBe('Land on the queue'); expect(q().length).toBe(8);
    idle(r); r.g.vehicles.wreck(q()[2], 0, 'pileup', 2); r.g.physics.explode({ ...q()[4].pos }, 9, 10, 0); steps(r); expect(C.plan[1].done, 'the queue went up by itself').toBe(false); expect(C.plan[1].lucky).toBeGreaterThan(0);
    const a = q()[5], roll = () => { (r.crash as any).work.lead(1); r.g.events.emit('impact', { a: P, b: a, point: { ...a.pos }, normal: { x: 0, y: 0, z: 1 }, speed: 8, force: 1, instigator: 1 }); steps(r); }; r.g.vehicles.place(P, { x: a.pos.x + 9, y: r.g.world.groundY(a.pos.x + 9, a.pos.z) + 0.1, z: a.pos.z }, 0, 0, false); r.secs(3); roll(); expect(C.plan[1].done, 'rolled into it along the road').toBe(false);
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

describe('what it pays', () => {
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
    } r.bot.stop(); r.pad.override = null; expect(sum.none).toBeLessThan(sum.steer * 0.45);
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
