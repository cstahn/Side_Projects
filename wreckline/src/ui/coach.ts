/** Learning by playing: one short line at the moment it is useful, once ever. What has been shown is kept in save.d.tutorial (one bit each). */
import { Layer, type Game } from '../core/contracts';
import { isBottles, isTanker } from '../vehicle/cookoff';
import type { Hud } from './hud/hud';
import type { Touch } from './hud/touch';
import { raceLook } from './look';
import { Teach } from './teach';
import { tell, told, turboHow } from './words';

interface Lesson {
  /** Bit in save.d.tutorial. From 32 on: a word in save.d.words (WORD). */ bit: number; touch: string | ((c: Coach) => string); key: string; pad: string; cap?: [string, string];
  /** Time to say it? */ when(c: Coach): boolean;
  /** They did it. */ done(c: Coach): boolean; /** What it talks about has left the screen: the words go with it, and come back another time. */ gone?(c: Coach): boolean;
  /** Which control to light up. */ at?(c: Coach): HTMLElement | null;
  /** On a touch screen the words stand over this control, not under the map. */ over?: 'gas' | 'fire' | 'stick'; /** Longest time on screen. */ max: number; min?: number; /** Does not wait its turn. */ urgent?: boolean;
}
const race = (c: Coach) => c.g.modes.view.race ?? null, crash = (c: Coach) => c.g.modes.view.crash ?? null;
const arena = (c: Coach) => c.g.modes.view.mode === 'arena';
/** Lessons that found no bit. */ const WORD: Record<number, string> = { 32: 'gas', 33: 'turbo', 34: 'fire', 35: 'diamond', 36: 'band' };
/** Things of the street that wear the orange diamond. */ const ORANGE = new Set(['transformer', 'gascage', 'gasmain', 'fireworks']);
const same = (t: string) => ({ touch: t, key: t, pad: t });
/** A bend that needs the brake is close: metres to it and its angle. Older races have no `corner`: then two checkpoints tell. */
function sharp(c: Coach): boolean {
  const R = race(c), P = c.g.vehicles.player; if (!R || P.speed < 14) return false; const near = Math.min(110, Math.max(45, P.speed * 2.4)), k = (R as unknown as { corner?: { dist: number; angle: number } | null }).corner;
  if (k !== undefined) return !!k && k.dist < near && k.dist > 8 && Math.abs(k.angle) > 0.95;
  const a = R.checkpoints.find((q) => q.state === 'next'), b = R.checkpoints.find((q) => q.state === 'after'); if (!a || !b) return false; const x = a.pos.x - P.pos.x, z = a.pos.z - P.pos.z, u = b.pos.x - a.pos.x, v = b.pos.z - a.pos.z, d = Math.hypot(x, z);
  return d < near && d > 8 && Math.abs(Math.atan2(x * v - z * u, x * u + z * v)) > 0.95;
}
/** The car brakes and turns by itself (steering help with automatic gas): then nobody is told to brake. Bits 26, 27 and 30 belong to teach.ts. */ const selfish = (c: Coach) => c.g.settings.v.steerHelp && c.g.settings.v.autoDrive && c.g.input.device === 'touch';
/** A race in the simple look has no BANK, no LIGHTS and no diamonds. */ const lean = (c: Coach) => !!race(c) && !raceLook.full;
/** Gas gives itself: nobody has to be told about two pedals. */ const autogas = (c: Coach) => c.g.settings.v.autoDrive && c.g.input.device === 'touch';
/** Nobody but the player gives gas, brakes and steers. */ const byHand = (c: Coach) => !c.g.settings.v.autoDrive;
/** First match wins. Short enough for the low line: about 40 letters. */
const LESSONS: Lesson[] = [
  { bit: 18, touch: 'BRAKE OR DRIFT INTO SHARP CORNERS', key: 'BRAKE OR DRIFT INTO SHARP CORNERS', pad: 'BRAKE OR DRIFT INTO SHARP CORNERS', cap: ['S', 'LT'], max: 5, min: 2, urgent: true, when: (c) => !selfish(c) && (!byHand(c) || told(c.g, 'corner2') /* before that teach.ts has the word */) && sharp(c), done: (c) => c.braked > 0.25 || c.drifted > 0.25, at: (c) => c.touch.root.querySelector('.p-brake') },
  { bit: 0, touch: (c) => (byHand(c) ? 'SLIDE YOUR THUMB TO STEER' : 'SLIDE YOUR THUMB TO STEER. GAS IS AUTOMATIC'), over: 'stick', key: 'STEER', pad: 'STEER', cap: ['A D', 'L'], max: 6, min: 0.5, when: (c) => c.t > 0.7, done: (c) => c.steered > 0.25, at: (c) => c.touch.root.querySelector('.stick') },
  /* the brake is explained when it helps: nose against a wall. Only keys and pads with Automatic driving hear about both pedals at once */ { bit: 25, touch: 'STUCK? HOLD BRAKE TO BACK UP', key: 'GAS AND BRAKE', pad: 'GAS AND BRAKE', cap: ['W S', 'RT LT'], max: 5, min: 2.6, when: (c) => c.knows(0) && !crash(c) && ((!byHand(c) && !autogas(c)) || c.still > 1), done: (c) => c.braked > 0.25, at: (c) => c.touch.root.querySelector('.p-brake') },
  { bit: 33, touch: 'TAP GAS TWICE AND HOLD: TURBO', key: 'HOLD FOR TURBO', pad: 'HOLD FOR TURBO', over: 'gas', cap: ['SHIFT', 'X'], max: 9, min: 0.5, when: (c) => byHand(c) && !told(c.g, 'turbo1') && !crash(c) && c.t > 4 && c.g.vehicles.player.speed > 22 && !((c.g.modes.view.turn?.dist ?? 999) < 160) && (race(c) ? race(c)!.shots > 0 : c.g.vehicles.player.boost > 0.3), done: (c) => c.boosted > 0.2, gone: (c) => (c.g.modes.view.turn?.dist ?? 999) < 90 /* now the corner has the word */, at: (c) => c.touch.root.querySelector('.p-gas') },
  { bit: 13, ...same('STEER THE WRECK INTO MORE CARS'), max: 3, min: 0.8, when: (c) => crash(c)?.phase === 'crash', done: (c) => c.steered > 0.3 || !!crash(c)?.detonator.ready, at: (c) => c.touch.root.querySelector('.stick') },
  { bit: 14, touch: 'PRESS IT. EVERYTHING FLIES AGAIN', key: 'DETONATE', pad: 'DETONATE', cap: ['X', 'RB'], max: 6, when: (c) => /now|free/.test(crash(c)?.boom ?? '') /* never while a step of the plan still wants it somewhere else */, gone: (c) => /keep|steer/.test(crash(c)?.boom ?? ''), done: (c) => !crash(c)?.detonator.ready },
  { bit: 7, ...same('HIT ANY CAR TO KEEP YOUR MULTIPLIER'), max: 5, when: (c) => c.g.vehicles.player.wrecked && !c.hud.pot.sunk && c.g.score.chain.atRisk && !arena(c) && !lean(c), done: (c) => !c.g.vehicles.player.wrecked },
  { bit: 5, touch: 'TAP THE PINK SIGN: IT ALL COMES DOWN. BIG POINTS', key: 'BRING IT DOWN. BIG POINTS', pad: 'BRING IT DOWN. BIG POINTS', cap: ['E', 'RB'], max: 7, when: (c) => c.hud.pink && (c.knows(3) || c.t > 45) && !crash(c), done: (c) => c.fired, gone: (c) => !c.hud.pink, at: (c) => c.hud.trig },
  /* what the two signs of the street mean, when one stands in plain sight ahead and there is no corner to think of */
  { bit: 35, ...same('ORANGE DIAMOND: IT BLOWS UP'), max: 5, min: 2.8, when: (c) => c.calm && c.sign === 'diamond', done: () => false },
  { bit: 36, ...same('YELLOW BAND: THIS HOUSE CAN FALL'), max: 5, min: 2.8, when: (c) => c.calm && c.sign === 'band', done: () => false },
  { bit: 20, ...same('SMASH THINGS. EVERYTHING PAYS'), max: 5, min: 2.5, when: (c) => c.t > 3 && !arena(c) && !crash(c) && !race(c), done: (c) => c.smashed },
  { bit: 17, ...same('LIGHTS: CARS MAKE WAY'), cap: ['H', 'L3'], max: 5.5, min: 2.2, when: (c) => c.g.modes.view.timeUsed > 2.5 && !c.hud.novice && !crash(c) && !arena(c) && !lean(c) && !c.g.tasks.current /* no LIGHTS button during a job */ && c.blocked >= 2, done: (c) => c.flashed, at: (c) => c.hud.flashBtn },
  { bit: 22, touch: 'WRECK MORE CARS TO FILL THE BOOM BUTTON', key: 'WRECK MORE CARS TO CHARGE THE DETONATOR', pad: 'WRECK MORE CARS TO CHARGE THE DETONATOR', max: 5, min: 0 /* gone the moment BOOM is ready: a hint never contradicts the button */, when: (c) => { const k = crash(c); return k?.phase === 'crash' && !k.detonator.ready && k.detonator.need > k.detonator.have && c.knows(13); }, done: (c) => !!crash(c)?.detonator.ready, at: (c) => c.touch.root.querySelector('.p-gas') },
  { bit: 23, touch: 'HOLD SLOW TO AIM THE WRECK', key: 'HOLD TO SLOW TIME AND AIM', pad: 'HOLD TO SLOW TIME AND AIM', cap: ['SPACE', 'A'], max: 4.5, min: 1.5, when: (c) => { const k = crash(c); return k?.phase === 'crash' && !k.over && !k.detonator.ready && c.knows(13) && c.knows(22); }, done: (c) => c.slowed > 0.4, at: (c) => c.touch.root.querySelector('.p-drift') },
  { bit: 21, ...same('NEW MEANS A NEW TRICK. MULTIPLIER UP'), max: 4.5, min: 2.5, when: (c) => c.hud.marks.fresh_ && !crash(c) && !race(c) && c.knows(3), done: () => false },
  { bit: 34, touch: 'A CAR IS MARKED: TAP FIRE', key: 'A CAR IS MARKED: FIRE', pad: 'A CAR IS MARKED: FIRE', over: 'fire', cap: ['F', 'LB'], max: 6, min: 1.1, when: (c) => c.t > 3 && !!c.g.weapons?.target?.v && !c.g.powerups.held(c.g.vehicles.player) && (c.g.weapons.look()?.shots ?? 0) > 0, done: (c) => c.shot, gone: (c) => c.unmarked > 0.8, at: (c) => (c.g.input.device === 'touch' ? c.touch.root.querySelector('.p-fire') : c.hud.power) },
  { bit: 11, ...same('THE SIGN AT THE TOP TELLS YOU EVERY TURN'), max: 5, min: 3, when: (c) => !!race(c) && c.t > 1.5, done: () => false },
  { bit: 10, touch: (c) => 'FREE BURST READY. ' + turboHow(c.g), key: 'FREE BURST READY', pad: 'FREE BURST READY', cap: ['SHIFT', 'X'], max: 4, when: (c) => (race(c)?.slipReady ?? 0) > 0.8, done: (c) => (race(c)?.slipReady ?? 0) <= 0, at: (c) => c.touch.root.querySelector('.p-gas') },
  { bit: 9, touch: 'HOLD TURBO. LET GO TO SAVE THE REST', key: 'HOLD FOR TURBO, LET GO TO SAVE', pad: 'HOLD FOR TURBO, LET GO TO SAVE', cap: ['SHIFT', 'X'], max: 7, min: 0.6, when: (c) => !byHand(c) && (race(c)?.shots ?? 0) > 0 && c.later(16), done: (c) => c.boosted > 0.2, at: (c) => c.touch.root.querySelector('.p-gas') },
  { bit: 3, touch: 'TAP BANK TO KEEP THESE POINTS. A CRASH LOSES THE MULTIPLIER', key: 'KEEP THESE POINTS. A CRASH LOSES THE MULTIPLIER', pad: 'KEEP THESE POINTS. A CRASH LOSES THE MULTIPLIER', cap: ['Q', 'Y'], max: 7, min: 1.2, gone: (c) => !c.g.score.chain.active || c.g.score.chain.atRisk, when: (c) => c.g.score.chain.active && c.knows(20) && c.g.score.chain.pot * c.g.score.chain.mult >= 300 && !c.g.score.chain.atRisk && c.g.score.chain.timer > 1.2 && !crash(c) && !arena(c) && !race(c), done: (c) => c.banked, at: (c) => c.hud.pot.btn },
  { bit: 24, touch: 'BANK JUST BEFORE THE BAR RUNS OUT: +25%', key: 'JUST BEFORE THE BAR RUNS OUT: +25%', pad: 'JUST BEFORE THE BAR RUNS OUT: +25%', cap: ['Q', 'Y'], max: 5, min: 2.5, when: (c) => { const k = c.g.score.chain; return c.knows(3) && k.active && !k.atRisk && k.mult >= 2 && k.timer < 2.6 && k.pot * k.mult >= 800 && !crash(c) && !arena(c) && !race(c); }, done: (c) => c.banked, at: (c) => c.hud.pot.btn },
  { bit: 2, touch: 'HOLD TURBO', key: 'HOLD FOR TURBO', pad: 'HOLD FOR TURBO', cap: ['SHIFT', 'X'], max: 8, min: 1, when: (c) => !byHand(c) && !race(c) && c.later(30) && c.g.vehicles.player.boost > 0.3 && !c.g.vehicles.player.wrecked && c.g.vehicles.player.speed > 12 && !((c.g.modes.view.turn?.dist ?? 999) < 160) /* where there is room to use it */, done: (c) => c.boosted > 0.5, at: (c) => c.touch.root.querySelector('.p-gas') },
  { bit: 6, touch: 'TAP FIRE TO USE IT', key: 'USE THE ITEM', pad: 'USE THE ITEM', over: 'fire', cap: ['F', 'LB'], max: 4.5, when: (c) => !!c.g.powerups.held(c.g.vehicles.player), done: (c) => c.used, at: (c) => (c.g.input.device === 'touch' ? c.touch.root.querySelector('.p-fire') : c.hud.power) },
  { bit: 12, touch: 'FLASH YOUR LIGHTS TO CHALLENGE THEM', key: 'CHALLENGE THEM', pad: 'CHALLENGE THEM', cap: ['H', 'L3'], max: 6, when: (c) => c.g.modes.view.mode === 'roam' && !c.g.modes.goal?.order && c.behind() && !(c.g.modes as { offer?: unknown }).offer, done: (c) => c.flashed, gone: (c) => !c.behind(50, 0) /* they see the lights from 55 m (modes/challenge.ts) */ || !!(c.g.modes as { offer?: unknown }).offer, at: (c) => c.hud.flashBtn },
  { bit: 4, touch: 'TURN AND TAP DRIFT TO FILL THE TURBO', key: 'TURN AND HOLD TO DRIFT', pad: 'TURN AND HOLD TO DRIFT', cap: ['SPACE', 'A'], max: 8, when: (c) => c.t > 22 && c.g.vehicles.player.speed > 18, done: (c) => c.drifted > 0.8, at: (c) => c.touch.root.querySelector('.p-drift') },
  { bit: 8, touch: 'TAP THE MAP TO SEE THE WHOLE RACE', key: 'SEE THE WHOLE RACE', pad: 'SEE THE WHOLE RACE', cap: ['TAB', 'RIGHT'], max: 5, when: (c) => !!race(c) && c.t > 32, done: (c) => c.mapped, at: (c) => c.hud.mapBtn },
  { bit: 1, ...same('NEW TRICKS RAISE THE MULTIPLIER MOST'), max: 4, when: (c) => c.t > 40 && c.g.score.chain.active && c.g.score.chain.actions >= 3 && !arena(c) && !race(c), done: () => false },
  { bit: 16, touch: 'STAY BEHIND A CAR TO FILL THE GREEN RING', key: 'STAY BEHIND A CAR FOR A FREE BURST', pad: 'STAY BEHIND A CAR FOR A FREE BURST', max: 5, min: 2.5, when: (c) => (race(c)?.slip ?? 0) > 0.25 && c.t > 10, done: (c) => (race(c)?.slipReady ?? 0) > 0, at: (c) => c.touch.root.querySelector('.p-gas') },
  { bit: 15, ...same('A DIAMOND IS FULL. AT A PINK SIGN IT DROPS SOMETHING BIG'), max: 5, min: 3, when: (c) => c.g.score.mayhem >= 1 && !crash(c) && !arena(c) /* nothing to drop in there */ && !lean(c) && c.knows(5) && c.drops < 2, done: () => false },
  { bit: 19, touch: 'TAP THE MAP TO CHOOSE WHERE TO GO', key: 'CHOOSE WHERE TO GO', pad: 'PAUSE, THEN MAP: CHOOSE WHERE TO GO', cap: ['M', 'MENU'], max: 5, min: 2, when: (c) => c.g.modes.view.mode === 'roam' && c.g.modes.view.timeLeft === null && c.t > 14 && !c.g.modes.goal && !c.mapped, done: (c) => c.mapped, at: (c) => c.hud.mapBtn },
  // words on the display, each explained when it first matters (v0.3)
  { bit: 28, ...same('A WRECK COSTS THE MULTIPLIER, NEVER THE POINTS'), max: 4.5, min: 2.5, when: (c) => c.lost > 0 && c.lost < 5 && !arena(c) && !lean(c) && !crash(c), done: () => false },
  { bit: 29, ...same('THE LITTLE CAR SHOWS YOUR DAMAGE'), max: 4, min: 2.5, when: (c) => c.g.vehicles.player.health < 0.7 && !crash(c) && !!c.hud.root.querySelector('.dmg.on'), done: () => false, at: (c) => c.hud.root.querySelector('.dmg') },
  { bit: 30, ...same('SCRAMBLE: ANY ORDER, THEN THE FINISH'), max: 5, min: 3, when: (c) => race(c)?.type === 'scramble' && c.t > 0.5, done: () => false },
];
export const LESSON_COUNT = LESSONS.length;
const ALL = LESSONS.reduce((m, l) => (l.bit < 32 ? m | (1 << l.bit) : m), 0);

