/** Things pinned to places in the world: the job marker, rival name tags, points that fly to the pot, price tags. All small, and none of them stays on the road. */
import type { Game } from '../../core/contracts';
import type { V3 } from '../../core/types';
import { distXZ } from '../../core/math';
import { Flag, Txt, anim, commas, el, hex, nick, title } from '../dom';
import { distanceText } from './arrow';
import { project, scr } from './project';
import { rectOf } from '../stage';
import { layout } from '../layout';

class Pin {
  readonly root: HTMLElement; private t: Txt; private on: Flag; private edge: Flag; private bare: Flag; private px = 1e9; private py = 1e9; private arrow = el('i', 'pin-a');
  constructor(cls: string) { const s = el('span'); this.root = el('div', 'pin ' + cls, el('i', 'pin-d'), this.arrow, s); this.t = new Txt(s); this.on = new Flag(this.root, 'on'); this.edge = new Flag(this.root, 'edge'); this.bare = new Flag(this.root, 'bare'); }
  hide(): void { this.on.set(false); } get x(): number { return this.on.on ? this.px : 1e9; } get y(): number { return this.py; }
  /** l and r: how far in from the sides the panels reach, so a pin at the edge never sits on one. It rides above the horizon, not on the road. */
  /** `led`: the big arrow leads there by road. Then this only marks the thing itself, while it can be seen, without a second distance. */
  place(g: Game, p: V3, w: number, h: number, l: number, r: number, lift: number, led = false, top = 0, u = 1): void {
    project(g, p, w, h, lift); let x = scr.x, y = scr.y; const back = scr.behind; if (back) { x = x < w / 2 ? -w : 2 * w; y = h * 0.3; }         // behind: point to the nearer side
    const cx = Math.min(w - r, Math.max(l, x)), cy = Math.max(Math.abs(cx - w / 2 - layout.off) < 170 * u ? top + 32 * u : 0, Math.min(h * 0.36, Math.max(h * 0.27, y))), off = back || cx !== x; if (led && off) { this.on.set(false); return; } this.on.set(true); this.edge.set(off); this.bare.set(led);
    if (off) { const a = Math.round((Math.atan2(y - cy, x < w / 2 ? -Math.max(1, cx - x) : Math.max(1, x - cx)) * 180) / Math.PI); this.arrow.style.transform = `rotate(${a}deg)`; }
    const X = Math.round(cx), Y = Math.round(cy); if (X !== this.px || Y !== this.py) { this.px = X; this.py = Y; this.root.style.transform = `translate(${X}px,${Y}px)`; } this.t.set(distanceText(distXZ(p, g.vehicles.player.pos), g.settings.v.units === 'mph'));
  }
}
/** In units of the layout: down to here the middle of the picture is kept for the bill and the call-outs of Crash Mode, and so far a price rises. */ const CLEAR = 174, RISE = 14;
interface NameTag { root: HTMLElement; pl: Txt; t: Txt; on: Flag; id: number; x: number; y: number }
interface Tag { e: HTMLElement; t: Txt; until: number; x: number; y: number; /** half the width */ w: number; h: number; /** Dollars, and when it came up. */ v: number; at: number; /** Moved by so much since then, because the marker or the wreck came by. */ dx: number; dy: number }

