/** How a player is led to the target of a step: the edge the arrow stands at, the push of a thumb that knows only left and right, the marker after HURRY, whole shop windows, and TRY AGAIN far from the site. */
import { describe, expect, test } from 'vitest';
import { bends, Lead, stepPlace } from '../src/modes/crash/aim';
import { allSites } from '../src/modes/crash/list';
import { HAND } from '../src/modes/crash/prices';
import { Aim } from '../src/ui/hud/aim';
import { crashRig, type CrashRig } from './crash-kit';

const SLOW = 300_000, GAS = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 }, REST = { ...GAS, throttle: 0, boost: false }, v = (x: number, z: number) => ({ x, y: 0, z }), O = v(0, 0);
/** Rolling at a site, then a first hit where the car is, and no traffic. */
async function crash(id: string, at?: { x: number; y?: number; z: number }): Promise<CrashRig> {
  const r = await crashRig(); r.bot.stop(); r.start('crash-' + id, 1, true); r.pad.override = { ...REST }; r.frame(20); r.crash.feed.clear(); const P = r.g.vehicles.player; if (at) r.g.vehicles.place(P, { x: at.x, y: at.y ?? r.g.world.groundY(at.x, at.z) + 0.3, z: at.z }, 0, 1, true); r.frame(2); (r.crash as any).hit = true; r.frame(2); expect(r.crash.phase).toBe('crash'); return r;
}
const steps = (r: CrashRig, n = 3) => { const to = r.steps + n; for (let i = 0; i < 400 && r.steps < to; i++) r.frame(); };
const stepOf = (id: string, i: number) => allSites().find((s) => s.id === id)!.plan[i];

describe('the side the arrow stands at', () => { // yaw 0 looks along -z: ahead = -z, right = +x
  test('left or right of the wreck it is plain; behind it the side stays while the thumb is held that way, until the other way is clearly shorter', () => {
    const L = new Lead(); expect(L.look('A', O, v(30, -5), 0, 0)).toBe(1); expect(L.look('A', O, v(-30, -5), 0, 1), 'clearly the other side').toBe(-1); expect(L.look('B', O, v(4, 30), 0, 0)).toBe(1);
    for (const x of [2, 0, -2, -6, -12, -20]) expect(L.look('B', O, v(x, 30), 0, 1), `held, ${x} m past straight behind`).toBe(1); expect(L.look('B', O, v(-40, 3), 0, 1), 'three quarters of the way round').toBe(-1);
    expect(L.look('C', O, v(4, 30), 0, 0)).toBe(1); expect(L.look('C', O, v(-6, 30), 0, 0), 'nobody steers: a little is not enough').toBe(1); expect(L.look('C', O, v(-20, 30), 0, 0)).toBe(-1);
    expect(L.look('D', O, v(3, 30), 0, -1), 'straight behind: the way the thumb is held already').toBe(-1); expect(L.look('E', O, v(3, 30), 0, 0)).toBe(1); expect(L.look('E', O, v(-1, 30), 0, -1), 'it goes along with the thumb').toBe(-1);
    expect(L.look('F', O, v(3, 5), 0, 1)).toBe(1); expect(L.look('F', O, v(-5, 2), 0, 1), 'close by it slips past: nobody turns for that').toBe(1);
  });
  test('a thumb that goes where the arrow points gets there from every side, and the arrow never turns against it', () => {
    for (let deg = 0; deg < 360; deg += 15) for (const far of [16, 40]) for (const vx of [-10, 0, 10]) {
      const L = new Lead(), to = v(Math.sin((deg * Math.PI) / 180) * far, -Math.cos((deg * Math.PI) / 180) * far), me = v(0, 0), at = `${deg} degrees, ${far} m, ${vx} m/s`; let sx = vx, sz = 0, t = 0, turns = 0, was = 0, best = 99; const late: number[] = [];
      while (t < 9 && (best = Math.min(best, Math.hypot(to.x - me.x, to.z - me.z))) > 5) {
        t += 1 / 60; const thumb = late.length > 18 ? late[late.length - 19] : 0, side = L.look('T', me, to, 0, thumb), a = Math.atan2(to.x - me.x, -(to.z - me.z)), out = Math.abs(a) > 0.8; if (out) { if (was && side !== was && thumb === was) turns++; was = side; } late.push(out ? side : Math.abs(a) > 0.05 ? Math.sign(a) : (late.at(-1) ?? 1));
        const p = L.course(thumb, 0.3, 0, me, to), s = Math.hypot(sx, sz), al = s > 0.1 ? (p.x * sx + p.z * sz) / s : 0; let ax = p.x * HAND.push, az = p.z * HAND.push; if (s > HAND.crawl && al > 0) { ax -= (sx / s) * al * HAND.push; az -= (sz / s) * al * HAND.push; } sx += ax / 60; sz += az / 60; me.x += sx / 60; me.z += sz / 60;
      } expect(best, at).toBeLessThanOrEqual(5); expect(turns, at).toBe(0); expect(t, at).toBeLessThan(6);
    }
  });
  test('on the screen: behind the lens and below the picture it waits at that edge, in the picture the ring stands on the target', () => {
    const had = (globalThis as any).document, fake = () => ({ classList: { toggle() {} }, style: { setProperty() {}, transform: '' }, append() {}, animate: () => ({}), offsetWidth: 100 }); (globalThis as any).document = { createElement: fake, createTextNode: () => ({ nodeValue: '' }) };
    try {
      // a camera at 0, 10, 0 that looks along -z, 90 degrees high
      const g = { gfx: { camera: { matrixWorldInverse: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -10, 0, 1] }, projectionMatrix: { elements: [390 / 844, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0] } } } } as any, A = new Aim(), x = (pos: { x: number; y: number; z: number }, side?: -1 | 1) => { A.update(g, { name: 'T', price: '', pos, side }, 844, 390, 1, 0, 0, false); return A.x; };
      for (const side of [-1, 1] as const) { const edge = side < 0 ? 34 : 810; for (const px of [-9, -1, 1, 9]) expect(x({ x: px, y: 1, z: 20 }, side), 'behind the lens').toBe(edge); expect(x({ x: 2, y: 0, z: -4 }, side), 'below the picture').toBe(edge); expect(x({ x: 1, y: 8, z: -20 }, side), 'in the picture').toBeGreaterThan(400); expect(x({ x: 1, y: 8, z: -20 }, side)).toBeLessThan(450); }
      expect(x({ x: -5, y: 1, z: 20 })).toBe(34); expect(x({ x: 5, y: 1, z: 20 })).toBe(810);
    } finally { (globalThis as any).document = had; }
  });
});

