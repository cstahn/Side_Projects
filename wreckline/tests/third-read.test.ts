/** What two fresh readers found in the last repair round of v0.3, kept from coming back: finds in the crash city, what is said about BOOM, erasing, hints, cars announced twice, the way back into a river bed, the first hit of a film. */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { rig, type Rig } from './modes-kit';
import { crashRig } from './crash-kit';
import { film, filmer } from './replay-kit';
import { forgetNext, Mark, nextStep } from '../src/ui/next';
import { deal, eventOpen, levelAt, levelFor, newRules, rungOf } from '../src/tasks/economy';
import { raceEvents } from '../src/ui/places';
import { navOf } from '../src/rivals/nav';

const SLOW = 600_000, REST = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false, pitch: 0 };
const smash = (r: Rig, c: any): void => { r.g.events.emit('smash', { type: 'billboard_small', value: 100, force: 1, pos: { ...c.pos }, vel: { x: 0, y: 0, z: 0 }, material: 'metal', big: false, instigator: 1 } as never); };

test('Crash Mode, driving around: a find is an address there, and it is over when it is found', async () => {
  const r = await rig(4), g = r.g, M = r.modes as any, F = (g.tasks as any).collect; g.save.d.found = ['x']; M.forget(); r.start('roam', 'roam'); r.secs(0.5); r.menu(); M.forget(); r.start('pileup', 'crash-four-way'); const C = () => M.view.crash; r.until(() => C()?.phase === 'guide', 3); r.input.press('confirm' as never); r.until(() => C()?.phase === 'launch', 12);
  r.drive(() => { r.input.override = { ...REST, throttle: 1, boost: true }; }); expect(r.until(() => C()?.phase === 'done', 60)).toBe(true); r.drive(null); r.input.override = null; r.input.press('back' as never); r.secs(1); expect(C()?.phase).toBe('cruise');
  const L = F.list.filter((q: any) => q.kind === 'billboard' && !F.found(q.id)), c = L[3]; M.setGoal({ kind: 'find', id: c.id, name: 'Billboard', pos: c.pos, picked: true }); r.secs(0.5); expect(M.goal.task, 'no line without an end').toBeFalsy(); smash(r, c); r.secs(1); expect(F.found(c.id)).toBe(true); expect(M.goal).toBeNull();
  M.setGoal({ kind: 'find', id: c.id, name: 'Billboard', pos: c.pos, picked: true }); r.secs(1); expect(M.goal?.id, 'an old find can still be driven to').toBe(c.id); r.menu();
}, SLOW);

test('Window Shopping: a BOOM that breaks the windows is not called too far', async () => {
  const r = await crashRig(), g = r.g, C = r.crash.crash, run = r.crash as any, P = g.vehicles.player; r.bot.stop(); for (const [x, z] of [[-32, -116], [-30, -118]] as const) {
    r.start('crash-window-shopping', 1, true); r.pad.override = { ...REST }; r.frame(20); run.feed.clear(); g.vehicles.place(P, { x, y: g.world.groundY(x, z) + 0.3, z }, 0, 1, true); r.frame(2); run.hit = true; r.frame(2); C.plan[0].done = true; r.secs(0.4); g.vehicles.place(P, { x, y: g.world.groundY(x, z) + 0.4, z }, 0, 0, false); r.frame(3);
    run.leanAt = run.since; run.bill.lit = true; C.detonator.have = C.detonator.need; run.talkT = 0; run.ready(); r.frame(3); r.calls.length = 0; run.blast(P); r.secs(0.9); expect(C.plan[1].done, `${x},${z}`).toBe(true); expect(r.calls.join(), `${x},${z}`).not.toMatch(/Too far from/);
  } r.pad.override = null;
}, SLOW);
test('a BOOM that brings the crane down is never called too far from the crane', async () => {
  const r = await crashRig(), run = r.crash as any, C = r.crash.crash, bad: string[] = []; let n = 0, far = 0; const blast = run.blast.bind(run); run.blast = (P: any, own = true) => { const i = own ? run.use() : -1, from = r.calls.length; blast(P, own); if (i < 0) return; n++; if (!r.calls.slice(from).some((c) => /Too far from/.test(c))) return; far++; const name = run.site.plan[i].name, was = C.plan[i].done; let t = 0; const stop = r.g.events.on('fixed' as never, () => 0); void stop; watch.push({ i, site: run.site.id, name, was, at: () => t }); };
  const watch: { i: number; site: string; name: string; was: boolean; at(): number; left?: number }[] = []; for (const id of ['four-way', 'off-ramp', 'return-to-sender', 'wheel-of-misfortune']) for (const seed of [1, 2]) { r.start('crash-' + id, seed, true); r.bot.start('great', seed * 31 + 5); watch.length = 0; r.until(() => { for (const w of watch) { w.left = (w.left ?? 12) - 1; if (w.left > 0 && C.plan[w.i].done && !w.was) { bad.push(`${w.site} #${seed}: ${w.name}`); w.was = true; } } return C.phase === 'bill'; }, 60); }
  r.bot.stop(); delete run.blast; console.log(`${n} BOOMs with a target, ${far} called too far, of these wrongly ${bad.length}`); expect(n).toBeGreaterThan(5); expect(bad).toEqual([]);
}, SLOW);

