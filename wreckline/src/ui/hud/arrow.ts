/**
 * The sign at the top: a satnav. It says one thing at a time, and never points at a wall.
 *   no bend near    a straight arrow, the way to the place, its name small
 *   a bend coming   a bent arrow, LEFT or RIGHT, and the metres to the bend counting down; THEN RIGHT below when a second bend follows at once
 *   turned too soon the thumb already holds the lock, the car waits for the right moment by itself: LEFT IN 40 M, and the arrow fills up with yellow
 *   too fast        BRAKE, red, only for those whose car does not brake by itself
 *   the moment      LEFT NOW, dark on bright yellow, beating, until the car points down the new street
 *   off course      a compass needle straight to the place, its name and how far it is. Nothing else (src/modes/steady.ts)
 *   it lies behind  a U-turn
 * Where there are no streets (the arena, a field) it is a compass needle as well. The straight arrow leans the way the road bends.
 */
import type { Game } from '../../core/contracts';
import type { V3 } from '../../core/types';
import { reachOf } from '../../vehicle/corner';
import { Flag, Txt, anim, el, svg } from '../dom';
import { pal, palVersion, rgba } from '../palette';
import { Surface, TAU } from './canvas';

export type ArrowLook = 'next' | 'finish' | 'site';
export interface Bend { dist: number; angle: number; /** What it can be driven at, m/s. */ vc?: number }
/** What the sign needs to know. `turn` and `turn2` are the next two bends, dist from the car, + = left; undefined = nobody knows the streets here. */
export interface Way { to: V3; look: ArrowLook; name?: string; /** The place has just changed. */ fresh?: boolean; id?: number; wrong?: boolean; aim?: V3; left?: number; turn?: Bend | null; turn2?: Bend | null; missed?: { left: number } | null; /** The way really begins by turning round: the rules know, nothing is guessed. undefined = they do not say. */ around?: boolean; /** Off course: a needle straight to `to`. */ needle?: boolean; /** The car brakes for corners by itself. */ self?: boolean; /** How to turn round, in the words of this device. */ how?: string }
/** The bend is on the sign from here on;  a second bend counts within this distance of the first. */ const NEAR = 300, NEXT = 110, /** Further away than this a bend is news, not an order: small, dark, only outlined. */ FAR = 60;
/** 0 = news, 1 = BRAKE, 2 = NOW. The faster the car, the earlier. BRAKE stays until the moment comes or the car is slow enough; it does not come up when there is not enough time left to read it. */
export function step(dist: number, v: number, vc = 24, braking = false, /** The car waits for the corner by itself. */ helps = true): 0 | 1 | 2 {
  const at = helps ? 20 + v * 0.7 : 9 + v * 0.45 /* whoever steers alone turns when it says NOW: then it has to be the moment */, from = v * 1.2 + (v * v - vc * vc) / 36; return dist < at ? 2 : v > Math.max(26, vc + 2) && (braking || (dist < from && dist - at > v * 0.65)) ? 1 : 0;
}
const INK = '#05050f';
/** Outline, tip up, in parts of the disc's radius. */ const TIP = -0.86, WING = 0.6, NECK = -0.1, SHAFT = 0.25, TAIL = 0.72;

/** Angle of a target seen from the camera: 0 = straight ahead, + = to the right. */
export function bearing(g: Game, p: V3): number {
  const m = g.gfx.camera.matrixWorld.elements, me = g.vehicles.player.pos, fx = -m[8], fz = -m[10], dx = p.x - me.x, dz = p.z - me.z;
  return Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);
}
export function distanceText(m: number, mph: boolean): string {
  if (mph) { const y = m * 1.09361; return y < 900 ? Math.round(y / 10) * 10 + ' YD' : (m / 1609.34).toFixed(1) + ' MI'; }
  return m < 995 ? Math.round(m / 10) * 10 + ' M' : (m / 1000).toFixed(1) + ' KM';
}

