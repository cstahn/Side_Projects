import { beforeAll, describe, expect, test, vi } from 'vitest';
import { rig, tactics, type Rig } from './tasks-rig';
import { DT, fakeGame } from './tasks-fake';
import { createTasks, PACE, TASK_IDS } from '../src/tasks/tasks';
import { Job, type Finish } from '../src/tasks/job';
import { Blackout, LightsOut } from '../src/tasks/lightsout';
vi.setConfig({ testTimeout: 60000 }); // the build machine is often busy

/** A task that is always possible and lasts a while. */
class Dummy extends Job { readonly title = 'Dummy'; n = 0; constructor(k: any, readonly id: string, override readonly race: boolean) { super(k); } plan() { return true; } begin() { this.n++; this.view.timeLeft = 20; } step(): Finish | null { return null; } late(): Finish { return { won: this.n % 2 === 0, text: 'X', sub: '' }; } }
function director(mode = 'roam') {
  const f = fakeGame(), t = createTasks(f.g), log: { id: string; at: number; end: number }[] = []; f.view.mode = mode; f.g.events.emit('runStart', { mode: mode as any });
  (t as any).jobs = TASK_IDS.map((id, i) => new Dummy(t, id, i % 2 === 0)); let now = 0; f.g.events.on('taskStart', (e) => log.push({ id: e.id, at: now, end: -1 })); f.g.events.on('taskEnd', () => { log.at(-1)!.end = now; });
  const secs = (s: number) => { for (let i = 0; i < s / DT; i++) { now += DT; (f.g.time as any).now = now; t.fixedUpdate!(DT); if (t.proposal) t.accept(); /* free roam asks, and this player always says yes */ } }; return { ...f, t, log, secs, get now() { return now; } };
}

describe('the director', () => {
  test('free roam: first one soon, then 45 to 75 s apart, never two at once, nothing repeats soon', () => {
    const d = director(); d.secs(2400); expect(d.log.length).toBeGreaterThan(24); expect(d.log[0].at).toBeGreaterThanOrEqual(PACE.first[0] - 0.1); expect(d.log[0].at).toBeLessThanOrEqual(PACE.first[1] + 0.1);
    for (let i = 1; i < d.log.length; i++) { const gap = d.log[i].at - d.log[i - 1].end; expect(gap).toBeGreaterThanOrEqual(PACE.roam[0] - 0.1); expect(gap).toBeLessThanOrEqual(PACE.roam[1] + 0.1); expect(d.log.slice(Math.max(0, i - PACE.memory), i).map((x) => x.id)).not.toContain(d.log[i].id); }
    expect(new Set(d.log.map((x) => x.id)).size).toBe(TASK_IDS.length);
  });
  test('races: rarer, and only the kinds that fit', () => { const d = director('race'); d.secs(1200); const fit = TASK_IDS.filter((_, i) => i % 2 === 0) as string[]; expect(d.log.length).toBeGreaterThan(5); for (let i = 0; i < d.log.length; i++) { expect(fit).toContain(d.log[i].id); if (i) expect(d.log[i].at - d.log[i - 1].end).toBeGreaterThanOrEqual(PACE.race[0] - 0.1); } });
  test('never in the arena or Pile-Up, when switched off, or right before the time runs out', () => { for (const m of ['arena', 'pileup']) { const d = director(m); d.secs(300); expect(d.log.length).toBe(0); } const a = director(); a.t.enabled = false; a.secs(300); expect(a.log.length).toBe(0); const b = director(); b.view.timeLeft = 20; b.secs(200); expect(b.log.length).toBe(0); });
  test('waits for a quiet moment: not while wrecked, not right after a set piece, not on a big chain', () => {
    const d = director(); d.me.wrecked = true; d.secs(60); expect(d.log.length).toBe(0); d.me.wrecked = false; d.secs(1); expect(d.log.length).toBe(1);
    const e = director(); e.secs(13.5); for (let i = 0; i < 9; i++) { e.g.events.emit('setPieceFired', { id: 'x', name: 'x', by: 1, pos: { x: 0, y: 0, z: 0 }, routeBreaker: false }); e.secs(1); } expect(e.log.length).toBe(0); e.secs(9); expect(e.log.length).toBe(1);
    const c = director(); (c.g.score.chain as any).active = true; c.g.score.chain.mult = 12; c.secs(23); expect(c.log.length).toBe(0); c.secs(12); expect(c.log.length).toBe(1); // but it does not wait forever
  });
  test('winning makes it harder, losing makes it easier; ignoring changes nothing', () => {
    const d = director(), s = d.t.debug.skill, a = s.cargo; d.t.offer('cargo'); d.t.debug.finish(true); expect(s.cargo).toBeGreaterThan(a); const b = s.cargo; d.t.offer('cargo'); d.t.debug.finish(false); expect(s.cargo).toBeLessThan(b); for (let i = 0; i < 30; i++) { d.t.offer('repo'); d.t.debug.finish(false); } expect(s.repo).toBe(0);
  });
  test('a win pays: points, scrap and notoriety', () => { const d = director(), x = { ...d.g.save.d }; d.t.offer('cargo'); d.t.debug.finish(true); expect(d.actions[0].kind).toBe('task'); expect(d.actions[0].points).toBeGreaterThan(1500); expect(d.g.save.d.scrap).toBeGreaterThan(x.scrap); expect(d.g.save.d.notoriety).toBeGreaterThan(x.notoriety); });
});

