/**
 * Learning by playing: one short line at the moment it is useful, once ever. What has been shown is kept in save.d.tutorial (one bit each).
 *   THE FIRST RUN   gas, steer, turbo, fire, bank, the pink sign, and nothing else. Eight quiet seconds lie between two of them.
 *   EVERY LATER ONE   what is left of those, and ONE theme: the first thing that comes up decides which (signs, items, points, wreck, drift, the city; in races the corner, the way, the slipstream).
 *   Help for somebody who is stuck, and a corner that is close, do not wait. A line goes the moment it is no longer true, and never stands under a call-out.
 * Lines about a button stand over the button (teach.ts), lines about the city under the map.
 */
import { Layer, type Game } from '../core/contracts';
import type { V3 } from '../core/types';
import { isBottles, isTanker } from '../vehicle/cookoff';
import { onTop } from './hud/fire';
import type { Hud } from './hud/hud';
import { project } from './hud/project';
import type { Touch } from './hud/touch';
import { raceLook } from './look';
import { stage } from './stage';
import { Teach, type Spot } from './teach';
import { tell, told, turboHow } from './words';

interface Lesson {
  /** Bit in save.d.tutorial. From 32 on: a word in save.d.words (WORD). */ bit: number; touch: string | ((c: Coach) => string); key: string; pad: string; cap?: [string, string];
  /** None = one of the first run. */ theme?: string;
  /** Time to say it? */ when(c: Coach): boolean;
  /** They did it. */ done(c: Coach): boolean; /** What it talks about is no longer there: the words go with it, and come back another time. */ gone?(c: Coach): boolean;
  /** Which control to light up. */ at?(c: Coach): HTMLElement | null;
  /** On a touch screen the words stand over this, not under the map. */ over?: Spot; /** Longest time on screen. */ max: number; min?: number; /** Does not wait its turn. */ urgent?: boolean;
}
const race = (c: Coach) => c.g.modes.view.race ?? null, crash = (c: Coach) => c.g.modes.view.crash ?? null;
const arena = (c: Coach) => c.g.modes.view.mode === 'arena';
/** Lessons that found no bit. */ const WORD: Record<number, string> = { 32: 'gas', 33: 'turbo', 34: 'fire', 35: 'diamond', 36: 'band' };
/** Seconds without a word between two lines, and while a crash is running. */ export const QUIET = 8; const HASTE = 1.6;
/** Things of the street that wear the orange diamond (world/propdefs-boom.ts BOOM_TYPES). */ export const ORANGE: ReadonlySet<string> = new Set(['transformer', 'gas_cage', 'gas_main', 'fireworks']);
const same = (t: string) => ({ touch: t, key: t, pad: t });
/** Metres to the next bend that is known. */ const bend = (c: Coach): number => c.g.modes.view.turn?.dist ?? 999;
/** A bend that needs the brake is close: metres to it and its angle. Older races have no `corner`: then two checkpoints tell. */
function sharp(c: Coach): boolean {
  const R = race(c), P = c.g.vehicles.player; if (!R || P.speed < 14) return false; const near = Math.min(110, Math.max(45, P.speed * 2.4)), k = (R as unknown as { corner?: { dist: number; angle: number } | null }).corner;
  if (k !== undefined) return !!k && k.dist < near && k.dist > 8 && Math.abs(k.angle) > 0.95;
  const a = R.checkpoints.find((q) => q.state === 'next'), b = R.checkpoints.find((q) => q.state === 'after'); if (!a || !b) return false; const x = a.pos.x - P.pos.x, z = a.pos.z - P.pos.z, u = b.pos.x - a.pos.x, v = b.pos.z - a.pos.z, d = Math.hypot(x, z);
  return d < near && d > 8 && Math.abs(Math.atan2(x * v - z * u, x * u + z * v)) > 0.95;
}
/** The car brakes and turns by itself (steering help with automatic gas): then nobody is told to brake. Bits 26, 27 and 30 belong to teach.ts. */ const selfish = (c: Coach) => c.g.settings.v.steerHelp && c.g.settings.v.autoDrive && c.g.input.device === 'touch';
/** A race in the simple look has no BANK, no LIGHTS and no charges. */ const lean = (c: Coach) => !!race(c) && !raceLook.full;
/** Gas gives itself: nobody has to be told about two pedals. */ const autogas = (c: Coach) => c.g.settings.v.autoDrive && c.g.input.device === 'touch';
/** Nobody but the player gives gas, brakes and steers. */ const byHand = (c: Coach) => !c.g.settings.v.autoDrive;
/** Points that can be banked, and time to read about it. */ const pot = (c: Coach, least: number): boolean => { const k = c.g.score.chain; return k.active && !k.atRisk && k.timer > 2 && k.pot * k.mult >= least && !crash(c) && !arena(c) && !race(c); }, spent = (c: Coach): boolean => { const k = c.g.score.chain; return !k.active || k.atRisk || k.timer < 0.1; };
/** In a bend, or one is coming: known on a way, felt at the wheel anywhere else. */ const bending = (c: Coach): boolean => (c.g.modes.view.turn ? bend(c) > 25 && bend(c) < 130 && Math.abs(c.g.modes.view.turn.angle) > 0.5 : c.turning > 0);
/** First match wins. Under the map two lines have room, about 34 letters, and over a button as well (tests/ui-layout.test.ts). */
const LESSONS: Lesson[] = [
  { bit: 18, theme: 'corner', ...same('SHARP CORNER: BRAKE OR DRIFT'), cap: ['S', 'LT'], max: 5, min: 2, urgent: true, when: (c) => !selfish(c) && (!byHand(c) || c.cornered /* before that teach.ts has the word, and one race is enough for that */) && sharp(c), done: (c) => c.braked > 0.25 || c.drifted > 0.25, at: (c) => c.touch.root.querySelector('.p-brake') },
  { bit: 0, touch: (c) => (byHand(c) ? 'SLIDE YOUR THUMB TO STEER' : 'SLIDE YOUR THUMB TO STEER. GAS IS AUTOMATIC'), over: 'stick', key: 'STEER', pad: 'STEER', cap: ['A D', 'L'], max: 6, min: 0.5, when: (c) => c.t > 0.7 && c.g.vehicles.player.speed > 4, done: (c) => c.steered > 0.25, at: (c) => c.touch.root.querySelector('.stick') },
  /* no lesson but help: nose against a wall. Only keys and pads with Automatic driving hear about both pedals at once */ { bit: 25, touch: 'STUCK? HOLD BRAKE TO BACK UP', key: 'GAS AND BRAKE', pad: 'GAS AND BRAKE', cap: ['W S', 'RT LT'], max: 5, min: 2.6, urgent: true, when: (c) => c.knows(0) && !crash(c) && ((!byHand(c) && !autogas(c)) || c.still > 1), done: (c) => c.braked > 0.25, gone: (c) => c.braked < 0.25 && c.g.vehicles.player.speed > 5 /* free again, or put back on the road */, at: (c) => c.touch.root.querySelector('.p-brake') },
  { bit: 33, touch: 'TAP GAS TWICE AND HOLD: TURBO', key: 'HOLD FOR TURBO', pad: 'HOLD FOR TURBO', over: 'gas', cap: ['SHIFT', 'X'], max: 7, min: 0.5, when: (c) => byHand(c) && !told(c.g, 'turbo1') && !crash(c) && c.t > 4 && c.g.vehicles.player.speed > 22 && !(bend(c) < 160) && (race(c) ? race(c)!.shots > 0 : c.g.vehicles.player.boost > 0.3), done: (c) => c.boosted > 0.2, gone: (c) => bend(c) < 90 /* now the corner has the word */, at: (c) => c.touch.root.querySelector('.p-gas') },
  { bit: 13, theme: 'crash', ...same('STEER THE WRECK INTO MORE CARS'), max: 3, min: 0.8, when: (c) => crash(c)?.phase === 'crash', done: (c) => c.steered > 0.3 || !!crash(c)?.detonator.ready, at: (c) => c.touch.root.querySelector('.stick') },
  { bit: 14, theme: 'crash', touch: 'PRESS IT. EVERYTHING FLIES AGAIN', key: 'DETONATE', pad: 'DETONATE', cap: ['X', 'RB'], max: 6, urgent: true, when: (c) => /now|free/.test(crash(c)?.boom ?? '') /* never while a step of the plan still wants it somewhere else */, gone: (c) => /keep|steer/.test(crash(c)?.boom ?? ''), done: (c) => !crash(c)?.detonator.ready },
  { bit: 5, touch: 'TAP THE PINK SIGN: BIG DROP', key: 'BRING IT DOWN. BIG POINTS', pad: 'BRING IT DOWN. BIG POINTS', over: 'sign', cap: ['E', 'RB'], max: 7, when: (c) => c.hud.pink && (c.knows(3) || c.t > 45) && !crash(c), done: (c) => c.fired, gone: (c) => !c.hud.pink, at: (c) => c.hud.trig },
  { bit: 34, touch: (c) => (c.g.weapons?.target?.v ? 'A CAR IS MARKED: TAP FIRE' : 'IT IS MARKED: TAP FIRE'), key: 'A TARGET IS MARKED: FIRE', pad: 'A TARGET IS MARKED: FIRE', over: 'fire', cap: ['F', 'LB'], max: 6, min: 1.1, /* only while FIRE has the rockets on it: with an item it would do something else */ when: (c) => c.t > 3 && c.marked > 0.3 && c.gun, done: (c) => c.shot, gone: (c) => c.unmarked > 0.35 || !c.gun, at: (c) => (c.g.input.device === 'touch' ? c.touch.root.querySelector('.p-fire') : c.hud.power) },
  { bit: 3, touch: 'TAP BANK: THESE POINTS ARE SAFE', key: 'KEEP THESE POINTS', pad: 'KEEP THESE POINTS', over: 'bank', cap: ['Q', 'Y'], max: 6, min: 1.2, when: (c) => c.t > 6 && pot(c, 300), gone: spent, done: (c) => c.banked, at: (c) => c.hud.pot.btn },
  { bit: 9, touch: 'HOLD TURBO. LET GO TO SAVE THE REST', key: 'HOLD FOR TURBO, LET GO TO SAVE', pad: 'HOLD FOR TURBO, LET GO TO SAVE', cap: ['SHIFT', 'X'], max: 7, min: 0.6, when: (c) => !byHand(c) && (race(c)?.shots ?? 0) > 0 && c.later(16), done: (c) => c.boosted > 0.2, at: (c) => c.touch.root.querySelector('.p-gas') },
  { bit: 2, touch: 'HOLD TURBO', key: 'HOLD FOR TURBO', pad: 'HOLD FOR TURBO', cap: ['SHIFT', 'X'], max: 8, min: 1, when: (c) => !byHand(c) && !race(c) && c.later(30) && c.g.vehicles.player.boost > 0.3 && !c.g.vehicles.player.wrecked && c.g.vehicles.player.speed > 12 && !(bend(c) < 160) /* where there is room to use it */, done: (c) => c.boosted > 0.5, at: (c) => c.touch.root.querySelector('.p-gas') },
  // ---- one theme per run
  /* what the two signs of the street mean, when one is in the picture, a moment away, and there is no corner to think of. The thing itself wears a frame while the words are up (hud/lock.ts) */
  { bit: 35, theme: 'signs', ...same('ORANGE DIAMOND: IT BLOWS UP'), max: 5, when: (c) => c.calm && c.sign === 'diamond', gone: (c) => !c.spot || bend(c) < 60, done: () => false },
  { bit: 36, theme: 'signs', ...same('YELLOW BAND: THIS HOUSE CAN FALL'), max: 5, when: (c) => c.calm && c.sign === 'band', gone: (c) => !c.spot || bend(c) < 60, done: () => false },
  { bit: 6, theme: 'items', touch: 'TAP FIRE TO USE IT', key: 'USE THE ITEM', pad: 'USE THE ITEM', over: 'fire', cap: ['F', 'LB'], max: 4.5, when: (c) => !!c.g.powerups.held(c.g.vehicles.player), gone: (c) => !c.used && !c.g.powerups.held(c.g.vehicles.player), done: (c) => c.used, at: (c) => (c.g.input.device === 'touch' ? c.touch.root.querySelector('.p-fire') : c.hud.power) },
  { bit: 7, theme: 'wreck', ...same('HIT ANY CAR: MULTIPLIER SAVED'), max: 5, urgent: true, when: (c) => c.g.vehicles.player.wrecked && !c.hud.pot.sunk && c.g.score.chain.atRisk && !arena(c) && !lean(c), gone: (c) => !c.g.score.chain.atRisk, done: (c) => !c.g.vehicles.player.wrecked },
  { bit: 28, theme: 'wreck', ...same('WRECKED? THE POINTS ARE SAFE'), max: 4.5, min: 2.5, when: (c) => c.lost > 0 && c.lost < 5 && !arena(c) && !lean(c) && !crash(c), done: () => false },
  { bit: 29, theme: 'wreck', ...same('THE LITTLE CAR SHOWS YOUR DAMAGE'), max: 4, min: 2.5, when: (c) => c.g.vehicles.player.health < 0.7 && !crash(c) && c.dented, gone: (c) => !c.dented, done: () => false, at: (c) => c.hud.root.querySelector('.dmg') },
  { bit: 24, theme: 'points', touch: 'BANK IN THE LAST SECOND: +25%', key: 'IN THE LAST SECOND: +25%', pad: 'IN THE LAST SECOND: +25%', over: 'bank', cap: ['Q', 'Y'], max: 5, min: 2.5, when: (c) => c.knows(3) && c.g.score.chain.mult >= 2 && c.g.score.chain.timer < 3.4 && pot(c, 800), gone: spent, done: (c) => c.banked, at: (c) => c.hud.pot.btn },
  { bit: 21, theme: 'points', ...same('NEW MEANS A NEW TRICK. MULTIPLIER UP'), max: 4.5, min: 2.5, when: (c) => c.hud.marks.fresh_ && !crash(c) && !race(c) && c.knows(3), done: () => false },
  { bit: 15, theme: 'points', ...same('A CHARGE IS FULL: FOR A PINK SIGN'), max: 5, min: 3, when: (c) => c.g.score.mayhem >= 1 && !crash(c) && !arena(c) /* nothing to drop in there */ && !lean(c) && c.knows(5) && c.drops < 2, gone: (c) => c.g.score.mayhem < 1, done: () => false },
  { bit: 4, theme: 'drift', touch: 'TAP DRIFT IN A TURN: TURBO FILLS', key: 'TURN AND HOLD TO DRIFT', pad: 'TURN AND HOLD TO DRIFT', over: 'drift', cap: ['SPACE', 'A'], max: 6, when: (c) => c.t > 22 && c.g.vehicles.player.speed > 18 && c.thirsty && bending(c) && !crash(c), gone: (c) => !c.thirsty || (!bending(c) && c.straight > 1.2), done: (c) => c.drifted > 0.8, at: (c) => c.touch.root.querySelector('.p-drift') },
  { bit: 17, theme: 'city', ...same('LIGHTS: CARS MAKE WAY'), cap: ['H', 'L3'], max: 5.5, min: 2.2, when: (c) => c.g.modes.view.timeUsed > 2.5 && !c.hud.novice && !crash(c) && !arena(c) && !lean(c) && !c.g.tasks.current /* no LIGHTS button during a job */ && c.blocked >= 2, gone: (c) => !c.flashed && c.blocked <= 0, done: (c) => c.flashed, at: (c) => c.hud.flashBtn },
  { bit: 12, theme: 'city', touch: 'FLASH YOUR LIGHTS: A DUEL', key: 'CHALLENGE THEM', pad: 'CHALLENGE THEM', cap: ['H', 'L3'], max: 6, when: (c) => c.g.modes.view.mode === 'roam' && !c.g.modes.goal?.order && c.behind() && !(c.g.modes as { offer?: unknown }).offer, done: (c) => c.flashed, gone: (c) => !c.behind(50, 0) /* they see the lights from 55 m (modes/challenge.ts) */ || !!(c.g.modes as { offer?: unknown }).offer, at: (c) => c.hud.flashBtn },
  { bit: 19, theme: 'city', touch: 'TAP THE MAP TO CHOOSE WHERE TO GO', key: 'CHOOSE WHERE TO GO', pad: 'PAUSE, THEN MAP: CHOOSE WHERE TO GO', cap: ['M', 'MENU'], max: 5, min: 2, when: (c) => c.g.modes.view.mode === 'roam' && c.g.modes.view.timeLeft === null && c.t > 14 && !c.g.modes.goal && !c.mapped, gone: (c) => !!c.g.modes.goal, done: (c) => c.mapped, at: (c) => c.hud.mapBtn },
  { bit: 11, theme: 'corner', ...same('THE TOP SIGN SHOWS EVERY TURN'), max: 5, min: 3, when: (c) => !!race(c) && c.t > 1.5, done: () => false },
  { bit: 30, theme: 'way', ...same('ANY ORDER, THEN THE FINISH'), max: 5, min: 3, when: (c) => race(c)?.type === 'scramble' && c.t > 0.5, done: () => false },
  { bit: 8, theme: 'way', touch: 'TAP THE MAP TO SEE THE WHOLE RACE', key: 'SEE THE WHOLE RACE', pad: 'SEE THE WHOLE RACE', cap: ['TAB', 'RIGHT'], max: 5, when: (c) => !!race(c) && c.t > 32, done: (c) => c.mapped, at: (c) => c.hud.mapBtn },
  { bit: 16, theme: 'slip', ...same('STAY BEHIND A CAR: FREE TURBO'), max: 5, min: 2.5, when: (c) => (race(c)?.slip ?? 0) > 0.25 && c.t > 10, gone: (c) => (race(c)?.slip ?? 0) < 0.05 && (race(c)?.slipReady ?? 0) <= 0, done: (c) => (race(c)?.slipReady ?? 0) > 0, at: (c) => c.touch.root.querySelector('.p-gas') },
  { bit: 10, theme: 'slip', touch: (c) => 'FREE TURBO: ' + turboHow(c.g), over: 'gas', key: 'FREE TURBO', pad: 'FREE TURBO', cap: ['SHIFT', 'X'], max: 4, urgent: true, when: (c) => (race(c)?.slipReady ?? 0) > 0.8, gone: (c) => (race(c)?.slipReady ?? 0) <= 0, done: (c) => c.boosted > 0.1, at: (c) => c.touch.root.querySelector('.p-gas') },
  // ---- Crash Mode, the second time
  { bit: 22, theme: 'boom', touch: 'WRECK MORE CARS: BOOM FILLS UP', key: 'WRECK MORE CARS TO CHARGE IT', pad: 'WRECK MORE CARS TO CHARGE IT', max: 5, min: 0 /* gone the moment BOOM is ready: a hint never contradicts the button */, when: (c) => { const k = crash(c); return k?.phase === 'crash' && !k.detonator.ready && k.detonator.need > k.detonator.have && c.knows(13); }, done: (c) => !!crash(c)?.detonator.ready, at: (c) => c.touch.root.querySelector('.p-gas') },
  { bit: 23, theme: 'boom', touch: 'HOLD SLOW TO AIM THE WRECK', key: 'HOLD TO SLOW TIME AND AIM', pad: 'HOLD TO SLOW TIME AND AIM', cap: ['SPACE', 'A'], max: 4.5, min: 1.5, when: (c) => { const k = crash(c); return k?.phase === 'crash' && !k.over && !k.detonator.ready && c.knows(13) && c.knows(22); }, done: (c) => c.slowed > 0.4, at: (c) => c.touch.root.querySelector('.p-drift') },
];
/** Shown in the very first run, in the order in which they come. For tests. */ export const FIRST_RUN: readonly number[] = LESSONS.filter((l) => !l.theme).map((l) => l.bit), THEMES: readonly string[] = [...new Set(LESSONS.flatMap((l) => l.theme ?? []))], /** The lines under the map. */ LINES: readonly string[] = LESSONS.flatMap((l) => (!l.over && typeof l.touch === 'string' ? [l.touch] : []));
const ALL = LESSONS.reduce((m, l) => (l.bit < 32 ? m | (1 << l.bit) : m), 0);

