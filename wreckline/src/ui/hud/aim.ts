/**
 * Crash Mode: a ring on the thing the current plan step is about, with its name and what it pays, while the crash runs.
 * Out of view it waits at the left or right edge of the picture, with an arrow: held that way the stick brings the wreck there. It keeps clear of the plan and the bill at the top, of DONE and of the detonator.
 */
import type { CrashView, Game } from '../../core/contracts';
import { Flag, Txt, anim, el, title } from '../dom';
import { project, scr } from './project';
import { layout } from '../layout';

export class Aim {
  readonly root = el('div', 'aim'); private ring = el('i', 'aim-r'); private arrow = el('i', 'aim-a'); private box = el('div', 'aim-t'); private name: Txt; private price: Txt; private on: Flag; private edge: Flag; private key = ''; private half = 60; private rx = 1e9; private ry = 1e9; private bx = 1e9; private by = 1e9; private deg = 1e9;
  constructor() { const a = el('b'), b = el('span'); this.box.append(a, b); this.name = new Txt(a); this.price = new Txt(b); this.root.append(this.ring, this.arrow, this.box); this.on = new Flag(this.root, 'on'); this.edge = new Flag(this.root, 'edge'); this.hot = new Flag(this.root, 'hot'); }
  /** A reward is written across the picture: the words step back, the ring stays. */ quiet(on: boolean): void { this.hushed.set(on); } private hushed = new Flag(this.root, 'quiet');
  /** The player is there already: the ring steps out of the way of the arrow over the wreck. */ near(on: boolean): void { this.there.set(on); } private there = new Flag(this.root, 'there'); get x(): number { return this.rx; } get y(): number { return this.ry; }
  /** The space it takes: price tags go below it. */ readonly keep = { on: false, x: 0, y: 0, w: 0, h: 0 };
  /** Crash Mode: the call-out in the middle of the picture. Neither the ring nor the words stand in it, nor on the bill or on FINISH. */ words: { on: boolean; low: number; half: number } | null = null;
  /** The box with the plan, in pixels: its left and right end and its lower edge. Ring, number and words stay below it. */ board: { l: number; r: number; b: number } | null = null;
  /** How much of the time is left before the fire takes it, 1 to 0: the ring burns down. */ private hot: Flag; private left = -1; /** The marker lies below the picture. */ private low = false;
  hide(): void { if (this.on.on) this.on.set(false); this.key = ''; this.keep.on = false; }
  /** l, r: safe-area insets. `done`: the DONE button is up. */
  update(g: Game, m: CrashView['mark'], w: number, h: number, u: number, l: number, r: number, done: boolean): void {
    if (!m) { this.hide(); return; } const key = m.name + m.price, fresh = key !== this.key; if (fresh) { this.key = key; this.name.set(title(m.name)); this.price.set(m.price); this.half = (this.box.offsetWidth || 120) / 2; }
    { const t = m.left === undefined ? -1 : Math.ceil(m.left * 40) / 40; if (t !== this.left) { this.left = t; this.hot.set(t >= 0); this.ring.style.setProperty('--left', String(Math.max(0, t))); } }
    project(g, m.pos, w, h, 0.8); const back = scr.behind, C = this.words, mid = back ? 1e9 : Math.abs(scr.x - w / 2 - layout.off), under = !!C?.on && mid < C.half + 40 * u, top = C ? (under ? C.low + 34 * u : mid < 200 * u /* the bill */ ? 130 * u : !back && scr.x > w - r - 132 * u /* FINISH */ ? 148 * u : 112 * u) : (this.hushed.on ? 178 : 112) * u /* below the call-out while one is up */, low = h - 104 * u, x0 = l + 34 * u, x1 = w - r - 34 * u; let x = scr.x, y = scr.y;
    // behind the lens, or below the picture between lens and wreck: there is no thumb for "down", so the arrow waits at the edge to steer to. Which one is said by the game (m.side), and it stays while the thumb is held that way; else the nearer one
    this.low = !back && y > low + (this.low ? 4 : 26) * u; const away = back || this.low, side = m.side ?? (x < w / 2 ? -1 : 1); if (away || (m.side && (side < 0 ? x > x1 + 26 * u : x < x0 - 26 * u))) { x = side < 0 ? -w : 2 * w; y = h * 0.5; }
    let cx = Math.min(x1, Math.max(x0, x)), cy = Math.min(low, Math.max(top - 14 * u, y)); const Q = this.board, on = (a: number, half: number): boolean => !!Q && a + half > Q.l && a - half < Q.r; if (on(cx, 28 * u)) cy = Math.max(cy, Q!.b + 30 * u); const off = back || cx !== x || Math.abs(cy - y) > 26 * u;
    if (off) { cy = Math.min(h * 0.56, Math.max(top + 38 * u, cy)); if (done && cx > w - r - 200 * u) cx = w - r - 200 * u; }   // at the edge: a band of its own, inside DONE
    // the words stand over the ring, or under it when the bill is in the way; at the edge they lie on the inner side of the arrow
    let bx = Math.min(w - r - this.half - (done ? 186 : 8) * u, Math.max(l + this.half + 8 * u, cx)), by = cy - 44 * u; if (by < top || (on(bx, this.half + 4 * u) && by - 22 * u < Q!.b)) by = cy + 40 * u; if (off) { by = cy; const s = cx > w * 0.8 ? -1 : cx < w * 0.2 ? 1 : 0; if (s) bx = cx + s * (this.half + 24 * u); else by = cy < h * 0.4 ? cy + 40 * u : cy - 44 * u; }
    if (this.edge.set(off) || off) { const a = Math.round((Math.atan2(y - cy, x - cx) * 180) / Math.PI); if (a !== this.deg) { this.deg = a; this.arrow.style.transform = `translate(${Math.round(cx)}px,${Math.round(cy)}px) rotate(${a}deg)`; } }
    const X = Math.round(cx), Y = Math.round(cy), A = Math.round(bx), B = Math.round(by); if (X !== this.rx || Y !== this.ry) { this.rx = X; this.ry = Y; this.ring.style.transform = `translate(${X}px,${Y}px)`; this.arrow.style.transform = `translate(${X}px,${Y}px) rotate(${this.deg}deg)`; } if (A !== this.bx || B !== this.by) { this.bx = A; this.by = B; this.box.style.transform = `translate(${A}px,${B}px) translate(-50%,-50%)`; }
    { const K = this.keep, a = Math.min(by - 18 * u, cy - 17 * u), b = Math.max(by + 18 * u, cy + 17 * u); K.on = true; K.x = bx; K.w = this.half; K.y = (a + b) / 2; K.h = (b - a) / 2; }
    if (this.on.set(true) || fresh) anim(this.root, [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0.4, offset: 0.55 }, { opacity: 1 }], 520);   // a new target blinks once
  }
}
