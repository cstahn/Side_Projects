/** Things pinned to places in the world: waypoint and target arrows, rival name tags, and score tags that fly to the pot. */
import type { Game } from '../../core/contracts';
import type { V3 } from '../../core/types';
import { distXZ } from '../../core/math';
import { Flag, Txt, anim, el, hex } from '../dom';
import { project, scr } from './project';

class Pin {
  readonly root: HTMLElement; private t: Txt; private on: Flag; private edge: Flag; private px = 1e9; private py = 1e9; private arrow = el('i', 'pin-a');
  constructor(cls: string) { const s = el('span'); this.root = el('div', 'pin ' + cls, el('i', 'pin-d'), this.arrow, s); this.t = new Txt(s); this.on = new Flag(this.root, 'on'); this.edge = new Flag(this.root, 'edge'); }
  hide(): void { this.on.set(false); }
  /** l and r: how far in from the sides the panels reach, so a pin at the edge never sits on one. */
  place(g: Game, p: V3, w: number, h: number, l: number, r: number, lift: number, avoid?: Pin): void {
    project(g, p, w, h, lift);
    let x = scr.x, y = scr.y; const back = scr.behind;
    if (back) { x = x < w / 2 ? w : 0; y = h * 0.38; }         // behind: point to the nearer side
    let cx = Math.min(w - r, Math.max(l, x)); const cy = Math.min(h * 0.5, Math.max(h * 0.3, y)), off = back || cx !== x;
    if (avoid?.on.on && Math.abs(avoid.px - cx) < 56 && Math.abs(avoid.py - cy) < 44) cx = avoid.px + (cx > w / 2 ? -66 : 66);   // two pins stand side by side
    this.on.set(true); this.edge.set(off);
    if (off) { const a = Math.round((Math.atan2(y - cy, x < w / 2 ? -Math.max(1, cx - x) : Math.max(1, x - cx)) * 180) / Math.PI); this.arrow.style.transform = `rotate(${a}deg)`; }
    const X = Math.round(cx), Y = Math.round(cy); if (X !== this.px || Y !== this.py) { this.px = X; this.py = Y; this.root.style.transform = `translate(${X}px,${Y}px)`; }
    const m = distXZ(p, g.vehicles.player.pos); this.t.set(m >= 1000 ? (m / 1000).toFixed(1) + ' KM' : Math.round(m / 5) * 5 + ' M');
  }
}
interface NameTag { root: HTMLElement; t: Txt; on: Flag; id: number; x: number; y: number; s: number }

export class Markers {
  readonly root = el('div', 'marks');
  private next = new Pin('pin-next'); private task = new Pin('pin-task');
  private names: NameTag[] = [];
  private tags: { e: HTMLElement; t: Txt; until: number }[] = []; private ti = 0; private jx = 0;
  w = 844; h = 390;
  /** Corners kept free for the panels. */ panel = { x: 200, y: 205 }; left = 40; right = 40; private used: number[] = [];
  /** Where score tags end up. */
  pot: () => { x: number; y: number } = () => ({ x: this.w / 2, y: 40 });

  constructor() {
    this.root.append(this.next.root, this.task.root);
    for (let i = 0; i < 6; i++) { const s = el('span'), e = el('div', 'nametag', s); this.root.append(e); this.names.push({ root: e, t: new Txt(s), on: new Flag(e, 'on'), id: -1, x: 1e9, y: 1e9, s: 0 }); }
    for (let i = 0; i < 12; i++) { const e = el('div', 'ptag'), t = new Txt(e); this.root.append(e); this.tags.push({ e, t, until: 0 }); }
  }
  tag(g: Game, text: string, pos?: V3): void {
    const now = performance.now(); let k = this.tags[this.ti = (this.ti + 1) % this.tags.length];
    for (const t of this.tags) if (t.until < now) { k = t; break; }
    let x = this.w / 2, y = this.h * 0.56;
    if (pos) { project(g, pos, this.w, this.h, 1.2); if (scr.behind) y = this.h * 0.62; else { x = scr.x; y = scr.y; } }
    this.jx = (this.jx + 1) % 3;
    x = Math.min(this.w - 90, Math.max(90, x + (this.jx - 1) * 26)); y = Math.min(this.h - 90, Math.max(this.h * 0.38, y - this.jx * 9));
    k.t.set(text); k.until = now + 950;
    const p = this.pot(), T = (tx: number, ty: number, s: number) => `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) translate(-50%,-50%) scale(${s})`;
    anim(k.e, [
      { transform: T(x, y, 0.4), opacity: 0 }, { transform: T(x, y - 12, 1.2), opacity: 1, offset: 0.12 }, { transform: T(x, y - 18, 1), opacity: 1, offset: 0.24 },
      { transform: T(x, y - 30, 1), opacity: 1, offset: 0.62, easing: 'cubic-bezier(.55,0,.9,.4)' }, { transform: T(p.x, p.y, 0.35), opacity: 0.2 },
    ], 950, 'ease-out');
  }
  update(g: Game, insetX: number): void {
    const w = this.w, h = this.h, v = g.modes.view, mx = insetX + 26, t = g.tasks.current?.target, l = this.left, r = this.right;
    if (v.next && !g.vehicles.player.wrecked) this.next.place(g, v.next, w, h, l, r, 5); else this.next.hide();
    if (t) this.task.place(g, t, w, h, l, r, 3.4, this.next); else this.task.hide();
    const L = g.rivals.list, me = g.vehicles.player.pos, panel = this.panel; this.used.length = 0;
    for (let i = 0; i < this.names.length; i++) {
      const n = this.names[i], r = L[i]; if (!r) { n.on.set(false); continue; }
      const d = distXZ(r.vehicle.pos, me); project(g, r.vehicle.pos, w, h, 2.1);
      let ok = d < 95 && !scr.behind && scr.x > mx + 20 && scr.x < w - mx - 20 && scr.y > h * 0.26 && scr.y < h * 0.72 && !(scr.x < panel.x && scr.y < panel.y) && !(scr.x > w - panel.x && scr.y < panel.y);
      if (ok) for (let k = 0; k < this.used.length; k += 2) if (Math.abs(this.used[k] - scr.x) < panel.x * 0.42 && Math.abs(this.used[k + 1] - scr.y) < 22) { ok = false; break; }   // two tags never sit on each other
      if (ok) this.used.push(scr.x, scr.y);
      n.on.set(ok); if (!ok) continue;
      if (n.id !== r.id) { n.id = r.id; n.t.set(r.name.toUpperCase()); n.root.style.setProperty('--c', hex(r.color)); }
      const X = Math.round(scr.x), Y = Math.round(scr.y), s = Math.round(Math.max(0.78, Math.min(1, 1.12 - d / 260)) * 20) / 20;
      if (X !== n.x || Y !== n.y || s !== n.s) { n.x = X; n.y = Y; n.s = s; n.root.style.transform = `translate(${X}px,${Y}px) translate(-50%,-100%) scale(${s})`; }
    }
  }
}
