/** Everything on screen while driving, apart from the thumb controls (touch.ts). */
import type { Game, InputAction } from '../../core/contracts';
import type { V3 } from '../../core/types';
import { Bar, Digits, Flag, Txt, anim, clock, commas, el, hex, ordinal, punch, short } from '../dom';
import { icon, powerIcon, powerKey } from '../icons';
import { DISTRICT } from '../palette';
import { svg } from '../dom';
import type { Layout } from '../layout';
import { Gauge } from './gauge';
import { MiniMap } from './mapview';
import { Markers } from './markers';
import { Pot } from './pot';

const KEYS: Record<'keyboard' | 'gamepad', Partial<Record<InputAction, string>>> = {
  keyboard: { bank: 'Q', mayhem: 'E', powerup: 'F', reset: 'R', pause: 'ESC', detonate: 'E' },
  gamepad: { bank: 'Y', mayhem: 'RB', powerup: 'LB', reset: 'VIEW', pause: 'MENU', detonate: 'RB' },
};
type Tone = 'good' | 'bad' | 'hot' | 'cool';
interface Row { root: HTMLElement; pl: Txt; nm: Txt; v: Txt; you: Flag; out: Flag; vis: Flag; id: number; y: number; c: number }

/** Car from above; each panel lights when it is loose or gone. Order: hood trunk doorL doorR bumperF bumperR and four wheels. */
const CARMAP = `<svg viewBox="0 0 30 58" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">
  <path data-p="1" d="M6 5Q15 1 24 5L24.5 8H5.5Z"/><path data-p="2" d="M6 53Q15 57 24 53L24.5 50H5.5Z"/>
  <path data-p="3" d="M6.5 9.5H23.5L22.5 19H7.5Z"/><path data-p="4" d="M7.5 42H22.5L23.5 48.5H6.5Z"/>
  <path data-p="5" d="M6 20.5L8.5 24V37L6 40Z"/><path data-p="6" d="M24 20.5L21.5 24V37L24 40Z"/>
  <path data-p="0" d="M9.5 24.5H20.5V36.5H9.5Z"/>
  <path data-p="10" d="M2.5 9.5H4.5V17H2.5Z"/><path data-p="11" d="M25.5 9.5H27.5V17H25.5Z"/><path data-p="12" d="M2.5 41H4.5V48.5H2.5Z"/><path data-p="13" d="M25.5 41H27.5V48.5H25.5Z"/></svg>`;

