/**
 * The chain pot, always in the same place: right under the score it flows into. Rolling number, multiplier, draining clock, and the BANK button.
 * The button says what is at stake: plain below 1,000, green, then gold and larger from 25,000. Red and beating when the chain is about to go (score.chain.risk).
 * In the last second it turns to NOW +25% (score.chain.late). Also the banked / fumbled / lost moments, and the flight of the points up to the score.
 */
import type { Game } from '../../core/contracts';
import { Bar, Digits, Flag, Txt, anim, commas, el, punch } from '../dom';
import { icon } from '../icons';
import { rectOf } from '../stage';

/** From here on a bank is green, and gold. */ export const GREEN = 1000, GOLD = 25000;
/** What a bank in the last moments pays on top, see src/score/tuning.ts. */ const LATE = 1.25;

/** The line under a pot at risk. */
class Keep { readonly el = el('div', 'pot-risk'); private t = new Txt(this.el); set(s: string): void { this.t.set(s); } }
export class Pot {
  readonly root = el('div', 'potwrap');
  readonly btn = el('button', 'pot');
  private num = new Digits('pot-num', 11);
  private xBox = el('div', 'pot-x'); private xTxt: Txt;
  private bar: Bar; private barEl = el('i');
  private bank = el('div', 'pot-bank'); private bankTxt: Txt; private bankWord: Txt; private key = el('kbd'); private keyTxt = new Txt(this.key);
  private fx = el('div', 'bankfx'); private fxA: Txt; private fxB: Txt;
  private on: Flag; private risky: Flag; private rich: Flag; private green: Flag; private gold: Flag; private d1: Flag; private d2: Flag; private late: Flag;
  private shown = 0; private mult = 0; private worth = -1; private hold = 0; private fxLeft = 0;
  /** Set by the HUD: where banked points fly to, in CSS pixels. */
  target: () => { x: number; y: number } = () => ({ x: 700, y: 30 });
  onBanked: (n: number) => void = () => {};