type Glyph = 'needle' | 'up' | 'bend' | 'uturn';
export class Arrow {
  readonly root = el('div', 'way'); private s = new Surface('way-c'); private dist: Txt; private word: Txt; private name: Txt; private on: Flag; private nameOn: Flag; private turn: Flag; private bendOn: Flag; private nowOn: Flag; private lostOn: Flag; private numOn: Flag;
  private a = 0; private t = 0; private w = 0; private drawn = ''; private look: ArrowLook = 'next'; private key = 0; private g: Glyph = 'up'; private side = 0; private sharp = 0; private last = 1e9; /** Metres at which the thumb went over too early, 0 = it did not. */ private asked = 0; private inside = false; private over = false; private h0 = 0; private slowOn: Flag; private armedOn: Flag; private gotOn: Flag; private longOn: Flag; private farOn: Flag; private askOn: Flag; private freshOn: Flag;
  private then = el('div', 'way-b', svg('<svg viewBox="0 0 24 24"><path d="M17 22V14a4 4 0 0 0-4-4H6"/><path d="M10.500 4.500 5 10l5.500 5.500"/></svg>')); private thenT: Txt; private thenOn: Flag; private thenR: Flag; private thenSide = 0;
  constructor() {
    const w = el('b', 'way-w'), d = el('b', 'way-d'), n = el('span', 'way-n'), b = el('b'); this.then.append(b); this.root.append(this.s.c, el('div', 'way-t', el('div', 'way-r', w, d), n, this.then));
    this.word = new Txt(w); this.dist = new Txt(d); this.name = new Txt(n); this.thenT = new Txt(b); const f = (c: string) => new Flag(this.root, c); this.on = f('on'); this.turn = f('back'); this.bendOn = f('turns'); this.nowOn = f('now'); this.lostOn = f('missed'); this.askOn = f('asked'); this.armedOn = f('armed'); this.gotOn = f('got'); this.longOn = f('long'); this.slowOn = f('slow'); this.farOn = f('far'); this.freshOn = f('fresh'); this.thenOn = f('bends'); this.numOn = new Flag(d, 'off'); this.nameOn = new Flag(n, 'show'); this.thenR = new Flag(this.then, 'right');
  }
  resize(w: number): void { this.w = w; this.drawn = ''; }
  get visible(): boolean { return this.on.on; }
  hide(): void { this.on.set(false); this.inside = this.over = false; this.last = 1e9; this.side = 0; this.g = 'up'; }