export class Markers {
  readonly root = el('div', 'marks'); private task = new Pin('pin-task'); private next = new Pin('pin-next'); private names: NameTag[] = []; private tags: Tag[] = [];
  /** Points: one running number. What arrives while it is up is added to it. */ private sum = el('div', 'ptag psum'); private sumT: Txt; private sumW: Txt; private sumNew: Flag; /** The NEW tag is on screen. */ get fresh_(): boolean { return this.sumOn && this.sumNew.on; } private word = ''; private held = 0; private fresh = false; private wordAt = -1e9; private shownAt = -1e9; /** Holds the running number still, right under the pot. */ private lane = el('div', 'ptlane');
  /** The place you are driving to, with its name on it. */ goal: { name: string; pos: V3 } | null = null; private flag = el('div', 'goalpin'); private flagT: Txt; private flagOn: Flag; private fx = 1e9; private fy = 1e9; private sumV = 0; private sumHold = 0; private sumOn = false; private odd = 0;
  w = 844; h = 390; u = 1; /** Corners kept free for the panels. */ panel = { x: 200, y: 205, r: 190 }; left = 40; right = 40; private used: number[] = [];
  /** A bomb stands on your roof: no name in front of it. */ bomb = false;
  /** Crash Mode's marker: price tags do not cover it. */ keep: { on: boolean; x: number; y: number; w: number; h: number } | null = null;
  /** The side with the map is on the right (left-handed). */ flip = false; /** A job card or a sentence stands beside the map: how far in, and how far down. */ job = 0; jobY = 104; /** A button stands under the points. */ button = false;
  /** Would a word this wide lie on a panel, the sign or a call-out? */
  private shut(x: number, hw: number, y0: number): boolean {
    const u = this.u, w = this.w, X = this.flip ? w - x : x, P = this.panel; if (X - hw < P.x + 6 * u && y0 < P.y) return true; if (this.job && X - hw < this.job && y0 < this.jobY * u) return true;
    if (X + hw > w - P.r && y0 < (this.button ? this.h - 150 * u : 142 * u)) return true; return y0 < this.top && Math.abs(x - w / 2 - layout.off) < 95 * u + hw;
  }
  /** Bottom of the sign and the call-out under it, in pixels: nothing in the middle stands higher than this. */ top = 0; /** A vehicle was won: nothing else pops up beside it. */ hush = false;

