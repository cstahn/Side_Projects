/** Crash Mode: the bill, the list of sites, the whole flow from open city to receipt, retry, drive on, saves, and the four Glasshouse sites with real physics. */
import { describe, expect, test } from 'vitest';
import { checkSite, crashRig, playSite, type CrashRig, type Played } from './crash-kit';
import { glasshouse } from '../src/world/districts/glasshouse';
import { Bill } from '../src/modes/crash/bill';
import { crashEvent } from '../src/modes/crash/event';
import { SITE_LIST, siteCards } from '../src/modes/crash/list';
import { OFFICER } from '../src/modes/crash/officer';
import { need } from '../src/modes/crash/prices';

const SLOW = 240_000, O = { districts: [glasshouse] };
const site = (r: CrashRig) => r.crash.site!;
const GAS = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 };
/** Presses a button and lets two frames pass. */
const press = (r: CrashRig, a: Parameters<CrashRig['pad']['press']>[0]) => { r.pad.press(a); r.frame(2); };
/** FINISH, and wait for the bill: the rest of the show runs by fast. */
const finish = (r: CrashRig, a: Parameters<CrashRig['pad']['press']>[0] = 'confirm') => { press(r, a); expect(r.until(() => !!r.crash.crash.fast || r.crash.phase === 'bill', 0.3)).toBe(true); expect(r.until(() => r.crash.phase === 'bill', 8)).toBe(true); };

describe('numbers', () => {
  test('the receipt adds up to the bill, whatever happens', () => {
    const b = new Bill();
    for (let i = 0; i < 60; i++) {
      b.car(['hatch', 'sedan', 'taxi', 'van', 'bus', 'tanker', 'mixer', 'boxtruck'][i % 8], i % 8 > 4, i % 3 > 0); b.ember(i % 16); b.prop(37 + i, 0.7 + (i % 5) * 0.2, i % 2 === 0); b.paint(i * 0.37); if (i % 9 === 0) b.raise(1); if (i % 20 === 0) { b.blast(); b.piece('crane'); b.plan(250_000); }
      expect(b.lines().reduce((s, l) => s + l.amount, 0)).toBe(b.total);
    }
    expect(b.lines().length).toBeLessThanOrEqual(8); /* what does not fit has a name */ expect(b.lines().map((l) => l.text).join()).not.toMatch(/everything else/i); expect(b.lines().some((l) => /cars/i.test(l.text) && !/pile/i.test(l.text))).toBe(true); expect(b.lines().some((l) => /street furniture/i.test(l.text))).toBe(true); const was = b.total; b.raise(1); expect(b.total).toBeGreaterThan(was); b.clear(); expect(b.total).toBe(0); expect(b.lines()).toEqual([]);
  });
  test('a price is a price all through the run, what broke by itself costs next to nothing, and the detonator wants more each time', () => { const b = new Bill(), a = b.car('sedan', false); for (let i = 0; i < 20; i++) expect(b.car('hatch', false, false)).toBeLessThan(a * 0.1); expect(b.car('sedan', false)).toBe(a); for (let i = 1; i < 8; i++) expect(need(i)).toBeGreaterThan(need(i - 1)); });
  test('the officer never needs more than one breath', () => { for (const [k, a] of Object.entries(OFFICER)) { expect(a.length, k).toBeGreaterThan(0); for (const l of a) expect(l.length, l).toBeLessThanOrEqual(60); } });
});

describe('sites', () => {
  test('14 on the list, unique, all open from the beginning', async () => {
    const r = await crashRig(O); expect(SITE_LIST.length).toBe(14); expect(new Set(SITE_LIST.map((s) => s[0])).size).toBe(14); const c = siteCards(r.g); expect(c.length).toBe(14);
    for (const id of ['four-way', 'window-shopping', 'level-five', 'off-ramp']) { const q = c.find((x) => x.id === id)!; expect(q.ready && !!q.pos, id).toBe(true); }
    const d = r.g.save.d, lv = d.level, ev = d.events; d.level = 1; d.events = {}; for (const q of siteCards(r.g)) if (q.ready) expect(q.open, q.id).toBe(true); d.level = lv; d.events = ev;
  }, SLOW);
  test('event ids', () => { expect(crashEvent().id).toBe('crash'); expect(crashEvent('four-way')).toBe(crashEvent('crash-four-way')); expect(crashEvent('no-such-place').id).toBe('crash'); });
  test('the four Glasshouse sites are sound', async () => { for (const id of ['four-way', 'window-shopping', 'level-five', 'off-ramp']) expect(await checkSite(id, O), id).toEqual([]); }, SLOW);
});

