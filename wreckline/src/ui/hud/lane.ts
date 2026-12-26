/**
 * One place for everything that is said in words: under the clock in the corner while driving, on the low line in Crash Mode (hud.ts moves it). A hint, somebody talking, or a short
 * notice, never two at once. Hints go first; the others wait a moment, also for a call-out in the middle, and are dropped when they are old news.
 */
import { Flag, Txt, anim, el } from '../dom';
import { icon } from '../icons';

interface Msg { a: string; b: string; cls: string; ms: number; color?: string; officer?: boolean; born: number }
export class Lane {
  readonly root = el('div', 'lane'); readonly hintBox = el('div', 'hint');
  private box = el('div', 'say'); private hT: Txt; private hK = el('kbd'); private hKT: Txt; private hintOn: Flag; private warnOn = new Flag(this.hintBox, 'warn'); private hinting = new Flag(this.root, 'hinting'); private away = new Flag(this.root, 'away'); private a: Txt; private b: Txt; private q: Msg[] = []; private left = 0; private cap = ''; private capOn = false; private color = '';
  constructor() {
    const hs = el('span'); this.hintBox.append(this.hK, hs); this.hT = new Txt(hs); this.hKT = new Txt(this.hK); this.hintOn = new Flag(this.hintBox, 'on');
    const a = el('b'), b = el('span'); this.box.append(icon('helmet'), el('div', 'say-t', a, b)); this.a = new Txt(a); this.b = new Txt(b); this.root.append(this.box, this.hintBox);
  }
  /** `warn`: somebody is after you. Red and larger, so it is never taken for advice. */
  hint(text: string | null, key?: string, warn = false): void {
    this.hinting.set(!!text); if (!text) { this.hintOn.set(false); return; }
    this.warnOn.set(warn); this.hT.set(text); this.hKT.set(key ?? ''); this.hK.classList.toggle('off', !key);
    if (this.hintOn.set(true)) { if (!this.capOn) this.stop(); anim(this.hintBox, [{ transform: 'translateY(50%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220); }
  }
  say(a: string, b: string, cls: string, ms: number, color?: string): void {
    const last = this.q[this.q.length - 1]; if (last && last.a === a && last.b === b) return;
    if (this.q.length > 2) this.q.splice(Math.max(0, this.q.findIndex((m) => m.cls !== 'good')), 1); this.q.push({ a, b, cls, ms, color, born: performance.now() });
  }
  /** What the safety officer is saying right now; stays until it changes. Empty = quiet. */
  caption(t: string): void {
    if (t === this.cap) return; this.cap = t;
    if (!t) { if (this.capOn) { this.capOn = false; this.stop(); } return; }
    this.capOn = true; this.left = 1e6; this.show({ a: 'SAFETY OFFICER', b: t, cls: 'talk', ms: 0, officer: true, born: 0 });
  }
  /** A side job on offer: stays while the offer stands. '' = none. */
  offer(a: string, b: string): void { const k = a + b; if (k === this.offered) return; const same = this.job && !!a && this.offered.startsWith(a); this.offered = k; if (this.capOn) return; if (same) { this.b.set(b); return; } /* only the metres have changed */ if (!k) { if (this.job) { this.job = false; this.stop(); } return; } this.job = true; this.hint(null); /* the offer is the news now */ this.left = 1e6; this.show({ a, b, cls: 'goal', ms: 0, born: 0 }); }
  private offered = ''; private job = false;
  private show(m: Msg): void {
    for (const x of this.box.getAnimations?.() ?? []) x.cancel();
    this.box.className = `say t-${m.cls}${m.officer ? ' officer' : ''}${m.ms ? '' : ' stay'}${m.b ? '' : ' solo'}`; this.a.set(m.a); this.b.set(m.b); this.fit(); const c = m.color ?? ''; if (c !== this.color) { this.color = c; this.box.style.setProperty('--who', c || 'rgb(var(--heat))'); }
    if (!m.ms) { anim(this.box, [{ transform: 'translateY(40%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200); return; }
    const f = Math.min(0.2, 150 / m.ms); anim(this.box, [{ transform: 'translateX(-18px)', opacity: 0 }, { transform: 'none', opacity: 1, offset: f }, { transform: 'none', opacity: 1, offset: 1 - f }, { transform: 'translateX(12px)', opacity: 0 }], m.ms, 'linear', 'both');
  }
  /** Two lines at most: longer sentences get smaller type, one step at a time. Reads the layout once per message. */
  private fit(): void { const t = this.box.querySelector<HTMLElement>('.say-t span')!, B = this.box.classList; for (const c of ['s1', 's2']) { const line = parseFloat(getComputedStyle(t).lineHeight) || 16; if (t.offsetHeight < line * 2.5) return; B.add(c); } }
  private stop(): void { this.left = 0; this.box.classList.remove('stay'); for (const x of this.box.getAnimations?.() ?? []) x.cancel(); }
  reset(): void { this.offered = ''; this.job = false; this.q.length = 0; this.cap = ''; this.capOn = false; this.stop(); this.hint(null); }
  /** Something is said here right now. */ get up(): boolean { return this.hintOn.on || this.left > 0; }
  private msg: Msg | null = null;
  /** `busy`: a call-out has the stage. What had hardly begun starts again after it. */
  update(dt: number, busy = false): void {
    if (busy && !this.capOn) { const m = this.msg; if (this.left > 0 && m && !this.job) { if (this.left > m.ms * 0.0006) this.q.unshift(m); this.stop(); } this.msg = null; this.away.set(true); return; } this.away.set(false);
    if (this.left > 0 && !this.capOn && (this.left -= dt) <= 0) this.stop();
    if (this.left > 0 || this.capOn || this.hintOn.on || !this.q.length) return;
    const now = performance.now(); const old = (m: Msg) => now - m.born > (m.cls === 'good' ? 25000 : 5000); /* a finished goal or job is still news after a long hint */ let m = this.q.shift(); while (m && old(m)) m = this.q.shift(); if (!m) return; this.left = m.ms / 1000; this.msg = m; this.show(m);
  }
}
