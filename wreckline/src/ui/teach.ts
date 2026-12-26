/**
 * The two things every race is made of, each taught once by doing it.
 *   THE CORNER, BY HAND   time slows down at the first yellow sign: LET GO OF GAS (or HOLD BRAKE when it is red). At NOW: HOLD LEFT, drawn under the thumb, and the thumb stays over until the
 *               car points down the new street, because nobody steers for it. A word of praise. The second corner has the same words and no slow motion. From the third on: nothing.
 *   THE CORNER, AUTOMATIC DRIVING   HOLD LEFT at the first yellow sign; the sign turns green: LET GO; the car takes the corner.
 *   THE DRIFT   In the race after that, at the first ring round the DRIFT button (on the sign when there is no button): DRIFT when it closes. By hand from NOW on: DRIFT, then steer.
 * It also lends its bubble to the hints about buttons (coach.ts point): HOLD GAS stands over GAS. Two short lines at most, on the half of the picture where the button is, so that the lane in the middle stays free; and it looks for its
 * place again whenever DROP IT, START, the points or a call-out come or go (settle).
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
import { layout } from './layout';
import { rectOf, stage, type Box } from './stage';

/** What a bubble can speak about: a control, the pink sign, the points with their BANK. */ export type Spot = 'gas' | 'fire' | 'drift' | 'stick' | 'sign' | 'bank';
export const CORNER1 = 1 << 26, CORNER2 = 1 << 27, /** All bits are taken: this one is a word (words.ts). */ DRIFT = 'drift';
type Step = 'none' | 'hold' | 'go' | 'round' | 'ring' | /** By hand. */ 'lift' | 'brake' | 'turn';
/** By hand: the same corner needs other words, so whoever knew the old lesson hears it once more. */ const HAND1 = 'corner1', HAND2 = 'corner2';
/** The words of one step for these hands. `side` -1 = left. '' = this step does not exist for them. */
export function wordsOf(step: Exclude<Step, 'none'>, side: number, device: string, steering: string, helps: boolean): string {
  const way = side < 0 ? 'LEFT' : 'RIGHT', touch = device === 'touch', tilt = touch && steering === 'tilt';
  if (step === 'lift') return touch ? 'LET GO OF GAS' : 'LET GO' /* which key stands beside it on its cap */; if (step === 'brake') return 'HOLD BRAKE';
  if (step === 'turn') return tilt ? `TILT ${way}` : device === 'gamepad' ? `HOLD THE STICK ${way}` : `HOLD ${way}`;
  if (step === 'ring') return helps ? 'DRIFT WHEN THE RING CLOSES' : `RING CLOSED: DRIFT, THEN STEER ${way}` /* it stands there from NOW on, and not before: whoever read STEER first, 30 m too early, was in the wall */; if (!helps) return '';
  if (step === 'hold') return tilt ? `TILT ${way}` : touch ? `HOLD ${way}` : device === 'gamepad' ? `HOLD THE STICK ${way}` : `HOLD ${way}`;
  if (step === 'go') return tilt ? 'GREEN: LEVEL AGAIN' : 'GREEN: LET GO'; return 'THE CAR TAKES THE CORNER';
}
/** What the words never lie on: controls, plates, everything that is written down. */ const SOLID = ['.p-gas', '.p-drift', '.p-brake', '.p-fire:not(.gone)', '.t-arrows .pad', '.flashbtn.on', '.trig.on', '.offer.on', '.cr-go', '.pwr.on', '.potwrap.on .pot', '.score', '.sysbtn', '.dash-c', '.tricks.on', '.loss.on', '.dmg.on', '.way.on', '.h-map', '.stand.on', '.race.on', '.task.on', '.objective.on', '.findl.on', '.lane .hint.on', '.lane .say.stay', '.alarm.on'];
export class Teach {
  readonly root = el('div', 'teach'); private label = new Txt(this.root.appendChild(el('b'))); private on = new Flag(this.root, 'on'); private goF = new Flag(this.root, 'go'); private atF = new Flag(this.root, 'at'); private longF = new Flag(this.root, 'long');
  step: Step = 'none'; private t = 0; private real = 0; private side = 0; private tries = 0; /** Rings that closed under the lesson without a press. */ private missed = 0; /** The first corners were learned in a race before this one. */ private again = false; /** Some race was finished before this one. */ private second = false; private x = -1; private y = -1; private wide = ''; private tapped = false; /** Heading when the car began to turn, and how far it has to. */ private h0 = 0; private far = 0; /** Seconds since the thumb has gone: then the drawing goes as well. */ private free = 0; private said = '';
  constructor(private g: Game, private hud: Hud, private touch: Touch) {
    this.root.append(svg('<svg viewBox="0 0 90 90"><path d="M34 40V17a8 8 0 0 1 16 0v22l18 5c6 2 9 6 8 12l-3 18c-1 6-6 10-12 10H43c-5 0-9-2-12-6L14 55c-5-7 4-15 11-9z" fill="#fff" stroke="#0c0e12" stroke-width="4" stroke-linejoin="round"/></svg>')); hud.root.append(this.root); /* over everything else of the display */
    g.events.on('perfectDrift', () => { if (this.step === 'ring') this.learn(DRIFT); });
  }
  private knows(b: number | string): boolean { return typeof b === 'string' ? told(this.g, b) : !!(this.g.save.d.tutorial & b); }
  private learn(b: number | string): void { if (typeof b === 'string') { tell(this.g, b); return; } const d = this.g.save.d; if (!(d.tutorial & b)) { d.tutorial |= b; this.g.save.touch(); } }
  reset(): void { this.again = this.knows(this.first); this.second = Object.keys(this.g.save.d.events ?? {}).length > 0; this.tries = this.missed = 0; this.end(); }
  /** Nobody but the thumb steers. */ private get hands(): boolean { return !this.g.settings.v.autoDrive; } private get first(): number | string { return this.hands ? HAND1 : CORNER1; }
  /** The ring is there from the race after the first lesson on. Without steering help there is no corner lesson to wait for. */ get rings(): boolean { return this.knows(DRIFT) || this.again || (!this.hands && !((this.g.vehicles.player as Car | null)?.help ?? 1)); }
  /** A hint of the coach in the bubble: at this control, until null. */
  point(text: string | null, spot: Spot = 'gas'): void {
    if (!text) { if (this.lent) { this.lent = ''; this.end(); } return; } if (this.step !== 'none') return; const p = this.at_(spot); if (!p) return; this.lent = text; this.about = spot; this.atF.set(true); this.goF.set(false); this.label.set(text); this.longF.set(text.length > 22);
    const n = this.hud.plates; if (p.x !== this.x || p.y !== this.y || this.wide !== text || n !== this.plates) { this.x = p.x; this.y = p.y; this.wide = text; this.plates = n; this.root.style.transform = `translate(${p.x.toFixed(0)}px,${p.y.toFixed(0)}px)`; this.place(p.x, p.y, spot); } this.on.set(true);
  }
  private lent = ''; private about: Spot = 'gas'; private plates = -1;
  /** Once per frame while a hint is up: something came or went beside it. */
  settle(): void { if (this.lent && this.hud.plates !== this.plates) this.point(this.lent, this.about); }
  /** A bubble is on the screen. */ get up(): boolean { return this.on.on; }
  private at_(s: Spot): { x: number; y: number } | null { if (s !== 'sign' && s !== 'bank') return this.touch.spot(s); const r = rectOf(s === 'sign' ? this.hud.trig : this.hud.pot.btn); return r.width > 0 ? { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) } : null; }
  /** The pedal that is spoken of wears the colour of the words. */ private lit: HTMLElement | null = null; private light(q: '.p-gas' | '.p-brake' | ''): void { const e = q ? this.touch.root.querySelector<HTMLElement>(q) : null; if (e === this.lit) return; this.lit?.classList.remove('coach'); e?.classList.add('coach'); this.lit = e; }
  private end(): void { this.light(''); if (this.step !== 'none') this.hud.hint(null); this.step = 'none'; this.on.set(false); this.x = -1; this.plates = -1; this.said = this.wide = ''; }
  /** True while a lesson has the stage: other hints wait. */
  update(dt: number): boolean {
    const g = this.g, V = g.modes.view, P = g.vehicles.player as Car, W = this.hud.way, Y = W.say, hands = this.hands, helps = !hands && P.help > 0, T = V.turn; this.hud.rings = this.rings; this.touch.closing(W.visible && !P.wrecked ? W.ringLeft : -1); if (this.touch.hot.set(W.hot) && W.hot && !g.input.override) g.haptics.pulse(0.4, 18); /* felt in the hand: nobody has to look up for it */
    if ((!V.race && !(hands && T)) || V.phase !== 'play' || P.wrecked || g.input.override || !W.visible) { if (this.step !== 'none') this.end(); return false; }
    this.t += dt; const slow = (k: number): void => { if (this.real < 7 && !this.knows(this.first)) g.fx.slowmo(k, 0.2, 0.5); };
    if (this.step === 'none') {
      const sharp = !!T && Math.abs(T.angle) > 0.75; if (!sharp) return false;
      if (hands && !this.knows(HAND2) && T.dist > 4 && P.speed > 12 && (W.turnNow || ((W.fit === 'ease' || W.fit === 'brake') && (g.input.drive.throttle > 0.2 || W.fit === 'brake')))) { this.begin(W.turnNow ? 'turn' : 'lift', T.angle); this.h0 = Math.atan2(P.fwd.x, P.fwd.z); this.far = Math.abs(T.angle); }
      else if (helps && !this.knows(CORNER2) && Y.armed && T.dist > 35 && T.dist > P.speed * 0.8 && P.corner.settle <= 0) this.begin('hold', T.angle);
      else if (V.race /* the ring is for races */ && (helps ? this.again && this.knows(CORNER1) : hands ? this.again : this.second || this.again) && !this.knows(DRIFT) && (hands ? W.turnNow && T.dist > 0 && Y.ring >= 0 : Y.ring > 0.35)) { this.begin('ring', T.angle); this.tapped = false; }
      else return false;
    }
    this.real += dt; const now = this.step; if (now === 'none') return false; const same = !!T && Math.sign(T.angle) === -this.side;
    if (now === 'lift' || now === 'brake' || now === 'turn') {
      const steer = g.input.drive.steer * this.side, h = Math.atan2(P.fwd.x, P.fwd.z) - this.h0, round = Math.abs(Math.atan2(Math.sin(h), Math.cos(h)));
      if (round > Math.max(0.5, this.far - 0.45)) { const first = !this.knows(HAND1); this.learn(first ? HAND1 : HAND2); this.end(); this.hud.callout(first ? 'THAT IS A CORNER' : 'AND AGAIN', first ? 'SLOW IN, FAST OUT' : '', 'good'); return false; }
      if ((!same && round < 0.25) || this.t > 9) { if (++this.tries > 3) { this.learn(HAND1); this.learn(HAND2); } this.end(); return false; } // drove past it: the next one, but not for ever
      if (now === 'turn' || W.turnNow) { if (now !== 'turn') this.go('turn'); if (steer < 0.3) { this.free = 0; if (round < 0.25) slow(0.3); } else this.free += dt; }
      else { const off = g.input.drive.throttle < 0.2; if (W.fit === 'brake') { this.go('brake'); this.free = g.input.drive.brake > 0.2 ? this.free + dt : 0; } else if (W.fit === 'ease') { this.go('lift'); this.free = off ? this.free + dt : 0; } else this.free += dt; if (this.free <= 0) slow(0.25); /* time waits only for the thumb, not for the corner */ }
    } else if (now === 'hold' || now === 'go') {
      if (Y.turning) this.go('round'); else if (!same || !helps) { if (++this.tries > 3) this.learn(CORNER1 | CORNER2); this.end(); return false; } // drove past it: the next one, but not for ever
      else if (Y.got) { this.go('go'); const held = Math.abs(g.input.drive.steer) > 0.2; if (held) this.free = 0; else this.free += dt; if (held && this.t < 2.5) slow(0.3); }
      else { this.go('hold'); slow(Y.fill > 0 ? 0.5 : 0.22); }
    } else if (now === 'round') { this.on.set(false); if (!Y.turning || this.t > 4) { const first = !this.knows(CORNER1); this.learn(first ? CORNER1 : CORNER2); this.end(); this.hud.callout(first ? 'THAT IS A CORNER' : 'AND AGAIN', first ? 'THE SIGN DOES THE REST' : '', 'good'); return false; } }
    else { // the ring
      if (this.real < 6 && !Y.slide) g.fx.slowmo(Y.hot ? 0.3 : 0.4, 0.15, 0.4); if (Y.slide && !this.tapped) { this.tapped = true; this.t = 0; if (Y.slide === 1) this.hud.callout('TOO EARLY', 'WAIT UNTIL THE RING IS SHUT', 'cool'); }
      if (hands && !this.tapped && Y.ring < 0 && T && ++this.missed < 3) { this.end(); return false; } /* the moment has gone: the next corner has another */ if ((this.tapped && this.t > 0.8) || (hands && !this.tapped && Y.ring < 0) || Y.turning || !T || this.t > 7) { this.learn(DRIFT); this.end(); return false; }
    }
    this.tell(helps); return true;
  }
  /** Where a plate that is still sliding in will stand. */ private rest(e: HTMLElement): Box { const r = rectOf(e), t = getComputedStyle(e).transform; if (t === 'none') return r; const m = new DOMMatrixReadOnly(t); return { left: r.left - m.e, right: r.right - m.e, top: r.top - m.f, bottom: r.bottom - m.f, width: r.width, height: r.height }; }
  /**
   * The words lie over the thumb or over their button (beside the points, for BANK): on no control, no plate and no word of the display, never over the edge of the screen, and never past the middle of the picture, where the road is.
   * Of all free places on their half the one nearest to the best one, a step up or down costing a little more than one aside. The band of the call-outs is left free as well; when that would lead far away from the thing, the words step back while one is up (css: shy).
   * Reads the layout only when the text, the spot or one of the plates has changed.
   */
  private place(x: number, y: number, about: Spot | 'brake' | 'left' | 'right'): void {
    const b = this.root.querySelector('b')!, w = b.offsetWidth, h = b.offsetHeight, u = layout.u, W = stage.w, H = stage.h, gap = 5 * u, m = 8 * u, mid = W / 2 + layout.off, right = x > W / 2, L: Box[] = [], /** Kept free where there is room for it: points that are on their way. */ M: Box[] = [], box = (left: number, top: number, right_: number, bottom: number): Box => ({ left, top, right: right_, bottom, width: right_ - left, height: bottom - top });
    for (const q of SOLID) for (const e of document.querySelectorAll<HTMLElement>('#ui ' + q)) { const c = getComputedStyle(e); if (c.visibility === 'hidden') continue; const r = /trig|offer|\.pot$/.test(q) ? this.rest(e) : rectOf(e); if (r.width > 0 && r.height > 0) { L.push(r); if (q.endsWith('.pot')) M.push(box(r.left, r.top, r.right, Math.max(r.bottom, r.top + 62 * u) + 27 * u /* the points that fly into it are written under it */)); } }
    { const e = document.querySelector<HTMLElement>('#ui .ptlane'); if (e) { const r = rectOf(e), lefty = this.g.settings.v.leftHanded, wide = 215 * u; M.push(box(lefty ? r.left : r.right - wide, r.top, lefty ? r.left + wide : r.right, r.top + 20 * u)); } } /* a long name makes that line wider than the plate, and it is still there for a second when the points have gone */
    const lo = right ? Math.max(m, Math.min(mid + m, W - m - w)) : m, hi = right ? W - m - w : Math.max(m, mid - m - w), fit = (v: number): number => Math.round(Math.max(lo, Math.min(hi, v))); let top = y - 37 * u - h, left = fit(x - w / 2);
    if (about === 'bank') { const r = this.rest(this.hud.pot.btn); top = r.top - 4 * u; left = fit(right ? r.left - gap - w : r.right + gap); } else if (about === 'sign') top = this.rest(this.hud.trig).top - gap - h; const c = this.hud.band, band = box(mid - 150 * u, c.top, mid + 150 * u, c.bottom);
    let least = 1e9, X = left, Y = Math.max(4 * u, top), shy = true; for (const k of [0, 1, 2]) {
      if (k === 2 && least < 1e9) break; const S = k ? (k > 1 ? L : [...L, ...M]) : [...L, ...M, band], gap = (k > 1 ? 2.5 : 5) * u, edges = [left, lo, hi, ...S.flatMap((r) => [fit(r.left - gap - w), fit(r.right + gap)])]; let best = least - (k ? 60 * u : 0) /* only when it is much nearer */;
      for (let t = 4 * u; t < H - 4 * u - h; t += 3 * u) { const near = Math.abs(t - top) < 1.5 * u ? top : t, dy = 1.3 * Math.abs(near - top); if (dy >= best) continue; const N = S.filter((r) => r.top < near + h + gap - 1 && r.bottom > near - gap + 1); for (const a of edges) { const d = dy + Math.abs(a - left); if (d < best && !N.some((r) => r.left < a + w + gap - 1 && r.right > a - gap + 1)) { best = least = d; X = a; Y = near; shy = k > 0; } } }
    }
    this.shy.set(shy); b.style.transform = `translate(${(X - x + this.root.offsetWidth / 2).toFixed(0)}px,${(Y - y + this.root.offsetHeight / 2).toFixed(0)}px)`;
  }
  private shy = new Flag(this.root, 'shy'); /** It is there, but a call-out stands in its place for a second. */ get hidden(): boolean { return this.shy.on && this.hud.calling; }
  private begin(s: 'hold' | 'ring' | 'lift' | 'turn', angle: number): void { this.side = angle > 0 ? -1 : 1; this.real = 0; this.said = this.lent = ''; this.go(s); }
  private go(s: Step): void { if (s === this.step) return; this.step = s; this.t = this.free = 0; }
  /** The words: at the thumb on a touch screen, in the usual place for hints with keys and pads. */
  private tell(helps: boolean): void {
    const s = this.step as Exclude<Step, 'none'>, g = this.g, S = g.settings.v, dev = g.input.device, touch = dev === 'touch', down = s === 'turn' || s === 'hold', pads = s === 'lift' || s === 'brake' || s === 'ring', text = s === 'turn' && this.hud.way.blocked ? '' /* on the pavement, or with a house where the street should be: nobody is told to steer into that */ : wordsOf(s, this.side, dev, S.steering, helps), key = dev === 'keyboard' ? (down ? (this.side < 0 ? 'A' : 'D') : s === 'ring' ? 'SPACE' : s === 'lift' ? 'W' : s === 'brake' ? 'S' : undefined) : dev === 'gamepad' ? (s === 'ring' ? 'A' : s === 'lift' ? 'RT' : s === 'brake' ? 'LT' : undefined) : undefined;
    const p = !touch ? null : s === 'ring' ? this.touch.spot('drift') : s === 'lift' ? this.touch.spot('gas') : s === 'brake' ? this.touch.spot('brake') : s === 'round' ? null : S.steering === 'buttons' ? this.touch.spot(this.side < 0 ? 'left' : 'right') : this.touch.spot('stick');
    this.light(!touch || this.free > 0.5 ? '' : s === 'brake' ? '.p-brake' : s === 'lift' && this.free <= 0 ? '.p-gas' /* a ring round it, only while it is held: up and yellow would say press me */ : '');
    if (p) { const out = down && S.steering === 'thumb' ? this.side * p.r : 0, x = p.x + out; const n = this.hud.plates, moved = x !== this.x || p.y !== this.y || n !== this.plates; if (moved) { this.plates = n; this.x = x; this.y = p.y; this.root.style.transform = `translate(${x.toFixed(0)}px,${p.y.toFixed(0)}px)`; } this.label.set(text); this.longF.set(text.length > 22); this.atF.set(pads); if (moved || this.wide !== text) { this.wide = text; this.place(x, p.y, s === 'ring' ? 'drift' : s === 'lift' ? 'gas' : s === 'brake' ? 'brake' : S.steering === 'buttons' ? (this.side < 0 ? 'left' : 'right') : 'stick'); } this.goF.set(s === 'go'); this.on.set(!!text && !((s === 'go' || !helps && s !== 'ring') && this.free > 0.5)); }
    else this.on.set(false);
    if (text !== this.said) { this.said = text; this.hud.hint(p ? null : text || null, key); }
  }
}
