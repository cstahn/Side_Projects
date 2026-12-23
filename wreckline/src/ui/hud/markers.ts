/** Things pinned to places in the world: the job marker, rival name tags, points that fly to the pot, price tags. All small, and none of them stays on the road. */
import type { Game } from '../../core/contracts';
import type { V3 } from '../../core/types';
import { distXZ } from '../../core/math';
import { Flag, Txt, anim, commas, el, hex } from '../dom';
import { distanceText } from './arrow';
import { project, scr } from './project';

class Pin {
  readonly root: HTMLElement; private t: Txt; private on: Flag; private edge: Flag; private bare: Flag; private px = 1e9; private py = 1e9; private arrow = el('i', 'pin-a');
  constructor(cls: string) { const s = el('span'); this.root = el('div', 'pin ' + cls, el('i', 'pin-d'), this.arrow, s); this.t = new Txt(s); this.on = new Flag(this.root, 'on'); this.edge = new Flag(this.root, 'edge'); this.bare = new Flag(this.root, 'bare'); }
  hide(): void { this.on.set(false); }
  /** l and r: how far in from the sides the panels reach, so a pin at the edge never sits on one. It rides above the horizon, not on the road. */
  /** `led`: the big arrow leads there by road. Then this only marks the thing itself, while it can be seen, without a second distance. */
  place(g: Game, p: V3, w: number, h: number, l: number, r: number, lift: number, led = false): void {
    project(g, p, w, h, lift); let x = scr.x, y = scr.y; const back = scr.behind; if (back) { x = x < w / 2 ? -w : 2 * w; y = h * 0.3; }         // behind: point to the nearer side
    const cx = Math.min(w - r, Math.max(l, x)), cy = Math.min(h * 0.36, Math.max(h * 0.27, y)), off = back || cx !== x; if (led && off) { this.on.set(false); return; } this.on.set(true); this.edge.set(off); this.bare.set(led);
    if (off) { const a = Math.round((Math.atan2(y - cy, x < w / 2 ? -Math.max(1, cx - x) : Math.max(1, x - cx)) * 180) / Math.PI); this.arrow.style.transform = `rotate(${a}deg)`; }
    const X = Math.round(cx), Y = Math.round(cy); if (X !== this.px || Y !== this.py) { this.px = X; this.py = Y; this.root.style.transform = `translate(${X}px,${Y}px)`; } this.t.set(distanceText(distXZ(p, g.vehicles.player.pos), g.settings.v.units === 'mph'));
  }
}
interface NameTag { root: HTMLElement; pl: Txt; t: Txt; on: Flag; id: number; x: number; y: number }
interface Tag { e: HTMLElement; t: Txt; until: number; x: number; y: number; /** half the width */ w: number; h: number }

export class Markers {
  readonly root = el('div', 'marks'); private task = new Pin('pin-task'); private next = new Pin('pin-next'); private names: NameTag[] = []; private tags: Tag[] = [];
  /** Points: one running number. What arrives while it is up is added to it. */ private sum = el('div', 'ptag psum'); private sumT: Txt; private sumW: Txt; private sumNew: Flag; /** The NEW tag is on screen. */ get fresh_(): boolean { return this.sumOn && this.sumNew.on; } private word = ''; private fresh = false; private wordAt = -1e9; private shownAt = -1e9; /** Holds the running number still, right under the pot. */ private lane = el('div', 'ptlane');
  /** The place you are driving to, with its name on it. */ goal: { name: string; pos: V3 } | null = null; private flag = el('div', 'goalpin'); private flagT: Txt; private flagOn: Flag; private fx = 1e9; private fy = 1e9; private sumV = 0; private sumHold = 0; private sumOn = false; private odd = 0;
  w = 844; h = 390; u = 1; /** Corners kept free for the panels. */ panel = { x: 200, y: 205 }; left = 40; right = 40; private used: number[] = [];
  /** A bomb stands on your roof: no name in front of it. */ bomb = false;
  /** Crash Mode's marker: price tags do not cover it. */ keep: { on: boolean; x: number; y: number; w: number; h: number } | null = null;
  /** A call-out is up: name tags keep out of its way. */ call = false; /** A vehicle was won: nothing else pops up beside it. */ hush = false;

