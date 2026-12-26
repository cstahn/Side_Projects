/**
 * Thumb controls. Each finger is followed by its own pointer id, so any number of fingers can do different things at once.
 * Steering: the stick appears under the thumb, only the sideways axis counts, and its base follows when the thumb goes too far,
 * so changing direction is instant. The right-hand buttons are one surface: a thumb can roll from DRIFT to BOOST, or rest between them and hold both.
 */
import type { Game } from '../../core/contracts';
import { Flag, el, punch, sentence, svg } from '../dom';
import { icon } from '../icons';
import type { Layout } from '../layout';
import { at, rectOf } from '../stage';
import { Tilt } from './tilt';

type Hold = 'boost' | 'drift' | 'brake' | 'gas';
interface Pad { id: Hold; root: HTMLElement; lbl: HTMLElement; x: number; y: number; r: number; on: Flag; use: boolean; n: number }

/** Seconds of play after which the hands know the way. */ const QUIET = 20;
/** Thumb travel -1..1 to steering: gentle in the middle, full lock at the end. */
export const steerCurve = (x: number): number => { const a = Math.min(1, Math.abs(x)); return a < 0.03 ? 0 : Math.sign(x) * (0.32 * a + 0.68 * a * a); };

const SPOT = { x: 0, y: 0, r: 0 };
export class Touch {
  readonly root = el('div', 'touch'); readonly tilt = new Tilt();
  private zone = el('div', 't-zone'); private stick = el('div', 'stick'); private knob = el('div', 'knob'); private pads: Pad[] = []; private area = el('div', 't-area'); private face = el('div', 't-face');
  private arrows = el('div', 't-arrows'); private aL = el('div', 'pad arrow'); private aR = el('div', 'pad arrow');
  private sid = -1; private bx = 0; private kx = 0; private range = 62; private steer = 0; private held = new Map<number, Set<Hold>>(); private visible = false;
  /** Rings round the BOOST button, where the thumb does not cover them: how much there is (or three nitro shots), and outside it the slipstream. */
  private ring = svg(`<svg class="pad-r" viewBox="0 0 100 100"><g class="r-one"><circle class="bg" cx="50" cy="50" r="45.500" pathLength="100"/><circle class="fg" cx="50" cy="50" r="45.500" pathLength="100" stroke-dasharray="0 200"/></g><g class="r-shots">${[0, 1, 2].map((i) => `<circle class="bg" cx="50" cy="50" r="45.500" pathLength="100" stroke-dasharray="29 200" transform="rotate(${i * 120 + 8} 50 50)"/><circle class="fg" cx="50" cy="50" r="45.500" pathLength="100" stroke-dasharray="0 200" transform="rotate(${i * 120 + 8} 50 50)"/>`).join('')}</g><circle class="slip" cx="50" cy="50" r="51.500" pathLength="100" stroke-dasharray="0 200"/></svg>`);
  private arcs = [...this.ring.querySelectorAll('.fg')]; private slipArc = this.ring.querySelector('.slip')!; private waits!: Flag; private ringE = el('i', 'pad-o'); private ringOn!: Flag; private ringQ = -1; /** The moment for the perfect drift, told by the sign (arrow.ts). */ hot!: Flag; private dash = [-1, -1, -1, -1, -1]; private ringCls = '';
  private actF: Flag; private L!: Layout; private arrowIds = new Map<number, number>(); private homeX = 0; private homeY = 0; private swap: 'none' | 'detonate' | 'reset' = 'none'; private more = el('small', 'pad-s'); private skey = ''; private count = '';
  /** True while the thumb is on the stick (first-run hints use it). */ used = { steer: 0, boost: 0, drift: 0 };