test('after erasing nothing is recommended from before, and a locked event never', async () => {
  const r = await rig(4), g = r.g as any, d = g.save.d; raceEvents(g); const one = { stars: 1, best: 1 }, fresh = (): void => { g.save.reset(); forgetNext(d); };
  fresh(); d.was = 0; d.stats.runs = 30; d.level = 15; d.notoriety = levelAt(15) + 50; for (const q of ['race-glass', 'rush', 'crash-four-way', 'roam', 'arena-bowl']) d.events[q] = { ...one }; (d.words ??= []).push('city'); let m = new Mark(); m.take(g);
  const res = { mode: 'race', title: '', place: 3, score: 0, bestChain: 0, wrecks: 0, smashes: 0, scrap: 0, notoriety: 0, stars: 2, records: [], unlocked: ['LEVEL 15', 'NEW EVENT: ' + rungOf(15)!.name], headline: '' } as never, was = nextStep(g, res, m); expect(was.kind).toBe('new');
  const again = (): void => { d.paint = {}; m = new Mark(); m.take(g); d.stats.runs = 1; d.events.rush = { ...one }; const s = nextStep(g, null, m) as { mode: string; event: string }; expect(s, 'the first race').toMatchObject({ mode: 'race', event: 'race-glass' }); d.events[s.event] = { ...one }; d.events['crash-four-way'] = { ...one }; d.events['duel-dex'] = { ...one }; d.events.roam = { stars: 0, best: 1 }; d.stats.runs = 5; d.level = 2; d.notoriety = levelAt(2) + 10; const t = nextStep(g, null, m) as { event: string }; expect(eventOpen(d, t.event), t.event).toBe(true); expect(t.event).not.toBe(was.event); };
  fresh(); again(); /* and without the word from the settings the lock alone holds */ d.stats.runs = 30; d.level = 15; m = new Mark(); m.take(g); nextStep(g, res, m); d.level = 2; d.notoriety = levelAt(2) + 10; const t = nextStep(g, null, m) as { event: string }; expect(eventOpen(d, t.event), t.event).toBe(true); fresh();
  expect(readFileSync('src/ui/ui.ts', 'utf8')).toMatch(/forget\(\): void \{[^}]*forgetNext\(/);
}, SLOW);

test('"Show the hints again" keeps what is no hint: no race opens by it', async () => {
  const r = await rig(4), g = r.g as any, d = g.save.d; raceEvents(g); g.save.reset(); d.level = 6; d.words = ['ladder2', 'city', 'drift']; const keep = /words = g\.save\.d\.words\.filter\((\(w\) => [^/)]*)/.exec(readFileSync('src/ui/screens/settings.ts', 'utf8'))![1], f = new Function('return ' + keep)() as (w: string) => boolean; d.words = d.words.filter(f); expect(d.words).toEqual(['ladder2', 'city']); newRules(g.save); expect(d.early ?? []).toEqual([]); expect(eventOpen(d, 'glass-humps')).toBe(false); g.save.reset();
}, SLOW);

test('a car that free roam has brought is announced once: by the results of the race that follows', async () => {
  const r = await rig(4), g = r.g as any, M = r.modes as any, d = g.save.d; deal(M.races.map((e: any) => ({ id: e.id, name: e.name, level: e.level, weather: e.weather }))); d.found = ['x']; d.stats.runs = 9; d.level = 5; d.words = ['ladder2']; let n = 0; while (levelFor(n) < 6) n += 10; d.notoriety = n - 60; d.owned = ['rivet'];
  M.forget(); r.start('roam', 'roam'); r.secs(1); r.drive(() => { r.input.override = { ...REST, throttle: 1 }; }); r.until(() => false, 28); g.score.action('task', 'X', 60000, {}); const had = d.owned.length; r.secs(1); r.start('race', 'race-lumen'); console.log(had, d.owned.join(), d.level); expect(d.owned.length, 'the level brought a car').toBeGreaterThan(had); const car = d.owned[had]; r.until(() => M.view.phase === 'play', 14); r.secs(2); r.drive(null); r.input.override = null; r.menu();
  M.driveOn(); r.secs(3); const s = M.leaveRoam(); expect((s?.unlocked ?? []).filter((t: string) => /NEW CAR/.test(t)), car).toEqual([]); r.menu();
}, SLOW);

test('Flash Flood: a wreck in the river bed comes back in the river bed, never facing back', async () => {
  let n = 0; const bad: string[] = []; for (let seed = 1; seed <= 4; seed++) {
    const r = await rig(seed), g = r.g, M = r.modes, P = g.vehicles.player, nav = navOf(g.world as never)!; for (const first of [4.6, 6, 8, 10]) {
      r.menu(); r.bot('racer', seed); r.start('race', 'flash-flood'); r.until(() => M.view.phase === 'play', 14); g.rivals.clear(); g.traffic.density = 0; for (const o of [...g.vehicles.list]) if (o.kind === 'traffic') g.vehicles.despawn(o); r.secs(first); if (P.wrecked || P.speed < 15) continue; const s = nav.snap(P.pos, undefined, 40); if (!s || !nav.edges[s.edge].cut) continue;
      const R = M.raceRules as any, left = R.me.e.left; g.vehicles.wreck(P, 0, 'wall', 2); r.until(() => !P.wrecked, 6); r.frame(8); n++; const q = nav.snap(P.pos, undefined, 20), h = { x: P.fwd.x, z: P.fwd.z }, back = R.me.e.left - left, w = R.me.e.left, c = R.me.e.count; r.secs(2.2); const on = R.me.e.count > c ? 99 : w - R.me.e.left, turned = P.fwd.x * h.x + P.fwd.z * h.z < -0.5; if (!q || !nav.edges[q.edge].cut || back > 90 || on < 20 || turned) bad.push(`#${seed} ${first}s ${q && nav.edges[q.edge].name}, ${back.toFixed(0)} m back, ${on.toFixed(0)} m on after two seconds${turned ? ', turned round' : ''}`);
    } r.menu();
  } console.log(n, 'wrecks in the river bed'); expect(n).toBeGreaterThan(7); expect(bad).toEqual([]);
}, SLOW);

test('the film of a crash is about the crash, not about a rail that was scraped before', async () => {
  await film('four-way', 'decent', 1); const q = filmer(), R = await crashRig(), g = R.g as any, C = R.crash; R.bot.stop(); let n = 0; for (const steer of [0, 0.02]) {
    g.playing = true; g.modes.view.mode = 'pileup'; R.start('crash-off-ramp', 1, true); R.pad.override = { ...REST, steer, throttle: 1 }; let t = 0; R.until(() => { t += 1 / 60; return C.phase !== 'launch' || t > 25; }, 26); if (C.phase !== 'crash') continue; const at = q.tape.n; R.until(() => (C.phase as string) === 'bill' || (C.phase as string) === 'done', 60); R.pad.override = null; R.secs(2); q.load(); n++; expect(Math.abs(at - q.story.hit.f) / 30, `steering ${steer}`).toBeLessThan(0.7);
  } R.pad.override = null; expect(n).toBeGreaterThan(0);
}, SLOW);