export class Hud {
  readonly root = el('div', 'hud');
  readonly gauge = new Gauge(); readonly map = new MiniMap(); readonly marks = new Markers(); readonly pot: Pot;
  readonly mapBtn = el('button', 'h-map'); readonly pauseBtn = el('button', 'sysbtn'); readonly resetBtn = el('button', 'sysbtn sys-reset'); readonly hornBtn = el('button', 'sysbtn sys-horn');
  readonly power = el('button', 'pwr'); readonly trig = el('button', 'trig');
  private L!: Layout;
  // race block
  private race = el('div', 'race'); private plBox = el('div', 'race-p'); private pl: Txt; private plO: Txt; private plN: Txt; private lap: Txt; private tm: Txt; private big: Txt;
  private raceOn: Flag; private placeOn: Flag; private bigOn: Flag; private bigHot: Flag; private lapOn: Flag; private lastPlace = 0;
  private obj = el('div', 'objective'); private objT: Txt; private objOn: Flag;
  private stand = el('div', 'stand'); private rows: Row[] = []; private standOn: Flag;
  // score
  private scoreBox = el('div', 'score'); private scoreLbl: Txt; private hornOn: Flag; private scoreNum = new Digits('score-num', 11); private shownScore = 0; private wantScore = 0; private held = 0;
  // task
  private task = el('div', 'task'); private tT: Txt; private tH: Txt; private tC: Txt; private tN: Txt; private tBar: Bar; private tOn: Flag; private tHot: Flag; private tNumOn: Flag;
  // power-up and set piece
  private pwIcon = el('div', 'pwr-i'); private pwName: Txt; private pwRing: SVGCircleElement; private pwId = ''; private pwOn: Flag; private pwLive: Flag; private pwDash = -1; private pwNew = 0; private pwNameOn!: Flag;
  private trName: Txt; private trOn: Flag; private trBig: Flag; private trCells: Flag[] = []; private trId = '';
  // damage
  private dmg = el('div', 'dmg'); private dmgOn: Flag; private dmgBad: Flag; private panels: { p: number; e: SVGElement; s: number }[] = []; private dmgBar: Bar;
  // centre
  private call = el('div', 'callout'); private cA: Txt; private cB: Txt; private callQ: { a: string; b: string; tone: Tone }[] = []; private callLeft = 0; private lastCall = ''; private lastCallAt = 0;
  private count = el('div', 'count'); private cntT: Txt; private cnt = -1; private wasCount = false; private countLeft = 0;
  private intro = el('div', 'intro'); private inA: Txt; private inB: Txt; private inC: Txt; private introOn: Flag;
  private hintBox = el('div', 'hint'); private hT: Txt; private hK = el('kbd'); private hKT: Txt; private hintOn: Flag;
  private toast = el('div', 'toast'); private tA: Txt; private tB: Txt; private tQ: { a: string; b: string; cls: string; ms: number }[] = []; private tLeft = 0;
  private perf = el('div', 'perf'); private pfA: Txt; private pfB: Txt; private perfOn: Flag; private pfc = el('canvas', 'perf-c'); private pfx = this.pfc.getContext('2d')!; private pfi = 0;
  private slow = 0; private wreckedF: Flag; private marksOn = new Flag(this.marks.root, 'on'); private scoreBig = new Flag(this.scoreBox, 'bill'); private device = '';
  /** Microseconds the whole interface needed, for the meter. */
  cost = 0;

