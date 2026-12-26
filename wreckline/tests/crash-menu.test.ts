/** Crash Mode and the menu, with the real Modes: what was chosen is what starts, RESTART comes back to the same crash, the car faces the way to go. */
import { beforeEach, describe, expect, test } from 'vitest';
import { headingOf, wrapPi } from '../src/core/math';
import { siteCards, SITE_LIST } from '../src/modes/crash/list';
import { rig, type Rig } from './modes-kit';

const SLOW = 240000, GO = { steer: 0, throttle: 1, brake: 0, drift: false, boost: true, pitch: 0 };
let r: Rig; beforeEach(async () => { r = await rig(); }, SLOW);
const view = () => r.modes.view.crash!, me = () => r.g.vehicles.player, screen = (s: string) => { (r.g.ui as { screen: string }).screen = s; }, card = (id: string) => siteCards(r.g).find((c) => c.id === id)!;
/** Pause, QUIT, and then a screen of the menu: the same calls as Ui.quit() and Game.toMenu(). */
const quitTo = (s: string) => { r.g.endRun(); (r.g as { playing: boolean }).playing = false; r.modes.reset(); screen(s); };
/** What DRIVE THERE does. */
const driveThere = (id: string) => { const c = card(id); r.modes.setGoal({ kind: 'site', id, name: c.name, pos: c.pos! }); r.start('pileup', 'crash'); r.frame(2); };
function crashAt(id: string): void {
  r.start('pileup', 'crash'); r.g.vehicles.place(me(), card(id).pos!, 0, 3, true); r.frame(4); expect(view().phase).toBe('arrive'); r.input.press('confirm'); r.frame(20); expect(view().phase).toBe('guide'); r.input.press('confirm'); r.frame(3); expect(view().phase).toBe('launch');
  r.input.override = { ...GO }; expect(r.until(() => view().phase === 'crash', 14)).toBe(true); r.input.override = null; r.secs(1);
}

describe('Crash Mode from the menu', () => {
  test('CR1: after a crash and QUIT, DRIVE THERE goes to the chosen site, from every screen', () => {
    for (const [from, to] of [['crashsites', 'gravel-business'], ['map', 'wheel-of-misfortune'], ['menu', 'off-ramp']] as const) {
      crashAt('four-way'); quitTo(from); driveThere(to); expect(view().phase, from).toBe('cruise'); expect(view().site, from).toBeUndefined(); expect(view().suggest, from).toBe(to); expect(Math.hypot(r.modes.view.next!.x - card(to).pos!.x, r.modes.view.next!.z - card(to).pos!.z)).toBeLessThan(1); quitTo('menu');
    }
  }, SLOW);
  test('JUMP THERE after a crash: the chosen site, with its guide, also when it is the same one', () => {
    crashAt('four-way'); quitTo('crashsites'); r.start('pileup', 'crash-gravel-business'); r.frame(2); expect(view().site!.id).toBe('gravel-business'); expect(view().phase).toBe('guide');
    quitTo('crashsites'); r.start('pileup', 'crash-gravel-business'); r.frame(2); expect(view().site!.id).toBe('gravel-business'); expect(view().phase).toBe('guide');
  }, SLOW);
  test('RESTART from the pause menu is still the same crash at once', () => {
    crashAt('four-way'); screen('pause'); r.start('pileup', 'crash'); r.frame(2); expect(view().phase).toBe('launch'); expect(view().site!.id).toBe('four-way');
  }, SLOW);
  test('round 3, R7 and C6: free roam, map, CRASH NOW, then DRIVE ON or BACK TO ROAM: the score, the goal, and next to the site', () => {
    const far = card('wheel-of-misfortune'), here = card('four-way'), S = r.g.score;
    for (const way of ['DRIVE ON after the bill', 'BACK TO ROAM on the pause screen'] as const) {
      r.modes.forget(); quitTo('menu'); r.start('roam', 'roam'); r.secs(2); S.action('smash', 'X', 147_515); S.bank(); const had = S.total; expect(had).toBeGreaterThan(147_000); r.modes.setGoal({ kind: 'site', id: far.id, name: far.name, pos: far.pos! }); r.g.vehicles.place(me(), { x: 60, y: 1, z: 640 }, 0, 10, true); r.secs(0.6);
      // the map is open over a running free roam
      screen('map'); r.start('pileup', here.event); r.frame(3); expect(view().phase).toBe('guide'); r.input.press('confirm'); r.frame(3); r.input.override = { ...GO }; expect(r.until(() => view().phase === 'crash', 14)).toBe(true); r.input.override = null; r.secs(1);
      if (way[0] === 'D') { r.input.press('confirm'); expect(r.until(() => view().phase === 'done', 20)).toBe(true); r.input.press('back'); r.until(() => r.modes.view.mode === 'roam', 1); } else { screen('pause'); r.modes.driveOn(); }
      r.frame(3); expect(r.modes.view.mode, way).toBe('roam'); expect(S.total, way).toBe(had); expect(Math.hypot(me().pos.x - here.pos!.x, me().pos.z - here.pos!.z), way).toBeLessThan(45); expect(r.modes.goal?.id, way).toBe(far.id);
    }
  }, SLOW);
  test('after QUIT it is no longer a visit from free roam: DRIVE ON stays in the crash city', () => {
    r.modes.forget(); r.start('roam', 'roam'); r.secs(1); quitTo('crashsites'); r.start('pileup', 'crash-four-way'); r.frame(3); r.input.press('back'); r.frame(4); expect(r.modes.view.mode).toBe('pileup'); expect(view().phase).toBe('cruise');
  }, SLOW);
  test('CR3: every site is open from the beginning, and DRIVE THERE starts facing the route', () => {
    r.g.save.reset(); expect(r.g.save.d.level).toBe(1); for (const [id] of SITE_LIST) expect(card(id).open && card(id).ready, id).toBe(true);
    for (const [id] of SITE_LIST) {
      quitTo('crashsites'); driveThere(id); r.secs(0.4); const P = me(), way = r.modes.view.route!; expect(way.length, id).toBeGreaterThan(1);
      let len = 0, i = 1; for (; i < way.length - 1 && len < 25; i++) len += Math.hypot(way[i].x - way[i - 1].x, way[i].z - way[i - 1].z); const off = Math.abs(wrapPi(headingOf(way[i].x - P.pos.x, way[i].z - P.pos.z) - headingOf(P.fwd.x, P.fwd.z)));
      expect(off, `${id}: ${Math.round((off * 180) / Math.PI)} degrees off`).toBeLessThan(0.9); expect(P.wrecked, id).toBe(false); expect(P.grounded, id).toBeGreaterThan(2);
    }
  }, SLOW);
});