test('LIGHTS OUT is only on offer while the lamps are lit', () => {
  const d = director('race'), g = d.g as any, job = new LightsOut(d.t as any); (job as any).r = { build: () => true, project: () => 100, off: () => 0 }; /* a street full of lamps right ahead */ (g.gfx ??= {}).lamps = Array.from({ length: 30 }, () => ({ x: d.me.pos.x, y: 0, z: d.me.pos.z, prop: 1 })); (d.t as any).jobs[TASK_IDS.indexOf('lightsout')] = job; g.sky = { lamps: 0 };
  d.secs(2400); expect(d.log.length).toBeGreaterThan(10); /* a race, where jobs start without being asked for */ expect(d.log.map((x) => x.id)).not.toContain('lightsout'); d.t.cancel?.(); d.t.offer('lightsout'); expect(d.t.current).toBeNull(); g.sky.lamps = 1; d.t.offer('lightsout'); expect(d.t.current?.id).toBe('lightsout');
});

test('the blackout after LIGHTS OUT gives the city its lights back, with at most two flickers', () => {
  const g: any = { gfx: { glow: { fixed: { mesh: { visible: true } } }, uniforms: { uLampK: { value: 1 } }, post: { fade: 0 } }, settings: { v: { flashes: true } } }, b = new Blackout(); b.start(); let low = 1, ups = 0, was = 1;
  for (let i = 0; i < 200; i++) { g.gfx.uniforms.uLampK.value = 1; g.gfx.post.fade = 0; b.update(g, DT); const k = g.gfx.uniforms.uLampK.value; low = Math.min(low, k); if (k > was + 0.2) ups++; was = k; } // the sky module writes 1 every frame, before this
  expect(low).toBeLessThan(0.1); expect(ups).toBeLessThanOrEqual(2); expect(g.gfx.uniforms.uLampK.value).toBe(1); expect(g.gfx.glow.fixed.mesh.visible).toBe(true); expect(g.gfx.post.fade).toBe(0);
});

