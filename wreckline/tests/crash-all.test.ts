/** All 14 crash sites on the whole map: they exist, they are sound, RETRY and DRIVE ON work at each of them, and the way from one to the next can be driven. */
import { describe, expect, test } from 'vitest';
import { checkSite, crashRig, type CrashRig } from './crash-kit';
import { brief, nextTime, plain, stepPlace } from '../src/modes/crash/aim';
import { Bill } from '../src/modes/crash/bill';
import { allSites, SITE_LIST } from '../src/modes/crash/list';
import { navOf } from '../src/rivals/nav';

const SLOW = 300_000, IDS = SITE_LIST.map((s) => s[0]), GAS = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 };
const press = (r: CrashRig, a: Parameters<CrashRig['pad']['press']>[0]) => { r.pad.press(a); const n = r.steps; for (let i = 0; i < 12 && r.steps < n + 1; i++) r.frame(); r.frame(); };

describe('all sites', () => {
  test('plans name landmarks: marker, price and hint fit, and nobody is told left or right', async () => {
    const r = await crashRig(), me = r.g.vehicles.player.pos, o = { x: 0, y: 0, z: 0 };
    for (const s of allSites()) for (let i = 0; i < s.plan.length; i++) {
      const p = s.plan[i], at = `${s.id} ${i + 1}`; expect(p.text.length, at).toBeLessThanOrEqual(30); expect(p.text, at).not.toMatch(/\b(left|right)\b/i); expect(plain(p.name).length, at).toBeLessThanOrEqual(22); expect(plain(p.name).length, at).toBeGreaterThan(2); expect(`+${brief(p.bonus)} +x2`.length, at).toBeLessThanOrEqual(16);
      stepPlace(r.g, s, p, me, o); expect(Math.hypot(o.x - s.focus.x, o.z - s.focus.z), at).toBeLessThan(s.radius + 90); expect(o.y, at).toBeGreaterThan(r.g.world.groundY(o.x, o.z) - 1);
      for (const raw of [1e5, 3e6, 9e6]) { const b = new Bill(); b.raw = raw; b.mult = 5; const tip = nextTime(r.g, s, b, s.plan.map((_, k) => k !== i), [], false); expect(tip, at).toMatch(/: about \+\$[\d.]+[KM]$/); expect(tip.length, `${at} ${tip}`).toBeLessThanOrEqual(60); }
    }
    for (const s of allSites()) { const b = new Bill(); b.raw = 8e6; b.mult = 6; const tip = nextTime(r.g, s, b, s.plan.map(() => true), [{ kind: 'x3', gone: false }], false); expect(tip.length, `${s.id} ${tip}`).toBeLessThanOrEqual(60); expect(tip).toContain('about +$'); }
  }, SLOW);
  test('14 of them stand in the city', async () => { await crashRig(); expect(allSites().map((s) => s.id)).toEqual(IDS); expect(new Set(allSites().map((s) => s.name)).size).toBe(14); }, SLOW);
  for (const id of IDS) test(`${id} is sound`, async () => { expect(await checkSite(id)).toEqual([]); }, SLOW);
  for (const id of IDS) test(`${id}: crash, RETRY, DRIVE ON`, async () => {
    const r = await crashRig(), C = r.crash.crash, P = () => r.g.vehicles.player; r.g.save.d.events = {}; r.bot.stop(); r.pad.override = null; r.start('crash-' + id, 3, true); const s = r.crash.site!, at = () => Math.hypot(P().pos.x - s.launch.x, P().pos.z - s.launch.z);
    const parked = s.parked.reduce((n, p) => n + (p.count ?? 1), 0), queue = () => r.g.vehicles.list.filter((v) => v !== P() && v.speed < 0.5 && !v.wrecked).length; expect(queue()).toBeGreaterThanOrEqual(parked); r.bot.start('great', 9);
    expect(r.until(() => C.phase === 'crash', 16), 'hits something').toBe(true); if (Math.hypot(P().pos.x - s.focus.x, P().pos.z - s.focus.z) > s.radius + 90) { /* the test driver ran into somebody on the way there (one start in fourteen at Off the Rails, whatever came before in this file): once more */ r.start('crash-' + id, 4, true); r.bot.start('great', 10); expect(r.until(() => C.phase === 'crash', 16)).toBe(true); expect(Math.hypot(P().pos.x - s.focus.x, P().pos.z - s.focus.z), 'gets to the site').toBeLessThan(s.radius + 90); } r.secs(5); expect(C.bill).toBeGreaterThan(500_000);
    // the same start again, at once: place, speed, queue, street, set pieces
    r.bot.stop(); r.pad.override = { ...GAS, throttle: 0, boost: false }; if (C.phase === 'crash') press(r, 'confirm'); expect(r.until(() => C.phase === 'bill', 9), 'ENTER in a crash is FINISH: the rest runs by fast, then the bill').toBe(true); expect(r.until(() => C.phase === 'done', 14)).toBe(true); const t0 = performance.now(); press(r, 'reset'); const ms = performance.now() - t0; expect(C.phase).toBe('launch'); expect(ms).toBeLessThan(1000); expect(at()).toBeLessThan(4); expect(P().wrecked).toBe(false); expect(P().speed).toBeGreaterThan(s.launch.speed * 0.8); expect(C.bill).toBeLessThan(200_000); expect(C.mult).toBe(1);
    expect(queue()).toBeGreaterThanOrEqual(parked); expect(r.g.setpieces.list.every((q) => !q.fired)).toBe(true); expect(r.g.props.smashed).toBeLessThan(4); expect(C.detonator.have).toBe(0);
    // and off into the city: on the road by the ring, whole, traffic back, a new suggestion with a way to it, and the ring lets you go
    press(r, 'back'); expect(C.phase).toBe('cruise'); r.pad.override = { ...GAS, throttle: 0.4, boost: false }; r.secs(1); expect(C.phase).toBe('cruise'); expect(P().wrecked).toBe(false); expect(P().up.y).toBeGreaterThan(0.8); expect(Math.hypot(P().pos.x - s.ring.x, P().pos.z - s.ring.z), 'on the road that leads on, at most as far away as the other half of a motorway (v0.4)').toBeLessThan(100); expect(P().pos.y).toBeGreaterThan(r.g.world.groundY(P().pos.x, P().pos.z) - 1.5); expect(r.g.traffic.count).toBeGreaterThan(4); expect(r.crash.feed.pods.length).toBe(0); expect(r.g.vehicles.list.some((v) => v.wrecked)).toBe(false);
    expect(C.suggest).toBeTruthy(); expect(C.suggest).not.toBe(id); expect(r.view.next).toBeTruthy(); if (Math.hypot(r.view.next!.x - P().pos.x, r.view.next!.z - P().pos.z) > 45 /* Mind the Gap and Return to Sender begin on the same quay */) expect(r.view.route!.length).toBeGreaterThan(2); const e = r.view.route![r.view.route!.length - 1]; expect(Math.hypot(e.x - r.view.next!.x, e.z - r.view.next!.z)).toBeLessThan(30); r.pad.override = null;
  }, SLOW);
  test('from every ring there is a road to every other ring', async () => {
    const r = await crashRig(), nav = navOf(r.g.world as never)!, S = allSites(), y = (p: { x: number; z: number; y?: number }) => p.y ?? r.g.world.groundY(p.x, p.z), bad: string[] = []; let far = 0;
    for (const a of S) { const from = nav.snap({ x: a.ring.x, y: y(a.ring), z: a.ring.z }, undefined, 60); if (!from) { bad.push(`${a.id}: no road at the ring`); continue; } for (const b of S) if (a !== b) { const w = nav.find(from, nav.goal({ x: b.ring.x, y: y(b.ring), z: b.ring.z }, 12)); if (!w) bad.push(`${a.id} -> ${b.id}`); else far = Math.max(far, w.len); } }
    expect(bad).toEqual([]); expect(far).toBeLessThan(6000);
  }, SLOW);
  test('following the suggestion through the streets leads from site to site', async () => {
    const r = await crashRig(), C = r.crash.crash, P = () => r.g.vehicles.player, been: string[] = [], t: number[] = []; r.g.save.d.events = {}; r.g.save.d.level = 20; r.bot.stop(); r.pad.override = null; (r.g.vehicles as any).autoReset = true; r.start('crash', 5); r.bot.start('decent', 3);
    for (let i = 0; i < 4; i++) {
      let n = 0; const to = C.suggest; const ok = r.until(() => { n++; return C.phase === 'arrive'; }, 150); expect(ok, `${been.at(-1) ?? 'start'} to ${to}: got as far as ${Math.round(P().pos.x)}, ${Math.round(P().pos.z)}`).toBe(true); been.push(C.site!.id); t.push(Math.round(n / 60));
      expect(r.until(() => C.phase === 'crash', 40)).toBe(true); r.secs(2); press(r, 'back'); expect(C.phase).toBe('cruise');
    }
    r.bot.stop(); (r.g.vehicles as any).autoReset = false; console.log('drive between sites:', been.map((b, i) => `${b} ${t[i]} s`).join(', ')); expect(new Set(been).size).toBeGreaterThanOrEqual(3);
  }, SLOW);
  test('driving into the ring opens the site, wherever it is', async () => {
    const r = await crashRig(), C = r.crash.crash; r.g.save.d.level = 20; for (const s of allSites()) { r.start('crash', 2); r.frame(3); const p = { x: s.ring.x, y: s.ring.y ?? r.g.world.groundY(s.ring.x, s.ring.z), z: s.ring.z }, q = { pos: p, heading: s.launch.heading }; r.g.vehicles.place(r.g.vehicles.player, q.pos, q.heading, 8, true); r.frame(20); expect(['arrive', 'guide'], s.id).toContain(C.phase); expect(C.site?.id).toBe(s.id); press(r, 'confirm'); expect(C.phase, s.id).toBe('guide'); r.frame(20); press(r, 'confirm'); expect(C.phase, s.id).toBe('launch'); }
  }, SLOW);
});
