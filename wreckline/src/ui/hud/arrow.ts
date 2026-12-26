/**
 * The sign at the top: a satnav. Arrow, distance, and beside it what comes straight after. It says one thing at a time, and never points at a wall.
 * The whole plate has the colour of the message, and always a shape and a word as well. It only tells: the car does nothing by itself.
 *
 * BY HAND (setting "Automatic driving" off) the colour says whether the speed fits the turn (vehicle/corner.ts Fitting):
 *   dark            far away, or nothing sure to say: LEFT or RIGHT and the metres counting down. THEN RIGHT beside it when a second bend follows at once
 *   green, a tick   the speed fits, go on like this, for another second at least
 *   yellow          EASE OFF, with a foot that leaves the pedal: letting go of GAS is enough, also half a second from now
 *   red             BRAKE, with a brake disc: letting go is not enough any more
 *   beating         LEFT NOW, in the colour that fits the speed: steer now, until the car points down the new street. In the corner the colour only gets better. Nothing ever stands in the place of these two words: the moment for the
 *                   perfect drift is the ring on the DRIFT button, and OR DRIFT small under them
 *
 * WITH AUTOMATIC DRIVING, as in v0.3.1:
 *   yellow = hold   the thumb is over: green runs across the plate, 0.4 seconds, and then the turn is booked
 *   green           booked, LEFT IN 40 M: the thumb may go. Only while exactly this turn is on order in the car (corner.ts signOf). Lost again: HOLD AGAIN, red, then yellow
 *   THEN RIGHT      held for already during the first corner: it lights up yellow, and dark with green words once that one is booked as well
 *   too early       TOO EARLY for a second, once for each corner: DRIFT was pressed while the ring was still wide
 *   LEFT NOW        dark on bright yellow, beating
 *
 * IN BOTH
 *   no bend near    a straight arrow, the way to the place, its name small
 *   the ring        a white ring closes on the DRIFT button (hud/touch.ts), or on the plate where there is no button. When it is shut a drift is the perfect one
 *   off course      a compass needle straight to the place, its name and how far it is. Nothing else (src/modes/steady.ts)
 *   it lies behind  a U-turn
 * Where there are no streets (the arena, a field) it is a compass needle as well. The straight arrow leans the way the road bends.
 */
import { Layer, type Game } from '../../core/contracts';
import type { V3 } from '../../core/types';
import '../css/sign.css';
import { BOOK, Fitting, isTurn, noSay, signOf, type Corner, type Fit } from '../../vehicle/corner';
import { Flag, Txt, anim, el, svg } from '../dom';
import { NIGHT, SIGN, pal, palVersion, rgba } from '../palette';
import { Surface, TAU } from './canvas';

export type ArrowLook = 'next' | 'finish' | 'site';
export interface Bend { dist: number; angle: number; /** What it can be driven at, m/s. */ vc?: number; x?: number; z?: number }
/** What the sign needs to know. `turn` and `turn2` are the next two bends, dist from the car, + = left; undefined = nobody knows the streets here. */
export interface Way { to: V3; look: ArrowLook; name?: string; /** The place has just changed. */ fresh?: boolean; id?: number; wrong?: boolean; aim?: V3; left?: number; turn?: Bend | null; turn2?: Bend | null; missed?: { left: number } | null; /** The way really begins by turning round: the rules know, nothing is guessed. undefined = they do not say. */ around?: boolean; /** Off course: a needle straight to `to`. */ needle?: boolean; /** The car brakes for corners by itself. */ self?: boolean; /** The ring for the perfect drift: not before the first corners are learned. */ ring?: boolean; /** How to turn round, in the words of this device. */ how?: string }
/** The bend is on the sign from here on;  a second bend counts within this distance of the first. */ const NEAR = 300, NEXT = 110, /** Further away than this a bend is news, not an order: small, dark, only outlined. */ FAR = 60;
/** 0 = news, 1 = BRAKE, 2 = NOW. The faster the car, the earlier. BRAKE stays until the moment comes or the car is slow enough; it does not come up when there is not enough time left to read it. */
/** Only with Automatic driving on. */ export function step(dist: number, v: number, vc = 24, braking = false, /** The car waits for the corner by itself. */ helps = true): 0 | 1 | 2 {
  const at = helps ? 20 + v * 0.7 : 9 + v * 0.45 /* whoever steers alone turns when it says NOW: then it has to be the moment */, from = v * 1.2 + (v * v - vc * vc) / 36; return dist < at ? 2 : v > Math.max(26, vc + 2) && (braking || (dist < from && dist - at > v * 0.65)) ? 1 : 0;
}

