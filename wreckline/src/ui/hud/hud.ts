/**
 * Everything on screen while driving, apart from the thumb controls (touch.ts).
 * House rule (owner feedback): the road comes first. Panels live in the outer quarters or the top quarter; words go to the low line; only call-outs may cross the middle, small, in capitals, in the upper third.
 */
import { Finish } from './finish';
import { Suggest } from './suggest';
import { seaAt } from '../../fx/shared';
import type { CheckpointView, Game, InputAction, ModeView } from '../../core/contracts';
import type { ActionKind, SetPieceInfo, V3, Vehicle } from '../../core/types';
import { Bar, Digits, Flag, Txt, anim, clock, commas, el, hex, key, nick, punch, short, svg, title } from '../dom';
import { icon } from '../icons';
import { DISTRICT } from '../palette';
import type { Layout } from '../layout';
import { Seen } from '../places';
import { Before, eventOf, loose, scoreNow } from '../points';
import { Arrow, type ArrowLook, type Bend, type Way } from './arrow';
import { CrashHud } from './crash';
import { Dash } from './dash';
import { tooDear } from './drop';
import { FindLine } from './findline';
import { FireLook } from './fire';
import { Lock } from './lock';
import { Gauge } from './gauge';
import { Alarm } from './alarm';
import { Lane } from './lane';
import { raceLook } from '../look';
import { explain, roundHow, told } from '../words';
import { canReset } from '../../modes/respawn';
import { Aim } from './aim';
import { ClaimStamp } from './claim';
import { GpsMap, type Tone as MapTone } from './gps';
import { CourseMap } from './mapview';
import { Markers } from './markers';
import { GOLD, GREEN, Pot } from './pot';
import { RaceInfo, tally } from './raceinfo';
import { at, rectOf } from '../stage';

/** What it was for, beside the number. */
const GAIN: Partial<Record<ActionKind, string>> = { smash: 'SMASH', wreck: 'WRECK', nearmiss: 'NEAR MISS', drift: 'DRIFT', air: 'JUMP', jump: 'JUMP', draft: 'SLIPSTREAM', oncoming: 'WRONG LANE', shunt: 'SHUNT', setpiece: 'BIG DROP', heavy: 'BIG ONE', chainreaction: 'CHAIN REACTION', payback: 'PAYBACK', billboard: 'BILLBOARD', gate: 'GATE', powerup: 'ITEM', task: 'JOB', grind: 'GRIND', spin: 'SPIN', weapon: 'FIRE', demolition: 'HOUSE' };
const hash = (s: string): number => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0; return h; };
/** Metres along the route, when the rules know them. */ const along = (v: unknown): number | undefined => { const m = (v as { left?: number }).left; return typeof m === 'number' && m >= 0 ? m : undefined; };
const KEYS: Record<'keyboard' | 'gamepad', Partial<Record<InputAction, string>>> = {
  keyboard: { bank: 'Q', mayhem: 'E', powerup: 'F', reset: 'R', pause: 'ESC' },
  gamepad: { bank: 'Y', mayhem: 'RB', powerup: 'LB', reset: 'VIEW', pause: 'MENU' },
};
type Tone = 'good' | 'bad' | 'hot' | 'cool' | /** money and records: larger */ 'gold';
interface Row { root: HTMLElement; pl: Txt; nm: Txt; v: Txt; you: Flag; out: Flag; vis: Flag; best: Flag; y: number; c: number }
/** One line of the list. */ interface Line { place: string; name: string; color: number; value: string; you: boolean; out: boolean; best: boolean; at: number }
export type HudSound = (n: 'count' | 'buy' | 'star' | 'tap' | 'go' | 'back') => void;

/** Car from above; each panel lights when it is loose or gone. */
const CARMAP = `<svg viewBox="0 0 30 58" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">
  <path data-p="1" d="M6 5Q15 1 24 5L24.5 8H5.5Z"/><path data-p="2" d="M6 53Q15 57 24 53L24.5 50H5.5Z"/>
  <path data-p="3" d="M6.5 9.5H23.5L22.5 19H7.5Z"/><path data-p="4" d="M7.5 42H22.5L23.5 48.5H6.5Z"/>
  <path data-p="5" d="M6 20.5L8.5 24V37L6 40Z"/><path data-p="6" d="M24 20.5L21.5 24V37L24 40Z"/>
  <path data-p="0" d="M9.5 24.5H20.5V36.5H9.5Z"/>
  <path data-p="10" d="M2.5 9.5H4.5V17H2.5Z"/><path data-p="11" d="M25.5 9.5H27.5V17H25.5Z"/><path data-p="12" d="M2.5 41H4.5V48.5H2.5Z"/><path data-p="13" d="M25.5 41H27.5V48.5H25.5Z"/></svg>`;

/** The burnout sweet spot. race-mode exports it as REV from src/modes/nitro.ts. */
const REV = Object.values(import.meta.glob<{ REV?: { lo: number; hi: number } }>('../../modes/nitro.ts', { eager: true }))[0]?.REV ?? { lo: 0.7, hi: 0.92 };

/** The arena's rule in plain words: the tail hits a third harder than the bonnet and takes half the damage (src/vehicle/feel.ts). */
/** "Level Five" alone says nothing to somebody new. */ const siteGoal = (G: { name: string }): string => `Crash site: ${G.name}`;
const plainly = (t: string): string => t.replace(/^Wrecks pay\. Ram tail first$/, 'Hit them with your tail, it hits harder');
export class Hud {
  readonly root = el('div', 'hud');
  /** The finish line moment. */ private fin!: Finish;
  readonly gauge = new Gauge(); readonly dash = new Dash(); readonly seen: Seen; readonly map: GpsMap; readonly course = new CourseMap(); readonly marks = new Markers(); readonly pot: Pot; readonly way = new Arrow(); readonly lane = new Lane(); /** A rocket is coming. */ readonly alarm = new Alarm(); readonly crash: CrashHud; private info = new RaceInfo();
  readonly mapBtn = el('button', 'h-map'); readonly pauseBtn = el('button', 'sysbtn'); readonly resetBtn = el('button', 'sysbtn sys-reset'); readonly flashBtn = el('button', 'flashbtn');
  readonly power = el('button', 'pwr'); readonly trig = el('button', 'trig');
  /** A tap on the corner map opens the big one, in every mode. Set by the interface. */ onMap: () => void = () => {};
  /** A race in the simple look: only what helps to win it. */ private lean = new Flag(this.root, 'lean'); private stuck = 0;
  private L!: Layout; private courseOn: Flag; private raceCls = new Flag(this.root, 'racing'); private jobCls = new Flag(this.root, 'jobbed'); private preCls = new Flag(this.root, 'pre'); private flyCls = new Flag(this.root, 'fly'); /** The orange button of a race, crash or duel is up. */ private offered = new Flag(this.root, 'offered'); /** The whole course stays in the corner for so many seconds more (peek). */ private peekT = 0;
  private obj = el('div', 'objective'); private objT: Txt; private objOn: Flag; private objText = ''; private objLeft = 0;
  private stand = el('div', 'stand'); private rows: Row[] = []; private standOn: Flag; private lines: Line[] = []; /** Your row, when it shows points. */ private mine: Row | null = null; /** The star ladder: solid = banked, light = still in the chain. */ private climb = el('div', 'st-climb'); private safe: Bar; private risky: Bar; private climbAt = -1; readonly before = new Before();
  private offer = el('button', 'offer'); private offerN: Txt; private offerT: Txt; private offerOn: Flag; private offerK = el('kbd'); private offerBar = el('i', 'of-bar'); private jobLeft = -1; /** Off the way in a race: a big way back. */ private backBtn = el('button', 'offer backbtn'); private backK = el('kbd'); private backOn: Flag; private backLoud = new Flag(this.backBtn, 'loud'); private lostCls = new Flag(this.root, 'lost');
  private scoreBox = el('div', 'score'); private scoreLbl: Txt; private scoreNum = new Digits('score-num', 11); private shownScore = 0; private wantScore = 0; private flashOn: Flag; private resetT: Txt; private ends = false;
  private task = el('div', 'task'); private tT: Txt; private tH: Txt; private tC: Txt; private tN: Txt; private tBar: Bar; private tOn: Flag; private tHot: Flag; private tNumOn: Flag; private tId = '';
  /** FIRE for keys and pads: beside the clock, with its key. Under a thumb it is a pad (touch.ts); both ask fire.ts. */ private fire: FireLook; private pwOn: Flag;
  /** Something big ahead that costs more charges than there are: the button is grey and says so. */ private trPoor: Flag; private trWord: Txt; private dear: SetPieceInfo | null = null; private find = new FindLine(); private corner = el('div', 'h-tlc'); /** Calm: nothing new has been said about the job for a while. */ private told: Flag; private toldT = 0; private toldK = '';
  private trName: Txt; private trOn: Flag; private trCls = new Flag(this.root, 'trigged'); private trBig: Flag; private trCells: Flag[] = []; private trId = '';
  private dmg = el('div', 'dmg'); private dmgOn: Flag; private dmgBad: Flag; private panels: { p: number; e: SVGElement; s: number }[] = []; private dmgBar: Bar;
  private call = el('div', 'callout'); private cA: Txt; private cB: Txt; private callQ: { a: string; b: string; tone: Tone; age: number }[] = []; private callLeft = 0; private lastCall = ''; private lastCallAt = 0;
  private count = el('div', 'count'); private cntT: Txt; private cnt = -1; private wasCount = false; private countLeft = 0; private cntOn = new Flag(this.count, 'on');
  private intro = el('div', 'intro'); private inA: Txt; private inB: Txt; private inC: Txt; private introOn: Flag;
  private perf = el('div', 'perf'); private pfA: Txt; private pfB: Txt; private perfOn: Flag; private pfc = el('canvas', 'perf-c'); private pfx = this.pfc.getContext('2d')!; private pfi = 0;
  private slow = 0; private wreckedF: Flag; private marksOn = new Flag(this.marks.root, 'on'); private scoreBig = new Flag(this.scoreBox, 'bill'); private device = ''; private crashPhase = 'x';
  /** Microseconds the whole interface needed, for the meter. */ cost = 0;