describe('left and right alone', () => {
  test('a thumb towards the marker pushes up or down the picture as well, a thumb away from it does not, and no thumb pushes nothing', () => {
    const L = new Lead(), go = (steer: number, to: { x: number; z: number }) => { L.reset(); L.look('A', O, { ...to, y: 0 }, 0, steer); const p = L.course(steer, 0.3, 0, O, { ...to, y: 0 }); return { x: p.x, z: p.z }; };
    for (const s of [-1, 1]) { const up = go(s, v(0, -30)), down = go(s, v(0, 30)); expect(up.z, 'ahead: away from the lens').toBeLessThan(-0.7); expect(up.x * s, 'and still to the side of the thumb').toBeGreaterThan(0.4); expect(down.z, 'behind: towards the lens').toBeGreaterThan(0.7); expect(down.x * s).toBeGreaterThan(0.3); }
    expect(go(1, v(30, 0)).x).toBeCloseTo(1); expect(Math.abs(go(1, v(30, 0)).z)).toBeLessThan(0.05); expect(go(1, v(20, -20)).z, 'the more it lies above, the more').toBeGreaterThan(go(1, v(5, -20)).z);
    const off = go(-1, v(20, -20)), plain = L.course(-1, 0.3, 0, O, null); expect(off.x).toBeCloseTo(plain.x); expect(off.z).toBeCloseTo(plain.z); expect(go(0, v(0, 30))).toEqual({ x: expect.closeTo(0), z: expect.closeTo(-0.3) }); expect(go(0.4, v(0, 30)).z, 'half a thumb, half a push').toBeLessThan(0.45);
  });
  test('played on touch, Mind the Gap: the drums behind the wreck are reached by following the arrow, which stays where it is', async () => {
    const r = await crashRig(), C = r.crash.crash, D = r.crash.director, P = r.g.vehicles.player; let all = 0; for (const seed of [21, 23, 25, 27]) {
      r.pad.override = null; r.start('crash-mind-the-gap', seed, true); r.bot.start('decent', seed * 31 + 5); expect(r.until(() => C.phase === 'crash', 20)).toBe(true); r.bot.stop(); const pad = { ...REST, throttle: 1 }; r.pad.override = pad; const late: number[] = []; let turns = 0, was = 0, near = 99;
      r.until(() => { const m = C.mark; if (m?.name === 'RAMP DRUMS') { const x = m.pos.x - P.pos.x, z = m.pos.z - P.pos.z, l = Math.hypot(x, z), a = Math.atan2(x * Math.cos(D.yaw) - z * Math.sin(D.yaw), -x * Math.sin(D.yaw) - z * Math.cos(D.yaw)); if (r.crash.since > 1.5) near = Math.min(near, l); if (Math.abs(a) > 0.8 && l > 10) { if (was && m.side !== was && pad.steer === was) turns++; was = m.side!; } late.push(Math.abs(a) > 0.8 ? m.side! : Math.sign(a)); } else late.push(0); pad.steer = late.length > 18 ? late[late.length - 19] : 0; return !!C.plan[2].done || !!C.last; }, 20);
      all += turns; expect(C.plan[2].done || near < 12, `#${seed}: ${near.toFixed(0)} m`).toBe(true);
    } r.pad.override = null; expect(all, 'one change of sides in four runs at most').toBeLessThan(2);
  }, SLOW);
});

