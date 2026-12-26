/** The last fall (src/modes/crash/stands.ts, run.ts verdict, camera.ts watch): what comes down when time is up is seen, from letting go to lying still, before the bill, and nobody is told that it is over while the plan is open. */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { crashRig, type CrashRig } from './crash-kit';
import { DISTRICTS } from '../src/world/districts/index';
import { allSites } from '../src/modes/crash/list';
import { RUN, SHOW } from '../src/modes/crash/prices';
import { STANDS, standFor } from '../src/modes/crash/stands';
import { Layer } from '../src/core/contracts';
import { OFFICER } from '../src/modes/crash/officer';

const SLOW = 300_000, GAS = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 }, REST = { ...GAS, throttle: 0, boost: false }, ALL = [...DISTRICTS], city = () => crashRig({ districts: ALL }), v = new THREE.Vector3();
/** On the screen (without its outer edge), and no house or ground in between. */
function sees(r: CrashRig, x: number, y: number, z: number): boolean {
  const c = r.camera; v.set(x, y, z).applyMatrix4(c.matrixWorldInverse).applyMatrix4(c.projectionMatrix); if (v.z > 1 || Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.98) return false;
  const p = c.position, l = Math.hypot(x - p.x, y - p.y, z - p.z), h = r.g.physics.ray({ x: p.x, y: p.y, z: p.z }, { x: (x - p.x) / l, y: (y - p.y) / l, z: (z - p.z) / l }, l - 2.5, Layer.WORLD); return !h;
}

