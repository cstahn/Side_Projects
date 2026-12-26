/**
 * Menu focus for keyboard and gamepad. Anything with class "nav" inside the open screen can be reached; the nearest one in the pressed direction wins.
 * Elements that hold a value (sliders, choices) listen for "adj" and take left/right themselves.
 */
import { rectOf } from './stage';
export interface NavHost { root(): HTMLElement | null; back(): void; sound(n: 'move' | 'tap' | 'back'): void; pause(): void; tab?(d: -1 | 1): void; }
type Dir = 'left' | 'right' | 'up' | 'down';
const DIRS: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' };

export class Nav {
  cur: HTMLElement | null = null;
  /** performance.now() until which presses are ignored. */ blockUntil = 0;
  private memory = new WeakMap<HTMLElement, HTMLElement>(); private rep: Dir | null = null; private repAt = 0; private prev: boolean[] = []; private armed = false;
  constructor(private host: NavHost, private flag: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      const r = host.root(); if (!r || e.metaKey || e.ctrlKey || e.altKey) return;
      const d = DIRS[e.code]; if (d || /^(Tab|Enter|NumpadEnter|Space|Escape|Backspace|KeyP)$/.test(e.code)) e.stopPropagation();   // used here, so the driving input must not see it: ESC would close the pause menu and open it again
      if (d) { e.preventDefault(); this.keys(true); this.go(d); }
      else if (e.code === 'Tab') { e.preventDefault(); this.keys(true); this.step(e.shiftKey ? -1 : 1); }
      else if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); this.keys(true); this.hit(); }
      else if ((e.code === 'Escape' || e.code === 'Backspace') && !e.repeat) { e.preventDefault(); host.back(); }
      else if (e.code === 'KeyP' && !e.repeat) host.pause();
      else if (e.code === 'KeyQ' || e.code === 'KeyE') host.tab?.(e.code === 'KeyQ' ? -1 : 1);
    }, true);
    window.addEventListener('keyup', (e) => { if (host.root() && (e.code === 'Space' || e.code === 'Enter')) e.preventDefault(); });
    window.addEventListener('pointerdown', (e) => { this.keys(false); if (e.pointerType === 'mouse') flag.classList.add('ring'); const n = host.root() && (e.target as Element | null)?.closest?.<HTMLElement>('.nav'); if (n) this.focus(n, false, false); }, true);
  }
  private keys(on: boolean): void { this.flag.classList.toggle('keys', on); this.flag.classList.toggle('ring', on); }
  private all(): HTMLElement[] { const r = this.host.root(); return r ? [...r.querySelectorAll<HTMLElement>('.nav')].filter((e) => !e.hasAttribute('disabled') && e.getClientRects().length > 0) : []; }

  /** Called when a screen opens: back to where the player was, or the element marked "first". */
  enter(root: HTMLElement): void {
    this.armed = false;                                              // a button that is still held from the last screen must not fire here
    const m = this.memory.get(root), l = this.all(); this.focus((m && l.includes(m) ? m : null) ?? l.find((e) => e.classList.contains('first')) ?? l[0] ?? null, false);
  }
  forget(root: HTMLElement): void { this.memory.delete(root); }
  /** `scroll` is off for fingers and mice: nothing may run away from under them. */
  focus(e: HTMLElement | null, sound = true, scroll = true): void {
    if (e === this.cur) return;
    if (this.cur) { this.cur.classList.remove('foc'); this.cur.dispatchEvent(new CustomEvent('unfoc')); } this.cur = e; if (!e) return;
    e.classList.add('foc'); const r = this.host.root(); if (r) this.memory.set(r, e);
    e.dispatchEvent(new CustomEvent('foc'));
    if (scroll) e.scrollIntoView?.({ block: 'nearest', inline: e.classList.contains('card') ? 'center' : 'nearest' });
    if (sound) this.host.sound('move');
  }
  hit(): void { if (performance.now() < this.blockUntil) return; const c = this.cur; if (c && this.all().includes(c)) c.click(); else this.focus(this.all()[0] ?? null); }
  private step(d: number): void { const l = this.all(); if (l.length) this.focus(l[(l.indexOf(this.cur!) + d + l.length) % l.length]); }
  go(d: Dir): void {
    const l = this.all(), c = this.cur; if (!c || !l.includes(c)) { this.focus(l.find((e) => e.classList.contains('first')) ?? l[0] ?? null); return; }
    if ((d === 'left' || d === 'right') && c.dataset.adj !== undefined) { c.dispatchEvent(new CustomEvent('adj', { detail: d === 'left' ? -1 : 1 })); return; }
    // a control that fills the screen (the map) names its neighbours itself: data-up, data-down, data-left, data-right
    const next = c.dataset[d]; if (next) { const n = l.find((e) => e !== c && e.matches(next)); if (n) { this.focus(n); return; } }
    const a = rectOf(c), horiz = d === 'left' || d === 'right', sg = d === 'right' || d === 'down' ? 1 : -1; let best: HTMLElement | null = null, score = 1e9;
    for (const e of l) {
      if (e === c) continue; const b = rectOf(e);
      const lead = horiz ? (sg > 0 ? b.left - a.right : a.left - b.right) : (sg > 0 ? b.top - a.bottom : a.top - b.bottom);
      const mid = horiz ? sg * (b.left + b.width / 2 - a.left - a.width / 2) : sg * (b.top + b.height / 2 - a.top - a.height / 2);
      if (mid < 4 || lead < -Math.min(horiz ? a.width : a.height, horiz ? b.width : b.height) * 0.6) continue;
      const gap = horiz ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
      const off = horiz ? Math.abs(b.top + b.height / 2 - a.top - a.height / 2) : Math.abs(b.left + b.width / 2 - a.left - a.width / 2);
      const s = Math.max(0, lead) + gap * 3 + off * 0.35; if (s < score) { score = s; best = e; }
    }
    if (best) this.focus(best);
  }

  /** Gamepad, once per frame while a menu is open. */
  poll(now: number): void {
    const p = navigator.getGamepads?.().find((q) => q && q.connected && q.mapping === 'standard'); if (!p || !this.host.root()) { this.prev.length = 0; return; }
    const b = p.buttons.map((q) => q.pressed), x = p.axes[0] ?? 0, y = p.axes[1] ?? 0, was = this.prev; this.prev = b;
    if (!this.armed) { if (!b.some(Boolean) && Math.abs(x) < 0.4 && Math.abs(y) < 0.4) this.armed = true; return; }
    const d: Dir | null = b[14] || x < -0.55 ? 'left' : b[15] || x > 0.55 ? 'right' : b[12] || y < -0.55 ? 'up' : b[13] || y > 0.55 ? 'down' : null;
    if (d !== this.rep) { this.rep = d; this.repAt = now + 0.36; if (d) { this.keys(true); this.go(d); } } else if (d && now > this.repAt) { this.repAt = now + 0.11; this.go(d); }
    const once = (i: number) => b[i] && !was[i];
    if (once(0)) { this.keys(true); this.hit(); } else if (once(1)) this.host.back(); else if (once(9)) this.host.pause(); else if (once(4)) this.host.tab?.(-1); else if (once(5)) this.host.tab?.(1);
  }
}