/**
 * By hand: metres before the turn (`Bend.dist`) at which the plate says NOW. `half` = half the width of the new street: between narrow ones the house on the inside stands so close that whoever turns in early is in it, so there it is only the third of a second a thumb needs. `gate` = how
 * far from the middle of the crossing `dist` counts to: 16 m, but in a long bend the road itself begins to turn, and there NOW may not come any earlier than that. `alone` = no steering help, as in free roam: the arc of a thumb is wider than that of the help, and nothing catches whoever begins it late.
 */
export const nowAt = (v: number, half = 8, gate = 16, alone = false): number => { const k = Math.max(0, Math.min(1, (half - 4) / 3)), room = 5 + 0.13 * v; return 0.32 * v - 2 + 2 * k + Math.max(0, room * k - Math.max(0, gate - 16)) + (alone ? 0.1 * v * (1 + k) : 0); };
/** That gate for the bend on the plate. The street before it is taken as straight; where it is not, nothing changes by more than the room above. */
export const gateOf = (T: Bend, p: V3): number => { const to = (T as { to?: number }).to; if (to === undefined || T.x === undefined || T.z === undefined || T.dist <= 0) return 16; const h = to - T.angle; return -(T.x - p.x) * Math.sin(h) - (T.z - p.z) * Math.cos(h) - T.dist; };
/** Angle of a target seen from the camera: 0 = straight ahead, + = to the right. */
export function bearing(g: Game, p: V3): number {
  const m = g.gfx.camera.matrixWorld.elements, me = g.vehicles.player.pos, fx = -m[8], fz = -m[10], dx = p.x - me.x, dz = p.z - me.z;
  return Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);
}
export function distanceText(m: number, mph: boolean): string {
  if (mph) { const y = m * 1.09361; return y < 900 ? Math.round(y / 10) * 10 + ' YD' : (m / 1609.34).toFixed(1) + ' MI'; }
  return m < 995 ? Math.round(m / 10) * 10 + ' M' : (m / 1000).toFixed(1) + ' KM';
}

