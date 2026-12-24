/** Learning by playing: one short line at the moment it is useful, once ever. What has been shown is kept in save.d.tutorial (one bit each). */
import type { Game } from '../core/contracts';
import type { Hud } from './hud/hud';
import type { Touch } from './hud/touch';
import { raceLook } from './look';

interface Lesson {
  bit: number; touch: string; key: string; pad: string; cap?: [string, string];
  /** Time to say it? */ when(c: Coach): boolean;
  /** They did it. */ done(c: Coach): boolean;
  /** Which control to light up. */ at?(c: Coach): HTMLElement | null;
  /** Longest time on screen. */ max: number; min?: number; /** Does not wait its turn. */ urgent?: boolean;
}
const race = (c: Coach) => c.g.modes.view.race ?? null, crash = (c: Coach) => c.g.modes.view.crash ?? null;
const arena = (c: Coach) => c.g.modes.view.mode === 'arena';
const same = (t: string) => ({ touch: t, key: t, pad: t });
/** A bend that needs the brake is close: metres to it and its angle. Older races have no `corner`: then two checkpoints tell. */
function sharp(c: Coach): boolean {
  const R = race(c), P = c.g.vehicles.player; if (!R || P.speed < 14) return false; const near = Math.min(110, Math.max(45, P.speed * 2.4)), k = (R as unknown as { corner?: { dist: number; angle: number } | null }).corner;
  if (k !== undefined) return !!k && k.dist < near && k.dist > 8 && Math.abs(k.angle) > 0.95;
  const a = R.checkpoints.find((q) => q.state === 'next'), b = R.checkpoints.find((q) => q.state === 'after'); if (!a || !b) return false; const x = a.pos.x - P.pos.x, z = a.pos.z - P.pos.z, u = b.pos.x - a.pos.x, v = b.pos.z - a.pos.z, d = Math.hypot(x, z);
  return d < near && d > 8 && Math.abs(Math.atan2(x * v - z * u, x * u + z * v)) > 0.95;
}
/** A race in the simple look has no BANK, no LIGHTS and no diamonds. */ const lean = (c: Coach) => !!race(c) && !raceLook.full;
/** First match wins. Short enough for the low line: about 40 letters. */
const LESSONS: Lesson[] = [
  { bit: 18, touch: 'BRAKE OR DRIFT INTO SHARP CORNERS', key: 'BRAKE OR DRIFT INTO SHARP CORNERS', pad: 'BRAKE OR DRIFT INTO SHARP CORNERS', cap: ['S', 'LT'], max: 5, min: 2, urgent: true, when: sharp, done: (c) => c.braked > 0.25 || c.drifted > 0.25, at: (c) => c.touch.root.querySelector('.p-brake') },
  { bit: 0, touch: 'SLIDE YOUR THUMB TO STEER', key: 'STEER', pad: 'STEER', cap: ['A D', 'L'], max: 6, min: 0.5, when: (c) => c.t > 0.7, done: (c) => c.steered > 0.25, at: (c) => c.touch.root.querySelector('.stick') },
  { bit: 25, touch: 'GAS IS AUTOMATIC. THIS IS THE BRAKE', key: 'GAS AND BRAKE', pad: 'GAS AND BRAKE', cap: ['W S', 'RT LT'], max: 5, min: 2.6, when: (c) => c.knows(0) && !crash(c), done: (c) => c.braked > 0.25, at: (c) => c.touch.root.querySelector('.p-brake') },
  { bit: 13, ...same('STEER THE WRECK INTO MORE CARS'), max: 3, min: 0.8, when: (c) => crash(c)?.phase === 'crash', done: (c) => c.steered > 0.3 || !!crash(c)?.detonator.ready, at: (c) => c.touch.root.querySelector('.stick') },
  { bit: 14, touch: 'PRESS IT. EVERYTHING FLIES AGAIN', key: 'DETONATE', pad: 'DETONATE', cap: ['X', 'RB'], max: 6, when: (c) => !!crash(c)?.detonator.ready, done: (c) => !crash(c)?.detonator.ready },
  { bit: 7, ...same('HIT ANY CAR TO KEEP YOUR MULTIPLIER'), max: 5, when: (c) => c.g.vehicles.player.wrecked && !c.hud.pot.sunk && c.g.score.chain.atRisk && !arena(c) && !lean(c), done: (c) => !c.g.vehicles.player.wrecked },
  ...[26, 27].map((bit): Lesson => ({ bit, ...(bit === 26 ? { touch: 'SIGN YELLOW: HOLD YOUR THUMB THAT WAY', key: 'SIGN YELLOW: STEER THAT WAY', pad: 'SIGN YELLOW: STEER THAT WAY' } : same('SIGN GREEN: LET GO, THE CAR TAKES THE CORNER')), max: 5, min: 2.5, when: (c) => !!race(c) && !!c.g.modes.view.turn && c.g.modes.view.turn.dist > 60 && (bit === 26 || c.again), done: () => false })),
  { bit: 5, touch: 'TAP THE PINK SIGN TO DROP IT', key: 'DROP IT', pad: 'DROP IT', cap: ['E', 'RB'], max: 7, when: (c) => !!c.g.setpieces.armed && !crash(c), done: (c) => c.fired, at: (c) => c.hud.trig },
  { bit: 20, ...same('SMASH THINGS. EVERYTHING PAYS'), max: 5, min: 2.5, when: (c) => c.t > 3 && !arena(c) && !crash(c) && !race(c), done: (c) => c.smashed },
  { bit: 17, ...same('LIGHTS: CARS MAKE WAY'), cap: ['H', 'L3'], max: 5.5, min: 2.2, when: (c) => c.g.modes.view.timeUsed > 2.5 && !c.hud.novice && !crash(c) && !arena(c) && !lean(c) && !c.g.tasks.current /* no LIGHTS button during a job */ && c.blocked >= 2, done: (c) => c.flashed, at: (c) => c.hud.flashBtn },
  { bit: 22, touch: 'WRECK MORE CARS TO FILL THE BOOM BUTTON', key: 'WRECK MORE CARS TO CHARGE THE DETONATOR', pad: 'WRECK MORE CARS TO CHARGE THE DETONATOR', max: 5, min: 0 /* gone the moment BOOM is ready: a hint never contradicts the button */, when: (c) => { const k = crash(c); return k?.phase === 'crash' && !k.detonator.ready && k.detonator.need > k.detonator.have && c.knows(13); }, done: (c) => !!crash(c)?.detonator.ready, at: (c) => c.touch.root.querySelector('.p-boost') },
  { bit: 23, touch: 'HOLD SLOW TO AIM THE WRECK', key: 'HOLD TO SLOW TIME AND AIM', pad: 'HOLD TO SLOW TIME AND AIM', cap: ['SPACE', 'A'], max: 4.5, min: 1.5, when: (c) => { const k = crash(c); return k?.phase === 'crash' && !k.over && !k.detonator.ready && c.knows(13) && c.knows(22); }, done: (c) => c.slowed > 0.4, at: (c) => c.touch.root.querySelector('.p-drift') },
  { bit: 21, ...same('NEW MEANS A NEW TRICK. MULTIPLIER UP'), max: 4.5, min: 2.5, when: (c) => c.hud.marks.fresh_ && !crash(c) && !race(c) && c.knows(3), done: () => false },
  { bit: 11, ...same('THE SIGN AT THE TOP TELLS YOU EVERY TURN'), max: 5, min: 3, when: (c) => !!race(c) && c.t > 1.5, done: () => false },
  { bit: 10, touch: 'FREE BURST READY. HOLD BOOST', key: 'FREE BURST READY', pad: 'FREE BURST READY', cap: ['SHIFT', 'X'], max: 4, when: (c) => (race(c)?.slipReady ?? 0) > 0.8, done: (c) => (race(c)?.slipReady ?? 0) <= 0, at: (c) => c.touch.root.querySelector('.p-boost') },
  { bit: 9, touch: 'HOLD BOOST. LET GO TO SAVE THE REST', key: 'HOLD TO BOOST, LET GO TO SAVE', pad: 'HOLD TO BOOST, LET GO TO SAVE', cap: ['SHIFT', 'X'], max: 7, min: 0.6, when: (c) => (race(c)?.shots ?? 0) > 0 && c.later(16), done: (c) => c.boosted > 0.2, at: (c) => c.touch.root.querySelector('.p-boost') },
  { bit: 3, touch: 'TAP BANK BEFORE THE BAR RUNS OUT', key: 'BANK IT IN TIME', pad: 'BANK IT IN TIME', cap: ['Q', 'Y'], max: 6, when: (c) => c.g.score.chain.active && c.knows(20) && c.g.score.chain.pot * c.g.score.chain.mult >= 300 && !c.g.score.chain.atRisk && c.g.score.chain.timer > 1.2 && !crash(c) && !arena(c) && !race(c), done: (c) => c.banked, at: (c) => c.hud.pot.btn },
  { bit: 24, touch: 'BANK JUST BEFORE THE BAR RUNS OUT: +25%', key: 'JUST BEFORE THE BAR RUNS OUT: +25%', pad: 'JUST BEFORE THE BAR RUNS OUT: +25%', cap: ['Q', 'Y'], max: 5, min: 2.5, when: (c) => { const k = c.g.score.chain; return c.knows(3) && k.active && !k.atRisk && k.mult >= 2 && k.timer < 2.6 && k.pot * k.mult >= 800 && !crash(c) && !arena(c) && !race(c); }, done: (c) => c.banked, at: (c) => c.hud.pot.btn },
  { bit: 2, touch: 'HOLD BOOST', key: 'HOLD TO BOOST', pad: 'HOLD TO BOOST', cap: ['SHIFT', 'X'], max: 8, min: 1, when: (c) => !race(c) && c.later(16) && c.g.vehicles.player.boost > 0.3 && !c.g.vehicles.player.wrecked, done: (c) => c.boosted > 0.5, at: (c) => c.touch.root.querySelector('.p-boost') },
  { bit: 6, touch: 'TAP THE ITEM TO USE IT', key: 'USE THE ITEM', pad: 'USE THE ITEM', cap: ['F', 'LB'], max: 7, when: (c) => !!c.g.powerups.held(c.g.vehicles.player), done: (c) => c.used, at: (c) => c.hud.power },
  { bit: 12, touch: 'FLASH YOUR LIGHTS TO CHALLENGE THEM', key: 'CHALLENGE THEM', pad: 'CHALLENGE THEM', cap: ['H', 'L3'], max: 6, when: (c) => c.g.modes.view.mode === 'roam' && c.behind() && !(c.g.modes as { offer?: unknown }).offer, done: (c) => c.flashed, at: (c) => c.hud.flashBtn },
  { bit: 4, touch: 'TURN AND TAP DRIFT TO FILL BOOST', key: 'TURN AND HOLD TO DRIFT', pad: 'TURN AND HOLD TO DRIFT', cap: ['SPACE', 'A'], max: 8, when: (c) => c.t > 22 && c.g.vehicles.player.speed > 18, done: (c) => c.drifted > 0.8, at: (c) => c.touch.root.querySelector('.p-drift') },
  { bit: 8, touch: 'TAP THE MAP TO CHANGE IT', key: 'CHANGE THE MAP', pad: 'CHANGE THE MAP', cap: ['TAB', 'RIGHT'], max: 5, when: (c) => !!race(c) && c.t > 32, done: (c) => c.mapped, at: (c) => c.hud.mapBtn },
  { bit: 1, ...same('NEW TRICKS RAISE THE MULTIPLIER MOST'), max: 4, when: (c) => c.t > 40 && c.g.score.chain.active && c.g.score.chain.actions >= 3 && !arena(c) && !race(c), done: () => false },
  { bit: 16, touch: 'STAY BEHIND A CAR TO FILL THE GREEN RING', key: 'STAY BEHIND A CAR FOR A FREE BURST', pad: 'STAY BEHIND A CAR FOR A FREE BURST', max: 5, min: 2.5, when: (c) => (race(c)?.slip ?? 0) > 0.25 && c.t > 10, done: (c) => (race(c)?.slipReady ?? 0) > 0, at: (c) => c.touch.root.querySelector('.p-boost') },
  { bit: 15, ...same('A DIAMOND IS FULL. AT A PINK SIGN IT DROPS SOMETHING BIG'), max: 5, min: 3, when: (c) => c.g.score.mayhem >= 1 && !crash(c) && !arena(c) /* nothing to drop in there */ && !lean(c) && c.knows(5) && c.drops < 2, done: () => false },
  { bit: 19, touch: 'TAP THE MAP TO CHOOSE WHERE TO GO', key: 'CHOOSE WHERE TO GO', pad: 'PAUSE, THEN MAP: CHOOSE WHERE TO GO', cap: ['M', 'MENU'], max: 5, min: 2, when: (c) => c.g.modes.view.mode === 'roam' && c.g.modes.view.timeLeft === null && c.t > 14 && !c.g.modes.goal && !c.mapped, done: (c) => c.mapped, at: (c) => c.hud.mapBtn },
];
export const LESSON_COUNT = LESSONS.length;
const ALL = LESSONS.reduce((m, l) => m | (1 << l.bit), 0);