  constructor(private g: Game) {
    this.stick.append(el('i', 'st-l'), el('i', 'st-c'), icon('left', 'st-a'), icon('right', 'st-b'), this.knob);
    this.actF = new Flag(this.stick, 'act');
    for (const [id, ic, label] of [['drift', 'drift', 'DRIFT'], ['boost', 'boost', 'BOOST'], ['brake', 'brake', 'BRAKE'], ['gas', 'gas', 'GAS']] as const) {
      const lbl = el('span', '', label), root = el('div', 'pad p-' + id, el('i', 'pad-g'), icon(ic), lbl); this.face.append(root);
      if (id === 'boost') root.append(this.more, this.ring);
      this.pads.push({ id, root, lbl, x: 0, y: 0, r: 40, on: new Flag(root, 'down'), use: true, n: 0 });
    }
    this.pads[0].root.append(this.ringE); this.ringOn = new Flag(this.pads[0].root, 'ring'); this.hot = new Flag(this.pads[0].root, 'hot'); this.waits = new Flag(this.pads[1].root, 'waits'); this.aL.append(icon('left')); this.aR.append(icon('right')); this.arrows.append(this.aL, this.aR);
    this.root.append(this.zone, this.stick, this.arrows, this.area, this.face);
    this.zone.addEventListener('pointerdown', this.down); this.zone.addEventListener('pointermove', this.move);
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.zone.addEventListener(n, this.up);
    this.area.addEventListener('pointerdown', this.pDown); this.area.addEventListener('pointermove', this.pMove);
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.area.addEventListener(n, this.pUp);
    const arrow = (e: PointerEvent) => { const m = rectOf(this.arrows); this.arrowIds.set(e.pointerId, at(e).x < m.left + m.width / 2 ? -1 : 1); this.arrowSum(); };
    this.arrows.addEventListener('pointerdown', (e) => { e.preventDefault(); cap(this.arrows, e); arrow(e); });
    this.arrows.addEventListener('pointermove', (e) => { if (this.arrowIds.has(e.pointerId)) arrow(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.arrows.addEventListener(n, (e) => { if (this.arrowIds.delete((e as PointerEvent).pointerId)) this.arrowSum(); });
    // anything that can swallow a pointerup must let go of the controls
    window.addEventListener('blur', () => this.release()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); });
  }

  layout(L: Layout): void {
    this.L = L; const u = L.u, s = this.g.settings.v, dir = L.lefty ? -1 : 1, edge = L.lefty ? L.l : L.w - L.r, H = L.h;
    this.range = 60 * u;
    // resting place of the stick
    { const x = Math.max((L.lefty ? L.r : L.l) + 96 * u, L.rim + 94 * u); this.homeX = L.lefty ? L.w - x : x; } this.homeY = H - Math.max(14 * u, L.b * 0.6) - 58 * u;
    this.root.className = `touch s-${s.steering}${L.lefty ? ' lefty' : ''}${this.visible ? ' on' : ''}${this.calmL.on ? ' calm-l' : ''}${this.calmR.on ? ' calm-r' : ''}`;
    if (this.sid < 0) this.put(this.homeX, this.homeY, 0);
    const bot = Math.max(10 * u, L.b * 0.55, L.rim - 5 * u), put = (p: Pad, dx: number, dy: number, r: number) => {
      p.use = true; p.r = r * u; p.x = edge - dir * dx * u; p.y = H - bot - dy * u;
      p.root.style.width = p.root.style.height = 2 * p.r + 'px'; p.root.style.transform = `translate(${(p.x - p.r).toFixed(1)}px,${(p.y - p.r).toFixed(1)}px)`; p.root.classList.remove('off');
    };
    const [drift, boost, brake, gas] = this.pads;
    for (const p of this.pads) { p.use = false; p.root.classList.add('off'); }
    if (s.autoDrive) { put(boost, 52, 53, 45); put(drift, 137, 41, 35); put(brake, 125, 108, 29); }   // BRAKE sits above DRIFT: the thumb rolls up from it
    else { put(gas, 48, 50, 42); put(boost, 48, 140, 36); put(drift, 130, 38, 33); put(brake, 124, 108, 28); }
    const aw = 168 * u; this.arrows.style.transform = `translate(${(L.lefty ? L.w - L.r - aw - 6 * u : L.l + 6 * u).toFixed(1)}px,${(H - bot - 86 * u).toFixed(1)}px)`;
  }
  /** Where a thumb goes for this control, for the lessons (ui/teach.ts): px on the screen, r = how far it travels or how big it is. */
  spot(id: 'stick' | 'drift' | 'left' | 'right'): { x: number; y: number; r: number } | null {
    const S = SPOT, u = this.L.u; if (id === 'stick') { S.x = this.sid >= 0 ? this.bx : this.homeX; S.y = this.sid >= 0 ? this.homeYNow : this.homeY; S.r = this.range; return S; }
    if (id === 'drift') { const p = this.pads[0]; if (!p.use) return null; S.x = p.x; S.y = p.y; S.r = p.r; return S; }
    const b = rectOf(id === 'left' ? this.aL : this.aR); S.x = b.left + b.width / 2; S.y = b.top + b.height / 2; S.r = 30 * u; return S;
  }
  /** The ring for the perfect drift closes on the DRIFT button: 1 = just appeared, 0 = shut: press, -1 = none (ui/teach.ts). */
  closing(q: number): void { if (q === this.ringQ) return; this.ringQ = q; this.ringOn.set(q >= 0); if (q >= 0) this.ringE.style.transform = `scale(${(1 + q * 0.6).toFixed(3)})`; }
  /** Settings that move the controls. The UI calls layout() when this changes. */
  get key(): string { const s = this.g.settings.v; return s.steering + s.autoDrive + s.leftHanded; }

  setVisible(on: boolean): void { if (on === this.visible) return; this.visible = on; this.root.classList.toggle('on', on); if (!on) this.release(); }
  release(): void {
    this.sid = -1; this.held.clear(); this.arrowIds.clear();
    for (const p of this.pads) if (p.n) { p.n = 0; p.on.set(false); this.g.input.touchHold(p.id, false); }
    this.aL.classList.remove('down'); this.aR.classList.remove('down');
    this.send(0); this.actF.set(false); if (this.L) this.put(this.homeX, this.homeY, 0);
  }
  update(dt = 1 / 60): void {
    const s = this.g.settings.v, P = this.g.vehicles.player;
    if (!this.visible) return;
    if (s.steering === 'tilt') { this.tilt.check(); if (this.tilt.state === 'on') { const v = this.tilt.value(s.tiltSense); this.send(v); this.put(this.homeX, this.homeY, v); } }
    // the BOOST button is useless in a wreck, so it becomes the thing you need
    const V = this.g.modes.view, C = V.crash, R = V.race, w: typeof this.swap = C?.phase === 'crash' ? 'detonate' : !P.wrecked ? 'none' : V.mode === 'pileup' && !C ? 'detonate' : C ? 'none' : P.wreckTime > 0.5 ? 'reset' : 'none', b = this.pads[1]; this.rest(dt, V.phase !== 'play' || P.wrecked || (!!C && C.phase !== 'cruise'));
    if (w !== this.swap) {
      this.swap = w; this.count = this.skey = ''; b.root.classList.remove('is-detonate', 'is-reset', 'wait'); this.more.textContent = ''; if (w !== 'none') b.root.classList.add('is-' + w);
      b.lbl.textContent = w === 'none' ? 'Boost' : w === 'reset' ? 'Reset' : 'Detonate'; b.root.querySelector('.ic')!.replaceWith(icon(w === 'none' ? 'boost' : w === 'detonate' ? 'burst' : 'reset'));
      const d = this.pads[0], slow = !!C && w === 'detonate'; this.pads[2].root.classList.toggle('gone', w === 'detonate'); d.lbl.textContent = slow ? 'Slow' : 'Drift'; d.root.querySelector('.ic')!.replaceWith(icon(slow ? 'clock' : 'drift'));   // time bends while the wreck flies
    }
    if (w === 'detonate') {                                         // counts the wrecks that are still needed, then lights up
      const D = C?.detonator, have = D ? D.have / Math.max(1, D.need) : (this.g.modes as { rules?: { pileup?: { charge?: number } } }).rules?.pileup?.charge ?? 1, ready = D ? D.ready : have >= 1, t = ready ? 'BOOM' : D ? `${Math.max(1, D.need - D.have)} MORE` : 'WAIT';
      if (t !== this.count) { this.count = t; b.lbl.textContent = sentence(t); this.more.textContent = !D || ready ? '' : D.need - D.have === 1 ? 'car' : 'cars'; b.root.classList.toggle('wait', !ready); if (ready) { punch(b.root.querySelector('.pad-g')!, 1.5, 300); this.g.haptics.pulse(0.7, 50); } } this.arc(0, ready ? 1 : have, 100); this.rings('one');
    } else if (R) { for (let i = 0; i < 3; i++) this.arc(1 + i, i < R.shots ? 1 : i === R.shots ? (R.burning > 0 ? R.burning : R.shotFill * 0.999) : 0, 29); this.arc(4, R.slipReady > 0 ? R.slipReady / 4 : R.slip, 100); this.rings('shots' + (R.slipReady > 0 ? ' free' : '') + (R.shotsMax < 3 ? ' few' : ''));
    } else { this.arc(0, P.boost / Math.max(1, P.boostMax), 100); this.rings('one'); }
    const burn = P.boosting || (R?.burning ?? 0) > 0, empty = R ? R.shots < 1 && !burn && R.slipReady <= 0 : P.boost < 0.03, k = empty ? 'e' : burn ? 'b' : 'n';
    if (k !== this.skey) { this.skey = k; b.root.classList.toggle('empty', empty); if (w === 'none') this.more.textContent = empty ? 'empty' : ''; /* a button that does nothing says why */ b.root.classList.toggle('burn', burn); }
    const K = (P as { corner?: { lift?: boolean; cut?: boolean } }).corner; this.waits.set((!!K?.lift || !!K?.cut) && b.n > 0 && w === 'none' && !burn); // held, but the corner needs the brakes first (vehicle/vehicles.ts pedals)
  }
  /** Ring part i, 0..1, written in steps of one percent. */
  private arc(i: number, f: number, len: number): void { const q = Math.round(Math.min(1, Math.max(0, f)) * 100); if (q === this.dash[i]) return; this.dash[i] = q; (i < 4 ? this.arcs[i] : this.slipArc).setAttribute('stroke-dasharray', `${(q * len) / 100} 200`); if (i > 0 && i < 4) this.arcs[i].classList.toggle('full', q === 100); }
  private rings(c: string): void { if (c !== this.ringCls) { this.ringCls = c; this.ring.setAttribute('class', 'pad-r ' + c); } }

  // ---------------------------------------------------------------- steering
  private send(v: number): void { if (v !== this.steer) { this.steer = v; this.g.input.touchSteer(v); } }
  private put(x: number, y: number, v: number): void {
    this.stick.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; this.knob.style.transform = `translateX(${(v * this.range).toFixed(1)}px)`;
  }
  private down = (e: PointerEvent): void => {
    e.preventDefault(); if (this.sid >= 0 || this.g.settings.v.steering !== 'thumb') return;
    this.sid = e.pointerId; cap(this.zone, e);
    const L = this.L, m = this.range + 34 * L.u, f = at(e);
    this.bx = Math.min(L.w - L.r * 0.4 - m, Math.max(L.l * 0.4 + m, f.x)); this.kx = f.x;
    const y = Math.min(L.h - 40 * L.u, Math.max(L.h - 92 * L.u, f.y)); this.homeYNow = y;   // only sideways counts, so the picture of the stick stays low and never lies on the list
    this.actF.set(true); this.steerTo(f.x); this.used.steer++;
  };
  private homeYNow = 0;
  private steerTo(x: number): void {
    const sense = Math.max(0.3, this.g.settings.v.steerSense), R = this.range / sense; this.kx = x;
    let d = x - this.bx; if (d > R) { this.bx = x - R; d = R; } else if (d < -R) { this.bx = x + R; d = -R; }   // the base follows the thumb
    const t = d / R; this.put(this.bx, this.homeYNow, t); this.send(steerCurve(t));
  }
  private move = (e: PointerEvent): void => { if (e.pointerId === this.sid) this.steerTo(at(e).x); };
  private up = (e: Event): void => {
    if ((e as PointerEvent).pointerId !== this.sid) return;
    this.sid = -1; this.actF.set(false); this.send(0); this.put(this.homeX, this.homeY, 0);
  };
  // ---------------------------------------------------------------- calm
  /** Seconds of play in this run, and since each hand last touched its side. After QUIET seconds a side that rests steps back (css: calm-l, calm-r). Never in a crash, a wreck or a menu. */
  private played = 0; private restL = 0; private restR = 0; private calmL = new Flag(this.root, 'calm-l'); private calmR = new Flag(this.root, 'calm-r');
  /** The right side has stepped back: LIGHTS goes with it. */ get calm(): boolean { return this.calmR.on; }
  fresh(): void { this.played = this.restL = this.restR = 0; }
  private rest(dt: number, busy: boolean): void {
    if (busy) { this.restL = this.restR = 0; } else { this.played += dt; this.restL = this.sid >= 0 || this.arrowIds.size ? 0 : this.restL + dt; this.restR = this.held.size ? 0 : this.restR + dt; }
    const on = this.played > QUIET, S = this.g.settings.v.steering; this.calmL.set(on && (S === 'tilt' || this.restL > 1.2)); this.calmR.set(on && this.restR > 1.2);
  }
  private arrowSum(): void { let s = 0; for (const v of this.arrowIds.values()) s += v; s = Math.sign(s); this.aL.classList.toggle('down', s < 0); this.aR.classList.toggle('down', s > 0); this.send(s); if (s) this.used.steer++; }

  // ---------------------------------------------------------------- buttons
  private hit(x: number, y: number, was?: Set<Hold>): Set<Hold> {
    const s = new Set<Hold>(); let best: Pad | null = null, bd = 1e9;
    for (const p of this.pads) { if (!p.use || (p.id === 'brake' && this.swap === 'detonate')) continue; const c = Math.hypot(x - p.x, y - p.y), d = c / p.r; if (c - p.r < 10 * this.L.u) s.add(p.id); if (d < bd) { bd = d; best = p; } }
    if (s.has('brake') && (s.has('boost') || s.has('gas'))) { const b = this.pads[2], o = this.pads[s.has('boost') ? 1 : 3], closer = Math.hypot(x - b.x, y - b.y) / b.r < Math.hypot(x - o.x, y - o.y) / o.r; if (closer) { s.delete('boost'); s.delete('gas'); } else s.delete('brake'); }   // never brake and push at once
    if (!s.size && best && bd < 1.75) s.add(best.id);            // close enough counts
    if (!s.size && was) return was;                               // slid off the edge: keep holding
    return s;
  }
  private apply(id: number, next: Set<Hold> | null): void {
    const was = this.held.get(id); if (next) this.held.set(id, next); else this.held.delete(id);
    for (const p of this.pads) {
      const a = was?.has(p.id) ? 1 : 0, b = next?.has(p.id) ? 1 : 0; if (a === b) continue;
      const before = p.n > 0; p.n += b - a; const now = p.n > 0; if (before === now) continue;
      p.on.set(now);
      if (p.id === 'boost' && this.swap !== 'none' && now) { this.g.input.press(this.swap); this.g.haptics.pulse(0.5, 20); continue; }
      this.g.input.touchHold(p.id, now);
      if (now) { if (p.id === 'boost') this.used.boost++; if (p.id === 'drift') this.used.drift++; this.g.haptics.pulse(0.15, 10); }
    }
  }
  private pDown = (e: PointerEvent): void => { e.preventDefault(); const f = at(e), s = this.hit(f.x, f.y); if (!s.size) return; cap(this.area, e); this.apply(e.pointerId, s); };
  private pMove = (e: PointerEvent): void => {
    const was = this.held.get(e.pointerId); if (!was) return; const f = at(e), s = this.hit(f.x, f.y, was);
    if (s === was || (s.size === was.size && [...s].every((k) => was.has(k)))) return; this.apply(e.pointerId, s);
  };
  private pUp = (e: Event): void => { const id = (e as PointerEvent).pointerId; if (this.held.has(id)) this.apply(id, null); };
}
function cap(t: HTMLElement, e: PointerEvent): void { try { t.setPointerCapture(e.pointerId); } catch { /* synthetic events in tests have no live pointer */ } }
