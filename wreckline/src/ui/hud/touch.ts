/**
 * Thumb controls. Each finger is followed by its own pointer id, so any number of fingers can do different things at once.
 * Steering: the stick appears under the thumb, only the sideways axis counts, and its base follows when the thumb goes too far, so changing direction is instant.
 * The right-hand buttons are one surface, its rules are in thumbs.ts: a thumb can roll from GAS to FIRE or BRAKE, or rest between GAS and DRIFT and hold both.
 *   GAS     the big one. Three looks: up (dark glass), GAS (lit), TURBO (full colour, a flame). The ring round it is the turbo that is left, in races three shots and outside them the slipstream. With "Automatic driving" it is TURBO alone.
 *   FIRE    above it: uses what is loaded (fire.ts), and goes on shooting while it is held
 */
import type { Game } from '../../core/contracts';
import '../css/pads.css';
import { Flag, anim, el, punch, sentence, svg } from '../dom';
import { icon } from '../icons';
import type { Layout } from '../layout';
import { at, rectOf } from '../stage';
import { tell, told } from '../words';
import { FireLook } from './fire';
import { PLACES, Thumbs, type Hold } from './thumbs';
import { Tilt } from './tilt';

interface Pad { id: Hold; root: HTMLElement; lbl: HTMLElement; ic: string; on: Flag }

/** Seconds of play after which the hands know the way. */ const QUIET = 20;
/** Thumb travel -1..1 to steering: gentle in the middle, full lock at the end. */
export const steerCurve = (x: number): number => { const a = Math.min(1, Math.abs(x)); return a < 0.03 ? 0 : Math.sign(x) * (0.32 * a + 0.68 * a * a); };

const SPOT = { x: 0, y: 0, r: 0 };
export class Touch {
  readonly root = el('div', 'touch'); readonly tilt = new Tilt();
  private zone = el('div', 't-zone'); private stick = el('div', 'stick'); private knob = el('div', 'knob'); private area = el('div', 't-area'); private face = el('div', 't-face');
  private arrows = el('div', 't-arrows'); private aL = el('div', 'pad arrow'); private aR = el('div', 'pad arrow');
  private sid = -1; private bx = 0; private kx = 0; private range = 62; private jump = 0; private steer = 0; private visible = false;
  /** Rings round the GAS button, where the thumb does not cover them: how much turbo there is (or three shots), and outside it the slipstream. */
  private ring = svg(`<svg class="pad-r" viewBox="0 0 100 100"><g class="r-one"><circle class="bg" cx="50" cy="50" r="45.500" pathLength="100"/><circle class="fg" cx="50" cy="50" r="45.500" pathLength="100" stroke-dasharray="0 200"/></g><g class="r-shots">${[0, 1, 2].map((i) => `<circle class="bg" cx="50" cy="50" r="45.500" pathLength="100" stroke-dasharray="29 200" transform="rotate(${i * 120 + 8} 50 50)"/><circle class="fg" cx="50" cy="50" r="45.500" pathLength="100" stroke-dasharray="0 200" transform="rotate(${i * 120 + 8} 50 50)"/>`).join('')}</g><circle class="slip" cx="50" cy="50" r="51.500" pathLength="100" stroke-dasharray="0 200"/></svg>`);
  private arcs = [...this.ring.querySelectorAll('.fg')]; private slipArc = this.ring.querySelector('.slip')!; private waits!: Flag; private ringE = el('i', 'pad-o'); private ringOn!: Flag; private ringQ = -1; /** The moment for the perfect drift, told by the sign (arrow.ts). */ hot!: Flag; private dash = [-1, -1, -1, -1, -1]; private ringCls = '';
  private actF: Flag; private L!: Layout; private arrowIds = new Map<number, number>(); private homeX = 0; private homeY = 0; private swap: 'none' | 'detonate' | 'reset' = 'none'; private more = el('small', 'pad-s'); private count = '';
  private pads = {} as Record<Hold, Pad>; private burnF: Flag; private emptyF: Flag; private fireGone: Flag; private fire: FireLook; /** "Empty" is on the button for this long. */ private dryT = 0; private dry = false; private burnt = false;
  /** Times each control was used; the lessons read it. */ used = { steer: 0, gas: 0, turbo: 0, drift: 0 }; /** Seconds the big button has been held in this run. */ gassed = 0;
  readonly thumbs = new Thumbs({
    gas: (d, t, slid) => { this.g.input.touchGas(d, t, slid || this.g.modes.view.phase !== 'play'); /* pumping at the lights to keep the needle in the green is no double tap */ if (d && !slid && this.g.modes.view.phase === 'intro') this.g.input.press('confirm'); /* and it skips the opening shot */ if (d) { this.used.gas++; if (this.g.input.pedal === 'turbo') { this.used.turbo++; if (this.dry) this.none(true); } } },
    hold: (id, d) => this.g.input.touchHold(id, d), pedal: () => (this.hands ? this.g.input.pedal : 'gas'),
    fire: (again) => { if (again && !(this.g.weapons as { repeats?: boolean } | undefined)?.repeats) return; /* only the launcher goes on shooting: what was picked up while the thumb lay here waits for a press of its own */ if (!again) punch(this.pads.fire.root.querySelector('.pwr-i')!, 0.8, 160); this.g.input.press('powerup'); },
    big: () => { if (this.swap === 'none') return; this.g.input.press(this.swap); this.g.haptics.pulse(0.5, 20); },
    felt: (id, d) => { this.pads[id].on.set(d); if (!d) return; if (id === 'drift') this.used.drift++; this.restR = 0; this.g.haptics.pulse(0.15, 10); },
  });