/** Lessons that are about being wrecked. */ const WRECK = new Set([7, 13, 14, 22, 23, 28]); /** What comes before all others. */ const FIRST = new Set([0, 25, 7]);
export class Coach {
  t = 0; steered = 0; boosted = 0; drifted = 0; braked = 0; smashed = false; slowed = 0; banked = false; fired = false; used = false; flashed = false; mapped = false; shot = false; /** Seconds without a mark. */ unmarked = 0;
  /** Somebody else is using the hint line. */ held = false; /** Seconds since a wreck took a multiplier, 0 = not in this run. */ lost = 0;
  private cur: Lesson | null = null; private shown = 0; private rest = 0; private lit: HTMLElement | null = null;
  constructor(readonly g: Game, readonly hud: Hud, readonly touch: Touch) {
    this.teach = new Teach(g, hud, touch);
    // whoever does a thing without being told never hears about it
    g.events.on('chainLost', (e) => { if (e.mult > 1.5) this.lost = 0.01; });
    g.events.on('chainBank', (e) => { if (!e.auto && g.playing) { this.banked = true; this.learn(3); } }); g.events.on('setPieceFired', (e) => { if (e.by === 1) { this.fired = true; this.learn(5); if (++this.drops >= 2) this.learn(15); } }); g.events.on('powerupUse', (e) => { if (e.v === g.vehicles.player) { this.used = true; this.learn(6); } });
    g.events.on('smash', (e) => { if (e.instigator === 1) this.smashed = true; }); g.events.on('shot', (e) => { if (e.v === g.vehicles.player) { this.shot = true; this.learn(34); } }); g.events.on('houseDown', (e) => { if (e.by === 1) this.learn(36); });
    hud.flashBtn.addEventListener('pointerdown', () => { this.flashed = true; this.learn(12); }); hud.mapBtn.addEventListener('pointerdown', () => { this.mapped = true; if (race(this)) this.learn(8); });
  }
  /** Learned for good: kept in the save, never shown again. */
  private learn(bit: number): void { if (bit > 31) { tell(this.g, WORD[bit]); return; } const d = this.g.save.d; if (!(d.tutorial & (1 << bit))) { d.tutorial |= 1 << bit; this.g.save.touch(); } }
  /** Seconds each lesson has been on screen. One that was cut off after it could be read is not repeated. */ private seen: number[] = [];
  knows(bit: number): boolean { return bit > 31 ? told(this.g, WORD[bit]) : !!(this.g.save.d.tutorial & (1 << bit)); }
  /** Seconds somebody has been driving right in front, the same way. Looks four times a second, and only until the lesson about the lights is learned. */ blocked = 0;
  private inFront(dt: number): void {
    if (this.knows(17)) return; if ((this.lookT += dt) < 0.25) return; const P = this.g.vehicles.player; let on = false;
    if (P.speed > 8) for (const v of this.g.vehicles.list) { if (v.kind !== 'traffic' || v.wrecked) continue; const dx = v.pos.x - P.pos.x, dz = v.pos.z - P.pos.z, a = dx * P.fwd.x + dz * P.fwd.z; if (a > 5 && a < 38 && Math.abs(dx * P.fwd.z - dz * P.fwd.x) < 2.6 && v.fwd.x * P.fwd.x + v.fwd.z * P.fwd.z > 0.7) { on = true; break; } }
    this.blocked = on ? this.blocked + this.lookT : 0; this.lookT = 0;
  }
  /** No corner close by, and on the way for a moment: there is time to read about something else. */ get calm(): boolean { return this.t > 6 && !crash(this) && this.g.vehicles.player.speed > 6 && !((this.g.modes.view.turn?.dist ?? 999) < 110); }
  /** The sign that can be seen ahead right now, of those that nobody has explained yet: the orange diamond (tankers, lorries with bottles, the things of propdefs-boom.ts) or the yellow band of a house that can fall. */ sign: '' | 'diamond' | 'band' = '';
  private signT = 0;
  private signs(dt: number): void {
    if ((this.signT -= dt) > 0) return; this.signT = 0.25; this.sign = ''; const g = this.g, P = g.vehicles.player, d = !this.knows(35), b = !this.knows(36); if ((!d && !b) || arena(this) || crash(this)) return;
    const sees = (x: number, y: number, z: number, half: number): boolean => { const dx = x - P.pos.x, dz = z - P.pos.z, l = Math.hypot(dx, dz), on = dx * P.fwd.x + dz * P.fwd.z; if (l > 75 || on < 16 || on < l * 0.9 || Math.abs(y - P.pos.y) > 7) return false; const o = { x: P.pos.x, y: P.pos.y + 2, z: P.pos.z }, k = Math.hypot(dx, y + 2 - o.y, dz), r = g.physics?.ray?.(o, { x: dx / k, y: (y + 2 - o.y) / k, z: dz / k }, k, Layer.WORLD | Layer.SETPIECE | Layer.PROP); return !r || r.dist > k - half - 1.5; };
    if (d) { for (const v of g.vehicles.list) if (!v.wrecked && (isTanker(v) || isBottles(v)) && sees(v.pos.x, v.pos.y, v.pos.z, v.def.half.z)) { this.sign = 'diamond'; return; } const T = (g.harm as { things?: { list(): { i: number; id: string; x: number; y: number; z: number }[] } } | undefined)?.things?.list(), S = g.props as unknown as { isStanding?(i: number): boolean }; for (const s of T ?? []) if (ORANGE.has(s.id) && Math.abs(s.x - P.pos.x) < 75 && Math.abs(s.z - P.pos.z) < 75 && S.isStanding?.(s.i) && sees(s.x, s.y, s.z, 1.5)) { this.sign = 'diamond'; return; } }
    if (b) for (const h of g.houses?.list ?? []) if (h.stage === 0 && Math.abs(h.pos.x - P.pos.x) < 75 && Math.abs(h.pos.z - P.pos.z) < 75 && sees(h.pos.x, h.pos.y, h.pos.z, Math.hypot(h.hx, h.hz))) { this.sign = 'band'; return; }
  }
  private lookT = 0; /** Things dropped. After two nobody needs to hear how it works. */ drops = 0;
  /** Smash first, then BANK, then the rest: other lessons wait for those two, but not for ever. */ later(s: number): boolean { return this.t > s || (this.knows(20) && this.knows(3)); }
  /** Is a rival a little way in front, going the same way? */
  behind(reach = 38, ahead = 0.8): boolean { const P = this.g.vehicles.player; for (const r of this.g.rivals.list) { const v = r.vehicle, dx = v.pos.x - P.pos.x, dz = v.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (!v.wrecked && d > 6 && d < reach && Math.abs(v.pos.y - P.pos.y) < 6 && (dx * P.fwd.x + dz * P.fwd.z) > d * ahead) return true; } return false; }
  hold(on: boolean): void { if (on && this.cur) { this.read(); this.drop(); } this.held = on; this.rest = 1.2; }
  readonly teach: Teach;
  /** Seconds on the spot. */ still = 0;
  reset(): void { this.lost = this.still = 0; this.gassed = this.wait = 0; this.phase = ''; this.hush(); this.teach.reset(); this.held = false; this.t = 0; this.lookT = this.blocked = 0; this.steered = this.boosted = this.drifted = this.braked = 0; this.clear(); this.rest = 0; }
  /** Somebody else has the stage (fly-through, receipt): what was being taught comes back later. */
  quiet(): void { if (this.cur) { this.clear(); this.rest = 1; } }
  private read(): void { const L = this.cur; if (!L) return; const n = (this.seen[L.bit] = (this.seen[L.bit] ?? 0) + this.shown); this.shown = 0; if (n > 2.5) this.learn(L.bit); }
  private drop(): void { this.teach.point(null); this.lit?.classList.remove('coach'); this.lit = null; this.cur = null; }
  private clear(): void { this.read(); if (this.cur) this.hud.hint(null); this.drop(); }
  /** HOLD GAS. In the first run until it has been held for a second; later only for somebody who stands there and does not touch it for a second after the start of a run. Also at the run-up of a crash, sooner: there the car rolls. */
  private gassed = 0; private wait = 0; private phase = ''; private nudged = false;
  private nudge(dt: number): boolean {
    const g = this.g, v = g.modes.view, c = v.crash?.phase ?? '', P = g.vehicles.player; if (c !== this.phase) { this.phase = c; this.gassed = this.wait = 0; }
    const on = g.input.drive.throttle > 0.3 || g.input.drive.boost; if (byHand(this) && v.phase === 'countdown' && on) this.gassed += dt; /* whoever revs at the lights knows the button */
    if (!byHand(this) || g.input.override || P.wrecked || v.phase !== 'play' || (c && c !== 'cruise' && c !== 'launch')) { this.hush(); return false; }
    this.wait += dt; if (on) this.gassed += dt; if (this.gassed > 1) this.learn(32);
    if (!this.knows(32) && this.wait < 0.2) return true; if (this.knows(32) ? this.gassed > 0 || this.wait < (c === 'launch' ? 0.7 : 1) : this.gassed > 1) { this.hush(); return false; }
    if (!this.nudged) { if (this.cur) this.clear(); this.nudged = true; const d = g.input.device; if (d === 'touch') { this.teach.point('HOLD GAS', 'gas'); this.lit = this.touch.root.querySelector('.p-gas'); this.lit?.classList.add('coach'); } else this.hud.hint('HOLD FOR GAS', d === 'gamepad' ? 'RT' : 'W'); }
    return true;
  }
  private hush(): void { if (!this.nudged) return; this.nudged = false; this.hud.hint(null); this.drop(); this.rest = Math.max(this.rest, 0.3); }
  update(dt: number): void {
    const g = this.g, d = g.save.d; if (this.teach.update(dt)) { this.hush(); if (this.cur) { this.read(); this.drop(); } this.rest = 1.2; if (Math.abs(g.input.drive.steer) > 0.15) this.learn(0); return; } // a corner is being taught: everything else waits
    if (this.nudge(dt)) { if (Math.abs(g.input.drive.steer) > 0.15) this.steered += dt; this.t += dt; return; }
    if ((d.tutorial & ALL) === ALL && (!byHand(this) || told(g, 'turbo') || told(g, 'turbo1')) && (told(g, 'fire') || !g.weapons?.look()) && this.knows(35) && this.knows(36)) { if (this.cur) this.clear(); return; }
    if (g.modes.view.crash?.last) { this.quiet(); return; } // the last look at a crash: stick and buttons have left the screen
    const P = g.vehicles.player; this.t += dt; this.unmarked = g.weapons?.target?.v ? 0 : this.unmarked + dt; if (this.lost) this.lost += dt; this.still = P.speed < 2 && !P.wrecked && g.modes.view.phase === 'play' && (!byHand(this) || g.input.drive.throttle > 0.3) /* who gives no gas is not stuck */ ? this.still + dt : 0; this.inFront(dt); this.signs(dt); if (Math.max(Math.abs(g.input.drive.steer), Math.abs(P.input.steer)) > 0.15) this.steered += dt; if (P.boosting || (g.modes.view.race?.burning ?? 0) > 0) this.boosted += dt; if (g.input.pressed('flash')) { this.flashed = true; this.learn(12); } if (P.drifting) this.drifted += dt; if (P.input.brake > 0.2) this.braked += dt; if (g.input.drive.drift && g.modes.view.crash?.phase === 'crash') this.slowed += dt;
    const U = LESSONS[0]; if (this.cur !== U && this.ready && !(d.tutorial & (1 << U.bit)) && !this.held && !P.wrecked && g.modes.view.phase === 'play' && U.when(this)) { this.clear(); this.show(U); return; }   // a corner does not wait
    if (this.cur) {
      this.shown += dt; const L = this.cur;
      if (P.wrecked && !WRECK.has(L.bit)) { this.clear(); this.rest = 1; return; }            // not now: it comes back later
      if (L.gone?.(this)) { this.clear(); this.rest = 1; return; }
      if (this.shown > L.max || (this.shown > (L.min ?? 0.6) && L.done(this))) { this.learn(L.bit); this.clear(); this.rest = 1.6; }
      return;
    }
    if (this.steered > 0.25) this.learn(0); if (this.boosted > 0.5) { this.learn(race(this) ? 9 : 2); if (byHand(this)) this.learn(33); } if (this.drifted > 0.8) this.learn(4);   // already doing it: nothing to teach
    const run = g.modes.view.crash, stage = !!run && run.phase !== 'cruise'; if (this.held || this.hud.opening || (this.rest -= dt) > 0 || g.modes.view.phase !== 'play') return;
    for (const L of LESSONS) {
      if ((stage && (run.phase !== 'crash' || L.bit < 13)) || this.knows(L.bit) || (P.wrecked && !WRECK.has(L.bit)) || !L.when(this)) continue; if (!FIRST.has(L.bit) && !stage && !this.ready) continue;   // steer (and gas and brake, for whoever has them), then everything else
      this.show(L); return;
    }
  }
  /** The hands know enough for the next thing. */ private get ready(): boolean { return this.knows(0) && (this.knows(25) || autogas(this) || byHand(this)); }
  private show(L: Lesson): void {
    const g = this.g;
    if (L.bit === 18 || L.bit === 25) this.braked = this.drifted = 0; if (L.bit === 17) this.flashed = false; if (L.bit === 19) this.mapped = false; if (L.bit === 20) this.smashed = false; if (L.bit === 23) this.slowed = 0; if (L.bit === 3 || L.bit === 24) this.banked = false; if (L.bit === 5) this.fired = false; if (L.bit === 6) this.used = false; if (L.bit === 34) this.shot = false; if (L.bit === 9 || L.bit === 2 || L.bit === 33) this.boosted = 0; if (L.bit === 13) this.steered = 0; if (L.bit === 12) this.flashed = false; if (L.bit === 8) this.mapped = false;
    const dev = g.input.device; this.cur = L; this.shown = 0; const say = typeof L.touch === 'function' ? L.touch(this) : L.touch;
    const back = L.bit === 25 && byHand(this), text = dev !== 'touch' ? (back ? 'STUCK? HOLD TO BACK UP' : dev === 'gamepad' ? L.pad : L.key) : L.bit === 0 && g.settings.v.steering !== 'thumb' ? (g.settings.v.steering === 'tilt' ? 'TILT THE PHONE TO STEER' : 'HOLD THE ARROWS TO STEER') : say;
    if (dev === 'touch' && L.over && byHand(this)) this.teach.point(text, L.over); else this.hud.hint(text, dev === 'touch' ? undefined : back ? (dev === 'gamepad' ? 'LT' : 'S') : L.cap?.[dev === 'gamepad' ? 1 : 0]);
    this.lit = L.at?.(this) ?? null; this.lit?.classList.add('coach');
  }
}
