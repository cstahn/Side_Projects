/** The chain pot: rolling number, multiplier, draining clock, last action, and the BANK tap. Also the banked / fumbled / lost moments. */
import type { Game } from '../../core/contracts';
import type { EventMap } from '../../core/types';
import { Bar, Digits, Flag, Txt, anim, commas, el, punch } from '../dom';
import { icon } from '../icons';

export class Pot {
  readonly root = el('div', 'potwrap');
  readonly btn = el('button', 'pot');
  private num = new Digits('pot-num', 11);
  private xBox = el('div', 'pot-x'); private xTxt: Txt;
  private bar: Bar; private barEl = el('i');
  private bank = el('div', 'pot-bank'); private bankTxt: Txt; private bankWord: Txt; private key = el('kbd'); private keyTxt = new Txt(this.key);
  private risk = el('div', 'pot-risk', 'HIT ANY CAR TO SAVE IT');
  private tick = el('div', 'ticker'); private line!: { e: HTMLElement; a: Txt; b: Txt }; private lineAt = 9; private wait: { label: string; points: number; fresh: boolean } | null = null;
  private streak = el('div', 'streak'); private streakTxt: Txt; private streakBar: Bar;
  private fx = el('div', 'bankfx'); private fxA: Txt; private fxB: Txt;
  private on: Flag; private small = new Flag(this.root, 'mini'); private hot: Flag; private risky: Flag; private rich: Flag; private stOn: Flag; private ready: Flag;
  private shown = 0; private mult = 0; private worth = -1; private hold = 0; private fxLeft = 0;
  /** Set by the HUD: where banked points fly to, in CSS pixels. */
  target: () => { x: number; y: number } = () => ({ x: 700, y: 30 });
  onBanked: (n: number) => void = () => {};