  constructor() {
    { const n = el('i', 'psum-new', 'NEW'), a = el('span'), b = el('b'); this.sum.append(n, a, b); this.sumW = new Txt(a); this.sumT = new Txt(b); this.sumNew = new Flag(this.sum, 'new'); const f = el('span'); this.flag.append(f); this.flagT = new Txt(f); this.flagOn = new Flag(this.flag, 'on'); this.root.append(this.flag); }
    this.lane.append(this.sum); this.root.append(this.next.root, this.task.root, this.lane);
    for (let i = 0; i < 6; i++) { const p = el('b'), s = el('span'), e = el('div', 'nametag', p, s); this.root.append(e); this.names.push({ root: e, pl: new Txt(p), t: new Txt(s), on: new Flag(e, 'on'), id: -1, x: 1e9, y: 1e9 }); }
    for (let i = 0; i < 9; i++) { const e = el('div', 'ptag'); this.root.append(e); this.tags.push({ e, t: new Txt(e), until: 0, x: 0, y: 0, w: 0, h: 0, v: 0, at: 0, dx: 0, dy: 0 }); }
  }
  /** ... nor the arrow over the player's wreck: they come up beside it. */ you: { on: boolean; x: number; y0: number; y1: number } | null = null;
  /** Crash Mode runs: price tags have a place of their own, below the call-out. */ crash = false;
  /**
   * A price in Crash Mode. The middle of the picture up to CLEAR belongs to the bill and the call-outs, whether one is up or not, so none of them ever comes up on top of a price. Prices that would sit on each other become one sum;
   * the marker of the plan is stepped round.
   */
  /** Where the thumbs work in a crash (stick, BOOM, SLOW), in pixels: what stands on the buttons is read there, so no price comes up on them. Looked up while prices come, at most five times a second: the stick follows the thumb. */
  private hands: { l: number; r: number; t: number; b: number }[] = []; private handsAt = -1e9;
  private thumbs(): readonly { l: number; r: number; t: number; b: number }[] {
    const now = performance.now(); if (now - this.handsAt < 200) return this.hands; this.handsAt = now; this.hands.length = 0; const ui = this.root.closest('#ui'); if (!ui || ui.classList.contains('cr-rest')) return this.hands;
    for (const e of ui.querySelectorAll('.touch.on :is(.pad:not(.off):not(.gone), .st-l)')) { const q = rectOf(e); if (q.width > 8 && q.height > 8) this.hands.push({ l: q.left, r: q.right, t: q.top, b: q.bottom }); } return this.hands;
  }
  /** The highest button or stick that a price of this size would touch there, or null. */
  private onThumb(x: number, y: number, w2: number, h2: number): { t: number } | null { const u = this.u; let top: { t: number } | null = null; for (const q of this.thumbs()) if (x + w2 > q.l - 3 * u && x - w2 < q.r + 3 * u && y + h2 > q.t && y - RISE * u - h2 < q.b && (!top || q.t < top.t)) top = q; return top; }
  private price(x: number, y: number, v: number): void {
    const now = performance.now(), u = this.u, K = this.keep, size = () => { h2 = (v >= 300000 ? 17 : v >= 100000 ? 12 : 9.5) * u; w2 = (commas(v).length + 1) * h2 * 0.54; }; let h2 = 0, w2 = 0, at: Tag | null = null; size();
    const fit = () => { x = Math.min(this.w - w2 - 8 * u, Math.max(w2 + 8 * u, x)); y = Math.min(this.h * 0.8, Math.max((Math.abs(x - this.w / 2 - layout.off) < 150 * u + w2 ? CLEAR : 150) * u + RISE * u + h2, y)); if (K?.on && Math.abs(K.x - x) < K.w + w2 + 4 * u && y + h2 > K.y - K.h && y - RISE * u - h2 < K.y + K.h) y = K.y + K.h + RISE * u + h2 + 4 * u; const Y = this.you; if (Y?.on && Math.abs(Y.x - x) < w2 + 18 * u && y + h2 > Y.y0 && y - RISE * u - h2 < Y.y1) { const s = Y.x + w2 + 22 * u < this.w - w2 - 8 * u && (x >= Y.x || Y.x - w2 - 22 * u < w2 + 8 * u) ? 1 : -1; x = Y.x + s * (w2 + 22 * u); }
      for (let i = 0; i < 3; i++) { const q = this.onThumb(x, y, w2, h2); if (!q) break; y = q.t - h2 - 5 * u; const m = this.w / 2 + layout.off; if (K?.on && Math.abs(K.x - x) < K.w + w2 + 4 * u && y + h2 > K.y - K.h && y - RISE * u - h2 < K.y + K.h) x = K.x + (K.x > m ? -1 : 1) * (K.w + w2 + 5 * u); /* beside the marker, towards the middle */ if (Math.abs(x - m) < 150 * u + w2) y = Math.max(y, (CLEAR + RISE) * u + h2); } };
    fit(); for (let n = 0; n < 6; n++) {
      const t = this.tags.find((q) => q !== at && q.until > now && Math.abs(q.x + q.dx - x) < q.w + w2 + 4 * u && Math.abs(q.y + q.dy - y) < q.h + h2 + RISE * u); if (!t) break; if (now - t.at < 700) { v += t.v; if (!at) { x = t.x + t.dx; y = t.y + t.dy; } } /* one that is nearly gone just goes */ if (at) this.drop(at); at = t; size(); fit();
    }
    let k = at ?? this.tags[0]; if (!at) for (const t of this.tags) { if (t.until < now) { k = t; break; } if (t.until < k.until) k = t; }
    k.x = x; k.y = y; k.w = w2; k.h = h2; k.v = v; k.at = now; k.until = now + 1000; k.dx = k.dy = 0; k.e.style.translate = ''; k.t.set('$' + commas(v)); k.e.className = 'ptag price b' + (v >= 300000 ? 2 : v >= 100000 ? 1 : 0); const T = (dy: number, s: number) => `translate(${x.toFixed(1)}px,${(y + dy).toFixed(1)}px) translate(-50%,-50%) scale(${s})`;
    anim(k.e, [{ transform: T(0, 0.5), opacity: 0 }, { transform: T(0, 1.12), opacity: 1, offset: 0.12 }, { transform: T(0, 1), opacity: 1, offset: 0.22 }, { transform: T(-RISE * u * 0.6, 1), opacity: 1, offset: 0.75 }, { transform: T(-RISE * u, 0.92), opacity: 0 }], 1000, 'ease-out', 'both');
  }
  private drop(t: Tag): void { t.until = 0; for (const a of t.e.getAnimations?.() ?? []) a.cancel(); }
  /** Marker and wreck move with the picture: a price that one of them comes across steps down below the one and aside for the other. */
  private dodge(): void {
    const now = performance.now(), K = this.keep, Y = this.you, u = this.u; for (const t of this.tags) {
      if (t.until <= now || !t.v) continue; const x = t.x + t.dx, y = t.y + t.dy, top = y - RISE * u - t.h, low = y + t.h, dx = t.dx, dy = t.dy;
      if (K?.on && Math.abs(K.x - x) < K.w + t.w && low > K.y - K.h && top < K.y + K.h) t.dy += Math.min(9 * u, K.y + K.h - top + 2 * u);
      else if (Y?.on && Math.abs(Y.x - x) < t.w + 16 * u && low > Y.y0 && top < Y.y1) { const s = x >= Y.x ? 1 : -1, gap = t.w + 18 * u - Math.abs(Y.x - x), to = x + s * gap; if (to > t.w && to < this.w - t.w) t.dx += s * Math.min(14 * u, gap); }
      if (t.dx !== dx || t.dy !== dy) t.e.style.translate = `${t.dx.toFixed(1)}px ${t.dy.toFixed(1)}px`; if ((t.dx !== dx || t.dy !== dy) && this.onThumb(t.x + t.dx, t.y + t.dy, t.w, t.h)) { this.drop(t); continue; } // pushed onto a button: it goes
      for (const q of this.tags) if (q !== t && q.v && q.until > now && Math.abs(q.x + q.dx - t.x - t.dx) < q.w + t.w && Math.abs(q.y + q.dy - t.y - t.dy) < q.h + t.h + RISE * u) { this.drop(q.at < t.at ? q : t); break; } // pushed onto each other: the older one goes
    }
  }
  tag(g: Game, text: string, pos?: V3): void {
    const plus = /^\+([\d,]+)$/.exec(text), price = /^-?\$([\d,]+)$/.exec(text); if (plus) { const c = g.modes.view.crash?.phase; if (c !== 'launch' && c !== 'crash') this.add(g, parseInt(plus[1].replace(/,/g, ''), 10)); return; }
    let x = this.w / 2, y = this.h * 0.4; if (pos) { project(g, pos, this.w, this.h, 1.4); if (scr.behind) { if (price) return; y = this.h * 0.42; } else { x = scr.x; y = scr.y; } }
    if (price && this.crash && text[0] === '$') { this.price(x, y, parseInt(price[1].replace(/,/g, ''), 10)); return; }
    const now = performance.now(), v = price ? parseInt(price[1].replace(/,/g, ''), 10) : 0, big = v >= 300000 ? 2 : v >= 100000 ? 1 : 0, u = this.u; let k = this.tags[0]; for (const t of this.tags) { if (t.until < now) { k = t; break; } if (t.until < k.until) k = t; }
    x = Math.min(this.w - 70 * u, Math.max(70 * u, x)); y = Math.min(this.h * 0.8, Math.max(this.h * (price ? 0.38 : 0.29), y)); const h2 = (big === 2 ? 17 : big ? 12 : 9.5) * u, w2 = text.length * h2 * 0.52;
    for (let i = 0; i < 4; i++) for (const t of this.tags) if (t !== k && t.until > now && Math.abs(t.x - x) < t.w + w2 && Math.abs(t.y - y) < t.h + h2) y = t.y - t.h - h2 - 1;   // stack upwards, never on top of each other
    if (Math.abs(x - this.w / 2 - layout.off) < 170 * u) y = Math.max(y, this.top + h2 + 6 * u);
    { const K = this.keep; if (K?.on && Math.abs(K.x - x) < K.w + w2 && Math.abs(K.y - y) < K.h + h2) y = K.y + K.h + h2 + 3; }
    if (price && y < this.h * 0.33) y = this.h * (0.42 + 0.05 * (this.odd = (this.odd + 1) % 4));
    k.v = k.dx = k.dy = 0; k.e.style.translate = ''; k.x = x; k.y = y; k.w = w2; k.h = h2; k.until = now + (price ? 1000 : 900); k.t.set(text); k.e.className = 'ptag' + (price ? ' price b' + big : text[0] === '-' ? ' minus' : ''); const T = (dy: number, s: number) => `translate(${x.toFixed(1)}px,${(y + dy).toFixed(1)}px) translate(-50%,-50%) scale(${s})`;
    anim(k.e, [{ transform: T(6, 0.4), opacity: 0 }, { transform: T(0, 1.18), opacity: 1, offset: 0.12 }, { transform: T(-4, 1), opacity: 1, offset: 0.22 }, { transform: T(-20 * u, 1), opacity: 1, offset: 0.75 }, { transform: T(-34 * u, 0.9), opacity: 0 }], price ? 1000 : 900, 'ease-out', 'both');
  }
  /** What the next number is for. `fresh`: new in this chain, so the multiplier went up. `hold`: a house has fallen: its name and its points begin a line of their own, and the walls that still break then only add to it. */
  named(word: string, fresh: boolean, hold = false): void { const now = performance.now(); if (hold) { this.held = now + 1500; this.sumHold = 0; } else if (now < this.held) { this.wordAt = now; return; } this.word = word; this.wordAt = now; this.fresh = fresh || (this.fresh && this.wordAt - this.shownAt < 300); }
  /** Points have a lane of their own under the pot they go into, beside the street. They count together there, always with a name, then go up. */
  private add(g: Game, n: number): void {
    if (this.hush || this.lean) return; const now = performance.now(), near = now - this.wordAt < 300;
    if (!this.sumOn || now > this.sumHold) { this.sumV = 0; this.sumW.set(''); this.sumNew.set(false); this.shownAt = -1e9; this.sumOn = true; }
    if (near && this.fresh) { this.fresh = false; this.sumNew.set(true); this.sumW.set(this.word); this.shownAt = now; }
    else if (now - this.shownAt > 260 && !(this.sumNew.on && now - this.shownAt < 620)) { const w = (near || now < this.held) && this.word ? this.word : (g.score.chain.last || this.word || 'SMASH').replace(/^(?!CHAIN x)(.*) x\d+$/, '$1') /* a chain of bangs is its number */.toUpperCase(); this.sumW.set(w.length > 18 ? this.word || 'SMASH' : w); this.shownAt = now; }
    this.sumV += n; this.sumHold = now + 620; this.sumT.set('+' + commas(this.sumV)); this.calm(); anim(this.sum, [{ transform: 'scale(1.18)', opacity: 1 }, { transform: 'none', opacity: 1 }], 140, 'ease-out', 'forwards');
  }
  /** Simple race look: no running count, one short line when a chain is safe. */ lean = false;
  line(n: number): void { if (n < 1 || this.hush) return; this.sumV = n; this.sumOn = true; this.sumHold = performance.now() + 1300; this.sumNew.set(false); this.sumW.set(''); this.sumT.set('+' + commas(n)); this.calm(); anim(this.sum, [{ transform: 'scale(1.25)', opacity: 1 }, { transform: 'none', opacity: 1 }], 160, 'ease-out', 'forwards'); }
  private calm(): void { for (const a of this.sum.getAnimations?.() ?? []) a.cancel(); }
  reset(): void { this.sumOn = false; for (const e of [this.sum, ...this.tags.map((t) => t.e)]) for (const a of e.getAnimations?.() ?? []) a.cancel(); for (const t of this.tags) t.until = 0; }