describe('the real thing: physics, cars, traffic, city', () => {
  let r: Rig; beforeAll(async () => { r = await rig({ traffic: 0.5 }); r.auto = true; }, 60000);
  const go = (id: string, seed: number, skill = 0.2): boolean => {
    r.g.rng.seed(seed); r.auto = true; r.pilot.hold = false; r.run(); r.tasks.enabled = false; for (const k of TASK_IDS) r.tasks.debug.skill[k] = skill; r.pilot.goal = null; r.pilot.chase = null; r.pilot.pace = 30; r.pilot.boost = false; r.secs(3.5);
    for (let q = 0; q < 40; q++) { r.tasks.offer(id); if (r.tasks.current) return true; r.secs(0.6); } return false;
  };
  for (const id of TASK_IDS) {
    test(`${id}: a decent driver can win it, and it plays by the rules`, () => {
      let won = false, tries = 0;
      for (; tries < 10 && !won; tries++) {
        if (!go(id, 11 + tries * 13)) continue; const v = r.tasks.current!, n = r.ends.length, scrap = r.g.save.d.scrap; expect(v.title).toBeTruthy(); expect(v.hint.length).toBeGreaterThan(5); expect(v.hint.length).toBeLessThan(64); expect(v.goal).toBeGreaterThan(0); expect(v.timeLeft).toBeGreaterThan(5); expect(v.timeLeft).toBeLessThanOrEqual(60);
        if (v.target && id !== 'repo') { const m = r.me, dx = v.target.x - m.pos.x, dz = v.target.z - m.pos.z; if (id !== 'cargo') expect(dx * m.fwd.x + dz * m.fwd.z, 'target is in front').toBeGreaterThan(-20); }
        tactics(r, id); r.me.boost = 1; const t0 = r.g.time.now; expect(r.secs(75, () => { const c = r.tasks.current; if (c) { expect(c.progress).toBeGreaterThanOrEqual(0); expect(c.progress).toBeLessThanOrEqual(c.goal + 1e-6); } return r.ends.length > n; })).toBe(true);
        expect(r.g.time.now - t0).toBeLessThan(65); won = r.ends.at(-1)!.won; if (won) { expect(r.ends.at(-1)!.reward).toBeGreaterThan(500); expect(r.g.save.d.scrap).toBeGreaterThan(scrap); expect(r.said.at(-1)!.sub!.length).toBeGreaterThan(5); }
      }
      expect(won, `${id} was not won in ${tries} tries`).toBe(true);
    }, 240000);
    test(`${id}: can be lost, with a joke`, () => {
      expect(go(id, 77)).toBe(true); const n = r.ends.length, j = r.tasks.debug.job!; r.auto = true; r.pilot.hold = true; if (id !== 'repo') { r.secs(1); j.view.timeLeft = Math.min(j.view.timeLeft, 1.5); }
      expect(r.secs(50, () => r.ends.length > n)).toBe(true); expect(r.ends.at(-1)!.won).toBe(false); expect(r.ends.at(-1)!.reward).toBe(0); expect(r.said.at(-1)!.sub!.length).toBeGreaterThan(5); expect(r.tasks.current).toBeNull();
    }, 120000);
  }
  test('driving away is allowed: a word, no telling off', () => { expect(go('bowling', 5)).toBe(true); const n = r.ends.length, said = r.said.length; r.put(-150, -120, 0, 0); r.pilot.hold = true; const j = r.tasks.debug.job as any; j.view.timeLeft = 30; let far = 400; j.metres = () => (far += 0.3); r.secs(8, () => r.ends.length > n); expect(r.ends.length).toBe(n + 1); expect(r.said.length).toBe(said); expect(r.toasts.at(-1)!.text).toBe('TOO FAR AWAY'); expect(r.toasts.at(-1)!.sub).toBeTruthy(); }, 60000);
  test('hot cargo: bumps burn the fuse, a boost throws it, and the explosion is yours', () => {
    expect(go('cargo', 21)).toBe(true); const j = r.tasks.debug.job as any; r.secs(1); const t = j.view.timeLeft; r.g.events.emit('impact', { a: r.me, b: null, point: { ...r.me.pos }, normal: { x: 0, y: 0, z: 1 }, speed: 25, force: 1.5, instigator: 1 }); expect(j.view.timeLeft).toBeLessThan(t - 1.5);
    const D = j.door, N = j.n, booms: any[] = [], off = r.g.events.on('explosion', (e) => booms.push(e)); r.auto = false; const x = D.x + N.x * 32, z = D.z + N.z * 32; r.g.vehicles.place(r.me, { x, y: r.g.world.groundY(x, z), z }, Math.atan2(N.x, N.z), 20, true); r.me.boost = 1; Object.assign(r.me.input, { steer: 0, throttle: 1, brake: 0, boost: true }); const n = r.ends.length;
    r.secs(3, () => r.ends.length > n); off(); r.me.input.boost = false; expect(r.ends.at(-1)!.won).toBe(true); expect(booms.some((b) => b.instigator === 1 && b.radius > 20)).toBe(true); expect(r.said.at(-1)!.text).toBe('SIGNED FOR');
  }, 60000);
  test('cancel and reset in the middle leave nothing behind', () => {
    for (const id of TASK_IDS) for (const how of ['cancel', 'reset'] as const) { expect(go(id, 31), id).toBe(true); r.secs(0.4); r.tasks[how]!(); expect(r.tasks.current).toBeNull(); expect(r.tasks.debug.cars).toBe(0); expect(r.tasks.scrap.count).toBe(0); expect(r.g.vehicles.list.filter((v) => v.kind === 'rival').length).toBe(0); }
  }, 120000);
  test('100 tasks later: no orphan vehicles, no extra physics bodies', () => {
    r.run(); r.tasks.enabled = false; r.g.traffic.setEnabled(false); r.g.vehicles.reset!(); r.pilot.hold = false; r.auto = true; r.pilot.goal = null; r.pilot.chase = null; r.pilot.pace = 26; r.secs(1); const phys = r.g.physics.world; let started = 0, k = 0, bodies = 0, peak = 0;
    for (; started < 100 && k < 260; k++) { r.tasks.offer(TASK_IDS[k % TASK_IDS.length]); if (!r.tasks.current) { r.step(20); continue; } started++; r.step(14); r.tasks.debug.finish(k % 3 !== 0); r.step(10); peak = Math.max(peak, r.g.vehicles.list.length); if (started === 40) bodies = phys.bodies.len(); }
    expect(started).toBe(100); expect(peak).toBeLessThan(24); r.pilot.hold = true; r.secs(30); expect(r.g.vehicles.list.length).toBe(1); expect(r.tasks.debug.cars).toBe(0); expect(phys.bodies.len()).toBeLessThanOrEqual(bodies + 4); r.g.traffic.setEnabled(true);
  }, 240000);
});
