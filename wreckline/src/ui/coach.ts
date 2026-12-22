/** Learning by playing: one short line at the moment it is useful, once ever. What has been shown is kept in save.d.tutorial (one bit each). */
import type { Game } from '../core/contracts';
import type { Hud } from './hud/hud';
import type { Touch } from './hud/touch';

interface Lesson {
  bit: number; touch: string; key: string; pad: string; cap?: [string, string];
  /** Time to say it? */ when(c: Coach): boolean;
  /** They did it. */ done(c: Coach): boolean;
  /** Which control to light up. */ at?(c: Coach): HTMLElement | null;
  /** Longest time on screen. */ max: number; min?: number;
}
const LESSONS: Lesson[] = [
  { bit: 0, touch: 'SLIDE YOUR THUMB TO STEER', key: 'STEER', pad: 'STEER', cap: ['A D', 'L'], max: 7, min: 1.4, when: (c) => c.t > 0.7, done: (c) => c.steered > 0.7, at: (c) => c.touch.root.querySelector('.stick') },
  { bit: 7, touch: 'STEER YOUR WRECK INTO SOMEONE TO SAVE THE CHAIN', key: 'STEER YOUR WRECK INTO SOMEONE TO SAVE THE CHAIN', pad: 'STEER YOUR WRECK INTO SOMEONE TO SAVE THE CHAIN', max: 5, when: (c) => c.g.vehicles.player.wrecked && c.g.score.chain.atRisk, done: (c) => !c.g.vehicles.player.wrecked },
  { bit: 5, touch: 'TAP THE PINK SIGN TO DROP IT', key: 'DROP IT', pad: 'DROP IT', cap: ['E', 'RB'], max: 8, when: (c) => !!c.g.setpieces.armed, done: (c) => c.fired, at: (c) => c.hud.trig },
  { bit: 3, touch: 'TAP THE NUMBER TO BANK IT BEFORE THE BAR RUNS OUT', key: 'BANK IT BEFORE THE BAR RUNS OUT', pad: 'BANK IT BEFORE THE BAR RUNS OUT', cap: ['Q', 'Y'], max: 6, when: (c) => c.g.score.chain.active && c.g.score.chain.mult >= 3 && !c.g.score.chain.atRisk && c.g.score.chain.timer > 1.2, done: (c) => c.banked, at: (c) => c.hud.pot.btn },
  { bit: 2, touch: 'HOLD BOOST', key: 'HOLD TO BOOST', pad: 'HOLD TO BOOST', cap: ['SHIFT', 'X'], max: 8, min: 1, when: (c) => c.t > 5 && c.g.vehicles.player.boost > 0.3, done: (c) => c.boosted > 0.5, at: (c) => c.touch.root.querySelector('.p-boost') },
  { bit: 6, touch: 'TAP THE ITEM TO USE IT', key: 'USE THE ITEM', pad: 'USE THE ITEM', cap: ['F', 'LB'], max: 7, when: (c) => !!c.g.powerups.held(c.g.vehicles.player), done: (c) => c.used, at: (c) => c.hud.power },
  { bit: 4, touch: 'TURN AND TAP DRIFT. SLIDING FILLS BOOST AND MAYHEM', key: 'TURN AND HOLD TO DRIFT', pad: 'TURN AND HOLD TO DRIFT', cap: ['SPACE', 'A'], max: 9, when: (c) => c.t > 22 && c.g.vehicles.player.speed > 18, done: (c) => c.drifted > 0.8, at: (c) => c.touch.root.querySelector('.p-drift') },
  { bit: 1, touch: 'DIFFERENT TRICKS RAISE THE MULTIPLIER FASTEST', key: 'DIFFERENT TRICKS RAISE THE MULTIPLIER FASTEST', pad: 'DIFFERENT TRICKS RAISE THE MULTIPLIER FASTEST', max: 4.5, when: (c) => c.t > 40 && c.g.score.chain.active && c.g.score.chain.actions >= 3, done: () => false },
];
export const LESSON_COUNT = LESSONS.length;

export class Coach {
  t = 0; steered = 0; boosted = 0; drifted = 0; banked = false; fired = false; used = false;
  /** Somebody else is using the hint line. */ held = false;
  private cur: Lesson | null = null; private shown = 0; private rest = 0; private lit: HTMLElement | null = null;
  constructor(readonly g: Game, readonly hud: Hud, readonly touch: Touch) {
    g.events.on('chainBank', (e) => { if (!e.auto) this.banked = true; }); g.events.on('setPieceFired', (e) => { if (e.by === 1) this.fired = true; }); g.events.on('powerupUse', (e) => { if (e.v === g.vehicles.player) this.used = true; });
  }
  hold(on: boolean): void { if (on && this.cur) { this.lit?.classList.remove('coach'); this.lit = null; this.cur = null; } this.held = on; this.rest = 1.2; }
  reset(): void { this.held = false; this.t = 0; this.steered = this.boosted = this.drifted = 0; this.clear(); this.rest = 0; }
  private clear(): void { if (this.cur) this.hud.hint(null); this.lit?.classList.remove('coach'); this.lit = null; this.cur = null; }
  update(dt: number): void {
    const g = this.g, d = g.save.d; if ((d.tutorial & 0xff) === 0xff) { if (this.cur) this.clear(); return; }
    const P = g.vehicles.player; this.t += dt; if (Math.abs(g.input.drive.steer) > 0.15) this.steered += dt; if (P.boosting) this.boosted += dt; if (P.drifting) this.drifted += dt;
    if (this.cur) {
      this.shown += dt; const L = this.cur;
      if (P.wrecked && L.bit !== 7) { this.clear(); this.rest = 1; return; }            // not now: it comes back later
      if (this.shown > L.max || (this.shown > (L.min ?? 0.6) && L.done(this))) { d.tutorial |= 1 << L.bit; g.save.touch(); this.clear(); this.rest = 1.6; }
      return;
    }
    if (this.held || (this.rest -= dt) > 0 || g.modes.view.phase !== 'play') return;
    for (const L of LESSONS) {
      if (d.tutorial & (1 << L.bit) || (P.wrecked && L.bit !== 7) || !L.when(this)) continue;
      if (L.bit === 3) this.banked = false; if (L.bit === 5) this.fired = false; if (L.bit === 6) this.used = false;
      const dev = g.input.device; this.cur = L; this.shown = 0;
      const text = dev !== 'touch' ? (dev === 'gamepad' ? L.pad : L.key) : L.bit === 0 && g.settings.v.steering !== 'thumb' ? (g.settings.v.steering === 'tilt' ? 'TILT THE PHONE TO STEER' : 'HOLD THE ARROWS TO STEER') : L.touch;
      this.hud.hint(text, dev === 'touch' ? undefined : L.cap?.[dev === 'gamepad' ? 1 : 0]);
      this.lit = L.at?.(this) ?? null; this.lit?.classList.add('coach');
      return;
    }
  }
}