/** Lessons that are about being wrecked. */ const WRECK = new Set([7, 13, 14, 22, 23, 28]); /** They need no hands that know how to steer. */ const FIRST = new Set([0, 25, 7]);
/** HOLD GAS keeps quiet for so long after a bang near by, and for the whole run after so many seconds of driving. */ const AFTER = 5, DRIVEN = 10;
export class Coach {
  t = 0; steered = 0; boosted = 0; drifted = 0; braked = 0; slowed = 0; banked = false; fired = false; used = false; flashed = false; mapped = false; shot = false; /** Seconds without a mark, and with one. */ unmarked = 0; marked = 0; /** The wheel is over: above 0 for as long as it is and half a second more. */ turning = 0; /** Seconds without a bend. */ straight = 0; /** Above 0 while a call-out is up and a moment longer. */ talk = 0;
  /** Somebody else is using the hint line. */ held = false; /** Seconds since a wreck took a multiplier, 0 = not in this run. */ lost = 0;
  private cur: Lesson | null = null; private shown = 0; /** Seconds of quiet that are still due. */ private rest = 0; private lit: HTMLElement | null = null;
  /** Both corners of teach.ts were driven before this run began. */ cornered = false;
  /** The theme of this run, and of its crash: '' until something of one was shown. */ private theme = ['', ''];
  constructor(readonly g: Game, readonly hud: Hud, readonly touch: Touch) {
    this.teach = new Teach(g, hud, touch);
    // whoever does a thing without being told never hears about it
    g.events.on('chainLost', (e) => { if (e.mult > 1.5) this.lost = 0.01; });
    g.events.on('chainBank', (e) => { if (!e.auto && g.playing) { this.banked = true; this.learn(3); } }); g.events.on('setPieceFired', (e) => { if (e.by === 1) { this.fired = true; this.learn(5); if (++this.drops >= 2) this.learn(15); } }); g.events.on('powerupUse', (e) => { if (e.v === g.vehicles.player) { this.used = true; this.learn(6); } });
    g.events.on('shot', (e) => { if (e.v === g.vehicles.player) { this.shot = true; this.learn(34); } }); g.events.on('houseDown', (e) => { if (e.by === 1 && this.before(e.pos, 40)) this.learn(36); /* one that fell far away or behind has taught nobody anything */ });
    g.events.on('explosion', (e) => { const P = g.vehicles.player.pos; if (Math.hypot(e.pos.x - P.x, e.pos.z - P.z) < 150) this.bang = AFTER; });
    hud.flashBtn.addEventListener('pointerdown', () => { this.flashed = true; this.learn(12); }); hud.mapBtn.addEventListener('pointerdown', () => { this.mapped = true; if (race(this)) this.learn(8); });
  }
  /** Learned for good: kept in the save, never shown again. */
  private learn(bit: number): void { if (bit > 31) { tell(this.g, WORD[bit]); return; } const d = this.g.save.d; if (!(d.tutorial & (1 << bit))) { d.tutorial |= 1 << bit; this.g.save.touch(); } }
  /** Seconds each lesson has been on screen. One that was cut off after it could be read is not repeated. */ private seen: number[] = [];
  knows(bit: number): boolean { return bit > 31 ? told(this.g, WORD[bit]) : !!(this.g.save.d.tutorial & (1 << bit)); }
  /** In front of the car, within so many metres. */ private before(p: V3, reach: number): boolean { const P = this.g.vehicles.player, x = p.x - P.pos.x, z = p.z - P.pos.z; return Math.hypot(x, z) < reach && x * P.fwd.x + z * P.fwd.z > 0; }
  /** FIRE has the rockets on it, and one is ready. */ get gun(): boolean { return (onTop(this.g).gun?.shots ?? 0) > 0; }
  /** The turbo is less than half full. */ get thirsty(): boolean { const R = race(this), P = this.g.vehicles.player; return R ? R.shots + R.shotFill < 1.5 : P.boost < 0.5 * Math.max(1, P.boostMax ?? 1); }
  /** The little car is on the screen. */ get dented(): boolean { return !!this.hud.root.querySelector('.dmg.on'); }
  /** Seconds somebody has been driving right in front, the same way. Looks four times a second, and only until the lesson about the lights is learned. */ blocked = 0;
  private inFront(dt: number): void {
    if (this.knows(17)) return; if ((this.lookT += dt) < 0.25) return; const P = this.g.vehicles.player; let on = false;
    if (P.speed > 8) for (const v of this.g.vehicles.list) { if (v.kind !== 'traffic' || v.wrecked) continue; const dx = v.pos.x - P.pos.x, dz = v.pos.z - P.pos.z, a = dx * P.fwd.x + dz * P.fwd.z; if (a > 5 && a < 38 && Math.abs(dx * P.fwd.z - dz * P.fwd.x) < 2.6 && v.fwd.x * P.fwd.x + v.fwd.z * P.fwd.z > 0.7) { on = true; break; } }
    this.blocked = on ? this.blocked + this.lookT : 0; this.lookT = 0;
  }
  /** No corner close by, no wheel over, and on the way for a moment: nothing else is said or shown: there is time to read about something else. */ get calm(): boolean { const P = this.g.vehicles.player; return this.t > 6 && this.talk <= 0 && !this.g.camera?.focus /* something big comes down */ && !crash(this) && P.speed > 6 && this.turning <= 0 && bend(this) >= Math.max(110, P.speed * 3); }
  /** The sign that can be seen ahead right now, of those that nobody has explained yet: the orange diamond (tankers, lorries with bottles, the things of propdefs-boom.ts) or the yellow band of a house that can fall. */ sign: '' | 'diamond' | 'band' = '';
  /** Where it is, for as long as the words are up: a lorry drives on. Null = gone, blown up, or no longer in the picture. */ spot: V3 | null = null; private live: (() => V3 | null) | null = null; private size = 2;
  private signT = 0;
  /** In the picture, and not behind the edge of it. Without a camera (tests): yes. */ private shows(p: V3): boolean { const g = this.g, S = g.gfx?.camera ? project(g, p, stage.w, stage.h, 1) : null; return !S || (!S.behind && S.x > stage.w * 0.04 && S.x < stage.w * 0.96 && S.y > 0 && S.y < stage.h); }
  private signs(dt: number): void {
    const about = this.cur?.theme === 'signs'; if (about) { const p = this.live?.() ?? null; this.spot = p && (this.shown < 1.2 /* long enough to be read, once it is there */ || (this.before(p, 160) && this.shows(p))) ? p : null; return; }
    if ((this.signT -= dt) > 0) return; this.signT = 0.25; this.sign = ''; const g = this.g, P = g.vehicles.player, d = this.may('signs') && !this.knows(35), b = this.may('signs') && !this.knows(36); if ((!d && !b) || arena(this) || crash(this)) return;
    /* a moment and a half of way at least, or there is nothing to look at while one reads */ const far = Math.min(130, Math.max(75, P.speed * 2.8)), least = Math.max(16, P.speed * 1.5), near = (p: V3): boolean => Math.abs(p.x - P.pos.x) < far && Math.abs(p.z - P.pos.z) < far;
    const sees = (p: V3, half: number): boolean => { const dx = p.x - P.pos.x, dz = p.z - P.pos.z, l = Math.hypot(dx, dz), on = dx * P.fwd.x + dz * P.fwd.z; if (l > far || on < least || on < l * 0.9 || Math.abs(p.y - P.pos.y) > 7 || !this.shows(p)) return false; const o = { x: P.pos.x, y: P.pos.y + 2, z: P.pos.z }, k = Math.hypot(dx, p.y + 2 - o.y, dz), r = g.physics?.ray?.(o, { x: dx / k, y: (p.y + 2 - o.y) / k, z: dz / k }, k, Layer.WORLD | Layer.SETPIECE | Layer.PROP); return !r || r.dist > k - half - 1.5; };
    const take = (what: 'diamond' | 'band', size: number, live: () => V3 | null): void => { this.sign = what; this.size = size; this.live = live; this.spot = live(); };
    if (d) { for (const v of g.vehicles.list) if (!v.wrecked && (isTanker(v) || isBottles(v)) && near(v.pos) && sees(v.pos, v.def.half.z)) { const id = v.id; take('diamond', 2.2, () => (v.id === id && !v.wrecked ? { x: v.pos.x, y: v.pos.y + v.def.half.y, z: v.pos.z } : null)); return; } const T = (g.harm as { things?: { list(): { i: number; id: string; x: number; y: number; z: number }[] } } | undefined)?.things?.list(), S = g.props as unknown as { isStanding?(i: number): boolean }; for (const s of T ?? []) if (ORANGE.has(s.id) && near(s) && S.isStanding?.(s.i) && sees(s, 1.5)) { take('diamond', 1.3, () => (S.isStanding?.(s.i) ? { x: s.x, y: s.y + 0.9, z: s.z } : null)); return; } }
    if (b) for (const h of g.houses?.list ?? []) if (h.stage === 0 && near(h.pos) && sees(h.pos, Math.hypot(h.hx, h.hz))) { take('band', Math.min(6, Math.hypot(h.hx, h.hz)), () => (h.stage < 2 ? { x: h.pos.x, y: h.pos.y + 1.6, z: h.pos.z } : null)); return; }
  }
  /** The frame round it, for hud/lock.ts. */ get frame(): { pos: V3; r: number } | null { return this.cur?.theme === 'signs' && this.spot && !this.hud.calling /* then the words have stepped back */ ? { pos: this.spot, r: this.size } : null; }
  private lookT = 0; /** Things dropped. After two nobody needs to hear how it works. */ drops = 0;
  /** BANK first, then the rest: other lessons wait for it, but not for ever. */ later(s: number): boolean { return this.t > s || this.knows(3); }
  /** Is a rival a little way in front, going the same way? */
  behind(reach = 38, ahead = 0.8): boolean { const P = this.g.vehicles.player; for (const r of this.g.rivals.list) { const v = r.vehicle, dx = v.pos.x - P.pos.x, dz = v.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (!v.wrecked && d > 6 && d < reach && Math.abs(v.pos.y - P.pos.y) < 6 && (dx * P.fwd.x + dz * P.fwd.z) > d * ahead) return true; } return false; }
  /** Something solid two seconds ahead: whoever has not steered yet hears about it now. Looks four times a second, and only until they do. */ private wallT = 0; private wall = false;
  private ahead(dt: number): void { if (this.knows(0)) { this.wall = false; return; } if ((this.wallT -= dt) > 0) return; this.wallT = 0.25; const P = this.g.vehicles.player; this.wall = P.speed > 7 && !!this.g.physics?.ray?.({ x: P.pos.x, y: P.pos.y + 1.2, z: P.pos.z }, { x: P.fwd.x, y: 0.02, z: P.fwd.z }, P.speed * 2.2 + 5, Layer.WORLD, P.body); }
  hold(on: boolean): void { if (on && this.cur) { this.read(); this.drop(); } this.held = on; this.rest = Math.max(this.rest, 1.2); }
  readonly teach: Teach;
  /** Seconds on the spot. */ still = 0;
  reset(): void { this.lost = this.still = 0; this.gassed = this.wait = this.driven = this.bang = 0; this.phase = ''; this.hush(); this.teach.reset(); this.held = false; this.t = 0; this.lookT = this.blocked = this.turning = this.straight = this.marked = this.unmarked = 0; this.talk = this.steered = this.boosted = this.drifted = this.braked = 0; this.clear(); this.rest = 0; this.theme = ['', '']; this.cornered = told(this.g, 'corner2'); this.sign = ''; this.spot = this.live = null; }
  /** Somebody else has the stage (fly-through, receipt, START): what was being taught comes back later. */
  quiet(): void { this.hush(); if (this.cur) { this.clear(); this.rest = Math.max(this.rest, 1); } }
  private read(): void { const L = this.cur; if (!L) return; const n = (this.seen[L.bit] = (this.seen[L.bit] ?? 0) + this.shown); this.shown = 0; if (n > 2.5) this.learn(L.bit); }
  private drop(): void { this.teach.point(null); this.lit?.classList.remove('coach'); this.lit = null; this.cur = null; }
  private clear(): void { this.read(); if (this.cur) this.hud.hint(null); this.drop(); }
  /** Not true any more. What was hardly there needs no long rest after it. */ private leave(): void { const s = this.shown; this.clear(); this.rest = Math.max(this.rest, s > 0.6 ? QUIET : 1.5); }
  /** HOLD GAS. In the first run until it has been held for a second; later only for somebody who stands there and does not touch it for a second after the start of a run. Also at the run-up of a crash, sooner: there the car rolls.
   *  Never while BRAKE is held (that is an answer too), never while something is burning near by, and never again once the car has been driven for ten seconds: whoever stops then wants to. */
  private gassed = 0; private wait = 0; private phase = ''; private nudged = false; private driven = 0; /** Seconds until the last bang is over. */ private bang = 0;
  private nudge(dt: number): boolean {
    const g = this.g, v = g.modes.view, c = v.crash?.phase ?? '', P = g.vehicles.player, D = g.input.drive; if (c !== this.phase) { this.phase = c; this.gassed = this.wait = 0; } if (this.bang > 0) this.bang -= dt; if (v.phase === 'play' && P.speed > 4 && !P.wrecked) this.driven += dt;
    const on = D.throttle > 0.3 || D.boost; if (byHand(this) && v.phase === 'countdown' && on) this.gassed += dt; /* whoever revs at the lights knows the button */
    if (!byHand(this) || g.input.override || P.wrecked || v.phase !== 'play' || (c && c !== 'cruise' && c !== 'launch')) { this.hush(); return false; }
    this.wait += dt; if (on) this.gassed += dt; if (this.gassed > 1) this.learn(32); if (D.brake > 0.2 || this.bang > 0 || this.driven > DRIVEN) { this.hush(); return false; }
    if (!this.knows(32) && this.wait < 0.2) return true; if (this.knows(32) ? this.gassed > 0 || this.wait < (c === 'launch' ? 0.7 : 1) : this.gassed > 1) { this.hush(); return false; }
    if (!this.nudged) { if (this.cur) this.clear(); this.nudged = true; const d = g.input.device; if (d === 'touch') { this.teach.point('HOLD GAS', 'gas'); this.lit = this.touch.root.querySelector('.p-gas'); this.lit?.classList.add('coach'); } else this.hud.hint('HOLD FOR GAS', d === 'gamepad' ? 'RT' : 'W'); }
    return true;
  }
  private hush(): void { if (!this.nudged) return; this.nudged = false; this.hud.hint(null); this.drop(); this.rest = Math.max(this.rest, QUIET); }
  /** May something of this theme be said in this run? In the first one nothing, except in a crash, which is a lesson of its own. */
  private may(theme: string | undefined): boolean { if (!theme) return true; const stage = theme === 'crash' || theme === 'boom'; if (!stage && this.g.save.d.stats.runs < 1) return false; const now = this.theme[+stage]; return !now || now === theme; }
  update(dt: number): void {
    const g = this.g, d = g.save.d; if (this.teach.update(dt)) { this.hush(); if (this.cur) { this.read(); this.drop(); } this.theme[0] ||= 'corner'; this.rest = QUIET; if (Math.abs(g.input.drive.steer) > 0.15) this.learn(0); return; } // a corner is being taught: everything else waits
    this.teach.settle(); if (this.nudge(dt)) { if (Math.abs(g.input.drive.steer) > 0.15) this.steered += dt; this.t += dt; return; }
    if ((d.tutorial & ALL) === ALL && (!byHand(this) || told(g, 'turbo') || told(g, 'turbo1')) && (told(g, 'fire') || !g.weapons?.look()) && this.knows(35) && this.knows(36)) { if (this.cur) this.clear(); return; }
    if (g.modes.view.crash?.last) { this.quiet(); return; } // the last look at a crash: stick and buttons have left the screen
    const P = g.vehicles.player, wheel = Math.max(Math.abs(g.input.drive.steer), Math.abs(P.input.steer)); this.t += dt; this.talk = this.hud.calling ? 0.7 : this.talk - dt; { const m = !!g.weapons?.target; this.marked = m ? this.marked + dt : 0; this.unmarked = m ? 0 : this.unmarked + dt; } if (this.lost) this.lost += dt; this.still = P.speed < 2 && !P.wrecked && g.modes.view.phase === 'play' && (!byHand(this) || g.input.drive.throttle > 0.3) /* who gives no gas is not stuck */ ? this.still + dt : 0; this.turning = wheel > 0.45 && P.speed > 8 ? 0.5 : Math.max(0, this.turning - dt); this.straight = bending(this) ? 0 : this.straight + dt;
    this.inFront(dt); this.ahead(dt); this.signs(dt); if (wheel > 0.15) this.steered += dt; if (P.boosting || (g.modes.view.race?.burning ?? 0) > 0) this.boosted += dt; if (g.input.pressed('flash')) { this.flashed = true; this.learn(12); } if (P.drifting) this.drifted += dt; if (P.input.brake > 0.2) this.braked += dt; if (g.input.drive.drift && g.modes.view.crash?.phase === 'crash') this.slowed += dt;
    const U = LESSONS[0]; if (this.cur !== U && this.ready && this.may(U.theme) && !(d.tutorial & (1 << U.bit)) && !this.held && !P.wrecked && g.modes.view.phase === 'play' && U.when(this)) { this.clear(); this.show(U); return; }   // a corner does not wait
    if (this.cur) {
      const L = this.cur; if (L.gone?.(this)) { this.leave(); return; }
      if (P.wrecked && !WRECK.has(L.bit)) { this.leave(); return; }            // not now: it comes back later
      if (this.hud.calling && (!this.teach.up || this.teach.hidden)) return; // a call-out has the stage: the line under the map steps back (lane.ts), and its time stands still
      this.shown += dt; if (this.shown > L.max || (this.shown > (L.min ?? 0.6) && L.done(this))) { this.learn(L.bit); this.clear(); this.rest = L.theme === 'crash' || L.theme === 'boom' ? HASTE : QUIET; }
      return;
    }
    if (this.steered > 0.25) this.learn(0); if (this.boosted > 0.5) { this.learn(race(this) ? 9 : 2); if (byHand(this)) this.learn(33); } if (this.drifted > 0.8) this.learn(4);   // already doing it: nothing to teach
    const run = g.modes.view.crash, stage = !!run && run.phase !== 'cruise'; if (this.rest > 0) this.rest -= dt; if (this.held || this.hud.opening || g.modes.view.phase !== 'play' || this.hud.calling) return; if (stage && this.rest > HASTE) this.rest = HASTE;
    for (const L of LESSONS) {
      if ((stage && (run.phase !== 'crash' || L.bit < 13)) || (this.rest > 0 && !L.urgent && !(L.bit === 0 && this.wall)) || !this.may(L.theme) || this.knows(L.bit) || (P.wrecked && !WRECK.has(L.bit)) || !L.when(this)) continue; if (!FIRST.has(L.bit) && !stage && !this.ready) continue;   // steer (and gas and brake, for whoever has them), then everything else
      if (L.theme && !stage && !L.urgent && L.theme !== 'corner' && this.t < 6) continue; // the first seconds belong to the street
      if (race(this) && !L.urgent && L.bit !== 0 && bend(this) < Math.max(90, P.speed * 2.5)) continue; // a corner has the word
      this.show(L); return;
    }
  }
  /** The hands know enough for the next thing. */ private get ready(): boolean { return this.knows(0) && (this.knows(25) || autogas(this) || byHand(this)); }
  private show(L: Lesson): void {
    const g = this.g; if (L.theme) this.theme[+(L.theme === 'crash' || L.theme === 'boom')] ||= L.theme;
    if (L.bit === 18 || L.bit === 25) this.braked = this.drifted = 0; if (L.bit === 17) this.flashed = false; if (L.bit === 19) this.mapped = false; if (L.bit === 23) this.slowed = 0; if (L.bit === 3 || L.bit === 24) this.banked = false; if (L.bit === 5) this.fired = false; if (L.bit === 6) this.used = false; if (L.bit === 34) this.shot = false; if (L.bit === 9 || L.bit === 2 || L.bit === 33 || L.bit === 10) this.boosted = 0; if (L.bit === 13) this.steered = 0; if (L.bit === 12) this.flashed = false; if (L.bit === 8) this.mapped = false;
    const dev = g.input.device; this.cur = L; this.shown = 0; const say = typeof L.touch === 'function' ? L.touch(this) : L.touch;
    const back = L.bit === 25 && byHand(this), text = dev !== 'touch' ? (back ? 'STUCK? HOLD TO BACK UP' : dev === 'gamepad' ? L.pad : L.key) : L.bit === 0 && g.settings.v.steering !== 'thumb' ? (g.settings.v.steering === 'tilt' ? 'TILT THE PHONE TO STEER' : 'HOLD THE ARROWS TO STEER') : say;
    if (dev === 'touch' && L.over && byHand(this)) this.teach.point(text, L.over); else this.hud.hint(text, dev === 'touch' ? undefined : back ? (dev === 'gamepad' ? 'LT' : 'S') : L.cap?.[dev === 'gamepad' ? 1 : 0]);
    this.lit = L.at?.(this) ?? null; this.lit?.classList.add('coach');
  }
}