/** What stands in the corner of the arrow. */ type Mark = '' | 'tick' | 'ease' | 'brake';
type Glyph = 'needle' | 'up' | 'bend' | 'uturn';
export class Arrow {
  readonly root = el('div', 'way'); private s = new Surface('way-c'); private dist: Txt; private word: Txt; private name: Txt; private on: Flag; private nameOn: Flag; private turn: Flag; private bendOn: Flag; private nowOn: Flag; private lostOn: Flag; private numOn: Flag;
  private a = 0; private saidT = -9; private t = 0; private w = 0; private drawn = ''; private look: ArrowLook = 'next'; private key = 0; private g: Glyph = 'up'; private side = 0; private sharp = 0; private last = 1e9; private inside = false; private over = false; private h0 = 0; private slowOn: Flag; private armedOn: Flag; private gotOn: Flag; private longOn: Flag; private farOn: Flag; private askOn: Flag; private freshOn: Flag; private fillE = el('i'); private ringE = el('i', 'way-o'); private fillOn: Flag; private leftOn: Flag; private goneOn: Flag; private ringOn: Flag; private hotOn: Flag; private nailOn: Flag; private filled = -1; private ringed = -1;
  /** What the car says about the turn on the sign. The lessons read it as well. */ readonly say = noSay();
  /** By hand: does the speed fit? The lessons read it as well. */ get fit(): Fit { return this.on.on && this.byHand ? this.pace.now : 'far'; } /** By hand: steer now. */ get turnNow(): boolean { return this.on.on && this.byHand && this.beatOn.on; } private pace = new Fitting(); private byHand = false; private easeOn = new Flag(this.root, 'ease'); private beatOn = new Flag(this.root, 'beat');
  private then = el('div', 'way-b', svg('<svg viewBox="0 0 24 24"><path d="M17 22V14a4 4 0 0 0-4-4H6"/><path d="M10.500 4.500 5 10l5.500 5.500"/></svg>')); private thenT: Txt; private thenOn: Flag; private thenR: Flag; private thenHeld: Flag; private thenGot: Flag; private thenSide = 0;
  constructor() {
    const w = el('b', 'way-w'), d = el('b', 'way-d'), n = el('span', 'way-n'), b = el('b'); this.then.append(b); this.root.append(el('div', 'way-f', this.fillE), this.ringE, this.s.c, el('div', 'way-t', el('div', 'way-m', el('div', 'way-r', w, d), n), this.then));
    this.word = new Txt(w); this.dist = new Txt(d); this.name = new Txt(n); this.thenT = new Txt(b); const f = (c: string) => new Flag(this.root, c); this.on = f('on'); this.turn = f('back'); this.bendOn = f('turns'); this.nowOn = f('now'); this.lostOn = f('missed'); this.askOn = f('asked'); this.armedOn = f('armed'); this.gotOn = f('got'); this.longOn = f('long'); this.slowOn = f('slow'); this.farOn = f('far'); this.freshOn = f('fresh'); this.fillOn = f('fills'); this.leftOn = f('toleft'); this.goneOn = f('gone'); this.ringOn = f('ring'); this.hotOn = f('hot'); this.nailOn = f('nailed'); this.thenOn = f('bends'); this.numOn = new Flag(d, 'off'); this.nameOn = new Flag(n, 'show'); this.thenR = new Flag(this.then, 'right'); this.thenHeld = new Flag(this.then, 'held'); this.thenGot = new Flag(this.then, 'got');
  }
  resize(w: number): void { this.w = w; this.drawn = ''; }
  get visible(): boolean { return this.on.on; }
  /** The moment for the perfect drift is now, and the sign says so. */ get hot(): boolean { return this.on.on && this.slideNow; } private slideNow = false; /** The ring for the button: 1 = just appeared, 0 = shut, -1 = none. */ get ringLeft(): number { return this.on.on ? this.ringed : -1; }
  hide(): void { if (this.on.on) this.pace = new Fitting(); this.on.set(false); this.hotOn.set(false); this.slideNow = false; this.beatOn.set(false); signOf(undefined, null, 0, false, this.say); this.inside = this.over = false; this.last = 1e9; this.side = 0; this.g = 'up'; }

