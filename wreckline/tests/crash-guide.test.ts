/** One instruction at a time (last round of v0.3): what is said about BOOM, when a jump counts, and when HURRY may be called. */
import { describe, expect, test } from 'vitest';
import { OFFICER } from '../src/modes/crash/officer';
import { allSites } from '../src/modes/crash/list';
import { RUN } from '../src/modes/crash/prices';
import { crashRig, type CrashRig } from './crash-kit';

const SLOW = 600_000, GAS = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 }, REST = { ...GAS, throttle: 0, boost: false };
const by = (id: string) => allSites().find((s) => s.id === id)!;
async function crash(id: string, at: { x: number; z: number }): Promise<CrashRig> {
  const r = await crashRig(); r.bot.stop(); r.start('crash-' + id, 1, true); r.pad.override = { ...REST }; r.frame(20); r.crash.feed.clear(); r.g.vehicles.place(r.g.vehicles.player, { x: at.x, y: r.g.world.groundY(at.x, at.z) + 0.3, z: at.z }, 0, 1, true); r.frame(2); (r.crash as any).hit = true; r.frame(2); expect(r.crash.phase).toBe('crash'); return r;
}

describe('BOOM', () => {
  test('all sites, robots: the officer, the call-outs and the button never disagree', async () => {
    const r = await crashRig(), C = r.crash.crash, bad: string[] = [], seen: Record<string, number> = {}, free = new Set([...OFFICER.ready, 'Too far now. BOOM is free: use it anywhere.']), tries = process.env.GUIDE ? 3 : 1;
    for (const s of allSites()) for (const who of ['decent', 'great'] as const) for (let seed = 1; seed <= tries; seed++) {
      r.start('crash-' + s.id, seed, true); r.bot.start(who, seed * 31 + 5); let was = '', from = 0, t = 0, calls = 0; const at = (w: string) => `${s.id} ${who}#${seed} ${t.toFixed(1)}s ${w}`;
      r.until(() => {
        t += 1 / 60; if (C.phase !== 'crash') return C.phase === 'bill'; const b = C.boom ?? ''; if (b !== was) { was = b; from = t; seen[b || '-'] = (seen[b || '-'] ?? 0) + 1; } if (!!C.detonator.ready !== !!b && !C.last && t - from > 0.1) bad.push(at(`ready ${C.detonator.ready} but ${b || 'nothing'}`));
        const c = C.caption, wants = /^Now! Press/.test(c) ? 'now' : /^Steer to/.test(c) ? 'steer' : /^Keep BOOM/.test(c) ? 'keep' : free.has(c) ? 'free' : ''; if (wants && wants !== b && t - from > 0.25) bad.push(at(`says "${c}" while ${b || 'not loaded'}`)); if (c.length > 60) bad.push(at('too long: ' + c));
        for (; calls < r.calls.length; calls++) if (/Press|Catch \d+ cars with it/.test(r.calls[calls]) && (b === 'keep' || b === 'steer')) bad.push(at(`calls "${r.calls[calls]}" while ${b}`)); return false;
      }, 60);
    } r.bot.stop(); console.log('states', JSON.stringify(seen)); expect([...new Set(bad)]).toEqual([]); for (const k of ['steer', 'now', 'free']) expect(seen[k], k).toBeGreaterThan(3);
  }, SLOW);

  test('Four-Way Stop: first the crane, "now" only where it works, free when it is out of reach', async () => {
    const r = await crash('four-way', { x: 8, z: -8 }), C = r.crash.crash, c = r.crash as any, P = r.g.vehicles.player, put = (x: number, z: number) => { r.g.vehicles.place(P, { x, y: 0.4, z }, 0, 0, false); r.frame(14); }; C.plan[1].done = true; C.plan[0].done = true; C.detonator.have = C.detonator.need; c.talkT = 0; c.ready(); r.frame(2);
    expect(C.boom).toBe('steer'); expect(r.calls.at(-1)).toBe('DETONATOR | Steer to the crane first'); expect(r.until(() => /^Steer to the crane/.test(C.caption), 2), C.caption).toBe(true); put(24, -48); expect(C.boom).toBe('now'); expect(r.calls.at(-1)).toMatch(/^BOOM NOW \| The crane/); expect(C.caption).toMatch(/^Now!/);
    put(8, 0); expect(C.boom).toBe('steer'); c.show.real = RUN.longest - 1; r.frame(14); expect(C.boom, 'no time left').toBe('free'); expect(C.caption).toMatch(/free/); r.pad.override = null;
  }, SLOW);
  test('a BOOM too far from its target says so', async () => {
    const r = await crash('four-way', { x: 8, z: 2 }), C = r.crash.crash, c = r.crash as any; C.detonator.have = C.detonator.need; c.ready(); r.frame(2); expect(['steer', 'keep']).toContain(C.boom); c.blast(r.g.vehicles.player); expect(r.calls.at(-1)).toMatch(/^KABOOM \| .*Too far from the crane/); r.frame(2); expect(C.boom).toBeUndefined(); r.pad.override = null;
  }, SLOW);
});