  update(g: Game, dt: number, W: Way): void {
    const P = g.vehicles.player, me = P.pos, aim = W.aim ?? W.to, mph = g.settings.v.units === 'mph', T0 = W.turn, id = W.id ?? 0; this.t += dt; const first = this.on.set(true); if (first) this.a = bearing(g, aim);
    if (id !== this.key || W.look !== this.look) { this.key = id; this.look = W.look; if (!first) anim(this.root, [{ transform: 'translateX(-50%) scale(1.2)' }, { transform: 'translateX(-50%) scale(1)' }], 260); }
    // --- which sign. A bend is over the moment the car points down the new street, whatever the rules still say: then the next one counts
    let glyph: Glyph = 'up', side = 0, metres = -1, now = false, brake = false; let b = bearing(g, aim); const wide = Math.abs(b), head = Math.atan2(P.fwd.x, P.fwd.z);
    let T = T0; if (T && T.dist < 3) { if (!this.inside) { this.inside = true; this.h0 = head; this.over = false; } const r = Math.abs(Math.atan2(Math.sin(head - this.h0), Math.cos(head - this.h0))); if (r > Math.max(0.35, this.sharp - 0.4)) this.over = true; } else this.inside = this.over = false;
    let N = W.turn2; if (T && this.over) { T = N && N.dist > 3 ? N : null; N = null; }
    if (W.wrong || W.around) glyph = 'uturn'; else if (W.needle) glyph = 'needle';
    else if (T && T.dist < NEAR) {
      glyph = 'bend'; side = T.angle > 0 ? -1 : 1; metres = T.dist; const fresh = this.g !== 'bend' || side !== this.side || T.dist > this.last + 12; this.sharp = fresh ? Math.abs(T.angle) : Math.max(this.sharp, Math.abs(T.angle)); this.last = T.dist;
      const st = step(T.dist, P.speed, T.vc, this.slowOn.on && !fresh, !!(P as unknown as { help?: number }).help); now = st === 2; brake = st === 1 && !W.self;   // turning early is safe: the car waits for the corner by itself
    } else if (T0 === undefined) glyph = 'needle';
    else if (W.around === false) { if (wide > (this.g === 'needle' ? 0.7 : 0.87)) { glyph = 'needle'; b = bearing(g, W.to); } }   // the way does not begin where the car is looking: a needle, and a needle always points at the place itself
    else if (wide > (this.g === 'uturn' ? 1.9 : 2.3)) glyph = 'uturn';                                                      // facing the other way
    else if (wide > (this.g === 'bend' && this.last > 1e8 ? 0.6 : 0.95)) { glyph = 'bend'; side = b < 0 ? -1 : 1; this.sharp = wide; }   // standing at a crossing: the way is there, but no metres to count
    if (metres < 0) this.last = 1e9;
    // the car takes the corner over: it waits for the moment, then it turns
    const K = (P as unknown as { corner?: { on: boolean; wait?: boolean; held?: number; order?: number; side?: number } }).corner, helps = !!(P as unknown as { help?: number }).help; if (glyph === 'bend' && K?.on && !K.wait && metres < 25) { now = true; brake = false; } const ask = glyph === 'bend' && !now && !brake && !!K?.wait; if (!ask) this.asked = 0; else if (!this.asked) this.asked = Math.max(12, metres); const full = ask ? Math.round(12 * Math.min(1, Math.max(0.12, 1 - (metres < 0 ? 0 : metres) / this.asked))) / 12 : 0; this.askOn.set(ask); /* yellow = holding counts from here on; green = the order is taken, the thumb may go */ const mine = !!K && K.side === -side /* it is that corner, not some other one */, bides = glyph === 'bend' && mine && ((K!.on && !!K!.wait) || (!K!.on && (K!.order ?? 0) > 0)), got = glyph === 'bend' && mine && (K!.on || (K!.order ?? 0) > 0) && (K!.held ?? 0) >= 30; if (bides && metres > 9) now = false; /* NOW is when it turns, not before */ const armed = glyph === 'bend' && helps && !now && !brake && !got && metres >= 0 && metres < reachOf(P.speed); this.armedOn.set(armed); this.gotOn.set(got);
    if ((glyph !== this.g || side !== this.side) && !first) anim(this.root, [{ transform: 'translateX(-50%) scale(1.22)' }, { transform: 'translateX(-50%) scale(1)' }], 220); this.g = glyph; this.side = side;
    // --- the words
    const d = W.left ?? Math.hypot(W.to.x - me.x, W.to.z - me.z), lost = false, bend = glyph === 'bend';
    this.turn.set(!!W.wrong); this.lostOn.set(lost); this.bendOn.set(bend); this.nowOn.set(now); this.slowOn.set(brake); const news = bend && !now && !brake && !ask && !armed && metres > FAR; this.farOn.set(news);
    this.word.set(lost ? 'MISSED' : brake ? 'BRAKE' : bend ? (this.sharp > 1.95 ? 'SHARP ' : '') + (side < 0 ? 'LEFT' : 'RIGHT') + (now ? ' NOW' : (ask || bides) && metres >= 0 ? ' IN' : '') : glyph === 'uturn' ? 'TURN ROUND' : ''); this.numOn.set(now || brake || (bend && metres < 0) || (glyph === 'uturn' && !lost)); this.dist.set(distanceText(lost ? W.missed!.left : bend ? Math.max(0, metres) : d, mph)); this.longOn.set(this.word.value.length > 10); { const how = glyph === 'uturn' && !lost ? W.how ?? '' : ''; const f = !how && !!W.fresh && !!W.name; this.freshOn.set(f); this.name.set(how || (f ? 'NEXT: ' : '') + (W.name ?? '')); this.nameOn.set(!!how || f || (!!W.name && !bend && glyph !== 'uturn')); }
    const two = bend && metres >= 0 && N && N.dist - metres < NEXT ? (N.angle > 0 ? -1 : 1) : 0; if (two !== this.thenSide) { this.thenSide = two; this.thenOn.set(two !== 0); this.thenR.set(two > 0); if (two) this.thenT.set(two < 0 ? 'THEN LEFT' : 'THEN RIGHT'); }
    // --- the picture
    let e = b - this.a; e = Math.atan2(Math.sin(e), Math.cos(e)); this.a += e * Math.min(1, dt * 11); const beat = now || W.wrong || brake ? Math.round((0.5 + 0.5 * Math.sin(this.t * 14)) * 8) : 0, angle = this.sharp < 0.95 ? 45 : this.sharp < 1.95 ? 90 : 135;
    const lean = glyph === 'up' && Math.abs(this.a) > 0.09 ? Math.max(-0.9, Math.min(0.9, this.a)) : 0, sig = `${glyph} ${glyph === 'needle' ? Math.round(this.a * 60) : bend ? side * angle : Math.round(lean * 30)} ${beat} ${now ? 1 : 0} ${W.wrong || brake ? 1 : 0} ${lost ? 1 : 0} ${this.look} ${full} ${news ? 1 : 0} ${armed ? 1 : 0} ${got ? 1 : 0} ${palVersion}`;
    if (sig !== this.drawn && this.w) { this.drawn = sig; this.s.fit(this.w, this.w); this.draw(glyph, side, angle, beat / 8, now || armed || got, !!W.wrong || brake, lost, got ? 0 : full, news, lean, got); }
  }
  /** The straight one, also the needle. */
  private path(x: CanvasRenderingContext2D, r: number): void {
    x.beginPath(); x.moveTo(0, TIP * r); x.lineTo(WING * r, NECK * r); x.lineTo(SHAFT * r, NECK * r); x.lineTo(SHAFT * r, TAIL * r); x.lineTo(-SHAFT * r, TAIL * r); x.lineTo(-SHAFT * r, NECK * r); x.lineTo(-WING * r, NECK * r); x.closePath();
  }
  /** A stem and a head at the end of it: drawn for the right side, turned over for the left. */
  private bent(x: CanvasRenderingContext2D, r: number, deg: number, grow: number): void {
    if (deg === 135) { // up, over, and back down: with the short stem of the others it was a blob
      const u = Math.SQRT1_2, ex = 0.2, ey = -0.02, h = 0.44, tip = 0.5, g2 = grow * 0.55; x.lineWidth = 0.3 * r + grow; x.lineJoin = 'round'; x.lineCap = 'butt'; x.beginPath(); x.moveTo(-0.46 * r, 0.7 * r + grow * 0.4); x.lineTo(-0.46 * r, -0.34 * r); x.lineTo(-0.12 * r, -0.34 * r); x.lineTo((ex + 0.02) * r, (ey + 0.02) * r); x.stroke();
      x.beginPath(); x.moveTo((ex + u * tip) * r + u * g2 * 1.5, (ey + u * tip) * r + u * g2 * 1.5); x.lineTo((ex - u * h) * r - 2 * u * g2, (ey + u * h) * r); x.lineTo((ex + u * h) * r, (ey - u * h) * r - 2 * u * g2); x.closePath(); x.fill(); return;
    }
    const w = 0.4 * r + grow, q = (deg * Math.PI) / 180, ux = Math.sin(q), uy = -Math.cos(q), sx = deg === 45 ? -0.16 : -0.36, ky = deg === 45 ? 0.12 : -0.24, len = deg === 45 ? 0.34 : 0.36, ex = sx + ux * len, ey = ky + uy * len, h = 0.5, tip = 0.56, g2 = grow * 0.55;
    x.lineWidth = w; x.lineJoin = 'round'; x.lineCap = 'butt'; x.beginPath(); x.moveTo(sx * r, 0.74 * r + grow * 0.4); x.lineTo(sx * r, ky * r); x.lineTo(ex * r, ey * r); x.stroke();
    x.beginPath(); x.moveTo((ex + ux * tip) * r + ux * g2 * 1.5, (ey + uy * tip) * r + uy * g2 * 1.5); x.lineTo((ex - uy * h) * r - uy * g2 - ux * g2, (ey + ux * h) * r + ux * g2 - uy * g2); x.lineTo((ex + uy * h) * r + uy * g2 - ux * g2, (ey - ux * h) * r - ux * g2 - uy * g2); x.closePath(); x.fill();
  }
  private back(x: CanvasRenderingContext2D, r: number, grow: number): void {
    const w = 0.34 * r + grow, g2 = grow * 0.6; x.lineWidth = w; x.lineCap = 'butt'; x.beginPath(); x.moveTo(0.4 * r, 0.72 * r + grow * 0.4); x.lineTo(0.4 * r, -0.12 * r); x.arc(0.03 * r, -0.12 * r, 0.37 * r, 0, Math.PI, true); x.lineTo(-0.34 * r, 0.1 * r); x.stroke();
    x.beginPath(); x.moveTo(-0.34 * r, 0.66 * r + g2 * 1.4); x.lineTo(0.1 * r + g2, 0.08 * r - g2); x.lineTo(-0.78 * r - g2, 0.08 * r - g2); x.closePath(); x.fill();
  }
  private draw(k: Glyph, side: number, deg: number, beat: number, now: boolean, wrong: boolean, lost: boolean, full: number, news: boolean, lean = 0, got = false): void {
    const x = this.s.begin(), W = this.w, r = W * 0.47, main = wrong ? '#ffffff' : lost ? pal.heat : now ? '#14122e' : this.look === 'site' ? pal.heat : this.look === 'finish' && k !== 'bend' ? '#ffffff' : pal.boost, rim = now ? '#fff6c9' : INK; x.translate(W / 2, W / 2);
    x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fillStyle = wrong ? '#b3121c' : now ? (got ? pal.bank : beat > 0.5 ? '#fff27a' : '#ffd21f') : 'rgba(8,9,28,.84)'; x.fill(); x.lineWidth = r * (now || wrong || full ? 0.09 : 0.05); x.strokeStyle = now || wrong ? '#fff' : full ? '#ffd21f' : 'rgba(200,214,255,.55)'; x.stroke();
    if (k === 'bend' || k === 'uturn') {
      if (k === 'bend' && side < 0) x.scale(-1, 1); const put = (c: string, grow: number) => { x.strokeStyle = x.fillStyle = c; if (k === 'bend') this.bent(x, r * 0.94, deg, grow); else this.back(x, r * 0.94, grow); }; if (!now) { put('#fff', r * 0.2); put(rim, r * 0.12); } put(full ? '#5d6690' : news ? '#0b0c26' : main, 0); if (full) { x.save(); x.beginPath(); x.rect(-r, r * (0.8 - 1.7 * full), r * 2, r * 2); x.clip(); put('#ffd21f', 0); x.restore(); } return;
    }
    if (k === 'needle') { x.fillStyle = '#fff'; x.fillRect(-r * 0.045, -r * 1.02, r * 0.09, r * 0.13); x.rotate(this.a); } else if (lean) x.rotate(lean); x.lineJoin = 'round'; this.path(x, r); x.lineWidth = r * 0.24; x.strokeStyle = INK; x.stroke(); x.fillStyle = main; x.fill();
    if (this.look !== 'next') {
      x.save(); this.path(x, r); x.clip(); const q = SHAFT * r;
      if (this.look === 'finish') { x.fillStyle = pal.mayhem; for (let i = 0; i < 4; i++) x.fillRect(i & 1 ? 0 : -q, NECK * r + i * q * 0.82, q, q * 0.82); } else { x.fillStyle = '#1b0f12'; for (let i = 0; i < 2; i++) { const y = (0.12 + i * 0.32) * r; x.beginPath(); x.moveTo(-q, y + q * 0.5); x.lineTo(q, y - q * 0.5); x.lineTo(q, y + q * 0.2); x.lineTo(-q, y + q * 1.2); x.fill(); } }
      x.restore();
    }
    this.path(x, r); x.lineWidth = r * 0.07; x.strokeStyle = this.look === 'finish' ? rgba(pal.mayhem, 0.9) : '#fff'; x.stroke();
  }
}