  update(g: Game, insetX: number, arrow: boolean): void {
    if (this.crash) this.dodge(); const w = this.w, h = this.h, v = g.modes.view, t = g.tasks.current?.target, l = this.left, r = this.right, race = !!v.race;
    if (this.sumOn && performance.now() > this.sumHold) { this.sumOn = false; this.calm(); anim(this.sum, [{ transform: 'none', opacity: 1 }, { transform: `translateY(${Math.round(-46 * this.u)}px) scale(.5)`, opacity: 0.1 }], 240, 'cubic-bezier(.5,0,.9,.5)'); }
    if (v.next && !arrow && !g.vehicles.player.wrecked) this.next.place(g, v.next, w, h, l, r, 5, false, this.top, this.u); else this.next.hide(); if (t) this.task.place(g, t, w, h, l, r, 3.4, arrow && !!v.nextName, this.top, this.u); else this.task.hide();
    // the name stands on the pillar you are driving to
    { const G = this.goal, d = G ? distXZ(G.pos, g.vehicles.player.pos) : 0; let ok = !!G && d < 700 && !(d < 85 && (G as { kind?: string }).kind === 'rival'); /* the name tag of a racer is over the car already */ if (ok) { project(g, G!.pos, w, h, 9); ok = !scr.behind && scr.x > insetX + 90 * this.u && scr.x < w - insetX - 90 * this.u && scr.y < h * 0.62; } if (this.flagOn.set(ok) || ok) { if (ok) { this.flagT.set(title(G!.name)); const hw = (G!.name.length * 3.9 + 12) * this.u, X = Math.round(scr.x), Y = Math.round(Math.max(h * 0.34, Math.abs(scr.x - w / 2 - layout.off) < 95 * this.u + hw ? this.top + 30 * this.u : 0, scr.y)); this.flagOn.set(!this.shut(X, hw, Y - 22 * this.u) && !(Math.abs(this.task.x - X) < hw + 34 * this.u && Math.abs(this.task.y - Y) < 44 * this.u)); if (X !== this.fx || Y !== this.fy) { this.fx = X; this.fy = Y; this.flag.style.transform = `translate(${X}px,${Y}px) translate(-50%,-100%)`; } } } }
    const L = g.rivals.list, me = g.vehicles.player.pos, mx = insetX + 26, u = this.u, P = g.powerups as unknown as { threat?(v: unknown): { id: string } | null }; this.used.length = 0; for (const p of [this.task, this.next]) if (p.x < 1e8) this.used.push(p.x, p.y);
    for (let i = 0; i < this.names.length; i++) {
      const n = this.names[i], q = L[i]; if (!q) { n.on.set(false); continue; } const d = distXZ(q.vehicle.pos, me), bomb = P.threat?.(q.vehicle)?.id === 'hotpotato'; let ok = d < (bomb ? 170 : 85) && (bomb || !this.lean || Math.abs(q.place - v.place) < 2); if (ok) { const H = q.vehicle.def.half.y * 2; project(g, q.vehicle.pos, w, h, H * 0.5); ok = scr.depth > 4.5 && scr.x > 0 && scr.x < w && scr.y < h * 0.92; /* the car itself is in the picture: beside the camera or under it, its name would hang over the road far ahead */ if (ok) project(g, q.vehicle.pos, w, h, Math.min(1.9, H + 0.45) + d * 0.012); ok &&= !scr.behind && scr.x > mx + 20 && scr.x < w - mx - 20 && scr.y > h * 0.27 && scr.y < h * 0.7 && !this.shut(scr.x, ((bomb ? 11 : 0) + Math.min(10, q.name.length) + 2) * 4 * u + 8 * u, scr.y - 21 * u) && !(this.bomb && Math.abs(scr.x - w / 2) < 80 * this.u); }
      if (ok) for (let k = 0; k < this.used.length; k += 2) if (Math.abs(this.used[k] - scr.x) < 74 * this.u && Math.abs(this.used[k + 1] - scr.y) < 18 * this.u) { ok = false; break; }   // two tags never sit on each other
      if (ok) this.used.push(scr.x, scr.y); n.on.set(ok); if (!ok) continue;
      const key = q.id * 2 + (bomb ? 1 : 0); if (n.id !== key) { n.id = key; n.t.set(nick(q.name) + (bomb ? ' has a bomb' : '')); n.root.style.setProperty('--c', hex(q.color)); } n.pl.set(race && q.place > 0 ? String(q.place) : '');
      const X = Math.round(scr.x), Y = Math.round(scr.y); if (X !== n.x || Y !== n.y) { n.x = X; n.y = Y; n.root.style.transform = `translate(${X}px,${Y}px) translate(-50%,-100%)`; }
    }
  }
}