test('the marker stays on the tanker next to the wreck when that burns already: it can still be hit, and the next whole one is at the other end of the street', async () => {
  const r = await crash('four-way', { x: 16, z: -4 }), s = r.crash.site!, V = r.g.vehicles, t = V.list.find((q) => q.def.id === 'tanker')!, out = { x: 0, y: 0, z: 0 }, at = (q: { pos: { x: number; z: number } }) => Math.hypot(out.x - q.pos.x, out.z - q.pos.z) < 0.1, far = V.spawn('tanker', 'traffic', { x: -45, y: 0.3, z: -4 }, 0, { speed: 0 }), me = { x: 16, y: 0, z: -4 };
  stepPlace(r.g, s, s.plan[1], me, out); expect(at(t)).toBe(true); V.wreck(t, 0, 'pileup', 1); stepPlace(r.g, s, s.plan[1], me, out); expect(at(t), 'burning, but close by').toBe(true); stepPlace(r.g, s, s.plan[1], { x: -30, y: 0, z: -4 }, out); expect(at(far), 'over there the whole one is nearer').toBe(true); V.despawn(far); r.pad.override = null;
}, SLOW);

describe('HURRY', () => {
  test('the marker, the ring that burns down and the plan belong to the target with the deadline, unless the player is right at the other one', async () => {
    const r = await crash('mind-the-gap', { x: -870, z: 262 }), C = r.crash.crash, run = r.crash as any, P = r.g.vehicles.player; r.frame(2); expect(C.plan[1].done).toBe(false); expect(C.mark!.name).toBe('QUEUE'); expect(C.plan[1].now).toBe(true); const q = { ...C.mark!.pos }, ref = stepOf('mind-the-gap', 2).ref!;
    r.g.vehicles.place(P, { x: q.x + 5, y: q.y + 1, z: q.z }, 0, 0, false); run.reached(ref); r.frame(1); expect(r.calls.join()).toMatch(/Hurry/); expect(C.mark!.name, 'right at it: finish that first').toBe('QUEUE'); expect(C.mark!.left).toBeUndefined();
    r.g.vehicles.place(P, { x: q.x + 30, y: q.y + 1, z: q.z }, 0, 0, false); r.frame(2); expect(C.mark!.name).toBe('RAMP DRUMS'); expect(C.mark!.left).toBeGreaterThan(0); expect(C.plan.map((p) => p.now)).toEqual([false, false, true]);
    r.g.vehicles.place(P, { x: q.x + 5, y: q.y + 1, z: q.z }, 0, 0, false); r.frame(2); expect(C.mark!.name, 'and it does not go back and forth').toBe('RAMP DRUMS'); run.done(2); r.frame(2); expect(C.mark!.name, 'done: back to what is still open').toBe('QUEUE'); r.pad.override = null;
  }, SLOW);
});