describe('a jump counts on the other side', () => {
  test('Mind the Gap: rolled slowly off the edge into the water is no tick, full gas over it is one', async () => {
    const r = await crashRig(), C = r.crash.crash, P = r.g.vehicles.player; r.bot.stop();
    for (const slow of [14, 21]) { r.start('crash-mind-the-gap', 2, true); r.pad.override = { ...GAS, boost: false }; let wet = false; r.until(() => { const o = r.pad.override!; o.throttle = P.speed < slow ? 1 : 0; o.brake = P.speed > slow + 1 ? 1 : 0; if (P.pos.y < 0.5) wet = true; return wet || C.phase !== 'launch'; }, 20); r.pad.override = { ...REST }; r.secs(0.8); expect(C.plan[0].gone, 'said at once').toBe(true); r.secs(2.5); expect(C.plan[0].done, `${slow} m/s, wet ${wet}, at z ${P.pos.z.toFixed(0)}`).toBe(false); expect(C.plan[0].gone).toBe(true); }
    r.start('crash-mind-the-gap', 2, true); r.pad.override = { ...GAS }; let low = 0; expect(r.until(() => { if (C.plan[0].done) { low = P.pos.z; return true; } return false; }, 14), 'jumped').toBe(true); expect(low, 'on the far side').toBeGreaterThan(225); r.pad.override = null;
  }, SLOW);
  test('Off-Ramp, Rush Hour and Level Five: with full gas along the arrows it still ticks', async () => {
    const r = await crashRig(), C = r.crash.crash; for (const id of ['off-ramp', 'rush-hour', 'level-five']) { r.start('crash-' + id, 1, true); r.bot.start('decent', 5); r.until(() => C.phase === 'crash' && r.crash.since > 1.2, 20); expect(C.plan[0].done, id).toBe(true); } r.bot.stop(); r.pad.override = null;
  }, SLOW);
});

describe('HURRY', () => {
  test('Window Shopping: on the way to the shop windows nobody is sent to the generator; let go or finish and it is called', async () => {
    const s = by('window-shopping'), start = async () => { const r = await crash('window-shopping', { x: -20, z: -112 }), C = r.crash.crash; C.plan[0].done = true; r.frame(2); expect(C.mark!.name).toBe('SHOP WINDOWS'); r.calls.length = 0; (r.crash as any).show.real = 7.4; return r; }, ref = s.plan[2].ref!, lean = (r: CrashRig) => { const c = r.crash as any; c.leanAt = c.since; };
    let r = await start(), C = r.crash.crash, run = r.crash as any; lean(r); run.reached(ref); for (let i = 0; i < 12; i++) { lean(r); r.frame(); } expect(r.calls.join()).not.toMatch(/Hurry/); expect(C.mark!.name).toBe('SHOP WINDOWS'); expect(C.plan[2].hot).toBeFalsy();
    run.done(1); r.frame(2); expect(r.calls.join()).toMatch(/Hurry \| \d seconds, then the fire takes the generator/); expect(C.mark!.name).toBe('GENERATOR');
    r = await start(); C = r.crash.crash; run = r.crash as any; run.leanAt = -9; run.reached(ref); r.frame(2); expect(r.calls.join(), 'nobody steers').toMatch(/Hurry/); expect(C.mark!.name).toBe('GENERATOR'); r.pad.override = null;
  }, SLOW);
});

describe('SLOW, up close', () => {
  test('held while the wreck flies the camera goes in to about 60 % and still sees it; let go or stuck it stays where it was', async () => {
    const r = await crash('four-way', { x: 0, z: 20 }), P = r.g.vehicles.player, D = r.crash.director as any, far = () => { const c = r.camera.position; return Math.hypot(c.x - P.pos.x, c.y - P.pos.y, c.z - P.pos.z); };
    const go = async (slow: boolean, high: boolean) => { await crash('four-way', { x: 0, z: 20 }); r.secs(0.8); r.pad.override = { ...REST, drift: slow }; let sum = 0, n = 0, hid = 0; for (let i = 0; i < 66; i++) { P.body.setTranslation({ x: 0, y: high ? 5 : 0.6, z: 20 }, true); P.body.setLinvel(high ? { x: 0, y: 0.5, z: -6 } : { x: 0, y: 0, z: 0 }, true); r.frame(); if (i > 45) { sum += far(); n++; const c = r.camera.position, d = { x: P.pos.x - c.x, y: P.pos.y + 1 - c.y, z: P.pos.z - c.z }, l = Math.hypot(d.x, d.y, d.z); if (r.g.physics.ray(c, { x: d.x / l, y: d.y / l, z: d.z / l }, l - 1.6, 1)) hid++; } } return { d: sum / n, zoom: D.zoom, hid }; };
    const off = await go(false, true), on = await go(true, true), stuck = await go(true, false); console.log('camera', JSON.stringify({ off, on, stuck })); expect(on.zoom).toBeLessThan(0.66); expect(on.d / off.d).toBeLessThan(0.75); expect(on.d).toBeGreaterThan(7.5); expect(on.hid).toBeLessThanOrEqual(off.hid); expect(stuck.zoom).toBeGreaterThan(0.97);
    await go(true, true); r.pad.override = { ...REST }; r.secs(1.8); expect(D.zoom).toBeGreaterThan(0.95); r.pad.override = null;
  }, SLOW);
});