  constructor(private g: Game) {
    this.stick.append(el('i', 'st-l'), el('i', 'st-c'), icon('left', 'st-a'), icon('right', 'st-b'), this.knob);
    this.actF = new Flag(this.stick, 'act');
    for (const [id, ic, label] of [['drift', 'drift', 'Drift'], ['gas', 'gas', 'Gas'], ['brake', 'brake', 'Brake'], ['fire', '', '']] as const) {
      const lbl = el('span', '', label), root = id === 'fire' ? el('div', 'pad p-fire', el('i', 'pad-g')) : el('div', 'pad p-' + id, el('i', 'pad-g'), icon(ic), lbl); this.face.append(root); if (id === 'gas') root.append(this.more, this.ring); this.pads[id] = { id, root, lbl, ic, on: new Flag(root, 'down') };
    }
    const gas = this.pads.gas.root, drift = this.pads.drift.root; this.fire = new FireLook(this.pads.fire.root, 'Fire'); this.fireGone = new Flag(this.pads.fire.root, 'gone'); this.burnF = new Flag(gas, 'burn'); this.emptyF = new Flag(gas, 'empty');
    drift.append(this.ringE); this.ringOn = new Flag(drift, 'ring'); this.hot = new Flag(drift, 'hot'); this.waits = new Flag(gas, 'waits'); this.aL.append(icon('left')); this.aR.append(icon('right')); this.arrows.append(this.aL, this.aR);
    this.root.append(this.zone, this.stick, this.arrows, this.area, this.face);
    this.zone.addEventListener('pointerdown', this.down); this.zone.addEventListener('pointermove', this.move);
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.zone.addEventListener(n, this.up);
    this.area.addEventListener('pointerdown', (e) => { e.preventDefault(); const f = at(e); if (this.thumbs.down(e.pointerId, f.x, f.y, e.timeStamp)) cap(this.area, e); });
    this.area.addEventListener('pointermove', (e) => { if (this.thumbs.has(e.pointerId)) { const f = at(e); this.thumbs.move(e.pointerId, f.x, f.y, e.timeStamp); } });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.area.addEventListener(n, (e) => this.thumbs.up((e as PointerEvent).pointerId, n === 'pointerup' ? e.timeStamp : 0));
    const arrow = (e: PointerEvent) => { const m = rectOf(this.arrows); this.arrowIds.set(e.pointerId, at(e).x < m.left + m.width / 2 ? -1 : 1); this.arrowSum(); };
    this.arrows.addEventListener('pointerdown', (e) => { e.preventDefault(); cap(this.arrows, e); arrow(e); });
    this.arrows.addEventListener('pointermove', (e) => { if (this.arrowIds.has(e.pointerId)) arrow(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.arrows.addEventListener(n, (e) => { if (this.arrowIds.delete((e as PointerEvent).pointerId)) this.arrowSum(); });
    // anything that can swallow a pointerup must let go of the controls
    window.addEventListener('blur', () => this.release()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); });
  }
  /** Nobody but the thumb touches the pedals. */ private get hands(): boolean { return !this.g.settings.v.autoDrive; }

  layout(L: Layout): void {
    this.L = L; const u = L.u, s = this.g.settings.v, dir = L.lefty ? -1 : 1, edge = L.lefty ? L.l : L.w - L.r, H = L.h, T = this.thumbs;
    if (this.sid >= 0) this.jump = this.range; /* the page has another size: the thumb stays where it is, the stick moves under it */ this.range = 60 * u;
    // resting place of the stick
    { const x = Math.max((L.lefty ? L.r : L.l) + 96 * u, L.rim + 94 * u); this.homeX = L.lefty ? L.w - x : x; } this.homeY = H - Math.max(14 * u, L.b * 0.6) - 58 * u;
    this.root.className = `touch s-${s.steering}${L.lefty ? ' lefty' : ''}${this.visible ? ' on' : ''}${this.calmL.on ? ' calm-l' : ''}${this.calmR.on ? ' calm-r' : ''}`;
    if (this.sid < 0) this.put(this.homeX, this.homeY, 0);
    const bot = Math.max(10 * u, L.b * 0.55, L.rim - 5 * u); T.u = u; T.moved();
    for (const id of Object.keys(PLACES) as Hold[]) {
      const [dx, dy, r] = PLACES[id], p = T.pads[id], e = this.pads[id].root; p.r = r * u; p.x = edge - dir * dx * u; p.y = H - bot - dy * u;
      e.style.width = e.style.height = 2 * p.r + 'px'; e.style.transform = `translate(${(p.x - p.r).toFixed(1)}px,${(p.y - p.r).toFixed(1)}px)`;
    }
    this.face_(); const aw = 168 * u; this.arrows.style.transform = `translate(${(L.lefty ? L.w - L.r - aw - 6 * u : L.l + 6 * u).toFixed(1)}px,${(H - bot - 86 * u).toFixed(1)}px)`;
  }
  /** Where a thumb goes for this control, for the lessons (ui/teach.ts): px on the screen, r = how far it travels or how big it is. */
  spot(id: 'stick' | 'left' | 'right' | Hold): { x: number; y: number; r: number } | null {
    const S = SPOT, u = this.L.u; if (id === 'stick') { S.x = this.sid >= 0 ? this.bx : this.homeX; S.y = this.sid >= 0 ? this.homeYNow : this.homeY; S.r = this.range; return S; }
    if (id !== 'left' && id !== 'right') { const p = this.thumbs.pads[id]; if (!p.use) return null; S.x = p.x; S.y = p.y; S.r = p.r; return S; }
    const b = rectOf(id === 'left' ? this.aL : this.aR); S.x = b.left + b.width / 2; S.y = b.top + b.height / 2; S.r = 30 * u; return S;
  }
  /** The ring for the perfect drift closes on the DRIFT button: 1 = just appeared, 0 = shut: press, -1 = none (ui/teach.ts). */
  closing(q: number): void { if (q === this.ringQ) return; this.ringQ = q; this.ringOn.set(q >= 0); if (q >= 0) this.ringE.style.transform = `scale(${(1 + q * 0.6).toFixed(3)})`; }
  /** Settings that move the controls. The UI calls layout() when this changes. */
  get key(): string { const s = this.g.settings.v; return s.steering + s.autoDrive + s.leftHanded; }

  setVisible(on: boolean): void { if (on === this.visible) return; this.visible = on; this.root.classList.toggle('on', on); if (!on) this.release(); }
  release(): void {
    this.sid = -1; this.jump = 0; this.arrowIds.clear(); this.thumbs.release();
    this.aL.classList.remove('down'); this.aR.classList.remove('down');
    this.send(0); this.actF.set(false); if (this.L) this.put(this.homeX, this.homeY, 0);
  }
  /** Word and picture of the big button. */ private look = '';
  private face_(): void {
    const w = this.swap, turbo = !this.hands || this.burnF.on || this.g.input.pedal === 'turbo', k = w !== 'none' ? w : turbo ? 'turbo' : 'gas'; if (k === this.look) return; this.look = k; const p = this.pads.gas;
    p.lbl.textContent = k === 'gas' ? 'Gas' : k === 'turbo' ? 'Turbo' : k === 'reset' ? 'Reset' : 'Detonate'; p.root.querySelector('.ic')!.replaceWith(icon(k === 'gas' ? 'gas' : k === 'turbo' ? 'flame' : k === 'reset' ? 'reset' : 'burst')); p.root.classList.toggle('is-turbo', k === 'turbo');
  }
  /** There is no turbo. Said loudly after a double tap, quietly when a burn has used it up. */
  private none(loud: boolean): void { this.dryT = 0.8; if (!loud) return; anim(this.ring, [{ opacity: 0.1 }, { opacity: 1 }], 260); this.g.haptics.pulse(0.3, 15); try { this.g.audio.play('turbo_dry', { vol: 0.8 }); } catch { /* sound is optional */ } }
  update(dt = 1 / 60): void {
    const s = this.g.settings.v, P = this.g.vehicles.player, T = this.thumbs, hands = this.hands;
    if (!this.visible) return; T.step(dt);
    if (s.steering === 'tilt') { this.tilt.check(); if (this.tilt.state === 'on') { const v = this.tilt.value(s.tiltSense); this.send(v); this.put(this.homeX, this.homeY, v); } }
    // GAS is useless in a wreck, so the button becomes the thing you need
    const V = this.g.modes.view, C = V.crash, R = V.race, w: typeof this.swap = C?.phase === 'crash' ? 'detonate' : !P.wrecked ? 'none' : V.mode === 'pileup' && !C ? 'detonate' : C ? 'none' : P.wreckTime > 0.5 ? 'reset' : 'none', b = this.pads.gas; this.rest(dt, V.phase !== 'play' || P.wrecked || (!!C && C.phase !== 'cruise'));
    const armed = this.fire.update(this.g, dt) && !P.wrecked && (!C || C.phase === 'cruise') && V.phase !== 'intro'; /* a duel with nothing in the pocket has no FIRE */ this.fireGone.set(!armed); T.show('fire', armed); if (T.gasOn && !P.wrecked && V.phase === 'play') this.gassed += dt;
    if (w !== this.swap) {
      this.swap = w; this.count = ''; b.root.classList.remove('is-detonate', 'is-reset', 'wait'); this.more.textContent = ''; if (w !== 'none') b.root.classList.add('is-' + w); this.face_(); T.show('brake', w !== 'detonate'); T.change(w !== 'none');
      const d = this.pads.drift, slow = !!C && w === 'detonate'; this.pads.brake.root.classList.toggle('gone', w === 'detonate'); d.lbl.textContent = slow ? 'Slow' : 'Drift'; d.root.querySelector('.ic')!.replaceWith(icon(slow ? 'clock' : 'drift'));   // time bends while the wreck flies
    }
    if (w === 'detonate') {                                         // counts the wrecks that are still needed, then lights up
      const D = C?.detonator, have = D ? D.have / Math.max(1, D.need) : (this.g.modes as { rules?: { pileup?: { charge?: number } } }).rules?.pileup?.charge ?? 1, ready = D ? D.ready : have >= 1, t = ready ? 'BOOM' : D ? `${Math.max(1, D.need - D.have)} MORE` : 'WAIT';
      if (t !== this.count) { this.count = t; b.lbl.textContent = sentence(t); this.look = ''; this.more.textContent = !D || ready ? '' : D.need - D.have === 1 ? 'car' : 'cars'; b.root.classList.toggle('wait', !ready); if (ready) { punch(b.root.querySelector('.pad-g')!, 1.5, 300); this.g.haptics.pulse(0.7, 50); } } this.arc(0, ready ? 1 : have, 100); this.rings('one');
    } else if (R) { for (let i = 0; i < 3; i++) this.arc(1 + i, i < R.shots ? 1 : i === R.shots ? (R.burning > 0 ? R.burning : R.shotFill * 0.999) : 0, 29); this.arc(4, R.slipReady > 0 ? R.slipReady / 4 : R.slip, 100); this.rings('shots' + (R.slipReady > 0 ? ' free' : '') + (R.shotsMax < 3 ? ' few' : ''));
    } else { this.arc(0, P.boost / Math.max(1, P.boostMax), 100); this.rings('one'); }
    const burn = P.boosting || (R?.burning ?? 0) > 0; this.dry = R ? R.shots < 1 && !burn && R.slipReady <= 0 : P.boost <= 0.05 && !burn; this.emptyF.set(this.dry && !hands); this.burnF.set(burn);
    if (burn !== this.burnt) { this.burnt = burn; if (burn && hands && this.g.input.pedal === 'turbo') tell(this.g, told(this.g, 'turbo1') ? 'turbo2' : 'turbo1'); else if (!burn && hands && this.dry && b.on.on) this.none(false); }
    if (this.dryT > 0) this.dryT -= dt;
    if (w === 'none') { this.face_(); const line = hands ? (this.dryT > 0 ? 'Empty' : this.look === 'gas' && !this.dry && V.phase === 'play' && !told(this.g, 'turbo2') ? '2x = turbo' : '') : this.dry ? 'empty' : ''; if (line !== this.said) { this.said = line; this.more.textContent = line; } /* a button that does nothing says why */ } else this.said = '';
    const K = (P as { corner?: { lift?: boolean; cut?: boolean } }).corner; this.waits.set(!hands && (!!K?.lift || !!K?.cut) && b.on.on && w === 'none' && !burn); // Automatic driving: held, but the corner needs the brakes first (vehicle/vehicles.ts pedals)
  }
  private said = '';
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
    this.sid = e.pointerId; this.jump = 0; cap(this.zone, e);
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
  private move = (e: PointerEvent): void => {
    if (e.pointerId !== this.sid) return; const x = at(e).x;
    if (this.jump) { const sense = Math.max(0.3, this.g.settings.v.steerSense); this.bx = x - ((this.kx - this.bx) / (this.jump / sense)) * (this.range / sense); this.homeYNow = Math.min(this.homeYNow, this.L.h - 40 * this.L.u); this.jump = 0; } // the same steering as before the page changed
    this.steerTo(x);
  };
  private up = (e: Event): void => {
    if ((e as PointerEvent).pointerId !== this.sid) return;
    this.sid = -1; this.actF.set(false); this.send(0); this.put(this.homeX, this.homeY, 0);
  };
  // ---------------------------------------------------------------- calm
  /** Seconds of play in this run, and since each hand last touched its side. After QUIET seconds a side that rests steps back (css: calm-l, calm-r); a thumb that only holds GAS rests as well. Never in a crash, a wreck or a menu. */
  private played = 0; private restL = 0; private restR = 0; private calmL = new Flag(this.root, 'calm-l'); private calmR = new Flag(this.root, 'calm-r');
  /** The right side has stepped back: LIGHTS goes with it. */ get calm(): boolean { return this.calmR.on; }
  fresh(): void { this.played = this.restL = this.restR = this.gassed = 0; this.used = { steer: 0, gas: 0, turbo: 0, drift: 0 }; }
  private rest(dt: number, busy: boolean): void {
    const p = this.thumbs.pads; if (busy) { this.restL = this.restR = 0; } else { this.played += dt; this.restL = this.sid >= 0 || this.arrowIds.size ? 0 : this.restL + dt; this.restR = p.drift.n + p.brake.n + p.fire.n ? 0 : this.restR + dt; }
    const on = this.played > QUIET, S = this.g.settings.v.steering; this.calmL.set(on && (S === 'tilt' || this.restL > 1.2)); this.calmR.set(on && this.restR > 1.2);
  }
  private arrowSum(): void { let s = 0; for (const v of this.arrowIds.values()) s += v; s = Math.sign(s); this.aL.classList.toggle('down', s < 0); this.aR.classList.toggle('down', s > 0); this.send(s); if (s) this.used.steer++; }
}
function cap(t: HTMLElement, e: PointerEvent): void { try { t.setPointerCapture(e.pointerId); } catch { /* synthetic events in tests have no live pointer */ } }