/** Lessons that are about being wrecked. */ const WRECK = new Set([7, 13, 14, 22, 23]); /** What comes before all others. */ const FIRST = new Set([0, 25, 7]);
export class Coach {
  t = 0; steered = 0; boosted = 0; drifted = 0; braked = 0; smashed = false; slowed = 0; banked = false; fired = false; used = false; flashed = false; mapped = false;
  /** Somebody else is using the hint line. */ held = false;
  private cur: Lesson | null = null; private shown = 0; private rest = 0; private lit: HTMLElement | null = null;
  constructor(readonly g: Game, readonly hud: Hud, readonly touch: Touch) {
    // whoever does a thing without being told never hears about it
    g.events.on('chainBank', (e) => { if (!e.auto && g.playing) { this.banked = true; this.learn(3); } }); g.events.on('setPieceFired', (e) => { if (e.by === 1) { this.fired = true; this.learn(5); if (++this.drops >= 2) this.learn(15); } }); g.events.on('powerupUse', (e) => { if (e.v === g.vehicles.player) { this.used = true; this.learn(6); } });
    g.events.on('smash', (e) => { if (e.instigator === 1) this.smashed = true; });
    hud.flashBtn.addEventListener('pointerdown', () => { this.flashed = true; this.learn(12); }); hud.mapBtn.addEventListener('pointerdown', () => { this.mapped = true; if (race(this)) this.learn(8); });
  }
  /** Learned for good: kept in the save, never shown again. */
  private learn(bit: number): void { const d = this.g.save.d; if (!(d.tutorial & (1 << bit))) { d.tutorial |= 1 << bit; this.g.save.touch(); } }
  /** Seconds each lesson has been on screen. One that was cut off after it could be read is not repeated. */ private seen: number[] = [];
  knows(bit: number): boolean { return !!(this.g.save.d.tutorial & (1 << bit)); }
  /** Seconds somebody has been driving right in front, the same way. Looks four times a second, and only until the lesson about the lights is learned. */ blocked = 0;
  private inFront(dt: number): void {
    if (this.knows(17)) return; if ((this.lookT += dt) < 0.25) return; const P = this.g.vehicles.player; let on = false;
    if (P.speed > 8) for (const v of this.g.vehicles.list) { if (v.kind !== 'traffic' || v.wrecked) continue; const dx = v.pos.x - P.pos.x, dz = v.pos.z - P.pos.z, a = dx * P.fwd.x + dz * P.fwd.z; if (a > 5 && a < 38 && Math.abs(dx * P.fwd.z - dz * P.fwd.x) < 2.6 && v.fwd.x * P.fwd.x + v.fwd.z * P.fwd.z > 0.7) { on = true; break; } }
    this.blocked = on ? this.blocked + this.lookT : 0; this.lookT = 0;
  }
  private lookT = 0; /** Things dropped. After two nobody needs to hear how it works. */ drops = 0;
  /** Smash first, then BANK, then the rest: other lessons wait for those two, but not for ever. */ later(s: number): boolean { return this.t > s || (this.knows(20) && this.knows(3)); }
  /** Is a rival a little way in front, going the same way? */
  behind(): boolean { const P = this.g.vehicles.player; for (const r of this.g.rivals.list) { const v = r.vehicle, dx = v.pos.x - P.pos.x, dz = v.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (!v.wrecked && d > 6 && d < 38 && (dx * P.fwd.x + dz * P.fwd.z) > d * 0.8) return true; } return false; }
  hold(on: boolean): void { if (on && this.cur) { this.read(); this.lit?.classList.remove('coach'); this.lit = null; this.cur = null; } this.held = on; this.rest = 1.2; }
  /** The hint about the yellow sign was given in a race before this one. */ again = false;
  reset(): void { this.again = this.knows(26); this.held = false; this.t = 0; this.lookT = this.blocked = 0; this.steered = this.boosted = this.drifted = this.braked = 0; this.clear(); this.rest = 0; }
  /** Somebody else has the stage (fly-through, receipt): what was being taught comes back later. */
  quiet(): void { if (this.cur) { this.clear(); this.rest = 1; } }
  private read(): void { const L = this.cur; if (!L) return; const n = (this.seen[L.bit] = (this.seen[L.bit] ?? 0) + this.shown); this.shown = 0; if (n > 2.5) this.learn(L.bit); }
  private clear(): void { this.read(); if (this.cur) this.hud.hint(null); this.lit?.classList.remove('coach'); this.lit = null; this.cur = null; }
  update(dt: number): void {
    const g = this.g, d = g.save.d; if ((d.tutorial & ALL) === ALL) { if (this.cur) this.clear(); return; }
    if (g.modes.view.crash?.last) { this.quiet(); return; } // the last look at a crash: stick and buttons have left the screen
    const P = g.vehicles.player; this.t += dt; this.inFront(dt); if (Math.max(Math.abs(g.input.drive.steer), Math.abs(P.input.steer)) > 0.15) this.steered += dt; if (P.boosting || (g.modes.view.race?.burning ?? 0) > 0) this.boosted += dt; if (g.input.pressed('flash')) { this.flashed = true; this.learn(12); } if (P.drifting) this.drifted += dt; if (P.input.brake > 0.2) this.braked += dt; if (g.input.drive.drift && g.modes.view.crash?.phase === 'crash') this.slowed += dt;
    const U = LESSONS[0]; if (this.cur !== U && this.knows(0) && this.knows(25) && !(d.tutorial & (1 << U.bit)) && !this.held && !P.wrecked && g.modes.view.phase === 'play' && U.when(this)) { this.clear(); this.show(U); return; }   // a corner does not wait
    if (this.cur) {
      this.shown += dt; const L = this.cur;
      if (P.wrecked && !WRECK.has(L.bit)) { this.clear(); this.rest = 1; return; }            // not now: it comes back later
      if (this.shown > L.max || (this.shown > (L.min ?? 0.6) && L.done(this))) { this.learn(L.bit); this.clear(); this.rest = 1.6; }
      return;
    }
    if (this.steered > 0.25) this.learn(0); if (this.boosted > 0.5) this.learn(race(this) ? 9 : 2); if (this.drifted > 0.8) this.learn(4);   // already doing it: nothing to teach
    const run = g.modes.view.crash, stage = !!run && run.phase !== 'cruise'; if (this.held || this.hud.opening || (this.rest -= dt) > 0 || g.modes.view.phase !== 'play') return;
    for (const L of LESSONS) {
      if ((stage && (run.phase !== 'crash' || L.bit < 13)) || d.tutorial & (1 << L.bit) || (P.wrecked && !WRECK.has(L.bit)) || !L.when(this)) continue; if (!FIRST.has(L.bit) && !stage && !(this.knows(0) && this.knows(25))) continue;   // steer, then gas and brake, then everything else
      this.show(L); return;
    }
  }
  private show(L: Lesson): void {
    const g = this.g;
    if (L.bit === 18 || L.bit === 25) this.braked = this.drifted = 0; if (L.bit === 17) this.flashed = false; if (L.bit === 19) this.mapped = false; if (L.bit === 20) this.smashed = false; if (L.bit === 23) this.slowed = 0; if (L.bit === 3 || L.bit === 24) this.banked = false; if (L.bit === 5) this.fired = false; if (L.bit === 6) this.used = false; if (L.bit === 9 || L.bit === 2) this.boosted = 0; if (L.bit === 13) this.steered = 0; if (L.bit === 12) this.flashed = false; if (L.bit === 8) this.mapped = false;
    const dev = g.input.device; this.cur = L; this.shown = 0;
    const text = dev !== 'touch' ? (dev === 'gamepad' ? L.pad : L.key) : L.bit === 0 && g.settings.v.steering !== 'thumb' ? (g.settings.v.steering === 'tilt' ? 'TILT THE PHONE TO STEER' : 'HOLD THE ARROWS TO STEER') : L.bit === 25 && !g.settings.v.autoGas ? 'HOLD GAS. THIS IS THE BRAKE' : L.touch;
    this.hud.hint(text, dev === 'touch' ? undefined : L.cap?.[dev === 'gamepad' ? 1 : 0]);
    this.lit = L.at?.(this) ?? null; this.lit?.classList.add('coach');
  }
}