describe('the last fall', () => {
  test('every set piece in a plan has a place for the camera, in the open, and nothing in between', async () => {
    const r = await city(); for (const s of allSites()) for (const p of s.plan) if (p.kind === 'setpiece') {
      const S = standFor(p.ref!, s.id), at = `${s.id}: ${p.ref}`; expect(S, at).toBeTruthy(); const [x, y, z] = S!.from, q = r.g.setpieces.list.find((k) => k.id === p.ref)!.pos, d = Math.hypot(q.x - x, q.z - z); expect(y - r.g.world.groundY(x, z), at).toBeGreaterThan(2.5); expect(d, at).toBeGreaterThan(18); expect(d, at).toBeLessThan(130);
      const f = { x: q.x - x, y: q.y + 5 - y, z: q.z - z }, l = Math.hypot(f.x, f.y, f.z), h = r.g.physics.ray({ x, y, z }, { x: f.x / l, y: f.y / l, z: f.z / l }, l - 4, Layer.WORLD); expect(h, at).toBeFalsy();
    }
    { const a = standFor('crane', 'four-way')!, b = standFor('crane', 'level-five')!; expect(Math.hypot(a.from[0] - b.from[0], a.from[2] - b.from[2]), 'two sites, one crane, two pictures').toBeGreaterThan(60); expect(Math.abs(a.yaw - b.yaw)).toBeGreaterThan(0.6); }
    for (const k of Object.keys(STANDS)) expect(r.g.setpieces.list.some((q) => q.id === k.split('/').pop()), k).toBe(true);
  }, SLOW);

  test('hands off after the first hit at all 13 sites with a star attraction: it lets go, falls and lands (or rolls off) in the picture, with its sum, and the bill comes a second later, 17.5 s after the hit at the latest', async () => {
    const r = await city(), C = r.crash.crash, D = r.crash.director, bad: string[] = [], secs: number[] = []; r.bot.stop(); for (const s of allSites()) {
      if (!s.plan.some((p) => p.kind === 'setpiece')) continue; let there = false; for (let seed = 1; seed <= 4 && !there; seed++) { /* a first hit at the site: one streets away ends in TRY AGAIN, not in a finale */ r.pad.override = null; r.start('crash-' + s.id, seed, true); r.bot.start('decent', seed * 31 + 5); expect(r.until(() => C.phase === 'crash', 20), s.id).toBe(true); r.bot.stop(); const P = r.g.vehicles.player.pos; there = Math.hypot(P.x - s.focus.x, P.z - s.focus.z) < s.radius + 40; } expect(there, `${s.id}: hits something at the site`).toBe(true); r.pad.override = { ...REST };
      let t = 0, let_ = -1, down = -1, cut = -1, last = -1, sum = '', said = '', id = ''; const fire = r.g.events.on('setPieceFired', (e) => { if (r.crash.show.staging) { let_ = t; id = e.id; } }) as unknown as () => void, land = r.g.events.on('setPieceLanded', (e) => { if (e.id === id) { down = t; if (!sees(r, e.pos.x, e.pos.y + 1.5, e.pos.z)) bad.push(`${s.id}: lands out of sight`); } }) as unknown as () => void; r.calls.length = 0;
      r.until(() => { t += 1 / 60; if (C.last && last < 0) last = t; if (cut < 0 && D.mode === 'stand') cut = t; if (C.last && C.caption && C.phase === 'crash') said += C.caption + '|'; if (D.rolling && down < 0 && C.plan.some((p) => p.lucky)) down = t; return C.phase === 'bill'; }, 30); fire?.(); land?.(); sum = r.calls.filter((q) => /LUCKY|Lucky/.test(q)).at(-1) ?? ''; secs.push(t);
      const say = `${s.id}: last blast ${last.toFixed(1)}, lets go ${let_.toFixed(1)}, picture ${cut.toFixed(1)}, down ${down.toFixed(1)}, bill ${t.toFixed(1)}`; if (let_ < 0) { bad.push(`${say}: nothing fell`); continue; }
      if (cut < 0 || cut - let_ > 0.2 || let_ - last > 1.5) bad.push(`${say}: late`); if (cut - last < 0.6) bad.push(`${say}: the pile-up is not seen first`); if (down < 0 || t - down < SHOW.look - 0.1) bad.push(`${say}: no look at it`); if (t > 17.5) bad.push(`${say}: too long`); if (!sum) bad.push(`${say}: no sum`); if ([...OFFICER.close].some((q) => said.includes(q))) bad.push(`${say}: "${said}"`);
    } r.pad.override = null; expect(bad).toEqual([]); expect(secs.reduce((a, b) => a + b) / secs.length).toBeLessThan(16.9);
  }, SLOW);

  test('the seconds are counted on the way to the last blast, and what is said then is true', async () => {
    const r = await city(), C = r.crash.crash; r.bot.stop(); const go = async (done: boolean, at = { x: 20, z: -34 } /* within reach of the crane, and nobody presses */) => { r.start('crash-four-way', 1, true); r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 20)).toBe(true); r.pad.override = { ...REST }; if (done) for (let i = 0; i < 3; i++) if (!C.plan[i].done) (r.crash as any).done(i); r.g.vehicles.place(r.g.vehicles.player, { x: at.x, y: 0.4, z: at.z }, 0, 0, false); const seen: number[] = []; r.calls.length = r.captions.length = 0; r.until(() => { C.detonator.ready = false; const n = C.secs ?? 0; if (n !== seen.at(-1)) seen.push(n); return !!C.last; }, 20); r.frame(3); return seen; };
    expect(await go(false), 'while the fire burns there').toEqual([0, 5, 4, 3, 2, 1, 0]); expect(r.calls.some((q) => /^Hurry \| 5 seconds, then the fire takes the crane$/.test(q))).toBe(true); expect(r.calls.at(-1)).toBe('Time is up | The fire gets the crane'); expect(C.caption).toMatch(/crane/); expect(C.caption).toMatch(/fire/i);
    // v0.4: hopelessly far away it is given up, and then there is no clock, no arrow and no talk of the crane any more (what is said about BOOM then: crash-guide.test.ts)
    { const seen = await go(false, { x: 0, z: 34 }); expect(seen.at(-1)).toBe(0); expect(seen, 'the clock goes before it has run out').not.toContain(1); expect(C.plan[2].far).toBe(true); expect(C.mark).toBeNull(); expect(r.calls.join()).not.toMatch(/The fire gets/); expect(OFFICER.time).toContain(C.caption); }
    await go(true); expect(r.calls.join()).not.toMatch(/Time is up \| The fire/); expect(OFFICER.last).toContain(C.caption); r.pad.override = null;
  }, SLOW);

  test('FINISH: nobody hears that time is up, and what the fire brings down has its picture all the same', async () => {
    const r = await city(), C = r.crash.crash, D = r.crash.director; r.bot.stop(); for (const id of ['four-way', 'checkout-time']) { r.start('crash-' + id, 1, true); r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 20)).toBe(true); r.pad.override = { ...REST }; r.secs(3); r.calls.length = r.captions.length = 0; r.pad.press('confirm'); r.frame(8); expect(C.fast).toBe(true); let seen = false, t = 0; expect(r.until(() => { t += 1 / 60; if (D.mode === 'stand' && D.falling) seen = true; return C.phase === 'bill'; }, 9)).toBe(true); expect(seen, id).toBe(true); expect(t, id).toBeLessThan(7); expect(r.calls.join()).not.toMatch(/Time is up/); expect(r.captions.join()).not.toMatch(/time/i); } r.pad.override = null;
  }, SLOW);

  test('a loaded BOOM goes off as the player\'s when time is up, and says so', async () => {
    const r = await city(), C = r.crash.crash; r.bot.stop(); r.start('crash-four-way', 1, true); r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 20)).toBe(true); r.pad.override = { ...REST }; (r.crash.show as any).real = RUN.longest - 0.4; C.detonator.ready = true; (r.crash as any).work.lead(3); r.calls.length = 0; expect(r.until(() => !!C.last, 3)).toBe(true); r.frame(2);
    expect(r.calls.some((q) => /^KABOOM \| .*Time is up, your BOOM goes off/.test(q)), r.calls.join()).toBe(true); r.pad.override = null;
  }, SLOW);
});