  constructor() {
    { const n = el('i', 'psum-new', 'NEW'), a = el('span'), b = el('b'); this.sum.append(n, a, b); this.sumW = new Txt(a); this.sumT = new Txt(b); this.sumNew = new Flag(this.sum, 'new'); const f = el('span'); this.flag.append(f); this.flagT = new Txt(f); this.flagOn = new Flag(this.flag, 'on'); this.root.append(this.flag); }
    this.lane.append(this.sum); this.root.append(this.next.root, this.task.root, this.lane);
    for (let i = 0; i < 6; i++) { const p = el('b'), s = el('span'), e = el('div', 'nametag', p, s); this.root.append(e); this.names.push({ root: e, pl: new Txt(p), t: new Txt(s), on: new Flag(e, 'on'), id: -1, x: 1e9, y: 1e9 }); }
    for (let i = 0; i < 9; i++) { const e = el('div', 'ptag'); this.root.append(e); this.tags.push({ e, t: new Txt(e), until: 0, x: 0, y: 0, w: 0, h: 0 }); }
  }
  tag(g: Game, text: string, pos?: V3): void {
    const plus = /^\+([\d,]+)$/.exec(text), price = /^-?\$([\d,]+)$/.exec(text); if (plus) { const c = g.modes.view.crash?.phase; if (c !== 'launch' && c !== 'crash') this.add(g, parseInt(plus[1].replace(/,/g, ''), 10)); return; }
    let x = this.w / 2, y = this.h * 0.4; if (pos) { project(g, pos, this.w, this.h, 1.4); if (scr.behind) { if (price) return; y = this.h * 0.42; } else { x = scr.x; y = scr.y; } }
    const now = performance.now(), v = price ? parseInt(price[1].replace(/,/g, ''), 10) : 0, big = v >= 300000 ? 2 : v >= 100000 ? 1 : 0, u = this.u; let k = this.tags[0]; for (const t of this.tags) { if (t.until < now) { k = t; break; } if (t.until < k.until) k = t; }
    x = Math.min(this.w - 70 * u, Math.max(70 * u, x)); y = Math.min(this.h * 0.8, Math.max(this.h * (price ? 0.38 : 0.29), y)); const h2 = (big === 2 ? 17 : big ? 12 : 9.5) * u, w2 = text.length * h2 * 0.52;
    for (let i = 0; i < 4; i++) for (const t of this.tags) if (t !== k && t.until > now && Math.abs(t.x - x) < t.w + w2 && Math.abs(t.y - y) < t.h + h2) y = t.y - t.h - h2 - 1;   // stack upwards, never on top of each other
    { const K = this.keep; if (K?.on && Math.abs(K.x - x) < K.w + w2 && Math.abs(K.y - y) < K.h + h2) y = K.y + K.h + h2 + 3; }
    if (price && y < this.h * 0.33) y = this.h * (0.42 + 0.05 * (this.odd = (this.odd + 1) % 4));
    k.x = x; k.y = y; k.w = w2; k.h = h2; k.until = now + (price ? 1000 : 900); k.t.set(text); k.e.className = 'ptag' + (price ? ' price b' + big : text[0] === '-' ? ' minus' : ''); const T = (dy: number, s: number) => `translate(${x.toFixed(1)}px,${(y + dy).toFixed(1)}px) translate(-50%,-50%) scale(${s})`;
    anim(k.e, [{ transform: T(6, 0.4), opacity: 0 }, { transform: T(0, 1.18), opacity: 1, offset: 0.12 }, { transform: T(-4, 1), opacity: 1, offset: 0.22 }, { transform: T(-20 * u, 1), opacity: 1, offset: 0.75 }, { transform: T(-34 * u, 0.9), opacity: 0 }], price ? 1000 : 900, 'ease-out', 'both');
  }
  /** What the next number is for. `fresh`: new in this chain, so the multiplier went up. */
  named(word: string, fresh: boolean): void { this.word = word; this.wordAt = performance.now(); this.fresh = fresh || (this.fresh && this.wordAt - this.shownAt < 300); }
  /** Points have a lane of their own under the pot they go into, beside the street. They count together there, always with a name, then go up. */
  private add(g: Game, n: number): void {
    if (this.hush || this.lean) return; const now = performance.now(), near = now - this.wordAt < 300;
    if (!this.sumOn || now > this.sumHold) { this.sumV = 0; this.sumW.set(''); this.sumNew.set(false); this.shownAt = -1e9; this.sumOn = true; }
    if (near && this.fresh) { this.fresh = false; this.sumNew.set(true); this.sumW.set(this.word); this.shownAt = now; }
    else if (now - this.shownAt > 260 && !(this.sumNew.on && now - this.shownAt < 620)) { const w = near && this.word ? this.word : (g.score.chain.last || this.word || 'SMASH').replace(/ x\d+$/, '').toUpperCase(); this.sumW.set(w.length > 18 ? this.word || 'SMASH' : w); this.shownAt = now; }
    this.sumV += n; this.sumHold = now + 620; this.sumT.set('+' + commas(this.sumV)); this.calm(); anim(this.sum, [{ transform: 'scale(1.18)', opacity: 1 }, { transform: 'none', opacity: 1 }], 140, 'ease-out', 'forwards');
  }
  /** Simple race look: no running count, one short line when a chain is safe. */ lean = false;
  line(n: number): void { if (n < 1 || this.hush) return; this.sumV = n; this.sumOn = true; this.sumHold = performance.now() + 1300; this.sumNew.set(false); this.sumW.set(''); this.sumT.set('+' + commas(n)); this.calm(); anim(this.sum, [{ transform: 'scale(1.25)', opacity: 1 }, { transform: 'none', opacity: 1 }], 160, 'ease-out', 'forwards'); }
  private calm(): void { for (const a of this.sum.getAnimations?.() ?? []) a.cancel(); }
  reset(): void { this.sumOn = false; for (const e of [this.sum, ...this.tags.map((t) => t.e)]) for (const a of e.getAnimations?.() ?? []) a.cancel(); for (const t of this.tags) t.until = 0; }