  constructor(press: () => void) {
    const plate = el('div', 'pot-plate'), x = el('b'), bi = el('div', 'pot-bar', this.barEl), bt = el('b'), bw = el('span');
    this.btn.type = 'button'; this.btn.setAttribute('aria-label', 'Bank the chain'); this.btn.tabIndex = -1;
    this.xTxt = new Txt(x); this.bar = new Bar(this.barEl); this.bankTxt = new Txt(bt); this.bankWord = new Txt(bw); this.bankWord.set('BANK');
    this.xBox.append(el('small', '', 'x'), x);
    this.bank.append(icon('bank'), bw, bt, this.key);
    this.btn.append(plate, el('div', 'pot-main', this.num.root, this.xBox), bi, this.bank, this.risk);
    { const a = el('span'), b = el('b'), e = el('div', 'tick', a, b); this.tick.append(e); this.line = { e, a: new Txt(a), b: new Txt(b) }; }
    const sb = el('i'), st = el('span');
    this.streak.append(st, el('div', 'streak-bar', sb)); this.streakTxt = new Txt(st); this.streakBar = new Bar(sb);
    const fa = el('span', 'bankfx-a'), fb = el('b', 'bankfx-b'); this.fx.append(fa, fb); this.fxA = new Txt(fa); this.fxB = new Txt(fb);
    this.root.append(this.btn, this.tick, this.streak, this.fx);
    this.on = new Flag(this.root, 'on'); this.hot = new Flag(this.btn, 'hot'); this.risky = new Flag(this.btn, 'risk'); this.rich = new Flag(this.btn, 'rich'); this.stOn = new Flag(this.streak, 'on'); this.ready = new Flag(this.btn, 'ready');
    // pointerdown, not click: banking is a reflex
    this.btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); press(); punch(this.btn, 0.93, 160); });
  }
  /** Races and the drive to a crash site have an arrow at the top: the pot moves to the right side and shrinks. */
  mini(on: boolean): void { this.small.set(on); }
  setKey(k: string | null): void { this.keyTxt.set(k ?? ''); this.key.classList.toggle('off', !k); }

  /** Points on their way to the score. */ private flying: { n: number; t: number }[] = [];
  private lastBase = '';
  action(e: EventMap['chainAction']): void {
    // one line, one message at a time: what comes too quickly is added up and shown a moment later under its newest name
    const base = e.label.replace(/ x\d+$/, ''); if (base === this.lastBase && !e.fresh && !this.wait) { this.line.a.set(e.label); if (e.points > 0) this.line.b.set('+' + commas(e.points)); return; }   // "CONES x2" growing to "CONES x3"
    if (this.lineAt < 0.42) { this.wait = { label: e.label, points: (this.wait?.points ?? 0) + e.points, fresh: e.fresh }; return; } this.write(e.label, e.points, e.fresh);
  }
  private write(label: string, points: number, fresh: boolean): void {
    this.lastBase = label.replace(/ x\d+$/, ''); this.lineAt = 0; const t = this.line; t.a.set(label); t.b.set(points > 0 ? '+' + commas(points) : ''); t.e.classList.toggle('fresh', fresh); anim(t.e, [{ transform: 'scale(1.14)' }, { transform: 'none' }], 150);
  }
  /** kind: banked (safe), fumble (half), lost, saved */
  moment(kind: 'bank' | 'fumble' | 'lost' | 'saved', amount: number): void {
    this.fx.className = 'bankfx ' + kind;
    this.fxA.set({ bank: 'BANKED', fumble: 'FUMBLED. HALF BANKED', lost: 'CHAIN LOST', saved: 'SAVED' }[kind]);
    this.fxB.set((kind === 'lost' ? '-' : '') + commas(amount));
    this.hold = kind === 'bank' ? 0.56 : kind === 'fumble' ? 1.2 : 0.95; this.fxLeft = 1.35;   // a new chain waits until the old number has left
    if (kind === 'lost') { anim(this.fx, [{ opacity: 0, transform: 'scale(1.5)' }, { opacity: 1, transform: 'scale(1)', offset: 0.12 }, { opacity: 1, transform: 'translate(-4px,0) rotate(-1deg)', offset: 0.6 }, { opacity: 0, transform: 'translate(-14px,46px) rotate(-7deg)' }], 1300, 'ease-in', 'both'); return; }
    if (kind === 'saved') { anim(this.fx, [{ opacity: 0, transform: 'scale(1.7)' }, { opacity: 1, transform: 'scale(1)', offset: 0.15 }, { opacity: 1, transform: 'scale(1)', offset: 0.8 }, { opacity: 0, transform: 'scale(.96)' }], 1300, 'ease-out', 'both'); return; }
    const r = this.root.getBoundingClientRect(), t = this.target(), dx = t.x - (r.left + r.width / 2), dy = t.y - (r.top + 28);
    this.flying.push({ n: amount, t: 0.9 });   // counted on our own clock: an animation that is cut short must never keep points back
    if (kind === 'fumble') { anim(this.fx, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1.1)', offset: 0.08 }, { opacity: 1, transform: 'scale(1)', offset: 0.16 }, { opacity: 1, transform: 'scale(1)', offset: 0.9 }, { opacity: 0, transform: 'scale(.96)' }], 1300, 'ease-out'); return; }   // stands still long enough to be read
    anim(this.fx, [
      { opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1.18)', offset: 0.1 }, { opacity: 1, transform: 'scale(1)', offset: 0.2 },
      { opacity: 1, transform: 'scale(1)', offset: 0.62, easing: 'cubic-bezier(.6,0,.9,.5)' }, { opacity: 0.9, transform: `translate(${dx}px,${dy}px) scale(.34)` },
    ], 900, 'ease-out');
  }
  /** Banked, but the number is still on its way to the corner. */ get inFlight(): number { let n = 0; for (const f of this.flying) n += f.n; return n; }
  /** The arena has no chain. */ off(): void { this.on.set(false); this.stOn.set(false); this.flying.length = 0; }
  reset(): void { this.shown = 0; this.mult = 0; this.hold = 0; this.lastBase = ''; this.wait = null; this.line.a.set(''); this.line.b.set(''); this.flying.length = 0; }

  update(g: Game, dt: number): void {
    this.lineAt += dt; if (this.wait && this.lineAt > 0.42) { const w = this.wait; this.wait = null; this.write(w.label, w.points, w.fresh); }
    for (let i = this.flying.length - 1; i >= 0; i--) if ((this.flying[i].t -= dt) <= 0) this.onBanked(this.flying.splice(i, 1)[0].n);
    const c = g.score.chain, on = c.active && this.hold <= 0;
    this.hold = Math.max(0, this.hold - dt); if (this.fxLeft > 0 && (this.fxLeft -= dt) <= 0) for (const a of this.fx.getAnimations?.() ?? []) a.cancel();
    if (this.on.set(on) && on) { this.shown = 0; this.mult = 0; anim(this.btn, [{ transform: 'translateY(-60%) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220); }
    if (c.active) {
      const d = c.pot - this.shown;
      if (d !== 0) { this.shown = Math.abs(d) < 1 ? c.pot : this.shown + d * Math.min(1, dt * 11) + Math.sign(d) * Math.min(Math.abs(d), 40 * dt); this.num.set(commas(this.shown)); }
      if (c.mult !== this.mult) {
        const up = this.mult > 0 && c.mult > this.mult; this.mult = c.mult;
        this.xTxt.set(c.mult >= 100 ? String(Math.round(c.mult)) : c.mult.toFixed(1)); this.rich.set(c.mult >= 8);
        if (up) punch(this.xBox, 1.4, 260);
      }
      const left = c.timerMax > 0 ? c.timer / c.timerMax : 0;
      this.bar.set(left); this.hot.set(left < 0.36 && !c.atRisk); this.risky.set(c.atRisk);
      const w = Math.round(c.pot * c.mult); if (w !== this.worth) { this.worth = w; this.bankTxt.set(commas(w)); this.ready.set(w >= 5000); }
    }
    const s = g.score.streak, sOn = s.count > 1 && s.timer > 0;
    if (this.stOn.set(sOn) && sOn) anim(this.streak, [{ transform: 'scaleX(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200);
    if (sOn) { this.streakBar.set(s.timer / 10); this.streakTxt.set(s.count + ' WRECKS'); }
  }
}
