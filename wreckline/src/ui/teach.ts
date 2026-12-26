/**
 * The two things every race is made of, each taught once by doing it.
 *   THE CORNER  In the first race of a new save time slows down at the first yellow sign: HOLD LEFT, drawn under the thumb; the sign turns green: LET GO; the car
 *               takes the corner, and a word of praise. The second corner has the same words and no slow motion. From the third on: nothing.
 *   THE DRIFT   In the race after that, at the first ring round the DRIFT button (on the sign when there is no button): DRIFT when it closes. Whatever comes of it, it is said once.
 * What is said always fits the hands: thumb, arrows, tilt, keys, pad, left-handed, and with the steering help switched off there is no corner to order and nothing to
 * let go of. Slow motion obeys its setting (fx/timewarp.ts); without it the words are the lesson.
 */
import type { Game } from '../core/contracts';
import type { Car } from '../vehicle/sim';
import type { Hud } from './hud/hud';
import type { Touch } from './hud/touch';
import { clamp } from '../core/math';
import { Flag, Txt, el, svg } from './dom';
import { tell, told } from './words';
import { rectOf, stage, type Box } from './stage';

export const CORNER1 = 1 << 26, CORNER2 = 1 << 27, /** All bits are taken: this one is a word (words.ts). */ DRIFT = 'drift';
type Step = 'none' | 'hold' | 'go' | 'round' | 'ring';
/** The words of one step for these hands. `side` -1 = left. '' = this step does not exist for them. */
export function wordsOf(step: Exclude<Step, 'none'>, side: number, device: string, steering: string, helps: boolean): string {
  const way = side < 0 ? 'LEFT' : 'RIGHT', touch = device === 'touch', tilt = touch && steering === 'tilt';
  if (step === 'ring') return helps ? 'DRIFT WHEN THE RING CLOSES' : `STEER ${way}. DRIFT WHEN THE RING CLOSES`; if (!helps) return '';
  if (step === 'hold') return tilt ? `TILT ${way}` : touch ? `HOLD ${way}` : device === 'gamepad' ? `HOLD THE STICK ${way}` : `HOLD ${way}`;
  if (step === 'go') return tilt ? 'GREEN: LEVEL AGAIN' : 'GREEN: LET GO'; return 'THE CAR TAKES THE CORNER';
}
export class Teach {
  readonly root = el('div', 'teach'); private label = new Txt(this.root.appendChild(el('b'))); private on = new Flag(this.root, 'on'); private goF = new Flag(this.root, 'go'); private atF = new Flag(this.root, 'at');
  step: Step = 'none'; private t = 0; private real = 0; private side = 0; private at = 0; private tries = 0; /** The first corners were learned in a race before this one. */ private again = false; /** Some race was finished before this one. */ private second = false; private x = -1; private y = -1; private wide = ''; private tapped = false; /** Seconds since the thumb has gone: then the drawing goes as well. */ private free = 0; private said = '';
  constructor(private g: Game, private hud: Hud, private touch: Touch) {
    this.root.append(svg('<svg viewBox="0 0 90 90"><path d="M34 40V17a8 8 0 0 1 16 0v22l18 5c6 2 9 6 8 12l-3 18c-1 6-6 10-12 10H43c-5 0-9-2-12-6L14 55c-5-7 4-15 11-9z" fill="#fff" stroke="#0c0e12" stroke-width="4" stroke-linejoin="round"/></svg>')); touch.root.append(this.root);
    g.events.on('perfectDrift', () => { if (this.step === 'ring') this.learn(DRIFT); });
  }
  private knows(b: number | string): boolean { return typeof b === 'string' ? told(this.g, b) : !!(this.g.save.d.tutorial & b); }
  private learn(b: number | string): void { if (typeof b === 'string') { tell(this.g, b); return; } const d = this.g.save.d; if (!(d.tutorial & b)) { d.tutorial |= b; this.g.save.touch(); } }
  reset(): void { this.again = this.knows(CORNER1); this.second = Object.keys(this.g.save.d.events ?? {}).length > 0; this.tries = 0; this.end(); }
  /** The ring is there from the race after the first lesson on. Without steering help there is no corner lesson to wait for. */ get rings(): boolean { return this.knows(DRIFT) || this.again || !((this.g.vehicles.player as Car | null)?.help ?? 1); }
  private end(): void { if (this.step !== 'none') this.hud.hint(null); this.step = 'none'; this.on.set(false); this.x = -1; this.said = this.wide = ''; }
  /** True while a lesson has the stage: other hints wait. */
  update(dt: number): boolean {
    const g = this.g, V = g.modes.view, P = g.vehicles.player as Car, W = this.hud.way, Y = W.say, helps = P.help > 0, T = V.turn; this.hud.rings = this.rings; this.touch.closing(W.visible && !P.wrecked ? W.ringLeft : -1); if (this.touch.hot.set(W.hot) && W.hot && !g.input.override) g.haptics.pulse(0.4, 18); /* felt in the hand: nobody has to look up for it */
    if (!V.race || V.phase !== 'play' || P.wrecked || g.input.override || !W.visible) { if (this.step !== 'none') this.end(); return false; }
    this.t += dt; const slow = (k: number): void => { if (this.real < 7 && !this.knows(CORNER1)) g.fx.slowmo(k, 0.2, 0.5); };
    if (this.step === 'none') {
      const sharp = !!T && Math.abs(T.angle) > 0.75; if (!sharp) return false;
      if (helps && !this.knows(CORNER2) && Y.armed && T.dist > 35 && T.dist > P.speed * 0.8 && P.corner.settle <= 0) this.begin('hold', T.angle);
      else if ((helps ? this.again && this.knows(CORNER1) : this.second || this.again) && !this.knows(DRIFT) && Y.ring > 0.35) { this.begin('ring', T.angle); this.tapped = false; }
      else return false;
    }
    this.real += dt; const now = this.step; if (now === 'none') return false; const same = !!T && Math.sign(T.angle) === -this.side;
    if (now === 'hold' || now === 'go') {
      if (Y.turning) this.go('round'); else if (!same || !helps) { if (++this.tries > 3) this.learn(CORNER1 | CORNER2); this.end(); return false; } // drove past it: the next one, but not for ever
      else if (Y.got) { this.go('go'); const held = Math.abs(g.input.drive.steer) > 0.2; if (held) this.free = 0; else this.free += dt; if (held && this.t < 2.5) slow(0.3); }
      else { this.go('hold'); slow(Y.fill > 0 ? 0.5 : 0.22); }
    } else if (now === 'round') { this.on.set(false); if (!Y.turning || this.t > 4) { const first = !this.knows(CORNER1); this.learn(first ? CORNER1 : CORNER2); this.end(); this.hud.callout(first ? 'THAT IS A CORNER' : 'AND AGAIN', first ? 'THE SIGN DOES THE REST' : '', 'good'); return false; } }
    else { // the ring
      if (this.real < 6 && !Y.slide) g.fx.slowmo(Y.hot ? 0.3 : 0.4, 0.15, 0.4); if (Y.slide && !this.tapped) { this.tapped = true; this.t = 0; if (Y.slide === 1) this.hud.callout('TOO EARLY', 'WAIT UNTIL THE RING IS SHUT', 'cool'); }
      if ((this.tapped && this.t > 0.8) || Y.turning || !T || this.t > 7) { this.learn(DRIFT); this.end(); return false; }
    }
    this.tell(helps); return true;
  }
  /** The words lie over the thumb or, at the DRIFT button, above BRAKE as well: never on a control, never over the edge of the screen. Reads the layout once per text and place. */
  private place(x: number, y: number, over: boolean): void {
    const b = this.root.querySelector('b')!, w = b.offsetWidth, h = b.offsetHeight, u = h / 33, box = (q: string): Box | null => { const e = document.querySelector(q), r = e && rectOf(e); return r && r.width > 0 ? r : null; }; let top = y - 37 * u - h; if (over) for (const q of ['.p-drift', '.p-brake', '.p-boost']) { const r = box('#ui ' + q); if (r && r.left < x + w / 2 && r.right > x - w / 2) top = Math.min(top, r.top - 9 * u - h); }
    let left = clamp(x - w / 2, 8, Math.max(8, stage.w - 8 - w)); if (over) for (const q of ['.pwr', '.flashbtn']) { const r = box('#ui ' + q); /* the item lies beside BRAKE, on the outside */ if (r && r.bottom > top - 4 && r.top < top + h + 4 && r.right > left - 8 && r.left < left + w + 8) left = r.left > stage.w / 2 ? Math.min(left, r.left - 8 - w) : Math.max(left, r.right + 8); }
    b.style.transform = `translate(${(left - x + this.root.offsetWidth / 2).toFixed(0)}px,${(top - y + this.root.offsetHeight / 2).toFixed(0)}px)`;
  }
  private begin(s: 'hold' | 'ring', angle: number): void { this.side = angle > 0 ? -1 : 1; this.real = 0; this.said = ''; this.go(s); }
  private go(s: Step): void { if (s === this.step) return; this.step = s; this.t = this.free = 0; }
  /** The words: at the thumb on a touch screen, in the usual place for hints with keys and pads. */
  private tell(helps: boolean): void {
    const s = this.step as Exclude<Step, 'none'>, g = this.g, S = g.settings.v, dev = g.input.device, touch = dev === 'touch', text = wordsOf(s, this.side, dev, S.steering, helps), key = dev === 'keyboard' ? (s === 'hold' ? (this.side < 0 ? 'A' : 'D') : s === 'ring' ? 'SPACE' : undefined) : dev === 'gamepad' && s === 'ring' ? 'A' : undefined;
    const p = !touch ? null : s === 'ring' ? this.touch.spot('drift') : s === 'round' ? null : S.steering === 'buttons' ? this.touch.spot(this.side < 0 ? 'left' : 'right') : this.touch.spot('stick');
    if (p) { const out = s === 'hold' && S.steering === 'thumb' ? this.side * p.r : 0, x = p.x + out; const moved = x !== this.x || p.y !== this.y; if (moved) { this.x = x; this.y = p.y; this.root.style.transform = `translate(${x.toFixed(0)}px,${p.y.toFixed(0)}px)`; } this.label.set(text); this.atF.set(s === 'ring'); if (moved || this.wide !== text) { this.wide = text; this.place(x, p.y, s === 'ring'); } this.goF.set(s === 'go'); this.on.set(!!text && !(s === 'go' && this.free > 0.5)); }
    else this.on.set(false);
    if (text !== this.said) { this.said = text; this.hud.hint(p ? null : text || null, key); }
  }
}