  constructor(press: () => void) {
    const x = el('b'), bt = el('b'), bw = el('span');
    this.btn.type = 'button'; this.btn.setAttribute('aria-label', 'Bank the chain'); this.btn.tabIndex = -1;
    this.xTxt = new Txt(x); this.bar = new Bar(this.barEl); this.bankTxt = new Txt(bt); this.bankWord = new Txt(bw); this.bankWord.set('BANK');
    this.xBox.append(el('small', '', 'x'), x); this.bank.append(icon('bank'), bw, bt, this.key);
    this.btn.append(el('div', 'pot-plate'), el('div', 'pot-main', this.num.root, this.xBox), el('div', 'pot-bar', this.barEl), this.bank, this.keep.el, el('i', 'pot-danger'));
    const fa = el('span', 'bankfx-a'), fb = el('b', 'bankfx-b'); this.fx.append(fa, fb); this.fxA = new Txt(fa); this.fxB = new Txt(fb);
    this.root.append(this.btn, this.fx); const f = (c: string) => new Flag(this.btn, c);
    this.on = new Flag(this.root, 'on'); this.risky = f('risk'); this.rich = f('rich'); this.green = f('v1'); this.gold = f('v2'); this.d1 = f('d1'); this.d2 = f('d2'); this.late = f('late');
    // pointerdown, not click: banking is a reflex
    this.btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); press(); punch(this.btn, 0.93, 160); });
  }
  setKey(k: string | null): void { this.keyTxt.set(k ?? ''); this.key.classList.toggle('off', !k); }

  private keep = new Keep(); /** Wrecked at the bottom of the sea. */ sunk = false;
  /** Points on their way to the score. */ private flying: { n: number; t: number }[] = [];
  /** kind: banked (safe), fumble (half), lost (the multiplier, the points stay), saved */
  moment(kind: 'bank' | 'fumble' | 'lost' | 'saved', amount: number, nice = false, mult = 0): void {
    this.fx.className = 'bankfx ' + kind + (kind === 'bank' && (nice || amount >= GOLD) ? ' gold' : '');
    this.fxA.set({ bank: nice ? 'NICE TIMING' : 'BANKED', fumble: 'FUMBLED. HALF BANKED', lost: mult > 1.05 ? `x${mult.toFixed(1)} LOST, POINTS KEPT` : 'POINTS KEPT', saved: 'SAVED' }[kind]);
    this.fxB.set((kind === 'lost' ? '+' : '') + commas(amount));
    this.hold = kind === 'bank' ? 0.9 : kind === 'fumble' || kind === 'lost' ? 1.2 : 0.95; this.fxLeft = 1.35;   // a new chain waits until the old number has left
    if (kind === 'saved') { anim(this.fx, [{ opacity: 0, transform: 'scale(1.7)' }, { opacity: 1, transform: 'scale(1)', offset: 0.15 }, { opacity: 1, transform: 'scale(1)', offset: 0.8 }, { opacity: 0, transform: 'scale(.96)' }], 1300, 'ease-out', 'both'); return; }
    const r = rectOf(this.root), t = this.target(), dx = t.x - (r.left + r.width / 2), dy = t.y - (r.top + 28);
    this.flying.push({ n: amount, t: 0.9 });   // counted on our own clock: an animation that is cut short must never keep points back
    if (kind === 'fumble' || kind === 'lost') { anim(this.fx, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1.1)', offset: 0.08 }, { opacity: 1, transform: 'scale(1)', offset: 0.16 }, { opacity: 1, transform: 'scale(1)', offset: 0.9 }, { opacity: 0, transform: 'scale(.96)' }], 1300, 'ease-out'); return; }   // stands still long enough to be read
    anim(this.fx, [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'scale(1.04)', offset: 0.1 }, { opacity: 1, transform: 'none', offset: 0.2 }, { opacity: 1, transform: 'none', offset: 0.85 }, { opacity: 0, transform: 'none' }], 900, 'ease-out');
  }
  /** Banked, but the number is still on its way to the corner. */ get inFlight(): number { let n = 0; for (const f of this.flying) n += f.n; return n; }
  /** It is on the screen. */ get up(): boolean { return this.on.on; }
  /** The arena has no chain. */ off(): void { this.on.set(false); this.flying.length = 0; }
  reset(): void { this.shown = 0; this.mult = 0; this.hold = 0; this.flying.length = 0; this.on.set(false); }

  update(g: Game, dt: number): void {
    for (let i = this.flying.length - 1; i >= 0; i--) if ((this.flying[i].t -= dt) <= 0) this.onBanked(this.flying.splice(i, 1)[0].n);
    const c = g.score.chain, on = c.active && this.hold <= 0;
    this.hold = Math.max(0, this.hold - dt); if (this.fxLeft > 0 && (this.fxLeft -= dt) <= 0) for (const a of this.fx.getAnimations?.() ?? []) a.cancel();
    if (this.on.set(on) && on) { this.shown = 0; this.mult = 0; anim(this.btn, [{ transform: 'translateX(30%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200); }
    if (!c.active) return;
    const d = c.pot - this.shown;
    if (d !== 0) { this.shown = Math.abs(d) < 1 ? c.pot : this.shown + d * Math.min(1, dt * 11) + Math.sign(d) * Math.min(Math.abs(d), 40 * dt); this.num.set(commas(this.shown)); }
    if (c.mult !== this.mult) {
      const up = this.mult > 0 && c.mult > this.mult; this.mult = c.mult;
      this.xTxt.set(c.mult >= 100 ? String(Math.round(c.mult)) : c.mult.toFixed(1)); this.rich.set(c.mult >= 8);
      if (up) punch(this.xBox, 1.4, 260);
    }
    this.bar.set(c.timerMax > 0 ? c.timer / c.timerMax : 0); if (this.risky.set(c.atRisk) || c.atRisk) this.keep.set(this.sunk ? 'NOTHING TO HIT DOWN HERE' : `HIT ANY CAR TO KEEP x${c.mult >= 100 ? Math.round(c.mult) : c.mult.toFixed(1)}`);
    // value and danger. risk goes up in the last two seconds and when the car is nearly wrecked
    const late = !!c.late, k = c.risk ?? 0, w = Math.round(c.pot * c.mult * (late ? LATE : 1)); this.d1.set(!c.atRisk && k > 0.3); this.d2.set(!c.atRisk && k > 0.66);
    if (this.late.set(late)) { this.bankWord.set(late ? 'NOW +25%' : 'BANK'); if (late) punch(this.bank, 1.2, 180); }
    if (w !== this.worth) { this.worth = w; this.bankTxt.set(commas(w)); this.green.set(w >= GREEN); if (this.gold.set(w >= GOLD) && w >= GOLD) punch(this.btn, 1.14, 260); }
  }
}