describe('Window Shopping, step 2: break the shop windows', () => {
  const smash = (r: CrashRig, at: { x: number; z: number }, by = 1) => { r.g.events.emit('smash', { type: 'shop_window', value: 190, force: 1, pos: { x: at.x, y: 1, z: at.z }, vel: { x: 0, y: 0, z: 0 }, material: 'glass', big: true, instigator: by } as never); steps(r); };
  test('a BOOM of the player does it from across the street, the first hit, the traffic and somebody who only watches do not', async () => {
    let r = await crash('window-shopping', { x: 0, z: -108 }); const done = () => r.crash.crash.plan[1].done, P = r.g.vehicles.player, run = () => r.crash as any; expect(r.crash.crash.plan[1].text).toMatch(/^Break /);
    smash(r, { x: P.pos.x + 20, z: P.pos.z }); expect(done(), 'thrown about by the first hit').toBe(false); steps(r, 90); smash(r, { x: P.pos.x + 3, z: P.pos.z }); expect(done(), 'nobody has touched anything').toBe(false); run().work.lead(1); smash(r, { x: P.pos.x + 3, z: P.pos.z }, 0); expect(done(), 'other people').toBe(false);
    run().blast(P, false); smash(r, { x: P.pos.x + 20, z: P.pos.z }); expect(done(), 'the last blast of somebody who only watched').toBe(false);
    r = await crash('window-shopping', { x: -8, z: -112 }); steps(r, 30); run().blast(P); steps(r, 50); expect(done(), 'their own BOOM').toBe(true); r.pad.override = null;
  }, SLOW);
  test('the marker always stands at whole windows', async () => {
    const r = await crash('window-shopping', { x: 0, z: -108 }), C = r.crash.crash, G = (r.g.props as any).glass, L = r.g.props as any, s = r.crash.site!, p = s.plan[1], M = p.mark!, me = v(0, -108), out = { ...v(0, 0) }; expect(stepPlace(r.g, s, p, me, out)).toMatchObject({ x: M.x, z: M.z });
    const loose: { x: number; z: number; i: number }[] = []; for (let i = 0; i < L.n; i++) if (L.kinds[L.type[i]].def.id === 'shop_window') loose.push({ x: L.pos[i * 4], z: L.pos[i * 4 + 2], i }); const all = () => [...G.panes.map((q: any, i: number) => ({ x: q.x, z: q.z, i, pane: true })).filter((q: any) => !G.isBroken(q.i)), ...loose.filter((q) => L.state[q.i] === 0)] as { x: number; z: number; i: number; pane?: boolean }[];
    const near = () => Math.min(...all().map((q) => Math.hypot(q.x - out.x, q.z - out.z))), breakAll = (d: number) => { for (const q of all()) if (Math.hypot(q.x - M.x, q.z - M.z) < d) { if (q.pane) G.clear(-1 - q.i); else L.clear([q.i]); } };
    let was = { x: M.x, z: M.z }; for (const d of [4, 9, 20, 34]) { breakAll(d); stepPlace(r.g, s, p, me, out); expect(near(), `${d} m round the mark are broken`).toBeLessThan(0.6); expect(Math.hypot(out.x - M.x, out.z - M.z)).toBeGreaterThanOrEqual(d); expect(Math.hypot(out.x - s.focus.x, out.z - s.focus.z)).toBeLessThan(s.radius + 30); was = { x: out.x, z: out.z }; stepPlace(r.g, s, p, v(20, -120), out); expect({ x: out.x, z: out.z }, 'it does not run after the wreck').toEqual(was); }
    if (!C.plan[1].done) { C.plan[0].done = true; r.frame(2); expect(C.mark!.name).toBe('SHOP WINDOWS'); expect(all().some((q) => Math.hypot(q.x - C.mark!.pos.x, q.z - C.mark!.pos.z) < 0.6)).toBe(true); } r.pad.override = null;
  }, SLOW);
});

describe('far from the site', () => {
  test('Off-Ramp with BOOST and nothing else: the rails turn the car back and it gets there. A first hit streets away: TRY AGAIN comes at once', async () => {
    const r = await crashRig(), C = r.crash.crash, F = allSites().find((s) => s.id === 'off-ramp')!.focus, P = r.g.vehicles.player; r.bot.stop(); r.start('crash-off-ramp', 21, true); r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 20)).toBe(true); expect(Math.hypot(P.pos.x - F.x, P.pos.z - F.z), 'v0.3, last round: no crash in the first bend any more').toBeLessThan(60); r.start('crash-off-ramp', 21, true); r.pad.override = { ...GAS }; r.frame(70); (r.crash as any).hit = true; expect(r.until(() => C.phase === 'crash', 1)).toBe(true); expect(Math.hypot(P.pos.x - F.x, P.pos.z - F.z)).toBeGreaterThan(130); r.pad.override = { ...REST, throttle: 1 };
    let t = 0; expect(r.until(() => { t += 1 / 60; return !!C.again; }, 6)).toBe(true); expect(t).toBeLessThan(2.6); r.secs(2); expect(C.again, 'it stays').toBe(true); r.pad.press('confirm'); r.frame(8); expect(C.phase).toBe('launch'); expect(P.speed).toBeGreaterThan(15); r.pad.override = null;
  }, SLOW);
  test('STRAIGHT ON is said only where the road goes straight on', async () => {
    const r = await crashRig(), S = allSites(), by = (id: string) => bends(S.find((s) => s.id === id)!); for (const id of ['off-ramp', 'off-the-rails', 'brain-freeze']) expect(by(id), id).toBe(true); for (const id of ['four-way', 'window-shopping', 'level-five', 'mind-the-gap']) expect(by(id), id).toBe(false);
    let said = 0; for (let i = 0; i < 24; i++) { r.start('crash-off-ramp', 1, true); expect(r.crash.crash.caption).not.toBe(''); expect(r.crash.crash.caption).not.toMatch(/straight on/i); r.start('crash-four-way', 1, true); if (/straight on/i.test(r.crash.crash.caption)) said++; } expect(said).toBeGreaterThan(0);
  }, SLOW);
});