  /** By hand: beside the road, or already in the crossing with a wall where the street should be. Then nobody is told to hold the thumb over, and there is no tick. Looks ten times a second, and only close to a corner. */ private shut = false; private lookT = 0; /** For the lessons. */ get blocked(): boolean { return this.shut; }
  private closed(g: Game, T: Bend, dt: number): boolean {
    const P = g.vehicles.player, R = g.modes?.view?.road; if ((this.lookT -= dt) > 0) return this.shut; this.lookT = 0.1; if (R && Math.abs(R.side) > R.half + 2 && !g.world?.nearestLane?.(P.pos, 4) /* the other half of a wide street is road as well */) return (this.shut = true); this.shut = false; const to = (T as { to?: number }).to; if (T.dist > 3 || to === undefined || T.x === undefined || T.z === undefined || !g.physics?.ray) return false;
    const h = to - T.angle, on = -(T.x - P.pos.x) * Math.sin(h) - (T.z - P.pos.z) * Math.cos(h), half = (T as { half?: number }).half ?? 8; if (on > half * 0.7) return false; /* the crossing is still ahead: the house there is the corner it has to go round */ const w = g.physics.ray({ x: P.pos.x, y: P.pos.y + 1.2, z: P.pos.z }, { x: -Math.sin(to), y: 0, z: -Math.cos(to) }, 11, Layer.WORLD, P.body); return (this.shut = !!w && w.normal.y < 0.6);
  }
  update(g: Game, dt: number, W: Way): void {
    const P = g.vehicles.player, me = P.pos, aim = W.aim ?? W.to, mph = g.settings.v.units === 'mph', T0 = W.turn, id = W.id ?? 0; this.t += dt; const first = this.on.set(true); if (first) this.a = bearing(g, aim);
    if (id !== this.key || W.look !== this.look) { this.key = id; this.look = W.look; if (!first) anim(this.root, [{ transform: 'translateX(-50%) scale(1.08)' }, { transform: 'translateX(-50%) scale(1)' }], 220); }
    // --- which sign. A bend is over the moment the car points down the new street, whatever the rules still say: then the next one counts
    const hand = (this.byHand = !g.settings.v.autoDrive); if (!hand || !W.turn) this.shut = false; let glyph: Glyph = 'up', side = 0, metres = -1, now = false, brake = false; let b = bearing(g, aim); const wide = Math.abs(b), head = Math.atan2(P.fwd.x, P.fwd.z);
    let T = T0; if (T && T.dist < 3) { if (!this.inside) { this.inside = true; this.h0 = head; this.over = false; } const r = Math.abs(Math.atan2(Math.sin(head - this.h0), Math.cos(head - this.h0))); if (r > Math.max(0.35, this.sharp - 0.4)) this.over = true; } else this.inside = this.over = false;
    let N = W.turn2; if (T && this.over) { T = N && N.dist > 3 ? N : null; N = null; }
    if (W.wrong || W.around) glyph = 'uturn'; else if (W.needle) glyph = 'needle';
    else if (T && T.dist < NEAR) {
      glyph = 'bend'; side = T.angle > 0 ? -1 : 1; metres = T.dist; const fresh = this.g !== 'bend' || side !== this.side || T.dist > this.last + 12; this.sharp = fresh ? Math.abs(T.angle) : Math.max(this.sharp, Math.abs(T.angle)); this.last = T.dist;
      const near = this.inside || T.dist < nowAt(P.speed, (T as { half?: number }).half, gateOf(T, me), g.modes?.view?.mode !== 'race'); if (hand) { this.closed(g, T, dt); now = near && !this.shut; } else { const st = step(T.dist, P.speed, T.vc, this.slowOn.on && !fresh, !!(P as unknown as { help?: number }).help); now = st === 2; brake = st === 1 && !W.self; }   // turning early is safe: the car waits for the corner by itself
    } else if (T0 === undefined) glyph = 'needle';
    else if (W.around === false) { if (wide > (this.g === 'needle' ? 0.7 : 0.87)) glyph = 'needle'; }   // the way does not begin where the car is looking: a needle, along the way (the rules say when the place itself is in sight)
    else if (wide > (this.g === 'uturn' ? 1.9 : 2.3)) glyph = 'uturn';                                                      // facing the other way
    else if (wide > (this.g === 'bend' && this.last > 1e8 ? 0.6 : 0.95)) { glyph = 'bend'; side = b < 0 ? -1 : 1; this.sharp = wide; }   // standing at a crossing: the way is there, but no metres to count
    if (metres < 0) this.last = 1e9;
    // What stands on order is known by the car alone. The sign asks it about the very turn that is on the plate, so the next one can never borrow the green of the last.
    const K = (P as unknown as { corner?: Corner }).corner, helps = !hand && !!(P as unknown as { help?: number }).help, shown = glyph === 'bend' && metres >= 0 ? T : null, Y = signOf(K, shown, P.speed, helps, this.say), fit: Fit = !hand ? 'far' : this.pace.step(dt, shown, P, N as Bend | null, this.inside && !this.over), got = Y.got || (fit === 'fits' && !this.shut), bides = Y.got && !Y.turning; if (hand) brake = fit === 'brake'; else if (Y.turning && metres < 25) { now = true; brake = false; } else if ((bides && metres > 9) || Y.lost || (helps && metres > 14 + P.speed * 0.25)) now = false; /* NOW is when it turns, not before. Until there is really a street to turn into, the sign has metres on it: LEFT NOW beside a long wall is a lie (Ida) */
    const lapse = Y.lost && !Y.turning; if (lapse) this.saidT = this.t; const soon = Y.early && !!W.ring /* without the ring nothing shows when it is time */ && !Y.turning && this.t - this.saidT > 2 /* one message at a time */, slide = (this.slideNow = Y.hot && !!W.ring && !lapse), hot = slide && !hand /* by hand LEFT NOW comes first: whoever does not drift has to turn in at the usual place */, ease = fit === 'ease', armed = ease || (Y.armed && !now && !brake && !lapse), ask = armed && Y.fill > 0; this.askOn.set(ask); this.armedOn.set(armed); this.gotOn.set(got); this.easeOn.set(ease); this.beatOn.set(hand && now); this.goneOn.set(lapse); this.hotOn.set(hot); this.nailOn.set(got && Y.slide === 2);
    { const f = (armed || now) && !got ? Math.round(Y.fill * 24) / 24 : 0; if (f !== this.filled) { this.filled = f; this.fillE.style.transform = `scaleX(${f})`; } this.fillOn.set(f > 0); this.leftOn.set(side < 0); const q = Y.ring >= 0 && !!W.ring && !lapse ? Math.round(Y.ring * 60) / 60 : -1; if (q !== this.ringed) { this.ringed = q; if (q >= 0) this.ringE.style.transform = `scale(${(1 + q * 0.42).toFixed(3)},${(1 + q * 1.1).toFixed(3)})`; } this.ringOn.set(q >= 0 && g.input?.device !== 'touch' /* one ring only: with a thumb it closes on the DRIFT button */); }
    if ((glyph !== this.g || side !== this.side) && !first) anim(this.root, [{ transform: 'translateX(-50%) scale(1.1)' }, { transform: 'translateX(-50%) scale(1)' }], 200); this.g = glyph; this.side = side;
    // --- the words
    const d = W.left ?? Math.hypot(W.to.x - me.x, W.to.z - me.z), lost = false, bend = glyph === 'bend';
    this.turn.set(!!W.wrong); this.lostOn.set(lost); this.bendOn.set(bend); this.nowOn.set(now && !hand); this.slowOn.set(brake); const news = bend && !now && !brake && !got && !lapse && !armed && metres > FAR; this.farOn.set(news);
    this.word.set(hot ? 'DRIFT!' : soon ? 'TOO EARLY' : lapse ? 'HOLD AGAIN' : lost ? 'MISSED' : brake && !(hand && now) ? 'BRAKE' : ease && !now ? 'EASE OFF' : bend ? (this.sharp > 1.95 ? 'SHARP\u00a0' : '') + (side < 0 ? 'LEFT' : 'RIGHT') + (now ? ' NOW' : bides && metres >= 0 ? ' IN' : '') : glyph === 'uturn' ? 'TURN ROUND' : ''); this.numOn.set(hot || lapse || now || (hand && bend && this.inside) || (brake && !hand) || (bend && metres < 0) || (glyph === 'uturn' && !lost)); this.dist.set(distanceText(lost ? W.missed!.left : bend ? Math.max(0, metres) : d, mph)); this.longOn.set(this.word.value.length > 10); { const how = glyph === 'uturn' && !lost ? W.how ?? '' : hand && slide && now ? 'OR DRIFT' : ''; const f = !how && !!W.fresh && !!W.name; this.freshOn.set(f); this.name.set(how || (f ? 'NEXT: ' : '') + (W.name ?? '')); this.nameOn.set(!!how || f || (!!W.name && !bend && glyph !== 'uturn')); }
    const two = bend && metres >= 0 && N && N.dist - metres < NEXT ? (N.angle > 0 ? -1 : 1) : 0; if (two !== this.thenSide) { this.thenSide = two; this.thenOn.set(two !== 0); this.thenR.set(two > 0); if (two) this.thenT.set(two < 0 ? 'THEN LEFT' : 'THEN RIGHT'); }
    { const on = two && K && helps && K.nheld > 0 && isTurn(K.nx, K.nz, K.ns, N!); this.thenHeld.set(!!on && K!.nheld < BOOK); this.thenGot.set(!!on && K!.nheld >= BOOK); } // held for the second corner while the car is still in the first: it is heard
    // --- the picture
    let e = b - this.a; e = Math.atan2(Math.sin(e), Math.cos(e)); this.a += e * Math.min(1, dt * 11); const angle = this.sharp < 0.95 ? 45 : this.sharp < 1.95 ? 90 : 135, dark = hot || (!lapse && !(hand && brake) && ((now && !hand) || armed || got)), red = !hot && (!!W.wrong || brake || lapse);
    const mark: Mark = hot ? '' : got ? 'tick' : ease ? 'ease' : hand && brake ? 'brake' : '', lean = glyph === 'up' && Math.abs(this.a) > 0.09 ? Math.max(-0.9, Math.min(0.9, this.a)) : 0, sig = `${glyph} ${glyph === 'needle' ? Math.round(this.a * 60) : bend ? side * angle : Math.round(lean * 30)} ${dark ? 1 : 0} ${red ? 1 : 0} ${this.look} ${news ? 1 : 0} ${mark} ${palVersion}`;
    if (sig !== this.drawn && this.w) { this.drawn = sig; this.s.fit(this.w, this.w); this.draw(glyph, side, angle, dark, red, news, lean, mark); }
  }
  /** An arrow head: the tip at x, y, pointing along dx, dy. Solid, with soft corners. */
  private head(x: CanvasRenderingContext2D, r: number, px: number, py: number, dx: number, dy: number, len = 0.56, half = 0.44): void {
    const bx = px - dx * len, by = py - dy * len; x.beginPath(); x.moveTo(px * r, py * r); x.lineTo((bx - dy * half) * r, (by + dx * half) * r); x.lineTo((bx + dy * half) * r, (by - dx * half) * r); x.closePath(); x.lineJoin = 'round'; x.lineWidth = r * 0.12; x.fill(); x.stroke();
  }
  private stem(x: CanvasRenderingContext2D, r: number, trace: () => void): void { x.lineWidth = r * 0.25; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); trace(); x.stroke(); }
  /** Everything in one colour. Bends are drawn for the right side and turned over for the left. */
  private shape(x: CanvasRenderingContext2D, k: Glyph, r: number, deg: number, c: string): void {
    x.strokeStyle = x.fillStyle = c; const S = Math.SQRT1_2, m = (a: number, b: number) => x.moveTo(a * r, b * r), l = (a: number, b: number) => x.lineTo(a * r, b * r), arc = (a: number, b: number, d: number, e: number, q: number) => x.arcTo(a * r, b * r, d * r, e * r, q * r);
    if (k === 'needle') { x.beginPath(); m(0, -0.74); l(0.5, 0.58); l(0, 0.3); l(-0.5, 0.58); x.closePath(); x.lineJoin = 'round'; x.lineWidth = r * 0.12; x.fill(); x.stroke(); return; }
    if (k === 'up') { this.stem(x, r, () => { m(0, 0.68); l(0, -0.3); }); this.head(x, r, 0, -0.78, 0, -1); return; }
    if (k === 'uturn') { this.stem(x, r, () => { m(0.4, 0.68); l(0.4, -0.22); x.arc(0.04 * r, -0.22 * r, 0.36 * r, 0, Math.PI, true); l(-0.32, 0.06); }); this.head(x, r, -0.32, 0.62, 0, 1); return; }
    if (deg === 45) { this.stem(x, r, () => { m(-0.24, 0.7); l(-0.24, 0.24); l(0.14, -0.14); }); this.head(x, r, 0.54, -0.54, S, -S); return; }
    if (deg === 90) { this.stem(x, r, () => { m(-0.42, 0.68); arc(-0.42, -0.22, 0.2, -0.22, 0.26); l(0.2, -0.22); }); this.head(x, r, 0.76, -0.22, 1, 0); return; }
    this.stem(x, r, () => { m(-0.48, 0.68); arc(-0.48, -0.52, -0.1, -0.52, 0.24); arc(-0.04, -0.52, 0.16, -0.3, 0.2); l(0.2, -0.22); }); this.head(x, r, 0.62, 0.2, S, S);
  }
  /** Shape as well as colour, in the lower corner of the arrow: a tick, a foot that comes up from the pedal, a brake disc with its pad. */
  private badge(x: CanvasRenderingContext2D, r: number, mark: Mark): void {
    const c = r * 0.62, s = r * 0.36, ring = mark === 'tick' ? pal.bank : mark === 'ease' ? SIGN : '#b8291e', ink = mark === 'tick' ? pal.bank : mark === 'ease' ? SIGN : '#fff', m = (a: number, b: number) => x.moveTo(c + a * s, c + b * s), l = (a: number, b: number) => x.lineTo(c + a * s, c + b * s);
    x.fillStyle = NIGHT; x.strokeStyle = ring; x.lineWidth = r * 0.16; x.beginPath(); x.arc(c, c, s, 0, TAU); x.stroke(); x.fill(); x.strokeStyle = ink; x.fillStyle = ink; x.lineWidth = r * 0.1; x.lineCap = x.lineJoin = 'round'; x.beginPath();
    if (mark === 'tick') { m(-0.42, 0.02); l(-0.08, 0.36); l(0.46, -0.32); } else if (mark === 'ease') { m(-0.42, 0.56); l(0.42, 0.56); m(0, 0.2); l(0, -0.5); m(-0.34, -0.18); l(0, -0.54); l(0.34, -0.18); } else { x.arc(c, c, s * 0.5, 0, TAU); m(0, -0.1); l(0, 0.1); }
    x.stroke();
  }
  private draw(k: Glyph, side: number, deg: number, dark: boolean, red: boolean, news: boolean, lean: number, mark: Mark): void {
    const x = this.s.begin(), W = this.w, r = W * 0.5, main = dark ? NIGHT : red ? '#ffffff' : this.look === 'site' ? pal.heat : '#ffffff'; x.translate(r, r); x.save();
    if (k === 'needle') { x.strokeStyle = 'rgba(255,255,255,.26)'; x.lineWidth = Math.max(1, r * 0.05); x.beginPath(); x.arc(0, 0, r * 0.94, 0, TAU); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.arc(0, -r * 0.94, r * 0.07, 0, TAU); x.fill(); x.rotate(this.a); } else if (lean) x.rotate(lean); else if (side < 0 && k === 'bend') x.scale(-1, 1);
    const q = k === 'needle' ? r * 0.8 : r * 0.92; this.shape(x, k, q, deg, news ? '#cfd2d8' : main); x.restore();
    if (mark) this.badge(x, r, mark);
    else if (this.look === 'finish' && k !== 'bend' && k !== 'uturn') { const s = r * 0.17, a = r * 0.34, b = r * 0.5; x.fillStyle = NIGHT; x.fillRect(a - s * 0.4, b - s * 0.4, s * 3.8, s * 2.8); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) & 1 ? rgba('#ffffff', 0.22) : '#fff'; x.fillRect(a + i * s, b + j * s, s, s); } }   // a little chequered flag: the finish
  }
}
