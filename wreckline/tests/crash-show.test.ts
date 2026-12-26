/** How a crash builds up (src/modes/crash/show.ts) and what the camera makes of it (camera.ts), played with real physics in Glasshouse. */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { crashRig, type CrashRig } from './crash-kit';
import { glasshouse } from '../src/world/districts/glasshouse';
import { BILL, RUN, SHOW } from '../src/modes/crash/prices';

const O = { districts: [glasshouse] }, SLOW = 300_000, v = new THREE.Vector3();
const press = (r: CrashRig, a: Parameters<CrashRig['pad']['press']>[0]) => { r.pad.press(a); const n = r.steps; for (let i = 0; i < 12 && r.steps < n + 1; i++) r.frame(); r.frame(); };
interface Seen { secs: number; money: { t: number; d: number; slow: boolean; /** After the last blast: the last fall runs at full speed. */ end: boolean }[]; inView: number; frames: number; far: number; near: number; landedAt: number; firedAt: number; acts: number[] }
/** One whole crash, in seconds of real time. */
async function watch(id: string, seed: number, skill: 'clumsy' | 'decent' | 'great'): Promise<Seen> {
  const r = await crashRig(O), c = r.crash, C = c.crash; r.start('crash-' + id, seed, true); r.bot.start(skill, seed * 31 + 5); expect(r.until(() => C.phase === 'crash', 20)).toBe(true);
  const o: Seen = { secs: 0, money: [], inView: 0, frames: 0, far: 0, near: 1e9, landedAt: -1, firedAt: -1, acts: [] }; let was = C.bill;
  r.until(() => {
    if (C.phase !== 'crash') return true; o.secs += 1 / 60; if (C.bill > was) o.money.push({ t: o.secs, d: C.bill - was, slow: r.g.time.scale < 0.85, end: !!C.last }); was = C.bill; if (o.acts[o.acts.length - 1] !== c.show.act) o.acts.push(c.show.act);
    const e = r.log.find((x) => x.k === 'setPieceFired'); if (e && o.firedAt < 0) o.firedAt = o.secs; const P = r.g.vehicles.player.pos, q = r.camera; v.set(P.x, P.y + 1, P.z).applyMatrix4(q.matrixWorldInverse).applyMatrix4(q.projectionMatrix);
    if (!c.director.away && !C.last) { o.frames++; if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1) o.inView++; const d = q.position.distanceTo(new THREE.Vector3(P.x, P.y, P.z)); if (o.secs > 1) o.near = Math.min(o.near, d); o.far = Math.max(o.far, d); } return false;
  }, 60); r.bot.stop(); return o;
}

describe('the show', () => {
  test('ten to eighteen seconds, slow while money flows, dearest towards the end, the wreck always in the picture', async () => {
    let early = 0, all = 0, slow = 0, steered = 0; const secs: number[] = []; for (const [id, seed, k] of [['four-way', 1, 'decent'], ['window-shopping', 2, 'great'], ['level-five', 3, 'decent'], ['off-ramp', 4, 'clumsy'], ['four-way', 5, 'great']] as const) {
      const o = await watch(id, seed, k), T = o.money.reduce((s, m) => s + m.d, 0); secs.push(o.secs); expect(o.secs, `${id} #${seed}`).toBeGreaterThan(10); expect(o.secs, `${id} #${seed}`).toBeLessThan(RUN.last + SHOW.after + 0.5);
      expect(o.acts, `${id} #${seed} has all its acts`).toEqual([0, 1, 2]); expect(o.inView / o.frames, `${id} #${seed}: wreck in the picture`).toBeGreaterThan(0.97); expect(o.far).toBeGreaterThan(28); expect(o.near).toBeGreaterThan(5);
      all += T; for (const m of o.money) { if (m.t < o.secs / 3) early += m.d; if (m.end) continue; steered += m.d; if (m.slow) slow += m.d; }
    }
    expect(slow / steered, 'for as long as somebody steers').toBeGreaterThan(0.9); expect(early / all).toBeLessThan(0.34); expect(secs.reduce((a, b) => a + b) / secs.length).toBeLessThan(18.5);
  }, SLOW);
  test('nobody steers, nobody presses anything: it still builds up and ends', async () => {
    const r = await crashRig(O), C = r.crash.crash; r.bot.stop(); r.pad.override = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 }; r.start('crash-four-way', 6, true); expect(r.until(() => C.phase === 'crash', 14)).toBe(true); r.pad.override = { ...r.pad.override, throttle: 0, boost: false }; let t = 0, last = false;
    expect(r.until(() => { t += 1 / 60; last ||= !!C.last; return C.phase === 'bill'; }, 30)).toBe(true); expect(t).toBeLessThan(21); expect(last, 'one wide look').toBe(true); expect(r.crash.show.bangs).toBeGreaterThan(0); expect(C.last).toBe(false); r.pad.override = null;
  }, SLOW);
  test('FINISH is offered as soon as the first hit has been seen; what is still on its way runs by fast and is counted', async () => {
    const r = await crashRig(O), C = r.crash.crash; r.bot.stop(); r.start('crash-four-way', 2, true); r.pad.override = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 }; expect(r.until(() => C.phase === 'crash', 14)).toBe(true); r.pad.override = { ...r.pad.override, throttle: 0, boost: false };
    r.secs(RUN.finish * 0.5); expect(C.finish).toBeFalsy(); expect(C.phase).toBe('crash'); r.secs(RUN.finish); expect(C.finish).toBe(true); const bill = C.bill; press(r, 'bank'); expect(C.fast).toBe(true); expect(C.finish).toBe(false); expect(r.until(() => C.phase === 'bill', 8)).toBe(true); expect(C.bill).toBeGreaterThanOrEqual(bill); r.pad.override = null;
  }, SLOW);
  test('a set piece is waited for, paid once, and cheaper when it came down by itself', async () => {
    const r = await crashRig(O), C = r.crash.crash, c = r.crash; r.bot.stop(); const go = (own: boolean) => { r.start('crash-four-way', 3, true); r.pad.override = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 }; expect(r.until(() => C.phase === 'crash', 14)).toBe(true); r.pad.override = { ...r.pad.override!, throttle: 0, boost: false }; (c as any).work.lead(2); if (own) r.g.setpieces.fire('crane', 1, { x: 0, y: 0, z: 0 }); /* else the fire of the show gets there */ let down = false; const off = r.g.events.on('setPieceLanded', () => { down = true; }); expect(r.until(() => { expect(C.phase).toBe('crash'); return down; }, 20)).toBe(true); (off as unknown as (() => void) | undefined)?.(); r.frame(2); return c.bill.lines(99).find((l) => /Crane/.test(l.text))!.amount; };
    const own = go(true), luck = go(false); expect(own).toBe(BILL.piece); expect(luck).toBeLessThan(own * 0.5); r.g.events.emit('setPieceLanded', { id: 'crane', pos: { x: 0, y: 0, z: -50 }, power: 1, by: 1 }); expect(c.bill.pieces, 'once').toBe(1); r.pad.override = null;
  }, SLOW);
});