  constructor(private g: Game, private sound: HudSound) {
    const press = (a: InputAction) => { g.input.press(a); }; this.suggest = new Suggest(g, () => { sound('go'); g.haptics.pulse(0.4, 25); }); this.seen = new Seen(g); this.map = new GpsMap(this.seen); this.pot = new Pot(() => press('bank')); this.crash = new CrashHud(g, press, sound); this.marks.keep = this.crash.aim.keep; this.marks.you = this.crash.you;
    // --- maps
    this.mapBtn.append(this.map.s.c, this.course.s.c); this.mapBtn.setAttribute('aria-label', 'Map'); this.courseOn = new Flag(this.mapBtn, 'course');
    // --- objective and standings
    const ob = el('span'); this.obj.append(icon('diamond'), ob); this.objT = new Txt(ob); this.objOn = new Flag(this.obj, 'on');
    for (let i = 0; i < 8; i++) { const a = el('b'), c = el('i', 'chip'), b = el('span'), d = el('em'), r = el('div', 'st', a, c, b, d); this.stand.append(r); this.rows.push({ root: r, pl: new Txt(a), nm: new Txt(b), v: new Txt(d), you: new Flag(r, 'you'), out: new Flag(r, 'gone'), vis: new Flag(r, 'on'), best: new Flag(r, 'mine'), y: -1, c: -1 }); }
    { const a = el('i', 'st-safe'), b = el('i', 'st-loose'); this.safe = new Bar(a); this.risky = new Bar(b); this.climb.append(b, a); }
    this.standOn = new Flag(this.stand, 'on');
    // --- score and system buttons
    const sl = el('small'); this.scoreLbl = new Txt(sl); this.scoreLbl.set('SCORE'); this.scoreBox.append(sl, this.scoreNum.root); this.scoreNum.set('0');
    this.pauseBtn.append(icon('pause')); this.pauseBtn.setAttribute('aria-label', 'Pause'); { const w = el('b', 'sys-w'); this.resetBtn.append(icon('reset'), w); this.resetT = new Txt(w); this.resetT.set('RESET'); } this.resetBtn.setAttribute('aria-label', 'Reset the car'); this.flashBtn.append(icon('lights'), el('b', 'sys-w', 'LIGHTS')); this.flashBtn.setAttribute('aria-label', 'Flash the lights'); this.flashOn = new Flag(this.flashBtn, 'on');
    // --- task
    const a = el('b'), h = el('span'), c = el('em'), num = el('span', 'task-n'), tb = el('i'); const tx = el('button', 'task-x', icon('close')); tx.type = 'button'; tx.tabIndex = -1; tx.setAttribute('aria-label', 'Leave the job'); this.release(tx, () => this.leaveJob()); this.task.append(el('div', 'task-h', a, el('span', 'task-c', c), tx), h, el('div', 'task-b', el('div', 'bar', tb), num));
    this.tT = new Txt(a); this.tH = new Txt(h); this.tC = new Txt(c); this.tN = new Txt(num); this.tBar = new Bar(tb); this.tOn = new Flag(this.task, 'on'); this.tHot = new Flag(this.task, 'hot'); this.told = new Flag(this.task, 'told'); this.tNumOn = new Flag(num, 'off');
    // --- power-up
    this.fire = new FireLook(this.power); this.power.append(this.kbd('powerup')); this.pwOn = new Flag(this.power, 'on'); this.power.setAttribute('aria-label', 'Use the power-up');
    // --- set piece
    const tn = el('b'), tw = el('span'), cells = el('span', 'trig-c'); for (let i = 0; i < 3; i++) { const q = el('i'); cells.append(q); this.trCells.push(new Flag(q, 'on')); }
    this.trig.append(el('div', 'trig-g'), el('div', 'trig-p'), el('div', 'trig-t', el('small', '', tw, cells), tn), this.kbd('mayhem')); this.trName = new Txt(tn); this.trWord = new Txt(tw); this.trWord.set('DROP IT'); this.trOn = new Flag(this.trig, 'on'); this.trPoor = new Flag(this.trig, 'poor'); this.trBig = new Flag(this.trig, 'big');
    // --- damage
    const cm = svg(CARMAP), db = el('i'); cm.querySelectorAll<SVGElement>('[data-p]').forEach((e) => this.panels.push({ p: +e.dataset.p!, e, s: 0 })); this.dmg.append(cm, el('div', 'bar', db)); this.dmgBar = new Bar(db); this.dmgOn = new Flag(this.dmg, 'on'); this.dmgBad = new Flag(this.dmg, 'bad');
    // --- centre
    const c1 = el('b'), c2 = el('span'); this.call.append(c1, c2); this.cA = new Txt(c1); this.cB = new Txt(c2); const ct = el('b'); this.count.append(ct); this.cntT = new Txt(ct);
    const i1 = el('small'), i2 = el('b'), i3 = el('span'); this.intro.append(i1, i2, i3); this.inA = new Txt(i1); this.inB = new Txt(i2); this.inC = new Txt(i3); this.introOn = new Flag(this.intro, 'on');
    const o1 = el('small'), o2 = el('span', 'lbl'); this.offerN = new Txt(o1); this.offerT = new Txt(o2); this.offer.append(el('span', 'of-t', o1, o2), icon('next', 'of-go'), this.offerK); this.offerOn = new Flag(this.offer, 'on'); this.offer.append(this.offerBar); this.backBtn.append(el('span', 'lbl', 'BACK TO THE RACE'), this.backK); this.backOn = new Flag(this.backBtn, 'on');
    const p1 = el('span'), p2 = el('span'); this.pfc.width = 90; this.pfc.height = 22; this.perf.append(this.pfc, p1, p2); this.pfA = new Txt(p1); this.pfB = new Txt(p2); this.perfOn = new Flag(this.perf, 'on');

    this.fin = new Finish(g, this.root);
    this.save.root.classList.add('saver'); this.root.append(this.lock.root, this.look.root, this.marks.root, this.save.root, el('div', 'h-tl', this.mapBtn, this.corner), this.find.root, this.stand, this.pot.root, this.way.root, this.alarm.root, el('div', 'h-tr', this.dmg, this.scoreBox, el('div', 'sys', this.resetBtn, this.pauseBtn)), el('div', 'h-rc', this.info.heat),
      this.flashBtn, el('div', 'inst', this.gauge.s.c, this.dash.s.c), this.trig, this.power, this.offer, this.suggest.root, this.backBtn, this.rkey, this.info.rev, this.trk, this.card, this.loss, this.call, this.fin.root, this.count, this.intro, this.crash.root, this.perf);
    this.corner.append(this.info.root, this.obj, this.task, this.lane.root); this.wreckedF = new Flag(this.root, 'is-wrecked');
    // buttons that open a screen act when the finger lifts, otherwise the lift would press whatever the new screen puts there
    this.release(this.pauseBtn, () => press('pause')); this.release(this.mapBtn, () => this.onMap());
    this.holdReset(press); for (const [b, act] of [[this.power, 'powerup'], [this.offer, 'confirm'], [this.backBtn, 'reset']] as const) { b.type = 'button'; b.tabIndex = -1; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); press(act); punch(b, 0.9, 160); }); }
    this.mapBtn.type = 'button'; this.mapBtn.tabIndex = -1; this.wire(sound);
    // LIGHTS is only ever LIGHTS: with an offer on the screen a flash would take it, the horn does not. DROP IT without the charges says what is missing
    for (const [b, act] of [[this.flashBtn, () => press(this.offerOn.on ? 'horn' : 'flash')], [this.trig, () => { if (this.trPoor.on) this.noDrop(); else press('mayhem'); }]] as const) { b.type = 'button'; b.tabIndex = -1; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); act(); punch(b, 0.9, 160); }); }
  }
  private noDrop(): void { const i = this.dear; if (!i) return; this.sound('tap'); this.lane.say(`${title(i.name)} costs ${i.cost === 1 ? 'one charge' : i.cost + ' charges'}`, `You have ${Math.floor(this.g.score.mayhem)}. Smash, drift and wreck to fill them`, 'info', 3000); }
  /** RESET next to PAUSE: a car that stands, lies or is a wreck goes back at once. For one that drives the icon is grey, and a tap says what to do. END in a crash is a plain button. */
  private holdReset(press: (a: InputAction) => void): void {
    const b = this.resetBtn; b.type = 'button'; b.tabIndex = -1;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); punch(b, 0.94, 140); if (this.resets) press('reset'); else { this.sound('tap'); this.callout('STOP FIRST', 'RESET IS FOR A CAR THAT STANDS STILL', 'cool'); } });
  }
  /** Would RESET do something now? */ private get resets(): boolean { return this.ends || this.crashPhase === 'launch' /* the run-up starts again, at any speed */ || canReset(this.g.vehicles.player, !!this.g.modes.view.lost); } private resetOff = new Flag(this.resetBtn, 'off-now');
  /** TAB, or right on the pad's cross: the whole course in the corner for four seconds, while driving on. Again = back at once. */
  peek(): void { if (!this.g.modes.view.race) return; this.peekT = this.peekT > 0 ? 0 : 4; this.course.wake(); punch(this.mapBtn, 0.94, 180); this.sound('tap'); }
  /** Press on lift, cancelled by sliding off. Works while other fingers are down (a plain click does not on iOS). */
  release(b: HTMLElement, act: () => void): void {
    let id = -1; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; punch(b, 0.94, 160); });
    b.addEventListener('pointerup', (e) => { if (e.pointerId !== id) return; id = -1; const r = rectOf(b), f = at(e); if (f.x > r.left - 12 && f.x < r.right + 12 && f.y > r.top - 12 && f.y < r.bottom + 12) act(); }); b.addEventListener('pointercancel', () => { id = -1; });
  }
  private kbds: { e: HTMLElement; t: Txt; a: InputAction }[] = [];
  private kbd(a: InputAction): HTMLElement { const e = el('kbd'); this.kbds.push({ e, t: new Txt(e), a }); return e; }

  private wire(sound: HudSound): void {
    const e = this.g.events, buzz = (k: number, ms: number) => this.g.haptics.pulse(k, ms);
    e.on('chainBank', (x) => buzz(x.auto ? 0.3 : 0.6, 40)); e.on('chainLost', () => buzz(0.9, 90)); e.on('chainSaved', () => buzz(0.8, 60)); e.on('mayhem', () => buzz(0.35, 20)); e.on('chainAction', (x) => { this.marks.named(x.kind === 'demolition' || /^CHAIN x/.test(x.label) ? x.label : GAIN[x.kind] ?? '', x.fresh, x.kind === 'demolition'); /* a house has its name, a chain its number */ });
    e.on('chainBank', (x) => { if (this.arena) return; if (this.lean.on) { this.paid(x.total); return; } this.topBank = Math.max(this.topBank, this.g.save.d.stats.bestChain ?? 0); const n = x.total > 0 ? x.total : x.pot * x.mult * (x.auto ? 0.5 : 1); this.pot.moment(x.auto ? 'fumble' : 'bank', n, !!x.nice); this.pot.onBanked(n);
      if (!x.auto && (x.nice ? n >= GREEN : n >= GOLD)) { this.callout('+' + commas(n), x.nice ? 'NICE TIMING +25%' : n > this.topBank ? 'YOUR BIGGEST BANK' : 'BANKED', 'gold'); if (n >= GOLD) sound('star'); } this.topBank = Math.max(this.topBank, n);   // big or clever: said out loud
    });
    e.on('chainLost', (x) => { if (this.lean.on) this.paid(x.kept, x.mult); else if (!this.arena) { this.pot.moment('lost', x.kept, false, x.mult); this.pot.onBanked(x.kept); } }); e.on('chainSaved', (x) => { if (this.arena || this.lean.on) return; this.pot.moment('saved', x.pot * x.mult); this.callout('SAVED', `${commas(x.pot * x.mult)} STILL ALIVE`, 'good'); });
    e.on('streak', (s) => { if (s.count > 1 && !this.crashing) this.callout(s.label, s.count > 5 ? `${s.count} WRECKS` : '', 'hot'); });
    e.on('setPieceFired', (s) => { if (s.by === 1) this.callout(s.name, s.routeBreaker ? 'NEW ROUTE OPEN' : 'LOOK OUT BELOW', 'bad'); });
    this.claim = new ClaimStamp(this.g, (sum, word) => this.lane.say(`TOTAL LOSS ${sum}`, word, 'good', 2600)); this.root.append(this.claim.root); e.on('playerWrecked', () => { if (!this.crashing) this.callout('WRECKED', this.g.score.chain.atRisk && !this.arena && !this.lean.on && (this.g.score as { offered?: boolean }).offered !== false ? (seaAt(this.g, this.g.vehicles.player.pos) === null ? 'HIT ANY CAR TO KEEP YOUR MULTIPLIER' : 'THE FISH ARE NOT INSURED') : '', 'bad'); });
    e.on('perfectDrift', (d) => { if (d.v === this.g.vehicles.player) this.nailed(d.won); });
    e.on('raceLap', (l) => { if (l.v === this.g.vehicles.player && l.lap > 1) this.callout(l.lap >= this.g.modes.view.laps ? 'FINAL LAP' : 'LAP ' + l.lap, '', 'cool'); });
    e.on('district', (d) => { if (!this.crashing) { const n = (this.g.tasks.collect as { byDistrict?(id: string): { found: number; total: number } } | undefined)?.byDistrict?.(d.id), free = this.g.modes.view.mode === 'roam' && this.g.modes.view.timeLeft === null; this.lane.say(free && n?.total ? `${n.found} OF ${n.total} FINDS` : 'NOW ENTERING', d.name || DISTRICT[d.id]?.name || d.id, 'district d-' + d.id, 2600); } });
    e.on('record', (r) => this.lane.say('ROAD RECORD', `${r.road}  ${r.kind === 'time' ? clock(r.value, true) : commas(r.value)}`, 'good', 2800));
    e.on('taskEnd', (t) => { if (!t.quiet) this.lane.say(t.won ? 'JOB DONE' : 'JOB MISSED', t.title + (t.won && t.reward ? `  +${commas(t.reward)}` : ''), t.won ? 'good' : 'bad', 2200); });
    // what a rival has just let loose near you: who, and what. At most every eight seconds, and never on top of a warning
    e.on('powerupUse', (x) => { const P = this.g.vehicles.player, r = this.g.rivals.list.find((q) => q.vehicle === x.v), d = this.g.powerups.defs[x.id], now = this.g.time.now; if (!r || !d || this.crashing || this.lane.up || (now > this.itemAt && now - this.itemAt < 8) || Math.hypot(x.v.pos.x - P.pos.x, x.v.pos.z - P.pos.z) > 110) return; this.itemAt = now; this.lane.say(r.name, `Used ${title(d.name)}`, 'talk', 1700, hex(r.color)); });
    // rivals talk through toasts: the text is their name, the line below is what they say
    e.on('toast', (t) => {
      if (this.crashing) return; const up = t.text.toUpperCase(), r = t.sub ? this.g.rivals.list.find((q) => q.name.toUpperCase() === up) : undefined, ms = 1500 + (t.text.length + (t.sub?.length ?? 0)) * 28;
      const sub = (t.sub ?? '').replace(/^flash your lights/i, this.device === 'touch' ? 'Tap LIGHTS' : this.device === 'gamepad' ? 'Press L3' : 'Press H');   // the real name of the button
      const about = r ? undefined : this.g.rivals.list.find((q) => up.startsWith(q.name.toUpperCase() + ' ')); /* names keep their capitals: Kid Static ejected */
      if (r) this.lane.say(r.name, sub, 'talk', ms + 300, hex(r.color)); else this.lane.say(about ? title(about.name) + t.text.slice(about.name.length).toLowerCase() : t.text, sub, t.tone ?? 'info', ms);
    });
    this.pot.onBanked = () => { this.scoreBox.classList.add('gain');   /* colour only: a box that is scaled by the compositor went missing for the testers until the screen changed */ setTimeout(() => this.scoreBox.classList.remove('gain'), 420); };
    this.pot.target = () => ({ x: this.L.lefty && this.L.touch ? this.L.l + this.L.u * 130 : this.L.w - this.L.r - this.L.u * 130, y: this.L.t + this.L.u * 22 });
      }
  /** The buttons have stepped back (touch.ts). */ calm(on: boolean): void { this.calmed.set(on); } private calmed = new Flag(this.root, 'calm'); /** The list is up. */ private listed = new Flag(this.root, 'listed');
  /** A crash run from the fly-through to the receipt: the chain, jobs and small talk are off. */
  get crashing(): boolean { const p = this.g.modes.view.crash?.phase; return !!p && p !== 'cruise' && p !== 'arrive'; }
  /** The arena counts its own points; the chain is not shown there. */ private get arena(): boolean { return this.g.modes.view.mode === 'arena'; }
  /** The thumbs have nothing to do while the camera flies or the receipt prints. */
  get handsOff(): boolean { const p = this.g.modes.view.crash?.phase; return p === 'guide' || p === 'bill' || p === 'done'; }

  layout(L: Layout): void {
    this.L = L; this.laid = (this.laid + 1) % 512; const u = L.u, t = L.touch; this.crash.left = L.l; this.crash.right = L.r; this.marks.w = L.w; this.marks.h = L.h; this.marks.u = u; const few = (this.few = t || L.w < 1000); this.root.classList.toggle('few', few); this.marks.panel.x = (L.lefty && t ? L.r : L.l) + (few ? 144 : 174) * u; this.marks.panel.y = (few ? (t ? 190 : 180) : 265) * u; this.marks.panel.r = (L.lefty && t ? L.l : L.r) + 192 * u; this.marks.flip = L.lefty && t;
    this.gauge.shown = !t; this.gauge.resize(Math.round(u * 160)); this.dash.resize(u); { const W = Math.round(u * (t ? 126 : 156)), H = Math.round(u * (t ? 102 : 146)); /* hud.css .h-map */ this.map.resize(W, H, u); this.course.resize(W, H); } this.way.resize(Math.round(u * 52)); this.rowH = u * (t ? 17 : 15); this.slow = 0;
  }
  /** Simple race look: points and multiplier of the running chain, small, above the speed, and what it paid when it is safe. */
  private trk = el('div', 'tricks'); private trkOn = new Flag(this.trk, 'on'); private trkPaid = new Flag(this.trk, 'paid'); private trkA!: Txt; private trkB!: Txt; private trkW!: Txt; private paidT = 0;
  private tricks(g: Game, live: boolean): void {
    if (!this.trkA) { const a = el('b'), b = el('span'); const w = el('small'); this.trkW = new Txt(w); this.trkW.set('TRICKS'); this.trk.append(w, a, b); this.trkA = new Txt(a); this.trkB = new Txt(b); } const c = g.score.chain, on = this.lean.on && live; if (this.paidT > 0) this.paidT -= 1 / 60;
    if (on && c.active && !c.atRisk && this.paidT < 0.3) { this.trkPaid.set(false); this.trkW.set('TRICKS'); this.trkA.set(commas(c.pot)); this.trkB.set(c.mult > 1.05 ? 'x' + c.mult.toFixed(1) : ''); this.trkOn.set(true); } else this.trkOn.set((on || (live && this.nail)) && this.paidT > 0); if (this.paidT <= 0) this.nail = false; this.trkNail.set(this.nail);
  }
  /** The ring for the perfect drift is on the sign (ui/teach.ts). */ rings = false;
  private nail = false; private trkNail = new Flag(this.trk, 'nail'); private nailed(won: number): void { if (!this.trkA) return; this.nail = true; this.paidT = 1.8; this.trkW.set('PERFECT DRIFT'); this.trkA.set(`+${won.toFixed(1)} s`); this.trkB.set(''); this.trkPaid.set(true); this.trkOn.set(true); punch(this.trk, 1.35, 260); this.sound('star'); this.g.haptics.pulse(0.6, 45); }
  private paid(n: number, lost = 0): void { if (n < 1 || !this.trkA) return; this.paidT = lost > 1.05 ? 3 : 1.6; this.trkW.set(lost > 1.05 ? `x${lost.toFixed(1)} LOST, POINTS KEPT` : 'TRICKS'); this.trkA.set('+' + commas(n)); this.trkB.set(''); this.trkPaid.set(true); this.trkOn.set(true); punch(this.trk, 1.2, 220); this.sound('count'); }
  /** A bomb on your car: the seconds, big, in the row of the warning, and what to do. Any car that still drives takes it when you touch it. */
  private bombOn = false; private bombLeft = 0;
  private bomb(g: Game, live: boolean): void {
    const P = g.vehicles.player, t = live && !P.wrecked ? (g.powerups as unknown as { threat?(v: unknown): { id: string; left: number } | null }).threat?.(P) ?? null : null, on = t?.id === 'hotpotato'; this.marks.bomb = on;
    if (on) { let d = 1e9; for (const v of g.vehicles.list) { if (v === P || v.wrecked) continue; const x = v.pos.x - P.pos.x, z = v.pos.z - P.pos.z, q = x * x + z * z; if (q < d) d = q; } this.lane.hint(d < 3600 ? 'BOMB ON YOU! TOUCH A CAR TO PASS IT' : 'BOMB ON YOU! FIND A CAR AND TOUCH IT', String(Math.max(0, Math.ceil(t!.left))), true); this.bombLeft = t!.left; } else if (this.bombOn) { this.lane.hint(null); if (live && this.bombLeft < 0.3) this.callout('BOOM', 'That was the bomb on your roof', 'bad'); /* where it went when it was passed on says the bomb itself */ }
    if (on !== this.bombOn) { this.bombOn = on; this.lane.hintBox.classList.toggle('bomb', on); }
  }
  /** Arena: five seconds without a point. What pays, and how far it is to the top. */
  private idleT = 0; private idleN = 0; private idleAt = -1;
  private idle(g: Game, dt: number): void {
    const v = g.modes.view, me = v.standings.find((q) => q.you); if (!me || v.phase !== 'play') return; if (me.score !== this.idleAt || g.vehicles.player.wrecked) { this.idleAt = me.score; this.idleT = 0; return; } if ((this.idleT += dt) < 5) return; this.idleT = -5;
    const top = v.standings.find((q) => !q.you && q.place === (me.place === 1 ? 2 : 1)), gap = top ? commas(Math.abs(top.score - me.score)) : ''; const T = [['HIT THEM WITH YOUR TAIL', 'It hits harder and breaks less'], ['WRECKS IN A ROW PAY MORE', 'Up to two and a half times'], ['WRECK THE LEADER', 'It pays one and a half times']][this.idleN++ % 3];
    this.lane.say(T[0], top ? (me.place === 1 ? `You lead by ${gap}` : `${top.name} leads by ${gap}`) : T[1], 'goal', 3200);
  }
  /** The card is up, or something is suggested: hints wait. */ get opening(): boolean { return this.cardLeft > 0 || this.suggest.up; }
  /** Midnight Rush, the first two times: what it is about, for four seconds, not in the way of driving. */
  private cardE = el('small'); private cardName = new Txt(this.cardE); private card = el('div', 'rushcard', this.cardE, el('b', '', 'Two minutes. Everything pays')); /* only the name: steering, BANK and the pink sign are told by the coach when they matter */ private cardOn = new Flag(this.card, 'on'); private cardLeft = -1; private carded = new Flag(this.root, 'carded');
  private rush(dt: number): void {
    if (this.cardLeft < 0) { this.cardLeft = 0; if (eventOf(this.g)?.id !== 'rush') return; let n = 0; try { n = +(localStorage.getItem('wl.rushcard') ?? 0) || 0; if (n < 2) localStorage.setItem('wl.rushcard', String(n + 1)); } catch { /* private mode */ } if (n < 2) { this.cardLeft = 1.8; this.cardName.set(title(this.g.modes.view.title)); } else if (this.opener) this.callout(this.opener.a, this.opener.b, this.opener.tone); this.opener = null; }
    if (this.cardLeft > 0) this.cardLeft = Math.max(0, this.cardLeft - dt); this.cardOn.set(this.cardLeft > 0); this.carded.set(this.cardLeft > 0);
  }
  /** The name of the event, called out at the start: it waits until it is known whether the card is shown, because the card says the same. */ private opener: { a: string; b: string; tone: Tone } | null = null;
  private bested = false; private topBank = 0; private goldCls = new Flag(this.scoreBox, 'best');
  /** Once per run, at the moment it happens. */
  private cheer(live: boolean): void {
    if (this.bested || !live) return; const g = this.g, v = g.modes.view, B = this.before; if (v.phase !== 'play' || v.mode === 'race' || v.crash || (v.mode === 'roam' && v.timeLeft === null) || B.best <= 0 || B.id !== eventOf(g)?.id || this.wantScore <= B.best) return;
    this.bested = true; this.goldCls.set(true); this.callout('NEW BEST', `${commas(this.wantScore)} AND COUNTING`, 'gold'); this.sound('star'); try { g.audio.play('finish_win', { vol: 0.7 }); } catch { /* sound is optional */ } g.haptics.pulse(0.9, 120);
  }
  /** TOTAL LOSS in the rush: what the insurance pays. */ private claim!: ClaimStamp;
  /** At risk: the nearest car that saves the multiplier. */ private save = new Aim(); private hitIt = { name: 'HIT THIS ONE', price: '', pos: { x: 0, y: 0, z: 0 } };
  private rowH = 17; /** Phones and small windows: only the car ahead, you, the car behind. The rest would lie on the side street. */ private few = true; private resetOn = new Flag(this.root, 'helpme');
  setDevice(d: Game['input']['device']): void {
    if (d === this.device) return; this.device = d; const k = d === 'touch' ? null : KEYS[d]; this.pot.setKey(k?.bank ?? null); this.crash.setDevice(d); this.info.device = d; if (d === 'touch') this.info.setKey(null); this.suggest.setKey(d === 'touch' ? '' : d === 'keyboard' ? 'G' : 'RIGHT'); this.rkK.textContent = d === 'keyboard' ? 'R' : 'View'; this.offerK.textContent = d === 'touch' ? '' : d === 'keyboard' ? 'Enter' : 'L3'; this.offerK.classList.toggle('off', d === 'touch'); this.backK.textContent = d === 'keyboard' ? 'R' : 'View'; this.backK.classList.toggle('off', d === 'touch'); for (const q of this.kbds) { q.t.set(k?.[q.a] ?? ''); q.e.classList.toggle('off', !k); }
  }
  callout(a: string, b = '', tone: Tone = 'good'): void {
    if (this.crashPhase === 'crash') { const s = this.crash.say(this.words(a), this.words(b), tone); if (s) this.callLeft = s; return; } // during a crash they come with their bang (hud/crash.ts)
    if (this.cardLeft !== 0 && eventOf(this.g)?.id === 'rush' && a.toUpperCase() === this.g.modes.view.title.toUpperCase()) { if (this.cardLeft < 0) this.opener = { a, b, tone }; return; }
    if (/^(YOUR BOMB|BOMB ON YOU|DELIVERED)$/.test(a)) { /* one bomb, one message: the newest. While it is on your own roof the red card says so, with the seconds */ const old = (t: string): boolean => /BOMB/.test(t); this.callQ = this.callQ.filter((q) => !old(q.a)); if (this.callLeft > 0 && this.nowCall && old(this.nowCall.a)) { this.stop(this.call); this.callLeft = 0; } if (a === 'BOMB ON YOU') return; }
    const now = performance.now(); if (a === this.lastCall && now - this.lastCallAt < 1100) return;             // two systems announcing the same thing
    this.lastCall = a; this.lastCallAt = now; if (this.callLeft > 0.3 || this.countLeft > 0) { if (this.callQ.length > 1) { const k = this.callQ.findIndex((q) => q.tone !== 'gold'); this.callQ.splice(k < 0 ? 0 : k, 1); } this.callQ.push({ a, b, tone, age: 0 }); return; } this.playCall({ a, b, tone });
  }
  /** The first hit. The ordinary box leaves the screen now, so what it was saying about this hit goes on in the box of the crash: STEP 1 DONE is called one step of the game before the crash begins. */
  private handOver(): void { const L = this.callLeft > 0 && this.nowCall && (this.callLeft > 0.6 || /^STEP|^ALL TO/i.test(this.nowCall.a)) ? [this.nowCall, ...this.callQ] : [...this.callQ]; this.callQ.length = 0; if (this.callLeft > 0) this.stop(this.call); this.callLeft = 0; for (const c of L) { const s = this.crash.say(this.words(c.a), this.words(c.b), c.tone); if (s) this.callLeft = s; } }
  private nowCall: { a: string; b: string; tone: Tone } | null = null;
  /** Say the button by its name on this device. */
  private words(t: string): string {
    const d = this.device; return t.replace(/press boom/i, d === 'touch' ? 'Tap BOOM' : d === 'gamepad' ? 'Press RB' : 'Press X').replace(/(slide|lean on) the stick/i, (m) => (d === 'touch' ? (/^S|^L/.test(m) ? 'Slide' : 'slide') + ' your thumb' : d === 'gamepad' ? m : (/^S|^L/.test(m) ? 'Hold' : 'hold') + ' A or D'));
  }
  private playCall(c: { a: string; b: string; tone: Tone }): void {
    this.call.className = 'callout t-' + c.tone + (c.a.length > 12 ? ' long' : ''); this.cA.set(this.words(c.a).toUpperCase()); this.cB.set(this.words(c.b).toUpperCase()); const ms = c.tone === 'gold' ? 1700 : 1150; this.callLeft = ms / 1000; this.nowCall = c; this.room(); if (this.crashing) { this.crash.box.half = this.call.offsetWidth / 2; this.crash.box.low = this.call.offsetTop + this.call.offsetHeight; } const T = 'translateX(-50%) ';
    anim(this.call, [{ transform: T + 'scale(1.35)', opacity: 0 }, { transform: T + 'scale(.985)', opacity: 1, offset: 0.12 }, { transform: T + 'scale(1)', opacity: 1, offset: 0.18 }, { transform: T + 'scale(1)', opacity: 1, offset: 0.84 }, { transform: T + 'translateY(6px)', opacity: 0 }], ms, 'ease-out', 'both');
  }
  /** Wrecked, without a touch screen: the key that does what the green button does there. */ private rkK = el('kbd'); private rkey = el('div', 'rkey', this.rkK, el('b', '', 'RESET')); private rkOn = new Flag(this.rkey, 'on');
  /** Points lost in the arena, in red beside the score, with the reason. */ private loss = el('div', 'loss'); private lossT = 0; private lossOn = new Flag(this.loss, 'on');
  tag(text: string, pos?: V3): void { if (this.arena && /^-\d/.test(text)) { /* only what was there can be lost */ const n = Math.min(-parseInt(text), Math.round(this.wantScore)); if (n < 1) return; this.loss.textContent = `-${commas(n)} wrecked`; this.lossT = 2.6; this.lossOn.set(true); punch(this.loss, 1.4, 260); return; } if (this.arena && text[0] === '+' && pos !== this.g.vehicles.player.pos) return; /* chain points do not count there */ this.marks.tag(this.g, text, pos); }
  hint(text: string | null, key?: string, warn = false): void { this.lane.hint(text, key, warn); }
  /** A new run: forget numbers and messages from the last one. */
  reset(): void {
    this.suggest.reset(); this.lossT = 0; this.lossOn.set(false); this.idleT = 0; this.idleAt = -1; this.bested = false; this.cardLeft = -1; this.opener = null; this.cardOn.set(false); this.carded.set(false); this.goldCls.set(false); this.pot.reset(); this.marks.reset(); this.lane.reset(); this.crash.reset(); this.info.reset(); this.way.hide(); this.peekT = 0; this.course.wake(); this.shownScore = this.wantScore = 0; this.before.reset(); this.scoreNum.set('0'); this.callQ.length = 0; this.cnt = -1; this.wasCount = false; this.countLeft = 0; this.cntOn.set(false); this.objText = ''; this.objLeft = 0; this.slow = 0; this.crashPhase = 'x';
    this.callLeft = 0; for (const e of [this.call, this.count]) for (const a of e.getAnimations?.() ?? []) a.cancel();
  }

  /** The four corners round what FIRE would hit, and in amber round what a lesson speaks of. */ readonly lock = new Lock(); readonly look = new Lock(true); /** The lessons, set by the interface: a bubble is up, and the thing in the street they speak of. */ lesson: { readonly teach: { readonly up: boolean }; readonly frame: { pos: V3; r: number } | null } | null = null;
  /** Everything beside which a bubble has to find its place, as one number: it changes when one of them comes or goes (teach.ts). */ private laid = 0;
  get plates(): number { const k = [this.trOn.on, this.offerOn.on, this.backOn.on, this.suggest.up, this.pot.up, this.pwOn.on, this.tOn.on, this.objOn.on, this.way.visible, this.flashOn.on, this.wreckedF.on, this.crashPhase === 'arrive', this.lossOn.on, this.standOn.on, this.dmgOn.on]; let n = this.laid; for (const q of k) n = n * 2 + +q; return n; }
  /** A call-out has the middle of the picture. */ get calling(): boolean { return this.callLeft > 0.15; } private callCls = new Flag(this.root, 'calls'); /** The rows where call-outs stand: under the sign, or where it would be. */ get band(): { top: number; bottom: number } { const t = this.call.offsetTop; return { top: t, bottom: t + 56 * this.L.u }; }
  update(dt: number, alpha = 1): void {
    this.fin.update(1 / 60); this.claim.update(dt, this.callLeft > 0); this.callCls.set(this.calling);
    const g = this.g, v = g.modes.view, P = g.vehicles.player, C = v.crash ?? null, L = this.L, phase = C?.phase ?? ''; if (phase !== this.crashPhase) { this.crashPhase = phase; this.root.dataset.crash = phase; this.slow = 0; if (phase === 'launch' || phase === 'guide') this.callQ.length = 0; if (phase === 'crash') this.handOver(); /* the officer has the low line of a crash; on the road words stand under the clock, never over the car */ const up = !phase || phase === 'cruise' ? this.corner : this.root; if (this.lane.root.parentElement !== up) { if (up === this.root) this.root.insertBefore(this.lane.root, this.trk); else up.append(this.lane.root); } }
    const live = v.phase !== 'countdown' && v.phase !== 'intro' && !this.handsOff, ready = v.phase === 'countdown' && v.countdown > 0 && v.countdown <= 3.2, way = (live || ready) && !P.wrecked && this.wayTo(dt, ready); if (!way) this.way.hide(); this.marksOn.set(live);
    if (this.arena || this.lean.on) this.pot.off(); else if (!this.crashing) this.pot.update(g, dt); if (!this.handsOff) { this.gauge.update(g, dt); if (!this.gauge.shown) this.dash.update(g, dt, this.gauge); if (this.peekT > 0) this.peekT -= dt; const whole = !!v.race && (this.peekT > 0 || v.phase === 'intro' || v.phase === 'countdown'); this.courseOn.set(whole); if (whole) this.course.update(g, dt); if (!whole || v.countdown < 0.5) { this.map.tone = this.tone; this.map.update(g, dt); } }
    if (this.callLeft > 0 || this.signed.on !== this.way.visible) this.room(); if (live) this.marks.update(g, L.l, way || !!C); if (live && (!C || phase === 'cruise')) { this.lock.update(g, dt, L.w, L.h, L.u, alpha); this.look.at(g, dt, this.lesson?.frame ?? null, L.w, L.h, L.u); } else { this.lock.hide(); this.look.hide(); } if (phase === 'launch') this.crash.box.on = this.callLeft > 0; this.marks.crash = phase === 'launch' || phase === 'crash'; this.crash.update(dt, L.w, L.h, L.u); this.lane.caption(C && phase !== 'cruise' ? this.words(C.caption) : ''); this.crash.aim.quiet(this.callLeft > 0); this.save.quiet(this.callLeft > 0); this.pot.sunk = P.wrecked && seaAt(g, P.pos) !== null;
    { const s = (g.score as unknown as { saver?: Vehicle | null }).saver, m = s && live && !this.pot.sunk && !this.arena && !this.lean.on && g.score.chain.atRisk ? this.hitIt : null; if (m) { m.price = `KEEP x${g.score.chain.mult.toFixed(1)}`; m.pos = s!.pos; } { const pad = (L.touch ? 176 : 20) * L.u, f = L.lefty && L.touch; this.save.update(g, m, L.w, L.h, L.u, L.l + (f ? pad : 0), L.r + (f ? 0 : pad), false); } } if (v.phase !== 'countdown' && v.phase !== 'intro') this.lane.update(dt, this.callLeft > 0.15 || this.cardLeft > 0); this.info.frame(g, [REV.lo, REV.hi]); this.wreckedF.set(P.wrecked); this.rkOn.set(P.wrecked && P.wreckTime > 0.5 && !C && v.mode !== 'pileup' && !L.touch && live);
    if (this.lean.set(!!v.race && !raceLook.full) || this.marks.lean !== this.lean.on) { this.slow = 0; this.marks.lean = this.lean.on; }
    // --- score rolls up, and waits for the points that are still flying
    if (v.mode === 'pileup' && !C) { let b = 0; for (const s of v.standings) if (s.you) b = s.score; this.wantScore = b; } else this.wantScore = scoreNow(g);
    if (this.shownScore !== this.wantScore) { const d = this.wantScore - this.shownScore; this.shownScore = Math.abs(d) < 2 ? this.wantScore : this.shownScore + d * Math.min(1, dt * 8); const t = commas(this.shownScore); this.scoreNum.set((v.mode === 'pileup' && !C ? '$' : '') + t); this.mine?.v.set(t); /* the list says the same number in the same frame */ }
    this.cheer(live); // your best score, passed in the middle of the run
    // --- queues
    if (this.callLeft > 0 && (this.callLeft -= dt) <= 0) this.stop(this.call); for (const c of this.callQ) c.age += dt; if (this.callLeft <= 0.3 && this.countLeft <= 0) { while (this.callQ.length && this.callQ[0].tone !== 'gold' && this.callQ[0].age > 1.3) this.callQ.shift(); /* old news: FIRST PLACE when somebody has long gone past, a bomb that has gone off */ if (this.callQ.length) this.playCall(this.callQ.shift()!); } if (this.countLeft > 0 && (this.countLeft -= dt) <= 0) { this.cntOn.set(false); this.stop(this.count); }
    // --- countdown
    const counting = v.phase === 'countdown' && v.countdown > 0;
    if (counting) { const c = Math.ceil(v.countdown); if (c !== this.cnt && c <= 3) { this.cnt = c; this.playCount(String(c), false); } this.wasCount = true; } else if (this.wasCount) { this.wasCount = false; this.cnt = -1; if (v.phase === 'play') this.playCount('GO', true); }
    // --- power-up
    if (!L.touch && this.pwOn.set(this.fire.update(g)) && this.pwOn.on) anim(this.power, [{ transform: 'scale(.7)', opacity: 0 }, { transform: 'scale(1.06)', opacity: 1, offset: 0.7 }, { transform: 'none' }], 240);
    // --- set piece
    const wait = !this.trOn.on && !!this.lesson?.teach.up /* one thing at a time: it comes when the bubble has gone; what is there already stays, and the bubble stands beside it */, armed = this.crashing || this.early || wait || g.modes.goal?.order ? null : g.setpieces.armed, s = wait ? null : armed ?? this.dear; if (armed) this.dear = null; if (this.trPoor.set(!!s && !armed) || !armed) this.trWord.set(armed || !s ? 'DROP IT' : `${Math.floor(g.score.mayhem)} OF ${s.cost} ${s.cost === 1 ? 'CHARGE' : 'CHARGES'}`); if (this.trOn.set(!!s) && s) anim(this.trig, [{ transform: 'translateX(30%)', opacity: 0 }, { transform: 'translateX(-3%)', opacity: 1, offset: 0.7 }, { transform: 'none' }], 260);
    if (s && s.id !== this.trId) { this.trId = s.id; this.trName.set(title(s.name)); this.trig.style.setProperty('--fit', Math.min(1, (this.L.touch ? 16.5 : 13) / s.name.length).toFixed(2)); this.trBig.set(s.routeBreaker); for (let i = 0; i < 3; i++) this.trCells[i].set(i < s.cost); } if (!s) this.trId = ''; this.trCls.set(!!s); this.root.classList.toggle('dear', this.trPoor.on);
    this.before.note(g); this.tricks(g, live); if (live && v.phase === 'play') this.rush(dt); if (this.lossT > 0 && (this.lossT -= dt) <= 0) this.lossOn.set(false); this.bomb(g, live); this.alarm.update(g, dt, live); if (this.arena) this.idle(g, dt);
    // --- the rest changes slowly
    this.slow -= dt; if (this.slow <= 0) { this.slow = 0.12; this.slowUpdate(); } if (g.settings.v.fps) this.graph(dt);
  }
  /** Is there somewhere to go? Then the sign at the top says how. */
  private wayTo(dt: number, ready = false): boolean {
    const v = this.g.modes.view as ModeView & { turn2?: Bend | null; missed?: { t: number; left: number } | null }, R = v.race, C = v.crash, m = v.mode;
    const go = (to: V3, look: ArrowLook, name: string, id: number, streets = true): boolean => { const W = this.W; W.to = to; W.look = look; W.name = v.via ? 'Back to the road' : title(name); W.id = id; W.aim = v.aim ?? to; W.left = along(v); W.turn = streets ? v.turn : undefined; W.turn2 = v.turn2; W.wrong = !!R?.wrongWay; W.missed = v.missed ?? null; W.fresh = !!v.newTarget; W.around = streets ? v.around : undefined; W.needle = !!v.compass; W.self = this.g.input.device === 'touch' && this.g.settings.v.autoDrive && this.g.settings.v.steerHelp; W.ring = !!v.race && this.rings; W.how = roundHow(this.g); this.way.update(this.g, dt, W); return true; };
    if (R) { let c: CheckpointView | undefined; for (const q of R.checkpoints) if (q.state === 'next') { c = q; break; } const to = c?.pos ?? v.next, last = R.left <= 1; if (!to || (v.phase !== 'play' && !ready)) return false; return go(to, last ? 'finish' : 'next', last ? 'FINISH' : c?.name ?? '', R.left); }
    if (v.phase === 'play' && (m === 'roam' || m === 'arena') && v.nextName) return v.next ? go(v.next, 'next', v.nextName, 5000 + (hash(v.nextName) % 5000), m === 'roam') : false;   // a job, a rival to follow, the nearest enemy: that comes first
    const G = this.g.modes.goal; if (G && v.phase === 'play' && ((m === 'roam' && v.timeLeft === null) || C?.phase === 'cruise')) return go(C ? G.pos : v.next ?? G.pos, G.kind === 'site' ? 'site' : 'next', siteGoal(G), 5000 + (hash(G.kind + G.id) % 5000));   // somewhere the player chose
    if (C && C.phase === 'cruise') for (let i = 0; i < C.sites.length; i++) { const s = C.sites[i]; if (s.id === C.suggest) return go(s.pos, 'site', `Crash site: ${s.name}`, 1000 + i); }
    return false;
  }
  /** The first two runs of Midnight Rush: fewer things at once. */ get novice(): boolean { return this.g.save.d.stats.runs < 2 && eventOf(this.g)?.id === 'rush'; }
  /** The very first run, before BANK has been explained: one thing at a time, so nothing pink yet. Not for ever. */ private get early(): boolean { const t = this.g.save.d.tutorial, v = this.g.modes.view; return this.g.save.d.stats.runs < 1 && this.novice && !(t & ((1 << 3) | (1 << 5))) && v.timeUsed < 45; }
  /** DROP IT is on the screen and can be paid. */ get pink(): boolean { return this.trOn.on && !this.trPoor.on; }
  /** The sign has the top. Call-outs start below whatever it says right now, and smaller; markers in the world keep clear of both. */
  private signed = new Flag(this.root, 'signed'); private signY = -1;
  private room(): void {
    const on = this.way.visible, w = this.way.root, y = on ? w.offsetTop + w.offsetHeight : 0; this.signed.set(on); if (y !== this.signY) { this.signY = y; this.call.style.top = y ? `${Math.round(y + 7 * this.L.u)}px` : ''; }
    this.marks.top = this.callLeft > 0 ? this.call.offsetTop + this.call.offsetHeight : y;
  }
  private suggest: Suggest; /** G, or right on the pad's cross. ENTER belongs to what can be started right here. */ confirm(): void { this.suggest.take(); } 
  /** Out of a side job: the X on its card, LEAVE JOB in the pause menu, or BACKSPACE held down. */
  leaveJob(): void { const T = this.g.tasks, t = T.current; if (!t) return; const name = t.title; T.cancel(); this.lane.say('JOB LEFT', name, 'info', 1800); this.sound('back'); this.slow = 0; }
  private scrapWas = -1; private itemAt = -99;
  /** The colour of the banner, for the arrow on the map. */ private get tone(): MapTone { const w = this.way, f = w.fit; return !w.visible ? 'news' : f === 'brake' ? 'brake' : f === 'ease' ? 'ease' : f === 'fits' ? 'good' : w.say.got ? 'good' : w.say.armed ? 'ease' : 'news'; }
  private W: Way = { to: { x: 0, y: 0, z: 0 }, look: 'next' };
  /** Messages end on the interface clock as well, so stepping the game by hand never leaves old ones on screen. */
  private stop(e: HTMLElement): void { for (const a of e.getAnimations?.() ?? []) a.cancel(); }
  /** 3, 2, 1, GO: big, and there for as long as it is true. Only the size is animated, so it can be seen in every picture. */
  private playCount(t: string, go: boolean): void {
    this.countLeft = go ? 0.8 : 1.05; if (go) { if (this.callLeft > 0.7) this.stop(this.call); this.callLeft = 0.6; }        // GO has the top of the screen to itself for a moment
    this.cntT.set(t); this.cntOn.set(true); this.count.classList.toggle('go', go); const T = 'translateX(-50%) ';
    anim(this.count, [{ transform: T + 'scale(1.7)' }, { transform: T + 'scale(.96)', offset: 0.6 }, { transform: T + 'scale(1)' }], go ? 260 : 300, 'ease-out');
  }

  /** Fills this.lines and says how many there are. Midnight Rush is a ladder: three stars, your best, and you at the height of what is banked. */
  private collect(rush: boolean, race: boolean): number {
    const g = this.g, S = g.modes.view.standings, L = this.lines, max = this.rows.length; let n = 0;
    const put = (place: string, name: string, color: number, value: string, you: boolean, out: boolean, best: boolean, at: number) => { const l = (L[n] ??= { place: '', name: '', color: 0, value: '', you: false, out: false, best: false, at: 0 }); n++; l.place = place; l.name = name; l.color = color; l.value = value; l.you = you; l.out = out; l.best = best; l.at = at; };
    if (!rush) { for (let i = 0; i < S.length && n < max; i++) { const q = S[i]; put(String(q.place), q.you ? 'YOU' : this.few ? nick(q.name) : title(q.name), q.color, q.out && race ? 'OUT' : race && S.length && g.modes.view.race?.type === 'scramble' && (q as { visited?: number }).visited !== undefined ? tally((q as { visited?: number }).visited!, g.modes.view.race.total ?? g.modes.view.race.checkpoints.length) : race ? (q.gap === undefined ? '' : q.gap === 0 ? 'LEAD' : (q.gap > 0 ? '+' : '') + q.gap.toFixed(1)) : commas(q.you ? this.shownScore : q.score), q.you, q.out && !q.you, false, q.score); } return n; }
    const best = this.before.id === eventOf(g)?.id ? this.before.best : 0; let me = 0; for (const q of S) if (q.you) me = q.place; else put(String(q.place), q.place > 1 ? 'STARS' : 'STAR', 0xffb719, commas(q.score), false, false, false, q.score);
    if (best > 0) put('', 'BEST', 0x2fd98a, commas(best), false, false, true, best); put(me ? String(me) : '', 'YOU', 0xffffff, commas(this.shownScore), true, false, false, this.shownScore);
    for (let i = 1; i < n; i++) for (let k = i; k > 0 && L[k].at > L[k - 1].at; k--) { const t = L[k]; L[k] = L[k - 1]; L[k - 1] = t; } return n;
  }
  /** Three rows of the ladder: the next star above you, you, and always YOUR BEST. */
  private trim(n: number): number {
    const L = this.lines; let me = 0, best = -1; for (let i = 0; i < n; i++) { if (L[i].you) me = i; if (L[i].best) best = i; } const keep = new Set([me]); if (best >= 0) keep.add(best); for (let d = 1; d < n && keep.size < 3; d++) for (const i of [me - d, me + d]) if (i >= 0 && i < n && keep.size < 3) keep.add(i);
    let k = 0; for (let i = 0; i < n; i++) if (keep.has(i)) { const t = L[k]; L[k] = L[i]; L[i] = t; k++; } return k;
  }
  private slowUpdate(): void {
    const g = this.g, v = g.modes.view, P = g.vehicles.player, race = v.mode === 'race', C = v.crash; this.info.slow(g); this.seen.update(); this.raceCls.set(!!v.race);
    const S0 = this.standOn.on, intro = v.phase === 'intro' || v.phase === 'countdown', pile = v.mode === 'pileup' && !C, times = pile ? /\(x(\d+)\)/.exec(v.objective) : null, onBill = pile && v.objective.startsWith('$'); this.scoreLbl.set(pile ? 'DAMAGE BILL' + (times ? ' x' + times[1] : '') : 'SCORE'); this.scoreBig.set(pile); this.preCls.set(intro); this.flyCls.set(v.phase === 'intro');
    const O = (g.modes as unknown as { offer?: { id: string; name: string; kind: string; line?: string; reward?: string; left?: number } | null }).offer ?? null;
    this.suggest.update(0.12, !!g.tasks.current, !!O, (this.trOn.on && !this.trPoor.on) || P.wrecked);
    this.dear = !this.crashing && v.phase === 'play' && !O && !this.suggest.up && !g.setpieces.armed && !this.lean.on && !this.novice && !this.arena && !g.modes.goal?.order ? tooDear(g) : null; /* one offer at a time: what can be had right now comes first */
    this.find.update(g, !S0 && !O && g.modes.goal?.kind !== 'find' /* the sign leads to one already: one pointer */ && !(this.pink && (this.suggest.up || g.modes.goal)) && !(this.suggest.up && g.modes.goal)); /* never more than two names of places at a time */ this.room();
    this.flashOn.set((v.mode === 'roam' || race || C?.phase === 'cruise') && !intro);   // LIGHTS never goes away: hints name it, and rivals can be met at any time
    // the objective is read once in a race and then gets out of the way; elsewhere it stays while it is true
    const G = g.modes.goal, bound = !!G && !v.race && ((v.mode === 'roam' && v.timeLeft === null) || C?.phase === 'cruise'), way = bound && G ? G.order ?? G.task ?? (G.kind === 'site' ? 'Drive to the orange pillar' : `Drive to ${G.name}`) : plainly(v.objective); this.marks.goal = bound ? G! : null;
    if (way !== this.objText) { this.objText = way; this.objLeft = /!$/.test(way) ? 6 : pile || G?.order || G?.task ? 1e9 : 4; if (way) this.objT.set(way); /* read once, then it is known */ } if (v.phase === 'play') this.objLeft -= 0.12; this.objOn.set(!!way && !g.tasks.current && !intro && !onBill && !this.crashing && v.phase === 'play' && !this.early && this.objLeft > 0);
    this.introOn.set(intro && !!v.title && !(v.race && v.phase === 'countdown' && v.countdown <= 3.2));   // the sign takes over before the lights
    if (intro) { this.inA.set({ race: v.race ? { circuit: 'CIRCUIT', sprint: 'SPRINT', scramble: 'SCRAMBLE', duel: 'DUEL' }[v.race.type] : 'RACE', arena: 'DEMOLITION ARENA', pileup: 'CRASH', roam: 'FREE ROAM' }[v.mode]); this.inB.set(title(v.title)); this.inC.set(v.mode === 'arena' ? `${plainly(v.objective)}. Getting wrecked costs 250` : v.objective); }
    if (this.offerOn.set(!!O && !P.wrecked && !C)) anim(this.offer, [{ transform: 'translateX(12%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220); this.offered.set(this.offerOn.on);   // while a pink sign has its place it is only the word, beside BRAKE (crash.css)
    { const e = C?.phase === 'crash'; if (e !== this.ends) { this.ends = e; this.resetT.set(e ? 'END' : 'RESET'); this.resetBtn.querySelector('.ic')!.replaceWith(icon(e ? 'flag' : 'reset')); this.resetBtn.setAttribute('aria-label', e ? 'End the crash' : 'Reset the car'); } }
    if (O) { this.offer.classList.toggle('again', O.kind === 'again'); this.offerN.set(O.kind === 'crash' ? `At ${title(O.name)}` /* "Level Five" alone was read as the player's own level */ : title(O.name)); this.offerT.set(O.kind === 'crash' ? 'CRASH HERE' : O.kind === 'duel' ? 'DUEL' : O.kind === 'job' ? 'TAKE JOB' : O.kind === 'again' ? 'TRY AGAIN' : 'RACE'); }
    // a side job says what it is and what it pays in the low line; the button drains for as long as the offer stands
    { const J = O?.kind === 'job' && this.offerOn.on ? O : null, k = J ? Math.max(0, Math.min(1, (J.left ?? 8) / 8)) : -1; this.lane.offer(J ? J.name : '', J ? [J.line, J.reward].filter(Boolean).join('  ') : ''); if (k !== this.jobLeft) { this.jobLeft = k; this.offer.classList.toggle('job', !!J); this.offerBar.style.transform = `scaleX(${Math.max(0, k).toFixed(3)})`; } }
    { const L = !!v.race && !!v.lost && v.phase === 'play' && !P.wrecked; this.lostCls.set(L); if (this.backOn.set(L) && L) anim(this.backBtn, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240); this.backLoud.set(L && !!(v.race as { loud?: boolean }).loud); /* driving away from the race for three seconds: nothing else is louder */ }
    // the list: everybody, always. With points it is the same number as in the corner
    const S = v.standings, show = S.length > 1 && !intro && !C && !(v.mode === 'roam' && v.timeLeft !== null && (v.timeUsed < 15 || this.novice)); this.standOn.set(show); this.listed.set(show); if (!show) this.mine = null;
    if (show) {
      const rush = v.mode === 'roam'; let N = this.collect(rush, race); if (rush && (this.few || this.lean.on) && N > 3) N = this.trim(N); const L = this.lines; let me = 0; for (let i = 0; i < N; i++) if (L[i].you) me = i; const cut = (this.few || this.lean.on) && N > 3, from = cut ? Math.max(0, Math.min(N - 3, me - 1)) : 0, count = cut ? 3 : N, mine = L[me]?.you ? me - from : -1;
      for (let i = 0; i < this.rows.length; i++) {
        const r = this.rows[i], q = i < count ? L[from + i] : null; r.vis.set(!!q); if (!q) continue;
        const py = Math.round(i * this.rowH * 10) / 10; if (r.y !== py) { r.y = py; r.root.style.transform = `translateY(${py}px)`; } r.nm.set(q.name); if (r.c !== q.color || q.you !== r.you.on) { r.c = q.color; r.root.style.setProperty('--c', q.you ? '#fff' : hex(q.color)); }
        r.pl.set(q.place); r.you.set(q.you); r.out.set(q.out); r.best.set(q.best); r.v.set(q.value);
      }
      this.mine = race || mine < 0 || L[me].out ? null : this.rows[mine]; const at = rush ? mine : -1; if (at !== this.climbAt) { this.climbAt = at; if (at < 0) this.climb.remove(); else this.rows[at].root.prepend(this.climb); }
      if (at >= 0) { const more = loose(g), top = Math.max(1, me > 0 ? L[me - 1].at : this.shownScore + more); this.safe.set(this.shownScore / top); this.risky.set((this.shownScore + more) / top); }
    }
    // task card: name, clock, what to do for as long as it runs, bar, and a way out
    const t = g.tasks.current; this.jobCls.set(!!t); if (this.tOn.set(!!t && !this.crashing) && t) anim(this.task, [{ transform: 'translateX(60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260);
    if (t) {
      this.tId = t.id;
      this.tT.set(title(t.title)); this.tH.set(t.hint); this.tC.set(clock(t.timeLeft)); this.tHot.set(t.timeLeft < 6); this.tBar.set(t.goal > 0 ? t.progress / t.goal : 0); { const k = t.id + t.hint.replace(/[\d.,]+/g, ''); if (k !== this.toldK) { this.toldK = k; this.toldT = 8; } this.toldT -= 0.12; this.told.set(this.toldT <= 0 || this.lane.up /* one sentence at a time */); } /* what to do is said for eight seconds, and again when it changes */ const n = t.goal > 1 && t.goal < 1000 && Number.isInteger(t.goal); this.tNumOn.set(!n); if (n) this.tN.set(`${Math.floor(t.progress)}/${t.goal}`);
    } else this.tId = this.toldK = '';
    const u = this.L.u; { const flip = this.L.lefty && this.L.touch, card = !!t && !this.crashing, words = this.lane.up && this.lane.root.parentElement === this.corner, a = (card && !v.race ? (this.L.touch ? 312 : 196) : this.objOn.on || words ? 312 : show || v.race ? (this.few ? 160 : 184) : this.L.touch ? 142 : 40) * u + 34 * u, b = 246 * u; this.marks.job = card && !v.race ? (this.L.touch ? 300 : 192) * u : words ? 312 * u : 0; this.marks.jobY = words ? (card || v.race ? 214 : 140) : 104; const both = this.offerOn.on && this.trOn.on && this.L.touch; this.marks.panel.r = (flip ? this.L.l : this.L.r) + (both ? 276 : 192) * u; this.marks.panel.y = ((this.few ? (this.L.touch ? 186 : 176) : 265) + (card && v.race ? 80 : 0)) * u; this.marks.button = this.offerOn.on || this.trOn.on || this.suggest.up; const c = both ? 312 * u : b; this.marks.left = this.L.l + (flip ? c : a); this.marks.right = this.L.r + (flip ? a : c); }
    // the first scrap that comes in on the road: what it is good for, once ever
    { const d = g.save.d; if (this.scrapWas >= 0 && d.scrap > this.scrapWas && v.phase === 'play' && !C && !told(g, 'scrap')) this.lane.say('SCRAP', explain(g, 'scrap').replace(/^Scrap/, 'It'), 'goal', 3200); this.scrapWas = d.scrap; }
    // damage
    const hurt = P.health < 0.985; this.dmgOn.set(hurt && !this.crashing && (!this.lean.on || P.health < 0.6)); { const bare = (this.lean.on || (this.novice && g.score.mayhem < 2) /* everybody starts with one: it is shown when it is of use */) && !this.trOn.on; this.gauge.bare = this.dash.bare = bare; this.stuck = P.speed < 4 && v.phase === 'play' ? this.stuck + 0.12 : 0; this.resetOn.set(v.phase === 'play' && (this.stuck > 2 || P.wrecked || P.up.y < 0.4)); } this.resetOff.set(!this.resets); this.dmgBad.set(P.health < 0.35); this.dmgBar.set(P.health);
    for (const q of this.panels) { const s = q.p === 0 ? (P.health < 0.3 ? 2 : P.health < 0.65 ? 1 : 0) : P.parts[q.p] ?? 0; if (s !== q.s) { q.s = s; q.e.setAttribute('class', s === 2 ? 'gone' : s === 1 ? 'loose' : ''); } }
    if (this.perfOn.set(g.settings.v.fps) || g.settings.v.fps) { const f = g.gfx.stats, y = g.physics.stats; this.pfA.set(`${Math.round(f.fps)} FPS  ${f.frameMs.toFixed(1)} MS`); this.pfB.set(`${f.drawCalls} DRAWS  ${short(f.triangles)} TRIS  PHYS ${y.ms.toFixed(1)}  UI ${(this.cost / 1000).toFixed(2)}`); }
  }
  /** Frame time history, one column per frame: green under 17 ms, amber under 34, red above. */
  private graph(dt: number): void { const x = this.pfx, W = 90, H = 22, ms = this.g.gfx.stats.frameMs || dt * 1000, h = Math.min(H, (ms / 40) * H); this.pfi = (this.pfi + 1) % W; x.clearRect(this.pfi, 0, 2, H); x.fillStyle = ms < 17.5 ? '#7dff6a' : ms < 34 ? '#ff9a3c' : '#ff4438'; x.fillRect(this.pfi, H - h, 1, h); }
}