  constructor(private g: Game) {
    const press = (a: InputAction) => { g.input.press(a); };
    this.pot = new Pot(() => press('bank'));
    // --- map
    this.mapBtn.append(this.map.s.c); this.mapBtn.setAttribute('aria-label', 'Open the map');
    // --- race block
    const p = el('b', 'race-n'), o = el('sup'), n = el('small'), lap = el('span', 'race-lap'), tm = el('span', 'race-t'), big = el('b', 'race-big');
    this.plBox.append(p, el('span', 'race-o', o, n)); this.race.append(this.plBox, big, el('div', 'race-l', lap, tm));
    this.pl = new Txt(p); this.plO = new Txt(o); this.plN = new Txt(n); this.lap = new Txt(lap); this.tm = new Txt(tm); this.big = new Txt(big);
    this.raceOn = new Flag(this.race, 'on'); this.placeOn = new Flag(this.race, 'has-place'); this.bigOn = new Flag(this.race, 'has-big'); this.bigHot = new Flag(this.race, 'hot'); this.lapOn = new Flag(this.race, 'has-lap');
    const ob = el('span'); this.obj.append(icon('diamond'), ob); this.objT = new Txt(ob); this.objOn = new Flag(this.obj, 'on');
    for (let i = 0; i < 8; i++) {
      const a = el('b'), c = el('i', 'chip'), b = el('span'), d = el('em'), r = el('div', 'st', a, c, b, d); this.stand.append(r);
      this.rows.push({ root: r, pl: new Txt(a), nm: new Txt(b), v: new Txt(d), you: new Flag(r, 'you'), out: new Flag(r, 'gone'), vis: new Flag(r, 'on'), id: NaN, y: -1, c: -1 });
    }
    this.standOn = new Flag(this.stand, 'on');
    // --- score and system buttons
    const sl = el('small'); this.scoreLbl = new Txt(sl); this.scoreLbl.set('SCORE'); this.scoreBox.append(sl, this.scoreNum.root); this.scoreNum.set('0');
    this.pauseBtn.append(icon('pause')); this.pauseBtn.setAttribute('aria-label', 'Pause'); this.resetBtn.append(icon('reset')); this.resetBtn.setAttribute('aria-label', 'Reset the car'); this.hornBtn.append(icon('horn')); this.hornBtn.setAttribute('aria-label', 'Horn'); this.hornOn = new Flag(this.hornBtn, 'on');
    // --- task
    const a = el('b'), h = el('span'), c = el('em'), num = el('span', 'task-n'), tb = el('i');
    this.task.append(el('div', 'task-h', a, el('span', 'task-c', icon('clock'), c)), h, el('div', 'task-b', el('div', 'bar', tb), num));
    this.tT = new Txt(a); this.tH = new Txt(h); this.tC = new Txt(c); this.tN = new Txt(num); this.tBar = new Bar(tb); this.tOn = new Flag(this.task, 'on'); this.tHot = new Flag(this.task, 'hot'); this.tNumOn = new Flag(num, 'off');
    // --- power-up
    const pn = el('span', 'pwr-n'), ring = svg('<svg class="pwr-r" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29.5" pathLength="100"/></svg>');
    this.pwRing = ring.querySelector('circle')!; this.power.append(ring, this.pwIcon, pn, this.kbd('powerup')); this.pwName = new Txt(pn); this.pwNameOn = new Flag(pn, 'show'); this.pwOn = new Flag(this.power, 'on'); this.pwLive = new Flag(this.power, 'live'); this.power.setAttribute('aria-label', 'Use the power-up');
    // --- set piece
    const tn = el('b'), cells = el('span', 'trig-c'); for (let i = 0; i < 3; i++) { const q = el('i'); cells.append(q); this.trCells.push(new Flag(q, 'on')); }
    this.trig.append(el('div', 'trig-g'), el('div', 'trig-p'), icon('diamond', 'trig-i'), el('div', 'trig-t', el('small', '', 'DROP IT'), tn), cells, this.kbd('mayhem')); this.trName = new Txt(tn); this.trOn = new Flag(this.trig, 'on'); this.trBig = new Flag(this.trig, 'big');
    // --- damage
    const cm = svg(CARMAP), db = el('i'); cm.querySelectorAll<SVGElement>('[data-p]').forEach((e) => this.panels.push({ p: +e.dataset.p!, e, s: 0 }));
    this.dmg.append(cm, el('div', 'bar', db)); this.dmgBar = new Bar(db); this.dmgOn = new Flag(this.dmg, 'on'); this.dmgBad = new Flag(this.dmg, 'bad');
    // --- centre
    const c1 = el('b'), c2 = el('span'); this.call.append(c1, c2); this.cA = new Txt(c1); this.cB = new Txt(c2);
    const ct = el('b'); this.count.append(el('i', 'count-r'), ct); this.cntT = new Txt(ct);
    const i1 = el('small'), i2 = el('b'), i3 = el('span'); this.intro.append(i1, i2, i3); this.inA = new Txt(i1); this.inB = new Txt(i2); this.inC = new Txt(i3); this.introOn = new Flag(this.intro, 'on');
    const hs = el('span'); this.hintBox.append(this.hK, hs); this.hT = new Txt(hs); this.hKT = new Txt(this.hK); this.hintOn = new Flag(this.hintBox, 'on');
    const t1 = el('b'), t2 = el('span'); this.toast.append(t1, t2); this.tA = new Txt(t1); this.tB = new Txt(t2);
    const p1 = el('span'), p2 = el('span'); this.pfc.width = 90; this.pfc.height = 22; this.perf.append(this.pfc, p1, p2); this.pfA = new Txt(p1); this.pfB = new Txt(p2); this.perfOn = new Flag(this.perf, 'on');

    const inst = el('div', 'inst', el('div', 'gauge', this.gauge.s.c));
    this.root.append(this.marks.root, el('div', 'h-tl', this.mapBtn, el('div', 'h-tlc', this.race, this.obj)), this.stand, this.pot.root,
      el('div', 'h-tr', this.scoreBox, el('div', 'sys', this.resetBtn, this.pauseBtn)), this.hornBtn, this.task, this.dmg, inst, this.trig, this.power, this.call, this.count, this.intro, this.hintBox, this.toast, this.perf);
    this.wreckedF = new Flag(this.root, 'is-wrecked');
    // buttons that open a screen act when the finger lifts, otherwise the lift would press whatever the new screen puts there
    this.release(this.pauseBtn, () => press('pause'));
    for (const [b, act] of [[this.resetBtn, 'reset'], [this.hornBtn, 'horn'], [this.power, 'powerup'], [this.trig, 'mayhem']] as const) {
      b.type = 'button'; b.tabIndex = -1;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); press(act); punch(b, 0.9, 160); });
    }
    this.mapBtn.type = 'button'; this.mapBtn.tabIndex = -1;
    this.wire();
  }
  /** Press on lift, cancelled by sliding off. Works while other fingers are down (a plain click does not on iOS). */
  release(b: HTMLElement, act: () => void): void {
    let id = -1; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; punch(b, 0.9, 160); });
    b.addEventListener('pointerup', (e) => { if (e.pointerId !== id) return; id = -1; const r = b.getBoundingClientRect(); if (e.clientX > r.left - 12 && e.clientX < r.right + 12 && e.clientY > r.top - 12 && e.clientY < r.bottom + 12) act(); }); b.addEventListener('pointercancel', () => { id = -1; });
  }
  private kbds: { e: HTMLElement; t: Txt; a: InputAction }[] = [];
  private kbd(a: InputAction): HTMLElement { const e = el('kbd'); this.kbds.push({ e, t: new Txt(e), a }); return e; }

  private wire(): void {
    const e = this.g.events, buzz = (k: number, ms: number) => this.g.haptics.pulse(k, ms);
    e.on('chainBank', (x) => buzz(x.auto ? 0.3 : 0.6, 40)); e.on('chainLost', () => buzz(0.9, 90)); e.on('chainSaved', () => buzz(0.8, 60)); e.on('mayhem', () => buzz(0.35, 20));
    e.on('chainAction', (x) => this.pot.action(x));
    e.on('chainBank', (x) => {
      const full = x.pot * x.mult, share = x.auto ? 0.5 : 1, n = x.total > 0 && x.total <= full * 1.02 ? x.total : full * share;
      this.held += n; this.pot.moment(x.auto ? 'fumble' : 'bank', n);
    });
    e.on('chainLost', (x) => this.pot.moment('lost', x.pot * x.mult));
    e.on('chainSaved', (x) => this.pot.moment('saved', x.pot * x.mult));
    e.on('streak', (s) => { if (s.count > 1) this.callout(s.label, s.count > 5 ? `${s.count} WRECKS` : '', 'hot'); });
    e.on('setPieceFired', (s) => { if (s.by === 1) this.callout(s.name, s.routeBreaker ? 'NEW ROUTE OPEN' : 'LOOK OUT BELOW', 'bad'); });
    e.on('playerWrecked', () => this.callout('WRECKED', 'STEER INTO SOMEONE', 'bad'));
    e.on('raceLap', (l) => { if (l.v === this.g.vehicles.player && l.lap > 1) this.callout(l.lap >= this.g.modes.view.laps ? 'FINAL LAP' : 'LAP ' + l.lap, '', 'cool'); });
    e.on('district', (d) => this.showToast('NOW ENTERING', (d.name || DISTRICT[d.id]?.name || d.id).toUpperCase(), 'district d-' + d.id, 2600));
    e.on('record', (r) => this.showToast('ROAD RECORD', `${r.road.toUpperCase()}  ${r.kind === 'time' ? clock(r.value, true) : commas(r.value)}`, 'good', 3000));
    e.on('taskEnd', (t) => this.showToast(t.won ? 'JOB DONE' : 'JOB MISSED', t.title.toUpperCase() + (t.won && t.reward ? `  +${commas(t.reward)}` : ''), t.won ? 'good' : 'bad', 2400));
    e.on('toast', (t) => this.showToast(t.text, t.sub ?? '', t.tone ?? 'info', 1700 + (t.text.length + (t.sub?.length ?? 0)) * 26));
    this.pot.onBanked = (n) => { this.held = Math.max(0, this.held - n); if (this.held < 1) this.held = 0; punch(this.scoreBox, 1.16, 300); this.scoreBox.classList.add('gain'); setTimeout(() => this.scoreBox.classList.remove('gain'), 420); };
    this.pot.target = () => ({ x: this.L.w - this.L.r - this.L.u * 90, y: this.L.t + this.L.u * 22 });
    this.marks.pot = () => ({ x: this.L.w / 2, y: this.L.t + this.L.u * 30 });
  }

  layout(L: Layout): void {
    this.L = L; this.marks.w = L.w; this.marks.h = L.h; this.marks.panel.x = L.l + 215 * L.u; this.marks.panel.y = (L.touch ? 212 : 190) * L.u;
    this.gauge.resize(Math.round(L.u * (L.touch ? 132 : 168))); this.map.resize(Math.round(L.u * (L.touch ? 96 : 128)));
  }
  setDevice(d: Game['input']['device']): void {
    if (d === this.device) return; this.device = d;
    const k = d === 'touch' ? null : KEYS[d];
    this.pot.setKey(k?.bank ?? null);
    for (const q of this.kbds) { q.t.set(k?.[q.a] ?? ''); q.e.classList.toggle('off', !k); }
  }
  callout(a: string, b = '', tone: Tone = 'good'): void {
    const now = performance.now();
    if (a === this.lastCall && now - this.lastCallAt < 900) return;             // two systems announcing the same thing
    this.lastCall = a; this.lastCallAt = now;
    if (this.callLeft > 0.35) { this.callQ.length = Math.min(this.callQ.length, 1); this.callQ.push({ a, b, tone }); return; }
    this.playCall({ a, b, tone });
  }
  private playCall(c: { a: string; b: string; tone: Tone }): void {
    this.call.className = 'callout t-' + c.tone + (c.a.length > 15 ? ' long' : ''); this.cA.set(c.a); this.cB.set(c.b); this.callLeft = 1.24;
    anim(this.call, [
      { transform: 'translateX(-50%) scale(2.1)', opacity: 0 }, { transform: 'translateX(-50%) scale(.96)', opacity: 1, offset: 0.11 }, { transform: 'translateX(-50%) scale(1)', opacity: 1, offset: 0.17 },
      { transform: 'translateX(-50%) scale(1.03)', opacity: 1, offset: 0.82, easing: 'cubic-bezier(.6,0,1,.6)' }, { transform: 'translateX(-30%) scale(1.06) skewX(-24deg)', opacity: 0 },
    ], 1250, 'ease-out', 'both');
  }
  tag(text: string, pos?: V3): void { this.marks.tag(this.g, text, pos); }
  hint(text: string | null, key?: string): void {
    if (!text) { this.hintOn.set(false); return; }
    this.hT.set(text); this.hKT.set(key ?? ''); this.hK.classList.toggle('off', !key);
    if (this.hintOn.set(true)) anim(this.hintBox, [{ transform: 'translate(-50%,60%)', opacity: 0 }, { transform: 'translate(-50%,0)', opacity: 1 }], 240);
  }
  showToast(a: string, b: string, cls: string, ms: number): void {
    if (this.tQ.length > 2) this.tQ.shift();
    this.tQ.push({ a, b, cls, ms }); if (this.tLeft <= 0) this.nextToast();
  }
  private nextToast(): void {
    const t = this.tQ.shift(); if (!t) return;
    this.toast.className = 'toast t-' + t.cls; this.tA.set(t.a); this.tB.set(t.b); this.tLeft = t.ms / 1000;
    const f = 160 / t.ms;
    anim(this.toast, [{ transform: 'translateX(-62%)', opacity: 0 }, { transform: 'translateX(-50%)', opacity: 1, offset: f }, { transform: 'translateX(-50%)', opacity: 1, offset: 1 - f }, { transform: 'translateX(-40%)', opacity: 0 }], t.ms, 'linear', 'both');
  }
  /** A new run: forget numbers and messages from the last one. */
  reset(): void {
    this.pot.reset(); this.shownScore = this.wantScore = this.held = 0; this.scoreNum.set('0'); this.lastPlace = 0; this.callQ.length = this.tQ.length = 0; this.cnt = -1; this.wasCount = false;
    this.callLeft = 0; this.tLeft = 0; for (const e of [this.call, this.toast, this.count]) for (const a of e.getAnimations?.() ?? []) a.cancel();
  }

  update(dt: number): void {
    const g = this.g, v = g.modes.view, P = g.vehicles.player;
    const live = v.phase !== 'countdown' && v.phase !== 'intro'; this.marksOn.set(live);
    this.pot.update(g, dt); this.gauge.update(g, dt); this.map.update(g, dt); if (live) this.marks.update(g, this.L.l);
    this.wreckedF.set(P.wrecked);
    // --- score rolls up, and waits for the points that are still flying
    if (v.mode === 'pileup') { let b = 0; for (const s of v.standings) if (s.you) b = s.score; this.wantScore = b; } else this.wantScore = Math.max(0, g.score.total - this.held);
    if (this.shownScore !== this.wantScore) {
      const d = this.wantScore - this.shownScore; this.shownScore = Math.abs(d) < 2 ? this.wantScore : this.shownScore + d * Math.min(1, dt * 8);
      this.scoreNum.set((v.mode === 'pileup' ? '$' : '') + commas(this.shownScore));
    }
    // --- queues
    if (this.callLeft > 0) { this.callLeft -= dt; if (this.callLeft <= 0.35 && this.callQ.length) this.playCall(this.callQ.shift()!); else if (this.callLeft <= 0) this.stop(this.call); }
    if (this.countLeft > 0 && (this.countLeft -= dt) <= 0) this.stop(this.count);
    if (this.tLeft > 0) { this.tLeft -= dt; if (this.tLeft <= 0) { this.stop(this.toast); this.nextToast(); } }
    // --- countdown
    const counting = v.phase === 'countdown' && v.countdown > 0;
    if (counting) { const c = Math.ceil(v.countdown); if (c !== this.cnt && c <= 3) { this.cnt = c; this.playCount(String(c), false); } this.wasCount = true; }
    else if (this.wasCount) { this.wasCount = false; this.cnt = -1; if (v.phase === 'play') this.playCount('GO', true); }
    // --- power-up
    const act = g.powerups.active(P), info = act?.info ?? g.powerups.held(P);
    if (this.pwOn.set(!!info) && info) anim(this.power, [{ transform: 'scale(.3) rotate(-40deg)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: 0.7 }, { transform: 'none' }], 320);
    if (info) {
      if (info.id !== this.pwId) { this.pwId = info.id; this.pwIcon.replaceChildren(powerIcon(powerKey(info.icon) !== 'generic' ? info.icon : info.id)); this.pwName.set(info.name); this.pwNew = 3.2; this.power.style.setProperty('--c', hex(info.color)); }
      this.pwLive.set(!!act); this.pwNew -= dt; this.pwNameOn.set(this.pwNew > 0 && !g.setpieces.armed); const d = act ? Math.round((100 * act.left) / Math.max(0.1, act.info.seconds)) : 100;
      if (d !== this.pwDash) { this.pwDash = d; this.pwRing.style.strokeDasharray = `${d} 200`; }
    } else this.pwId = '';
    // --- set piece
    const s = g.setpieces.armed;
    if (this.trOn.set(!!s) && s) anim(this.trig, [{ transform: 'translateY(40%) scale(.7)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.7 }, { transform: 'none' }], 300);
    if (s && s.id !== this.trId) { this.trId = s.id; this.trName.set(s.name.toUpperCase()); this.trBig.set(s.routeBreaker); for (let i = 0; i < 3; i++) this.trCells[i].set(i < s.cost); }
    if (!s) this.trId = '';
    // --- the rest changes slowly
    this.slow -= dt; if (this.slow <= 0) { this.slow = 0.12; this.slowUpdate(); }
    if (g.settings.v.fps) this.graph(dt);
  }
  /** Messages end on the interface clock as well, so stepping the game by hand never leaves old ones on screen. */
  private stop(e: HTMLElement): void { for (const a of e.getAnimations?.() ?? []) a.cancel(); }
  private playCount(t: string, go: boolean): void {
    this.countLeft = go ? 0.92 : 0.98; if (go) { if (this.callLeft > 0.7) this.stop(this.call); this.callLeft = 0.9; }        // GO has the middle of the screen to itself for a moment
    this.cntT.set(t); this.count.classList.toggle('go', go);
    anim(this.count, go
      ? [{ transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 1, offset: 0.2 }, { transform: 'translate(-50%,-50%) scale(1.3)', opacity: 1, offset: 0.55 }, { transform: 'translate(-50%,-50%) scale(2.6)', opacity: 0 }]
      : [{ transform: 'translate(-50%,-50%) scale(2.2)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.18 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.7 }, { transform: 'translate(-50%,-50%) scale(.7)', opacity: 0 }], go ? 900 : 960, 'ease-out', 'both');
  }

  private slowUpdate(): void {
    const g = this.g, v = g.modes.view, P = g.vehicles.player, race = v.mode === 'race', free = v.mode === 'roam' && v.timeLeft === null;
    // race block
    const timed = v.timeLeft !== null, placed = v.racers > 1 && v.place > 0;
    this.raceOn.set(!free && (timed || placed || race)); this.placeOn.set(placed); this.bigOn.set(timed && !race); this.lapOn.set(race);
    if (placed && v.place !== this.lastPlace) {
      this.pl.set(String(v.place)); this.plO.set(ordinal(v.place)); this.plN.set('/' + v.racers);
      if (this.lastPlace) { const up = v.place < this.lastPlace; this.plBox.className = 'race-p ' + (up ? 'up' : 'dn'); punch(this.plBox, up ? 1.4 : 0.8, 320); setTimeout(() => (this.plBox.className = 'race-p'), 700); }
      this.lastPlace = v.place;
    }
    if (timed && !race) { this.big.set(clock(v.timeLeft!, v.timeLeft! < 10)); this.bigHot.set(v.timeLeft! < 10.5); }
    if (race) { this.lap.set(v.laps > 1 ? `LAP ${Math.max(1, v.lap)}/${v.laps}` : 'SPRINT'); this.tm.set(clock(v.timeLeft ?? v.timeUsed)); }
    // objective (the side task has its own card)
    const intro = v.phase === 'intro' || v.phase === 'countdown';
    const pile = v.mode === 'pileup', times = pile ? /\(x(\d+)\)/.exec(v.objective) : null, onBill = pile && v.objective.startsWith('$'); this.scoreLbl.set(pile ? 'DAMAGE BILL' + (times ? ' x' + times[1] : '') : 'SCORE'); this.scoreBig.set(pile); this.hornOn.set(free);
    this.objOn.set(!!v.objective && !intro && !onBill && v.phase === 'play'); if (v.objective) this.objT.set(v.objective);
    this.introOn.set(intro && !!v.title);
    if (intro) { this.inA.set({ race: 'RACE', arena: 'DEMOLITION ARENA', pileup: 'PILE-UP', roam: 'FREE ROAM' }[v.mode]); this.inB.set(v.title.toUpperCase()); this.inC.set(v.objective); }
    // standings: leader, then the people around you
    const S = v.standings, show = S.length > 1 && !intro; this.standOn.set(show);
    if (show) {
      const max = this.L.short ? 4 : 5, me = S.findIndex((x) => x.you); let from = Math.max(1, Math.min(S.length - (max - 1), me - 1)); if (S.length <= max) from = 1;
      const rh = this.L.u * 19;
      for (let i = 0; i < this.rows.length; i++) {
        const r = this.rows[i], q = S[i]; const y = !q ? -1 : i === 0 ? 0 : i >= from && i < from + max - 1 ? i - from + 1 : -1;
        r.vis.set(y >= 0); if (!q || y < 0) continue;
        if (r.y !== y) { r.y = y; r.root.style.transform = `translateY(${(y * rh).toFixed(1)}px)`; }
        if (r.id !== q.id) { r.id = q.id; r.nm.set(q.you ? 'YOU' : q.name.toUpperCase()); }
        if (r.c !== q.color) { r.c = q.color; r.root.style.setProperty('--c', hex(q.color)); }
        r.pl.set(String(q.place)); r.you.set(q.you); r.out.set(q.out);
        r.v.set(q.out ? 'OUT' : race ? (q.gap === undefined ? '' : q.gap === 0 ? 'LEAD' : (q.gap > 0 ? '+' : '') + q.gap.toFixed(1)) : short(q.score));
      }
    }
    // task card
    const t = g.tasks.current; if (this.tOn.set(!!t) && t) anim(this.task, [{ transform: 'translateX(60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260);
    if (t) {
      this.tT.set(t.title.toUpperCase()); this.tH.set(t.hint); this.tC.set(clock(t.timeLeft)); this.tHot.set(t.timeLeft < 6); this.tBar.set(t.goal > 0 ? t.progress / t.goal : 0);
      const n = t.goal > 1 && t.goal < 1000 && Number.isInteger(t.goal); this.tNumOn.set(!n); if (n) this.tN.set(`${Math.floor(t.progress)}/${t.goal}`);
    }
    const u = this.L.u; this.marks.left = this.L.l + (show ? 196 : 40) * u; this.marks.right = this.L.r + (t || !this.L.touch ? 222 : 40) * u;
    // damage
    const hurt = P.health < 0.985; this.dmgOn.set(hurt); this.dmgBad.set(P.health < 0.35); this.dmgBar.set(P.health);
    for (const q of this.panels) {
      const s = q.p === 0 ? (P.health < 0.3 ? 2 : P.health < 0.65 ? 1 : 0) : P.parts[q.p] ?? 0;
      if (s !== q.s) { q.s = s; q.e.setAttribute('class', s === 2 ? 'gone' : s === 1 ? 'loose' : ''); }
    }
    // performance
    if (this.perfOn.set(g.settings.v.fps) || g.settings.v.fps) {
      const f = g.gfx.stats, y = g.physics.stats;
      this.pfA.set(`${Math.round(f.fps)} FPS  ${f.frameMs.toFixed(1)} MS`);
      this.pfB.set(`${f.drawCalls} DRAWS  ${short(f.triangles)} TRIS  PHYS ${y.ms.toFixed(1)} MS  ${y.bodies} BODIES  UI ${(this.cost / 1000).toFixed(2)}`);
    }
  }
  /** Frame time history, one column per frame: green under 17 ms, amber under 34, red above. */
  private graph(dt: number): void {
    const x = this.pfx, W = 90, H = 22, ms = this.g.gfx.stats.frameMs || dt * 1000, h = Math.min(H, (ms / 40) * H); this.pfi = (this.pfi + 1) % W;
    x.clearRect(this.pfi, 0, 2, H); x.fillStyle = ms < 17.5 ? '#7dff6a' : ms < 34 ? '#ff9a3c' : '#ff4438'; x.fillRect(this.pfi, H - h, 1, h);
  }
}