describe('the flow', () => {
  test('open city, ring, guide, launch, crash, bill, again, drive on', async () => {
    const r = await crashRig(O), C = r.crash.crash, P = () => r.g.vehicles.player; r.g.save.d.events = {}; r.start('crash');
    expect(C.phase).toBe('cruise'); expect(C.sites.length).toBeGreaterThanOrEqual(4); expect(C.suggest).toBeTruthy(); expect(r.view.next).toBeTruthy(); r.secs(0.5); expect(r.g.traffic.count).toBeGreaterThan(5); expect(r.crash.wreckShow).toBe(3);
    // into the ring
    const s = C.sites.find((x) => x.id === 'four-way')!; r.g.vehicles.place(P(), s.pos, 0, 3, true); r.frame(4); expect(C.phase).toBe('arrive'); expect(C.site!.id).toBe('four-way'); expect(C.plan.length).toBe(3); expect(r.crash.wreckShow).toBe(3); r.pad.override = { ...GAS, throttle: 0, boost: false }; r.secs(7); expect(C.phase, 'nothing starts by itself').toBe('arrive'); r.pad.override = null; press(r, 'confirm'); expect(C.phase).toBe('guide'); expect(r.crash.wreckShow).toBe(Infinity);
    // the guide: about six seconds, labels on real things, the car waits
    let t = 0, labels = 0; expect(r.until(() => { t += 1 / 60; labels = Math.max(labels, C.labels.length); return C.phase === 'launch'; }, 10)).toBe(true); expect(t).toBeGreaterThan(4.5); expect(t).toBeLessThan(8); expect(labels).toBeGreaterThanOrEqual(2); expect(r.captions.length).toBeGreaterThanOrEqual(3);
    expect(Math.hypot(P().pos.x - site(r).launch.x, P().pos.z - site(r).launch.z)).toBeLessThan(3); expect(P().speed).toBeGreaterThan(25); expect(P().boost).toBeGreaterThan(0.9); expect(r.g.traffic.count).toBe(0); expect(r.crash.feed.pods.length).toBeGreaterThan(4);
    // straight on at full gas: something will be in the way
    r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 14)).toBe(true); expect(P().wrecked).toBe(true); r.frame(6); expect(r.g.time.scale).toBeLessThan(0.6); expect(C.bill).toBeGreaterThan(0);
    // the detonator: loads, fires, throws you, wants more
    r.pad.override = { ...GAS, boost: false }; expect(r.until(() => C.detonator.ready, 30)).toBe(true); const n0 = C.detonator.need; press(r, 'detonate'); expect(C.detonator.blasts).toBe(1); expect(C.detonator.need).toBeGreaterThan(n0); r.frame(6); expect(P().vel.y).toBeGreaterThan(3);
    // quiet, till, medal
    let bill = 0, fell = false; expect(r.until(() => { if (C.bill < bill) fell = true; bill = C.bill; return C.phase === 'bill'; }, 120)).toBe(true); expect(fell).toBe(false); expect(r.until(() => C.phase === 'done', 12)).toBe(true); expect(C.lines.reduce((a, l) => a + l.amount, 0)).toBe(C.bill);
    const e = r.g.save.d.events['crash-four-way']; expect(e.best).toBe(C.bill); expect(e.stars).toBe(C.medal); expect(e.stars).toBe(C.medals.filter((m) => C.bill >= m).length); expect(C.best).toBe(C.bill);
    // again: same place, at once, everything stands
    const t0 = performance.now(); press(r, 'reset'); const ms = performance.now() - t0; expect(C.phase).toBe('launch'); expect(ms).toBeLessThan(900); expect(C.bill).toBeLessThan(200_000); expect(C.mult).toBe(1); expect(C.plan.some((p) => p.done)).toBe(false); expect(P().wrecked).toBe(false);
    expect(Math.hypot(P().pos.x - site(r).launch.x, P().pos.z - site(r).launch.z)).toBeLessThan(3); expect(r.g.setpieces.list.every((q) => !q.fired)).toBe(true); expect(r.g.props.smashed).toBeLessThan(4);
    // drive on: on the road at the ring, traffic back, our wrecks gone, and the ring does not grab you at once
    const ring = { ...site(r).ring }; press(r, 'back'); expect(C.phase).toBe('cruise'); expect(C.site).toBeUndefined(); r.pad.override = { ...GAS, throttle: 0, boost: false }; r.secs(1); expect(C.phase).toBe('cruise'); expect(P().wrecked).toBe(false); expect(r.g.traffic.count).toBeGreaterThan(5); expect(r.crash.feed.pods.length).toBe(0); expect(r.g.vehicles.list.filter((v) => v.wrecked).length).toBe(0); expect(Math.hypot(P().pos.x - ring.x, P().pos.z - ring.z)).toBeLessThan(45);
    r.pad.override = null;
  }, SLOW);
  test('the second visit is short, any button skips, back leaves', async () => {
    const r = await crashRig(O), C = r.crash.crash; r.g.save.d.events = { 'crash-four-way': { stars: 1, best: 5 } }; r.start('crash-four-way'); expect(C.phase).toBe('guide'); let t = 0; r.until(() => { t += 1 / 60; return C.phase === 'launch'; }, 10); expect(t).toBeLessThan(3.2);
    for (const a of ['confirm', 'bank', 'detonate', 'mayhem'] as const) { r.start('crash-four-way'); r.frame(3); expect(C.phase).toBe('guide'); press(r, a); expect(C.phase, a).toBe('launch'); } r.start('crash-four-way'); r.frame(3); press(r, 'back'); expect(C.phase).toBe('cruise');
  }, SLOW);
  test('a ring only offers: it can be ignored, turned down, and answered a moment later', async () => {
    const r = await crashRig(O), C = r.crash.crash, P = () => r.g.vehicles.player, go = (away: number) => { const s = C.sites.find((x) => x.id === 'four-way')!; r.g.vehicles.place(P(), { x: s.pos.x, y: s.pos.y, z: s.pos.z + away }, 0, 20, true); }; r.pad.override = { ...GAS, boost: false }; r.start('crash');
    go(0); r.frame(4); expect(C.phase).toBe('arrive'); r.secs(2); expect(C.phase).toBe('arrive'); r.secs(9); expect(C.phase, 'driven past').toBe('cruise'); expect(C.site).toBeUndefined();
    // by hand nobody stops within seven metres: START stands while the car rolls out, and where it comes to rest
    r.start('crash'); go(0); r.frame(4); expect(C.phase).toBe('arrive'); r.pad.override = { ...GAS, throttle: 0, boost: false }; r.secs(3); r.pad.override = { ...GAS, throttle: 0, brake: 1, boost: false }; r.until(() => P().speed < 1, 9); r.pad.override = { ...GAS, throttle: 0, boost: false }; r.secs(6); { const s = C.sites.find((x) => x.id === 'four-way')!, d = Math.hypot(P().pos.x - s.pos.x, P().pos.z - s.pos.z); expect(d, 'it has rolled on').toBeGreaterThan(25); expect(C.phase, `standing ${d.toFixed(0)} m from the ring`).toBe('arrive'); expect(r.view.next, 'no other site is named meanwhile').toBeUndefined(); } r.pad.override = { ...GAS, boost: false };
    r.start('crash'); go(0); r.frame(4); expect(C.phase).toBe('arrive'); press(r, 'back'); expect(C.phase).toBe('cruise'); go(0); r.secs(0.2); expect(C.phase, 'turned down: not again at once').toBe('cruise');
    r.start('crash'); go(0); r.secs(1.5); press(r, 'flash'); expect(C.phase, 'answered late').toBe('guide'); r.pad.override = null;
  }, SLOW);
  test('after a crash the way to the next site is told as in free roam: the car faces it, every turn is on the sign, and the goal says what it is', async () => {
    const r = await crashRig(O), C = r.crash.crash, P = r.g.vehicles.player, V = r.view as any, bad: string[] = []; let turns = 0; r.g.save.d.events = {};
    for (const id of ['four-way', 'window-shopping', 'level-five', 'off-ramp']) {
      r.start('crash-' + id); press(r, 'back'); expect(C.phase).toBe('cruise'); r.pad.override = { ...GAS, throttle: 0, boost: false }; r.frame(3); expect(C.suggest).toBeTruthy(); expect(C.suggest).not.toBe(id); expect(V.objective).toBe('Drive to the orange pillar');
      const L = V.route as { x: number; z: number }[], q = L.find((v) => Math.hypot(v.x - P.pos.x, v.z - P.pos.z) > 12)!, x = q.x - P.pos.x, z = q.z - P.pos.z, a = Math.acos((x * P.fwd.x + z * P.fwd.z) / Math.hypot(x, z)); if (!(a < 0.7)) bad.push(`${id}: the way begins ${a.toFixed(1)} radians off the nose`); if (V.around || V.compass) bad.push(`${id}: TURN ROUND or a needle at the start`);
      // the robot follows the line on the map; whenever a bend is close the sign has it
      r.bot.start('decent', 5); let seen = 0; r.until(() => { if (V.turn && V.turn.dist < 120 && Math.abs(V.turn.angle) > 0.6) seen++; return C.phase !== 'cruise'; }, 45); r.bot.stop(); if (seen > 20) turns++; if ((C.phase as string) === 'arrive') expect(V.turn ?? null, 'at the ring nothing is told any more').toBeNull();
    } expect(bad).toEqual([]); expect(turns, 'ways with a turn on the sign').toBeGreaterThanOrEqual(3); r.pad.override = null;
  }, SLOW);
  test('one target until arrival; the player\'s own goal goes first; free roam gets its session back', async () => {
    const r = await crashRig(O), C = r.crash.crash, P = () => r.g.vehicles.player, m = (r.crash as any).m; r.g.save.d.events = {}; r.start('crash'); r.pad.override = { ...GAS, throttle: 0, boost: false }; const first = C.suggest!;
    for (const s of C.sites) if (s.id !== first) { r.g.vehicles.place(P(), { x: s.pos.x + 11, y: s.pos.y, z: s.pos.z + 9 }, 0, 0, true); r.secs(0.6); expect(C.suggest, `next to ${s.id}`).toBe(first); }
    const other = C.sites.find((x) => x.id !== first)!; let set: unknown = 'not called'; m.goal = { kind: 'site', id: other.id, name: other.name, pos: other.pos }; m.setGoal = (g: unknown) => { set = g; m.goal = g; }; r.secs(0.6); expect(C.suggest).toBe(other.id); expect(r.view.next).toBe(other.pos); expect(r.view.route!.length).toBeGreaterThan(1);
    r.g.vehicles.place(P(), other.pos, 0, 3, true); r.frame(4); expect(C.phase).toBe('arrive'); press(r, 'confirm'); r.frame(20); press(r, 'confirm'); expect(C.phase).toBe('launch'); expect(set).toBeNull();
    let home = 0; m.roamWaiting = m.fromMenu = true; m.driveOn = () => { home++; }; r.start('crash-four-way'); delete m.fromMenu; press(r, 'back'); expect(home, 'Crash Mode from the menu goes on in the crash city, even if an old free roam is waiting').toBe(0); expect(C.phase).toBe('cruise');
    m.fromRoam = true; r.start('crash-four-way'); m.fromRoam = false; r.start('crash-four-way', 1, true); expect(C.phase).toBe('launch'); press(r, 'back'); expect(home, 'from a ring in free roam: back there, also after RESTART').toBe(1); delete m.fromRoam; delete m.roamWaiting; delete m.driveOn; delete m.goal; delete m.setGoal; r.pad.override = null;
  }, SLOW);
  test('RESTART in the middle of a crash: the same crash again, and nothing earned is lost', async () => {
    const r = await crashRig(O), C = r.crash.crash, host = (r.crash as any).m, d = r.g.save.d; d.events = {}; r.start('crash'); const s = C.sites.find((x) => x.id === 'four-way')!; r.pad.override = { ...GAS }; r.g.vehicles.place(r.g.vehicles.player, s.pos, 0, 3, true); r.frame(4); expect(C.phase).toBe('arrive'); expect(d.events['crash-four-way'], 'visited').toBeTruthy(); expect(siteCards(r.g).find((c) => c.id === 'four-way')!.visited).toBe(true);
    press(r, 'confirm'); r.frame(20); press(r, 'confirm'); expect(r.until(() => C.phase === 'crash', 14)).toBe(true); r.until(() => C.bill > 3_000_000 || C.phase === 'bill', 60); expect(C.phase).toBe('crash'); const bill = r.crash.bill.total, medal = C.medal; // the till itself: the view is one step behind when something breaks in the very last one
    // what the pause menu does: startRun with the same event, which clears first (twice)
    r.crash.clear(); r.crash.clear(); host.fromMenu = false; r.crash.begin(host.event, true); r.frame(2); expect(C.phase).toBe('launch'); expect(r.crash.site!.id).toBe('four-way'); expect(C.bill).toBeLessThan(200_000); expect(d.events['crash-four-way'].best).toBeGreaterThanOrEqual(bill); expect(d.events['crash-four-way'].stars).toBe(medal);
    // and from the menu it is the open city
    r.crash.clear(); host.fromMenu = true; r.crash.begin(host.event, true); expect(C.phase).toBe('cruise'); delete host.fromMenu; r.pad.override = null;
  }, SLOW);
  test('CR2, CR6: FINISH always ends a crash with its bill, by key or by its button on a phone; X only ever detonates', async () => {
    const r = await crashRig(O), C = r.crash.crash, d = r.g.save.d;
    for (const a of ['confirm', 'bank'] as const) for (const ready of [false, true]) {
      r.pad.device = a === 'confirm' ? 'touch' : 'gamepad'; d.events = {}; r.start('crash-four-way', 3, true); r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 14)).toBe(true); r.pad.override = { ...GAS, throttle: 0, boost: false }; expect(r.until(() => C.detonator.ready, 30)).toBe(true); if (!ready) { press(r, 'detonate'); expect(C.phase).toBe('crash'); expect(C.detonator.blasts).toBe(1); expect(C.detonator.ready).toBe(false); r.frame(30); expect(C.phase).toBe('crash'); }
      const bill = C.bill, blasts = C.detonator.blasts, loaded = C.detonator.ready; /* cars go on breaking: it may be loaded again already */ finish(r, a); /* a loaded one is fired first; the last blast is the wreck's own */ expect(C.detonator.blasts).toBe(blasts + (loaded ? 2 : 1)); expect(C.bill).toBeGreaterThanOrEqual(bill); expect(d.events['crash-four-way'].best).toBeGreaterThanOrEqual(bill);
      press(r, 'reset'); expect(C.phase, 'hammering RESET does not skip the bill').toBe('bill'); expect(r.until(() => C.phase === 'done', 14)).toBe(true); press(r, 'reset'); expect(C.phase).toBe('launch');
    }
    // C4 of round 3: the R key says RESET, so it must not end anything
    r.pad.device = 'keyboard'; r.start('crash-four-way', 3, true); r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 14)).toBe(true); r.frame(40); const hints: unknown[] = [], ui = r.g.ui as any, was = ui.hint; ui.hint = (t: unknown) => hints.push(t); press(r, 'reset'); r.frame(20); expect(C.phase).toBe('crash'); expect(hints).toEqual(['ENTER: FINISH']); r.secs(5); expect(hints.pop()).toBeNull(); ui.hint = was;
    r.pad.override = null;
  }, SLOW);
  test('CR5: every step of the plan raises the multiplier', async () => {
    const r = await crashRig(O), C = r.crash.crash, run = r.crash as any; r.start('crash-four-way', 1, true); r.frame(2); expect(C.mult).toBe(1); run.done(0); expect(run.bill.mult).toBe(2); run.done(1); expect(run.bill.mult).toBe(3); run.done(2); expect(run.bill.mult, 'and one more for all of it').toBe(5);
  }, SLOW);
  test('round 3, C1: the marker stays on the target of the current step, moving or not', async () => {
    const r = await crashRig(O), C = r.crash.crash, run = r.crash as any, P = r.g.vehicles.player; r.start('crash-four-way', 1, true); r.pad.override = { ...GAS, throttle: 0, boost: false }; r.frame(3); expect(C.mark).toMatchObject({ name: 'CROSSING', price: '+$250K +x1' });
    run.done(0); r.frame(2); expect(C.mark!.name).toBe('TANKER'); const near = () => r.g.vehicles.list.filter((v) => v.def.id === 'tanker' && !v.wrecked).sort((a, b) => Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) - Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z))[0], t = near(); expect(t).toBeTruthy(); r.g.vehicles.place(t, { x: t.pos.x + 9, y: t.pos.y, z: t.pos.z }, 0, 0, true); r.frame(2); expect(Math.hypot(C.mark!.pos.x - near().pos.x, C.mark!.pos.z - near().pos.z)).toBeLessThan(1); expect(C.mark!.pos.y).toBeGreaterThan(near().pos.y + 1);
    run.done(1); r.frame(2); expect(C.mark).toMatchObject({ name: 'CRANE', price: '+$1.5M +x2' }); run.done(2); r.frame(2); expect(C.mark).toBeNull(); r.pad.override = null;
  }, SLOW);
  test('round 3, C2: a plan followed to the end is silver, in writing, and the bill names one thing for next time', async () => {
    const r = await crashRig(O), C = r.crash.crash, run = r.crash as any; const play = (steps: number) => { r.start('crash-four-way', 1, true); if (run.site.medals[1] < 3e8) { run.site = { ...run.site, medals: [1e7, 3e8, 5e8] }; C.medals = run.site.medals; } /* out of reach of a lucky pile-up */ r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 14)).toBe(true); for (let i = 0; i < steps; i++) if (!C.plan[i].done) run.done(i); if (steps < 3) C.plan[2].done = false; r.pad.override = { ...GAS, throttle: 0, boost: false }; /* a held turbo would skip the bill */ r.frame(90); finish(r); r.pad.override = null; expect(r.until(() => C.phase === 'done', 14)).toBe(true); };
    play(3); expect(C.bill).toBe(C.medals[1]); expect(C.medal).toBe(2); expect(C.lines.reduce((a, l) => a + l.amount, 0)).toBe(C.bill); expect(C.lines.some((l) => /rounded up to silver/i.test(l.text))).toBe(true); expect(r.g.save.d.events['crash-four-way'].stars).toBeGreaterThanOrEqual(2);
    play(2); expect(C.bill).toBeLessThan(C.medals[1]); expect(C.tip).toMatch(/^(The crane was still standing|Too late for the crane|Go for the crane sooner): about \+\$\d+M$/); r.start('crash-four-way', 1, true); expect(C.tip).toBeUndefined();
  }, SLOW);
  test('round 3, C3: when nothing moves any more it closes, with a last look round', async () => {
    const r = await crashRig(O), C = r.crash.crash, run = r.crash as any, V = r.g.vehicles, P = V.player; r.start('crash-four-way', 1, true); r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 14)).toBe(true); r.pad.override = { ...GAS, throttle: 0, boost: false }; run.work.lead(1); r.g.setpieces.fire('crane', 1); /* else it would come down in the last look, and that is waited for */ r.secs(8);
    // the street is empty, no surprise is left, the counter still asks for cars: the show ends by itself, with its wide look (show.ts)
    run.feed.on = false; for (const v of [...V.list]) if (v !== P) V.despawn(v); C.detonator.ready = false; C.detonator.have = 0; C.detonator.need = 15; P.body.setLinvel({ x: 0, y: 0, z: 0 }, true); const t0 = run.since; expect(r.until(() => run.show.curtain > 0, 12)).toBe(true); expect(run.since - t0).toBeLessThan(4.5); expect(C.phase).toBe('crash'); r.frame(2); expect(C.last).toBe(true); expect(C.mark).toBeNull(); expect(r.crash.director.away).toBeDefined(); let n = 0; r.until(() => { n++; return C.phase === 'bill'; }, 6); expect(C.phase).toBe('bill'); expect(n / 60, 'a short beat').toBeLessThan(2.6); r.pad.override = null;
  }, SLOW);
  test('round 3, C5: what breaks before the player hits something costs nothing and ticks nothing', async () => {
    const r = await crashRig(O), C = r.crash.crash, V = r.g.vehicles; r.start('crash-four-way', 1, true); r.pad.override = { ...GAS, throttle: 0, brake: 1, boost: false }; r.secs(1.5); const far = V.list.filter((v) => v.kind === 'traffic').slice(0, 3); for (const v of far) V.wreck(v, 0, 'pileup', 2); r.frame(5); expect(C.phase).toBe('launch'); expect(C.bill).toBe(0); expect(C.detonator.have).toBe(0); expect(C.plan.some((p) => p.done)).toBe(false);
    expect(r.crash.feed.hold, 'the traffic waits').toBe(true); expect(r.until(() => C.phase === 'bill', 20)).toBe(true); expect(C.bill).toBe(0); expect(r.crash.missed).toBe(true); expect(OFFICER.late).toContain(C.caption); expect(r.until(() => C.phase === 'done', 10)).toBe(true); expect(C.lines).toEqual([]); expect(C.medal).toBe(0); r.pad.override = null;
  }, SLOW);
  test('a crash that has run dry asks for FINISH', async () => {
    const r = await crashRig(O), C = r.crash.crash; r.start('crash-four-way', 6, true); r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 14)).toBe(true); r.pad.override = { ...GAS, throttle: 0, boost: false }; expect(C.over).toBeFalsy(); expect(r.until(() => !!C.over || C.phase === 'bill', 80)).toBe(true); expect(C.phase).toBe('crash'); finish(r); expect(C.over).toBe(false); r.pad.override = null;
  }, SLOW);
  test('a step whose target goes up without the player is not done: nobody calls it lucky as long as it can still be done', async () => {
    const r = await crashRig(O), C = r.crash.crash; r.start('crash-four-way', 4, true); r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 14)).toBe(true); r.pad.override = { ...GAS, throttle: 0, boost: false }; expect(C.plan[1].done).toBe(false); const t = r.g.vehicles.list.find((v) => v.def.id === 'tanker')!; expect(t).toBeTruthy();
    const run = r.crash as any; r.secs(0.2); run.work.led = -9; run.work.thrown.clear(); r.g.vehicles.wreck(t, 0, 'setpiece', 2); r.frame(3); expect(C.plan[1].done).toBe(false); expect(C.plan[1].lucky).toBe(0); expect(r.calls.join()).not.toMatch(/lucky/i); expect(C.mark!.name, 'the wreck of it is still there to be hit').toMatch(/CROSSING|TANKER/);
    const P = r.g.vehicles.player; run.work.lead(1); r.g.events.emit('impact', { a: P, b: t, point: { ...t.pos }, normal: { x: 0, y: 0, z: 1 }, speed: 9, force: 1, instigator: 1 }); r.frame(3); expect(C.plan[1].done).toBe(true);
  }, SLOW);
  test('a wreck that lies still gets going again while there is still something to hit', async () => {
    const r = await crashRig(O), C = r.crash.crash, P = () => r.g.vehicles.player; r.start('crash-four-way', 6, true); r.pad.override = { ...GAS }; expect(r.until(() => C.phase === 'crash', 14)).toBe(true); r.pad.override = { ...GAS, throttle: 0, boost: false }; let still = 0, worst = 0; r.until(() => { if (r.crash.feed.on) { still = Math.hypot(P().vel.x, P().vel.z) < 1.6 && !r.crash.director.away ? still + 1 / 60 : 0; worst = Math.max(worst, still * r.g.time.scale); } return C.phase === 'bill'; }, 80); expect(worst).toBeLessThan(3.2); r.pad.override = null;
  }, SLOW);
  test('driving through the middle without a hit is not a miss: it goes wrong anyway', async () => {
    const r = await crashRig(O), C = r.crash.crash, P = () => r.g.vehicles.player; r.start('crash-window-shopping', 1, true); r.pad.override = { ...GAS, throttle: 0.6, boost: false }; for (const v of [...r.g.vehicles.list]) if (v !== P()) r.g.vehicles.despawn(v); r.crash.feed.on = false;
    const f = r.crash.site!.focus; r.g.vehicles.place(P(), { x: f.x + 60, y: 0.1, z: -114 }, Math.PI / 2, 40, true); expect(r.until(() => C.phase !== 'launch', 10)).toBe(true); expect(C.phase).toBe('crash'); expect(r.crash.missed).toBe(false); expect(P().wrecked).toBe(true); r.pad.override = null;
  }, SLOW);
  test('missing everything ends politely', async () => {
    const r = await crashRig(O), C = r.crash.crash; r.start('crash-four-way', 1, true); r.pad.override = { ...GAS, throttle: 0, brake: 1, boost: false }; expect(r.until(() => C.phase === 'bill', 18)).toBe(true); expect(r.crash.missed).toBe(true); expect(C.medal).toBe(0); expect(r.until(() => C.phase === 'done', 10)).toBe(true); r.secs(0.6); press(r, 'confirm'); expect(C.phase).toBe('launch'); r.pad.override = null;
  }, SLOW);
  test('twenty retries leave nothing behind', async () => {
    const r = await crashRig(O), W = r.g.physics.world; r.pad.override = { ...GAS }; r.start('crash-four-way', 2, true); let bodies = 0; const times: number[] = [];
    for (let i = 0; i < 20; i++) { r.secs(i % 5 === 0 ? 4.5 : 0.4); const t = performance.now(); r.pad.press('reset'); r.frame(2); times.push(performance.now() - t); if (i === 9) bodies = W.bodies.len(); }
    expect(W.bodies.len()).toBeLessThan(bodies + 14); expect(r.g.vehicles.list.length).toBeLessThan(40); times.sort((a, b) => a - b); expect(times[10]).toBeLessThan(500); r.pad.override = null;
  }, SLOW);
});

describe('played by the test driver', () => {
  test('steering pays: great beats clumsy, and it always ends', async () => {
    // the show is short, so luck weighs more in a single run: three runs each
    const c: Played[] = [], g: Played[] = []; for (const seed of [1, 2, 3]) { c.push(await playSite('four-way', 'clumsy', { ...O, seed })); g.push(await playSite('four-way', 'great', { ...O, seed })); } const sum = (a: Played[], f: (p: Played) => number) => a.reduce((n, p) => n + f(p), 0);
    expect(sum(g, (p) => p.bill)).toBeGreaterThan(sum(c, (p) => p.bill) * 1.3); expect(sum(g, (p) => p.direct)).toBeGreaterThan(sum(c, (p) => p.direct)); expect(sum(g, (p) => p.plan.filter(Boolean).length)).toBeGreaterThanOrEqual(6);
    for (const p of [...c, ...g]) { expect(p.missed).toBe(false); expect(p.seconds).toBeLessThan(50); expect(p.cars).toBeLessThan(40); expect(p.camInWall).toBeLessThan(p.frames * 0.08); expect(Number.isFinite(p.end.x)).toBe(true); }
  }, SLOW);
});