  update(g: Game, insetX: number, arrow: boolean): void {
    const w = this.w, h = this.h, v = g.modes.view, t = g.tasks.current?.target, l = this.left, r = this.right, race = !!v.race;
    if (this.sumOn && performance.now() > this.sumHold) { this.sumOn = false; this.calm(); anim(this.sum, [{ transform: 'none', opacity: 1 }, { transform: `translateY(${Math.round(-46 * this.u)}px) scale(.5)`, opacity: 0.1 }], 240, 'cubic-bezier(.5,0,.9,.5)'); }
    if (v.next && !arrow && !g.vehicles.player.wrecked) this.next.place(g, v.next, w, h, l, r, 5); else this.next.hide(); if (t) this.task.place(g, t, w, h, l, r, 3.4, arrow && !!v.nextName && !g.modes.goal); else this.task.hide();
    // the name stands on the pillar you are driving to
    { const G = this.goal, d = G ? distXZ(G.pos, g.vehicles.player.pos) : 0; let ok = !!G && d < 700; if (ok) { project(g, G!.pos, w, h, 9); ok = !scr.behind && scr.x > insetX + 90 * this.u && scr.x < w - insetX - 90 * this.u && scr.y < h * 0.62; } if (this.flagOn.set(ok) || ok) { if (ok) { this.flagT.set(G!.name.toUpperCase()); const X = Math.round(scr.x), Y = Math.round(Math.max(h * 0.34, scr.y)); if (X !== this.fx || Y !== this.fy) { this.fx = X; this.fy = Y; this.flag.style.transform = `translate(${X}px,${Y}px) translate(-50%,-100%)`; } } } }
    const L = g.rivals.list, me = g.vehicles.player.pos, panel = this.panel, mx = insetX + 26; this.used.length = 0;
    for (let i = 0; i < this.names.length; i++) {
      const n = this.names[i], q = L[i]; if (!q) { n.on.set(false); continue; } const d = distXZ(q.vehicle.pos, me); let ok = d < 85 && (!this.lean || Math.abs(q.place - v.place) < 2); if (ok) { project(g, q.vehicle.pos, w, h, 1.9 + d * 0.012); ok = !scr.behind && scr.x > mx + 20 && scr.x < w - mx - 20 && scr.y > h * 0.27 && scr.y < h * 0.7 && !(this.call && scr.y < 172 * this.u && Math.abs(scr.x - w / 2) < 150 * this.u) && !(scr.x < panel.x + 30 * this.u && scr.y < panel.y) && !(scr.x > w - panel.x - 50 * this.u && scr.y < 200 * this.u) && !(this.bomb && Math.abs(scr.x - w / 2) < 80 * this.u); }
      if (ok) for (let k = 0; k < this.used.length; k += 2) if (Math.abs(this.used[k] - scr.x) < 74 * this.u && Math.abs(this.used[k + 1] - scr.y) < 18 * this.u) { ok = false; break; }   // two tags never sit on each other
      if (ok) this.used.push(scr.x, scr.y); n.on.set(ok); if (!ok) continue;
      if (n.id !== q.id) { n.id = q.id; n.t.set(q.name.toUpperCase().replace(/^THE /, '').split(' ')[0]); n.root.style.setProperty('--c', hex(q.color)); } n.pl.set(race && q.place > 0 ? String(q.place) : '');
      const X = Math.round(scr.x), Y = Math.round(scr.y); if (X !== n.x || Y !== n.y) { n.x = X; n.y = Y; n.root.style.transform = `translate(${X}px,${Y}px) translate(-50%,-100%)`; }
    }
  }
}
