/**
 * Crash Mode on screen. Follows g.modes.view.crash and nothing else:
 *   arrive   a banner with the site, its medals and a START button      guide  fly-through: labels pinned to real things, the plan, who is talking
 *   launch, crash   the bill rolls like a till, plan steps tick off      bill, done   the receipt prints line by line, a medal is stamped on it, RETRY or DRIVE ON
 * Which other parts of the HUD are visible in which phase is decided in css/crash.css through data-crash on the HUD.
 */
import type { CrashView, Game, InputAction } from '../../core/contracts';
import type { Clock } from '../../modes/crash/run';
import { Bar, Flag, Till, Txt, anim, btn, commas, el, key, punch, sentence, short, title } from '../dom';
import { MAX_LEVEL, levelFor } from '../../tasks/economy';
import { icon } from '../icons';
import { cameraIcon, canReplay, openPhoto } from '../screens/photo';
import { siteCards } from '../places';
import { LevelBadge, gearCard } from '../screens/common';
import { Aim } from './aim';
import { prizes } from './brought';
import { project, scr } from './project';
import { rectOf } from '../stage';
import { layout } from '../layout';

export const MEDAL = ['NO MEDAL', 'BRONZE', 'SILVER', 'GOLD'] as const;
const KIND: Record<string, string> = { pods: 'car', heavy: 'bus', setpiece: 'diamond', props: 'hidden', glass: 'glassy', explosive: 'burst' };
/** Lines that fit on the receipt. */ const PAPER = 8;
const money = (n: number) => '$' + commas(n);
/** The place of the call-outs under the bill, in rem: nothing else is written there. */ export const BAND = { top: 120, low: 180 };
/** Which call-out wins when two bangs come together. A finished step of the plan is what the player came for: it wins over everything. */
const RANK: [RegExp, number][] = [[/^(STEP \d DONE|ALL TO PLAN)/, 6], [/^(\$|KABOOM|GOLD|BOOM NOW|TOO FAR)/, 5], [/^(SILVER|\d+ CARS|HURRY)/, 4], [/^(BILL|\+)/, 1], [/^/, 3]];
export interface Call { a: string; b: string; tone: string; rank: number }
/** Decides which call-out is up. A new one takes the place of the old one at once. Two within a third of a second: the more important one stays, a medal waits a quarter of a second at most, everything else is dropped. STEP n DONE keeps its place for long enough to be read (a medal waits for that). Nothing else is ever queued. */
export class CallGate {
  /** Seconds since it came up, and how long it stays. */ age = 9; stay = 0; private rank = 0; private wait: { c: Call; t: number } | null = null;
  get on(): boolean { return this.age < this.stay; }
  clear(): void { this.age = 9; this.stay = 0; this.wait = null; }
  /** The call-out to show now, or null. */
  offer(a: string, b: string, tone: string): Call | null { const c: Call = { a, b, tone, rank: RANK.find(([r]) => r.test(a.toUpperCase()))![1] }; const hold = this.rank > 5 ? 0.9 : 0.35; if (this.on && this.age < hold && c.rank < this.rank) { if (c.rank > 3 && /^(SILVER|GOLD)/i.test(a) || (c.rank > 3 && this.rank < 6)) this.wait = { c, t: this.rank > 5 ? hold - this.age + 0.05 : 0.25 }; return null; } return this.take(c); }
  tick(dt: number): Call | null { this.age += dt; const w = this.wait; if (!w) return null; if (this.age >= (this.rank > 5 ? 0.9 : 0.35)) return this.take(w.c); if ((w.t -= dt) <= 0) this.wait = null; return null; }
  private take(c: Call): Call { this.wait = null; this.age = 0; this.rank = c.rank; this.stay = c.rank > 5 ? 1.5 : c.rank > 1 ? 1.15 : 0.8; return c; }
}

/** A label with a line to the thing it talks about. The box keeps its side; only transforms move. */
class Label {
  readonly root = el('div', 'cl'); private line = el('i', 'cl-l'); private dot = el('i', 'cl-d'); private box = el('div', 'cl-b'); private ic = el('span', 'cl-i'); private t: Txt; private n: Txt; private on: Flag; private key = ''; private w = 120; private h = 30; private side = 1; x = 0; y = 0; private last = '';
  constructor() { const a = el('b'), b = el('span'); this.box.append(this.ic, el('div', '', a, b)); this.t = new Txt(a); this.n = new Txt(b); this.root.append(this.line, this.dot, this.box); this.on = new Flag(this.root, 'on'); }
  hide(): void { if (this.on.on) this.on.set(false); this.key = ''; }
  place(g: Game, l: CrashView['labels'][number], W: number, H: number, u: number, i: number, others: readonly Label[], from: number): void {
    project(g, l.pos, W, H, 0.6); if (scr.behind || scr.x < from - 30 * u /* behind the plan */ || scr.x > W + 40) { if (this.on.on) this.on.set(false); return; } const px = scr.x, py = Math.max(30 * u, Math.min(H * 0.8, scr.y)), key = l.text + (l.note ?? '');
    if (key !== this.key) { this.key = key; this.t.set(l.text); this.n.set(l.note ?? ''); this.box.dataset.k = l.kind; this.ic.replaceChildren(icon(KIND[l.kind] ?? 'diamond')); this.side = px > W * 0.66 ? -1 : px < W * 0.5 ? 1 : i & 1 ? -1 : 1; this.w = this.box.offsetWidth || 120; this.h = this.box.offsetHeight || 30; this.on.set(false); }
    let bx = px + this.side * (this.w / 2 + 34 * u), by = py - 58 * u; bx = Math.min(W - this.w / 2 - 14 * u, Math.max(this.w / 2 + from, bx)); by = Math.max(74 * u, by); let pass = 0;   // moved down: look at all the others again
    for (let j = 0; j < i; j++) { const o = others[j]; if (o.on.on && Math.abs(o.x - bx) < (o.w + this.w) / 2 + 8 && Math.abs(o.y - by) < (o.h + this.h) / 2 + 6) { by = o.y + (o.h + this.h) / 2 + 8; j = -1; if (++pass > 9) break; } } this.x = bx; this.y = by;
    const ex = bx - this.side * (this.w / 2 - 6), dx = ex - px, dy = by - py, len = Math.hypot(dx, dy), k = `${Math.round(px)} ${Math.round(py)} ${Math.round(bx)} ${Math.round(by)}`;
    if (k !== this.last) { this.last = k; this.box.style.transform = `translate(${(bx - this.w / 2).toFixed(1)}px,${(by - this.h / 2).toFixed(1)}px)`; this.dot.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`; this.line.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad) scaleX(${(len / 100).toFixed(3)})`; }
    if (this.on.set(true)) anim(this.root, [{ opacity: 0 }, { opacity: 1 }], 260);
  }
}
/** The last step that is still open is worth a multiplier of two. -1: more than one is open. */
export const lastOpen = (P: CrashView['plan']): number => { let k = -1, n = 0; for (let i = 0; i < P.length; i++) if (!P[i].done) { k = i; n++; } return n === 1 ? k : -1; };
interface Step { name: string; root: HTMLElement; t: Txt; b: Txt; done: Flag; now: Flag; on: Flag }

export class CrashHud {
  readonly root = el('div', 'crash'); readonly end = el('div', 'cr-end');
  private marks = el('div', 'cr-labels'); private newsE = el('div', 'cr-newsl'); /** ... and what it has brought besides: beside the medals, never on the stamp. */ private wonE = el('div', 'cr-newsl won'); private wonT = 0; private goals: HTMLElement[] = []; readonly aim = new Aim(); private labels = [new Label(), new Label(), new Label(), new Label()];
  private name = el('div', 'cr-name'); private nA: Txt; private nB: Txt; private go: HTMLButtonElement; private goK = el('kbd'); private goT: Txt; /** The run is lost: back to the start with one tap. */ private more: HTMLButtonElement; private moreOn: Flag; private moreK = el('kbd'); private skip = el('div', 'cr-skip'); private skipT: Txt; private tap = el('div', 'cr-tap');
  private plan = el('div', 'cr-plan'); /** Said once, in the fly-through. */ private all: HTMLElement; private steps: Step[] = []; private medals: { t: Txt; on: Flag }[][] = [];
  private num = el('div', 'cr-num'); private bill = el('div', 'cr-bill'); private till = new Till('cr-till'); private mult: Txt; private multB = el('b', 'cr-mult'); private track: Bar; private ticks: HTMLElement[] = []; private tickOn: Flag[] = []; private quiet: Bar; private quietOn: Flag; private bestOn = new Flag(this.bill, 'best'); private nextT: Txt; private shown = 0; private lastMult = 1; private lastMedal = 0; private scale = 0;
  /** 14 CARS: the pile-up, counted as big as anything but the bill. Gold from the first car that nobody had here before. */ private cars = el('div', 'cr-cars'); private carsN: Txt; private carsW: Txt; private carsOn: Flag; private carsTop: Flag; private lastCars = 0;
  private deto = el('div', 'cr-deto'); private detoN: Txt; private detoT: Txt; private detoOn: Flag; private detoBar: Bar; private detoK = el('kbd');
  /** The crash has call-outs of its own: they come with their bang or not at all. */ private call = el('div', 'callout cr-call'); private cA: Txt; private cB: Txt; private gate = new CallGate(); private callW = 0; /** Where words stand in the middle right now, in pixels: a call-out of this box or of the ordinary one while the car still rolls. Rings, arrows and price tags keep out of it. */ readonly box = { on: false, low: 0, half: 0 }; /** Where the arrow over the wreck is: x, and from y0 to y1. */ readonly you = { on: false, x: 0, y0: 0, y1: 0 }; private u = 1;
  /** Points at the player's own wreck: from far up, in smoke and fire. */ private me = el('div', 'cr-me', el('b', '', 'YOU'), el('i')); private meOn: Flag; private meAt = ''; private meLow = new Flag(this.me, 'low'); private restOn = false; /** The one button that ends a crash, on every device. */ private fin: HTMLButtonElement; private finOn: Flag; private finK = el('kbd'); /** Nothing much happens any more / the rest runs by fast. */ private finDry: Flag; private finGo: Flag; private jump = 0; private lastOn = new Flag(this.root, 'last');
  /** The last seconds, counted on the marker, or beside the wreck when there is none or the two are in one place. */ private count = el('div', 'cr-count', el('b')); private countT = new Txt(this.count.firstElementChild as HTMLElement); private countOn = new Flag(this.count, 'on'); private countEnd = new Flag(this.count, 'end'); private countAt = ''; private secs = 0;
  private sheet = el('div', 'sheet'); private paper = el('div', 'paper'); private pLines = el('div', 'paper-l'); private pSite: Txt; private pTotal = new Till('paper-n'); private printed = 0; private stamp = el('div', 'stamp'); private stampT: Txt; private stampOn: Flag; private bestT: Txt; private bestF: Flag; private pileT: Txt; private pileF: Flag; private tipE = el('div', 'cr-tip'); private tipT: Txt; private total = 0; private retry: HTMLButtonElement; private drive: HTMLButtonElement; private retryK = el('kbd'); private lastPhase = ''; private medalSaid = -1;
  /** What the crash has paid, the last thing on the bill: scrap and level, as on the results of a race. */ private earn = el('div', 'cr-earn'); private lvl = new LevelBadge(); private payT: Txt; private earnT = -1; private lv = 0;
  /** Safe-area insets left and right. */ left = 0; right = 0;
  /** The phase that is on screen, '' when no crash run is going. */ phase = '';
  constructor(private g: Game, press: (a: InputAction) => void, private sound: (n: 'count' | 'buy' | 'star' | 'tap' | 'go' | 'back') => void) {
    const n1 = el('b'), n2 = el('span'); this.nA = new Txt(n1); this.nB = new Txt(n2); const gl = el('span', 'lbl'); this.goT = new Txt(gl); this.goT.set('START'); this.go = btn({ cls: 'cr-go', act: () => {} }, gl, this.goK); this.name.append(el('div', 'cr-nt', n1, n2), this.medalRow());
    const sk = el('span'); this.skip.append(sk); this.skipT = new Txt(sk);
    this.plan.append(el('small', '', 'THE PLAN'), this.all = el('small', 'cr-all', 'All of it: the last one pays +x2')); for (let i = 0; i < 4; i++) { const a = el('i', 'st-n', String(i + 1)), t = el('span'), b = el('em'), r = el('div', 'cr-step', a, t, b); a.append(icon('check')); this.plan.append(r); this.steps.push({ name: '', root: r, t: new Txt(t), b: new Txt(b), done: new Flag(r, 'done'), now: new Flag(r, 'now'), on: new Flag(r, 'on') }); }
    const tr = el('i'), tb = el('div', 'cr-track', el('div', 'cr-tr', tr)), q = el('i'), qb = el('div', 'cr-quiet', q), nx = el('span', 'cr-next'), cn = el('b'), cw = el('span'); this.cars.append(cn, cw); this.carsN = new Txt(cn); this.carsW = new Txt(cw); this.carsOn = new Flag(this.cars, 'on'); this.carsTop = new Flag(this.cars, 'top'); for (let i = 1; i < 4; i++) { const m = el('em', 'm' + i, icon('trophy')); tb.append(m); this.ticks.push(m); this.tickOn.push(new Flag(m, 'on')); }
    this.track = new Bar(tr); this.quiet = new Bar(q); this.quietOn = new Flag(qb, 'on'); this.nextT = new Txt(nx); this.mult = new Txt(this.multB); this.num.append(this.till.root, this.multB); this.bill.append(this.num, tb, qb, el('div', 'cr-row', this.cars, nx));
    const d1 = el('b'), d2 = el('span'), db = el('i'); this.detoN = new Txt(d1); this.detoT = new Txt(d2); this.detoBar = new Bar(db); this.deto.append(this.detoK, icon('burst'), el('div', 'cr-dt', d1, d2), el('div', 'bar', db)); this.detoOn = new Flag(this.deto, 'ready');
    // --- receipt
    const ps = el('span'), be = el('span', 'paper-b'), pi = el('span', 'paper-b pile'), st = el('b'); this.pileT = new Txt(pi); this.pileF = new Flag(pi, 'new'); this.pSite = new Txt(ps); this.bestT = new Txt(be); this.bestF = new Flag(be, 'new'); this.stampT = new Txt(st); this.stamp.append(icon('trophy'), st); this.stampOn = new Flag(this.stamp, 'on');
    this.paper.append(el('b', 'paper-h', 'Overkill & Sons'), ps, el('div', 'paper-w', this.pLines), el('div', 'paper-t', el('span', '', 'TOTAL'), this.pTotal.root), be, pi); this.sheet.append(this.paper, this.stamp); { const t = el('span'); this.tipE.append(el('b', '', 'NEXT TIME'), t); this.tipT = new Txt(t); }
    this.retry = btn({ cls: 'play retry nav first', aria: 'Retry', act: () => { sound('go'); press('reset'); } }, el('i', 'play-g'), el('span', 'play-t', 'RETRY'), icon('retry'), this.retryK); this.drive = btn({ cls: 'btn nav', label: 'DRIVE ON', icon: icon('roam'), act: () => { sound('back'); press('back'); } });
    this.next = btn({ cls: 'btn nav cr-nx', label: 'NEXT CRASH', icon: icon('next'), act: () => { sound('go'); if (this.asNext) this.then!.go(); else this.onNext(this.nextTo); } }); this.step = btn({ cls: 'btn nav off', label: 'NEXT', act: () => { sound('go'); this.then?.go(); } });
    { const p = el('b'); this.payT = new Txt(p); this.earn.append(this.lvl.root, el('div', 'cr-pay', icon('scrap'), p, el('span', '', 'SCRAP'))); }
    this.retry.dataset.up = '.cr-on'; this.drive.classList.add('cr-on'); this.next.dataset.down = '.cr-on';
    this.end.append(el('div', 'cr-scrim'), el('div', 'cr-side', this.medalRow('tall'), this.wonE, this.tipE), this.sheet, el('div', 'cr-btns', this.earn, this.newsE, el('div', 'cr-b2', (this.again = btn({ cls: 'btn nav cr-rp', label: 'REPLAY', icon: cameraIcon(), act: () => { sound('tap'); openPhoto(g, 'replay'); } })), this.next), el('div', 'cr-b2', btn({ cls: 'btn nav', label: 'MENU', icon: icon('home'), act: () => { sound('back'); this.onMenu(); } }), this.drive, this.step), (this.last = el('div', 'cr-b2', this.retry))));
    this.tap.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); press('confirm'); });
    this.go.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); sound('go'); press('confirm'); punch(this.go, 0.92, 160); });
    { const a = el('b'), b = el('span'); this.call.append(a, b); this.cA = new Txt(a); this.cB = new Txt(b); } this.meOn = new Flag(this.me, 'on'); this.fin = btn({ cls: 'cr-fin', label: 'FINISH', aria: 'Finish and see the bill', act: () => {} }, icon('next'), this.finK); this.finOn = new Flag(this.fin, 'on'); this.finDry = new Flag(this.fin, 'dry'); this.finGo = new Flag(this.fin, 'going'); this.fin.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); sound('tap'); press('confirm'); });
    this.more = btn({ cls: 'cr-more', aria: 'Try again', act: () => {} }, icon('retry'), el('span', 'lbl', 'TRY AGAIN'), this.moreK); this.moreOn = new Flag(this.more, 'on'); this.more.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); sound('go'); press('reset'); });
    this.root.append(this.marks, this.aim.root, this.count, this.me, this.tap, this.name, this.go, this.plan, this.bill, this.call, this.deto, this.fin, this.more, this.skip, this.end); this.marks.append(...this.labels.map((l) => l.root));
  }
  /** What the crash has brought (brought.ts): after the medal and the money, and it stays until the player goes on. */
  private bring(L: readonly string[]): void {
    const gun = L.map((x) => /^NEW WEAPON: (.+)$/i.exec(x)?.[1]).find(Boolean), g0 = gun ? gearCard(this.g, gun, 'New weapon', 'cr-news', (n) => this.sound(n)) : null; if (g0) { this.card(g0); L = L.filter((x) => !/^NEW WEAPON: /i.test(x)); } const { cards, rest } = prizes(L, g0 ? 1 : 2); for (const q of cards) this.card(el('div', 'cr-news', icon(q.icon), el('div', '', el('small', '', q.small), el('b', '', q.big), q.line ? el('span', '', q.line) : null))); if (rest) this.wonE.append(el('span', 'cr-also', `Also: ${rest}`)); if (cards.length) this.sound('star');
  }
  private unwon(): void { this.wonT = 1.5; this.wonE.replaceChildren(); this.wonE.parentElement?.classList.remove('won'); }
  private card(e: HTMLElement): void { if (this.wonE.children.length > 1) return; /* two at most */ this.wonE.append(e); this.wonE.parentElement!.classList.add('won'); anim(e, [{ transform: 'translateX(-16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260, undefined, 'backwards', 80 * this.wonE.children.length); }
  /** Something was won with this crash: a vehicle (a tap shows it in the garage) or a goal. It waits for the receipt. */
  news(small: string, big: string, line: string, open?: () => void): void {
    const t = el('div', '', el('small', '', small), el('b', '', big), el('span', '', line)), e = open ? btn({ cls: 'cr-news car nav', act: open }, icon('car'), t, icon('next')) : el('div', 'cr-news', icon('check'), t); if (!open) { this.goals.push(e); if (this.phase === 'done' && this.wonT < 0) this.card(e); return; } this.newsE.replaceChildren(e); if (this.phase === 'done') anim(e, [{ transform: 'scale(1.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260);
  }
  private medalRow(cls = ''): HTMLElement { const r = el('div', 'cr-meds ' + cls), row: { t: Txt; on: Flag }[] = []; for (let i = 1; i < 4; i++) { const t = el('span'), m = el('div', 'cr-med m' + i, icon('trophy'), t); r.append(m); row.push({ t: new Txt(t), on: new Flag(m, 'on') }); } this.medals.push(row); return r; }
  setDevice(d: 'touch' | 'keyboard' | 'gamepad'): void {
    const set = (e: HTMLElement, k: string) => { e.textContent = key(k); e.classList.toggle('off', !k); }, t = d === 'touch'; set(this.goK, t ? '' : d === 'keyboard' ? 'ENTER' : 'L3'); set(this.detoK, t ? '' : d === 'keyboard' ? 'X' : 'RB'); for (const k of [this.finK, this.moreK]) set(k, t ? '' : d === 'keyboard' ? 'ENTER' : 'Y'); set(this.retryK, t ? '' : d === 'keyboard' ? 'ENTER' : 'A'); this.skipT.set(t ? 'TAP TO SKIP' : d === 'keyboard' ? 'ENTER TO SKIP' : 'Y TO SKIP');
  }
  /** Set by the interface. */ onMenu: () => void = () => {}; onNext: (event: string) => void = () => {}; /** The next station of the first session: the small button; the big one (`first`) only after the very first run. */ onThen: () => { label: string; first: boolean; go(): void } | null = () => null; private then: { label: string; first: boolean; go(): void } | null = null; /** Is RETRY the big button (next.ts, crashAgain)? Asked once for every bill. */ onAgain: (C: CrashView) => boolean = () => true; private retryBig = true; /** The station stands in the place of NEXT CRASH, or on a button of its own beside MENU. */ private asNext = false; private step: HTMLButtonElement; private next: HTMLButtonElement; private nextTo = '';
  /** Menus are off while driving, but the receipt has buttons that arrow keys and the pad must reach. */
  /** The crash once more (src/replay). */ private again: HTMLElement; /** The row of RETRY. When the next step is the big button, REPLAY stands here: beside the big one it would lie on the paper. */ private last: HTMLElement;
  get nav(): HTMLElement | null { return this.phase === 'done' ? this.end : null; }
  /** A call-out during the crash. Returns the seconds it stays, 0 = not shown. */
  say(a: string, b: string, tone: string): number { const c = this.gate.offer(a, b, tone); return c ? this.show(c) : 0; }
  private show(c: Call): number {
    this.call.className = 'callout cr-call on t-' + c.tone + (c.a.length > 16 ? ' long' : ''); this.cA.set(c.a.toUpperCase()); this.cB.set(c.b.toUpperCase()); this.callW = this.call.offsetWidth / 2 || 120 * this.u; this.box.half = this.callW; this.box.low = this.call.offsetTop + this.call.offsetHeight || BAND.low * this.u; const T = 'translateX(-50%) ';
    anim(this.call, [{ transform: T + 'scale(1.28)', opacity: 0.3 }, { transform: T + 'scale(.97)', opacity: 1, offset: 0.1 }, { transform: T + 'scale(1)', opacity: 1, offset: 0.16 }, { transform: T + 'scale(1)', opacity: 1, offset: 0.88 }, { transform: T, opacity: 0 }], this.gate.stay * 1000, 'ease-out', 'both'); return this.gate.stay;
  }
  /** The last look: nothing to steer any more, so stick and buttons leave the screen. */
  private rest_(on: boolean): void { if (on === this.restOn) return; this.restOn = on; this.root.closest('#ui')?.classList.toggle('cr-rest', on); }
  /** BOOM is loaded but the plan wants it somewhere else first: the button does not call for a thumb yet. */
  private waitOn = false; private wait_(on: boolean): void { if (on === this.waitOn) return; this.waitOn = on; this.root.closest('#ui')?.classList.toggle('boom-wait', on); }
  reset(): void { this.gate.clear(); this.phase = this.lastPhase = ''; this.shown = 0; this.printed = 0; this.rest = null; this.pLines.replaceChildren(); this.medalSaid = -1; this.stampOn.set(false); this.aim.hide(); this.tipE.classList.remove('on'); this.newsE.replaceChildren(); this.goals.length = 0; this.unwon(); this.earnT = -1; this.earn.classList.remove('on'); }

  update(dt: number, W: number, H: number, u: number): void {
    const C = this.g.modes.view.crash; this.rest_(C?.phase === 'crash' && !!C.last); this.wait_(C?.phase === 'crash' && (C.boom === 'keep' || C.boom === 'steer')); if (!C) { this.phase = ''; return; } this.phase = C.phase; const p = C.phase; this.u = u; { const c = this.gate.tick(dt); if (c) this.show(c); } if (p === 'crash') this.box.on = this.gate.on;
    if (p !== this.lastPhase) this.enter(C, this.lastPhase);
    if (p === 'cruise') return;
    if (p === 'guide') for (let i = 0; i < 4; i++) { const l = C.labels[i]; if (l) this.labels[i].place(this.g, l, W, H, u, i, this.labels, this.left + 236 * u); else this.labels[i].hide(); }
    if (p === 'arrive' || p === 'guide' || p === 'launch' || p === 'crash') this.planSync(C);
    if (p === 'launch' || p === 'crash') { this.run(C, dt); this.aim.words = this.box; if ((this.boardT -= dt) <= 0) { this.boardT = 0.4; const q = rectOf(this.plan), B = this.board; B.l = q.left; B.r = q.right; B.b = q.bottom; this.aim.board = q.width ? B : null; } this.aim.update(this.g, C.mark, W, H, u, this.left, this.right, false); } else this.aim.hide(); if (p === 'crash') this.find(W, H, u); this.last3(p === 'crash' ? (C as CrashView & Clock).secs ?? 0 : 0, W, u);
    if (this.moreOn.set((p === 'launch' || p === 'crash') && !!C.again) && C.again) anim(this.more, [{ transform: 'scale(.5)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], 240);
    this.finOn.set(p === 'crash' && (!!C.finish || !!C.fast) && !C.last); this.finDry.set(!!C.over && !C.fast); this.finGo.set(!!C.fast); this.lastOn.set(p === 'crash' && !!C.last);
    if (p === 'bill' || p === 'done') this.receipt(C, dt);
  }
  private enter(C: CrashView, was: string): void {
    const p = (this.lastPhase = C.phase), s = C.site; this.nA.set(title(s?.name ?? '')); this.nB.set(s?.blurb ?? ''); if (p !== 'guide') for (const l of this.labels) l.hide();
    for (const row of this.medals) for (let i = 0; i < 3; i++) { row[i].t.set('$' + short(C.medals[i])); row[i].on.set(p === 'bill' || p === 'done' ? false : Math.max(C.medal, C.won ?? 0) > i); }
    if (p === 'bill') this.again.classList.toggle('off', !canReplay(this.g));
    if (p === 'bill' || p === 'done') { const L0 = siteCards(this.g).filter((q) => q.open && q.ready), i = L0.findIndex((q) => q.id === s?.id), L = L0.slice(i + 1).concat(L0.slice(0, Math.max(0, i))), n = L.find((q) => q.medal < 3) ?? L[0]; this.nextTo = n?.event ?? ''; if (p === 'bill' || was !== 'bill') { this.then = this.onThen(); this.retryBig = this.onAgain(C) || !n; } /* asked once: the buttons do not change while the medal is stamped */ const T = this.then, line = !this.retryBig || !!T?.first; this.asNext = !!T && (this.retryBig || T.first); /* one big button: RETRY, NEXT CRASH, or after the very first run the next step */ this.next.querySelector('.lbl')!.textContent = this.asNext ? T!.label : 'Next crash'; this.next.classList.toggle('off', !n && !T); { const own = !!T && !this.asNext && !(this.g.modes as { roamWaiting?: boolean }).roamWaiting; this.step.querySelector('.lbl')!.textContent = T?.label ?? ''; this.step.classList.toggle('off', !own); this.drive.classList.toggle('off', own); } this.next.closest('.cr-btns')?.classList.toggle('line', line); this.next.parentElement?.classList.toggle('last', line); this.next.classList.toggle('first', line); this.retry.classList.toggle('first', !line); (line ? this.last : this.next.parentElement!).prepend(this.again); }
    if (p === 'arrive') { this.goT.set('START'); anim(this.name, [{ transform: 'translateX(-50%) translateY(-60%)', opacity: 0 }, { transform: 'translateX(-50%)', opacity: 1 }], 260); anim(this.go, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260); }
    if (p === 'launch' || (p === 'crash' && was !== 'launch')) { this.newsE.replaceChildren(); this.goals.length = 0; this.shown = 0; this.till.set(0); this.lastMult = 1; this.lastMedal = this.lastCars = 0; this.scale = Math.max(1, C.medals[2]) * 1.12; this.ticks.forEach((t, i) => { t.style.left = `${Math.min(C.medals[i] / this.scale, i < 2 ? C.medals[i + 1] / this.scale - 0.06 : 1) * 100}%`; /* two cups never lie on each other */ this.tickOn[i].set(false); }); }
    if (p === 'bill' || (p === 'done' && was !== 'bill')) { this.unwon(); this.earnT = -1; this.earn.classList.remove('on'); this.printed = 0; this.total = this.shown2 = 0; this.rest = null; this.pLines.replaceChildren(); this.pSite.set(title(s?.name ?? '')); this.pTotal.set((this.shown2 = 0)); this.stampOn.set(false); this.medalSaid = -1; this.tipE.classList.remove('on'); this.bestT.set(''); this.bestF.set(false); this.pileT.set(''); this.pileF.set(false); anim(this.sheet, [{ transform: 'translateY(-12%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260); }
  }
  /** The arrow over the wreck, from the moment the picture has stepped back a little. Where a call-out or the words of the target are in the way it points from below. */
  private find(W: number, H: number, u: number): void {
    project(this.g, this.g.vehicles.player.pos, W, H, 1.9); const x = Math.min(W - 40 * u, Math.max(40 * u, scr.x)), top = scr.y, over = (y0: number, y1: number): boolean => { const K = this.aim.keep; return (y0 < BAND.top * u && Math.abs(x - W / 2 - layout.off) < 200 * u) || (this.gate.on && y0 < BAND.low * u && y1 > BAND.top * u && Math.abs(x - W / 2 - layout.off) < this.callW + 24 * u) || (K.on && Math.abs(x - K.x) < K.w + 22 * u && y1 > K.y - K.h - 2 && y0 < K.y + K.h + 2); };
    const visible = !scr.behind && scr.depth > 9 && scr.x > -20 && scr.x < W + 20 && scr.y > -20 && scr.y < H + 20, k0 = scr.depth; project(this.g, this.g.vehicles.player.pos, W, H, -0.6); const foot = scr.y + 6 * u, low = over(top - 40 * u, top - 2 * u) && !over(foot, foot + 40 * u) && foot + 44 * u < H * 0.84 && k0 > 9, y = low ? Math.max(BAND.top * u, foot) : Math.min(H * 0.86, Math.max((this.gate.on ? BAND.low + 40 : BAND.top + 40) * u, top)); this.meLow.set(low); this.aim.near(Math.hypot(this.aim.x - x, this.aim.y - y - (low ? 25 : -25) * u) < 46 * u); this.meOn.set(visible && !this.g.modes.view.crash!.last); { const Y = this.you; Y.on = this.meOn.on; Y.x = x; Y.y0 = low ? y : y - 40 * u; Y.y1 = low ? y + 40 * u : y; } const k = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; if (k !== this.meAt) { this.meAt = k; this.me.style.transform = k; }
  }
  /** 5, 4, 3, 2, 1: how long the stick still works. */
  private last3(n: number, W: number, u: number): void {
    if (this.countOn.set(n > 0) || n !== this.secs) { this.secs = n; if (n > 0) { this.countT.set(String(n)); this.countEnd.set(n <= 3); punch(this.count.firstElementChild!, n <= 3 ? 1.7 : 1.3, 260); if (n <= 3) { this.sound('count'); this.g.haptics.pulse(0.3, 20); } } } if (n <= 0) return;
    const A = this.aim, Y = this.you, own = A.keep.on && !A.root.classList.contains('there'), s = Y.x > W - 90 * u ? -1 : 1, x = own ? A.x : Y.x + s * 46 * u, y = own ? A.y : (Y.y0 + Y.y1) / 2, k = `translate(${Math.round(x)}px,${Math.round(y)}px)`; if (k !== this.countAt) { this.countAt = k; this.count.style.transform = k; }
  }
  private board = { l: 0, r: 0, b: 0 }; private boardT = 0;
  private planSync(C: CrashView): void { for (let i = 0; i < 4; i++) { const s = this.steps[i], q = C.plan[i]; s.on.set(!!q); if (!q) continue; if (!q.done || s.name !== q.text) s.b.set(q.lucky ? `Lucky +$${short(q.lucky)}` : q.far ? 'TOO FAR' : q.gone ? 'MISSED' : `+$${short(q.bonus)} +x${lastOpen(C.plan) === i ? 2 : 1}`); s.root.classList.toggle('luck', (!!q.lucky || !!q.gone) && !q.done); s.root.classList.toggle('lost', !!q.gone && !q.done); s.root.classList.toggle('hot', !!q.hot && !q.done && !q.lucky); s.root.classList.toggle('stay', !!q.lucky || (!!q.hot && !q.done)); s.name = q.text; s.t.set(q.text); s.now.set(q.now && !q.done); if (s.done.set(q.done) && q.done) punch(s.root, 1.12, 300); } }
  private run(C: CrashView, dt: number): void {
    const d = C.bill - this.shown; this.jump -= dt; if (C.phase === 'crash' && this.jump <= 0 && d > 40_000 && d > this.shown * 0.05) { this.jump = 0.4; punch(this.num, 1 + Math.min(0.3, 0.1 + d / (this.shown + 1) * 0.2), 260); } if (d !== 0) { this.shown = Math.abs(d) < 1 ? C.bill : this.shown + d * Math.min(1, dt * 6) + Math.sign(d) * Math.min(Math.abs(d), 900 * dt); this.till.set(this.shown); }
    if (C.mult !== this.lastMult) { if (C.mult > this.lastMult) punch(this.multB, 1.6, 320); this.lastMult = C.mult; } this.mult.set(C.mult > 1 ? 'x' + (Number.isInteger(C.mult) ? C.mult : C.mult.toFixed(1)) : '');
    this.track.set(this.shown / this.scale); let m = 0; for (let i = 0; i < 3; i++) if (this.shown >= C.medals[i]) m = i + 1; if (m !== this.lastMedal) { for (let i = 0; i < 3; i++) this.tickOn[i].set(i < m); if (m > this.lastMedal) { punch(this.ticks[m - 1], 2, 400); this.sound('star'); } this.lastMedal = m; } const rec = C.best > 0 && this.shown > C.best; if (this.bestOn.set(rec) && rec) { punch(this.till.root, 1.3, 380); this.sound('star'); } this.nextT.set(rec ? 'NEW BEST BILL' : m < 3 ? `${sentence(MEDAL[m + 1])} $${short(C.medals[m])}` : 'GOLD');
    { const n = C.phase === 'crash' ? C.cars ?? 0 : 0, top = !!C.most && n > C.most; this.carsOn.set(n > 0); if (n !== this.lastCars) { if (n > this.lastCars) punch(this.cars, n % 5 ? 1.18 : 1.5, n % 5 ? 160 : 320); this.lastCars = n; this.carsN.set(String(n)); this.carsW.set(top ? 'CARS, BIGGEST YET' : n === 1 ? 'CAR' : 'CARS'); } if (this.carsTop.set(top) && top) this.sound('star'); }
    this.quietOn.set(C.phase === 'crash' && C.quiet > 0.4); if (C.quiet > 0.4) this.quiet.set(1 - C.quiet / 4);
    const D = C.detonator; if (this.detoOn.set(D.ready) && D.ready) punch(this.deto, 1.2, 300);
    this.detoN.set(D.ready ? 'DETONATE' : String(Math.max(0, D.need - D.have))); this.detoT.set(D.ready ? '' : D.need - D.have === 1 ? 'WRECK TO GO' : 'WRECKS TO GO'); this.detoBar.set(D.ready ? 1 : D.have / Math.max(1, D.need));
  }
  /** The paper is full: the smallest line joins "SMALL CHANGE" at the bottom, so the big ones stay where they were printed. */
  private rest: HTMLElement | null = null;
  private fold(): void {
    let low: HTMLElement | null = null; const all = [...this.pLines.children] as HTMLElement[], num = (e: HTMLElement) => Number(e.dataset.n) || 0; const drop = () => { low = null; for (const e of all) if (e !== this.rest && e.isConnected && (!low || Math.abs(num(e)) < Math.abs(num(low)))) low = e; const n = low ? num(low) : 0; low?.remove(); return n; };
    let n = drop(); if (!this.rest) { n += drop(); this.rest = el('div', 'pl-l rest', el('span', '', 'SMALL CHANGE'), el('b')); this.rest.dataset.n = '0'; this.pLines.append(this.rest); } const v = num(this.rest) + n; this.rest.dataset.n = String(v); this.rest.lastElementChild!.textContent = (v < 0 ? '-' : '') + money(Math.abs(v));
  }
  private receipt(C: CrashView, dt: number): void {
    while (this.printed < C.lines.length) {
      const l = C.lines[this.printed++]; if (this.pLines.children.length >= PAPER) this.fold(); const e = el('div', 'pl-l', el('span', '', l.text), el('b', '', (l.amount < 0 ? '-' : '') + money(Math.abs(l.amount)))); e.dataset.n = String(l.amount); if (this.rest) this.rest.before(e); else this.pLines.append(e); this.total = Math.max(this.total, C.bill && this.printed === C.lines.length && C.phase === 'done' ? C.bill : this.total + l.amount);
      anim(e, [{ transform: 'translateY(-8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 140); this.sound('count');
    }
    const want = C.phase === 'done' ? C.bill : Math.min(C.bill || 1e12, this.total), d = want - this.shown2; if (d !== 0) { this.shown2 = Math.abs(d) < 1 ? want : this.shown2 + d * Math.min(1, dt * 12); this.pTotal.set(this.shown2); }
    if (C.phase === 'done' && C.paid) this.paid(C.paid, dt); if (C.phase === 'done' && this.wonT > 0 && (this.wonT -= dt) <= 0) { this.wonT = -1; this.bring(C.brought ?? []); for (const e of this.goals) this.card(e); }
    if (C.phase !== 'done' || this.medalSaid === C.medal) return; this.medalSaid = C.medal; this.tipT.set(C.tip ?? ''); this.tipE.classList.toggle('on', !!C.tip); if (C.tip) anim(this.tipE, [{ opacity: 0, transform: 'translateX(-20px)' }, { opacity: 1, transform: 'none' }], 260, undefined, 'backwards', 500);
    for (const row of this.medals) for (let i = 0; i < 3; i++) row[i].on.set(C.medal > i); const fresh = C.bill > 0 && C.bill >= C.best; this.bestT.set(fresh ? 'NEW BEST BILL' : 'Best ' + money(C.best)); this.bestF.set(fresh); { const n = C.cars ?? 0, m = C.most ?? 0, top = n > m && n > 4; this.pileT.set(top ? `BIGGEST PILE-UP: ${n} CARS` : m > 4 ? `Biggest pile-up: ${m} cars` : ''); this.pileF.set(top); }
    this.stamp.className = 'stamp on m' + C.medal; this.stampT.set(MEDAL[C.medal]); this.stampOn.set(true); anim(this.stamp, [{ transform: 'rotate(-6deg) scale(1.9)', opacity: 0 }, { transform: 'rotate(-6deg) scale(.96)', opacity: 1, offset: 0.65 }, { transform: 'rotate(-6deg) scale(1)', opacity: 1 }], 280, 'cubic-bezier(.4,0,.6,1)', 'backwards', 260); this.sound(C.medal ? 'star' : 'tap'); this.g.haptics.pulse(0.8, 60);
    anim(this.retry.querySelector('.play-t')!, [{ transform: 'scale(1.18)' }, { transform: 'none' }], 200);   // the button itself never moves: it can be pressed from the first moment
  }
  /** After the medal: the scrap counts up and the level fills, in a second. */
  private paid(q: { scrap: number; fame: number }, dt: number): void {
    const n = this.g.save.d.notoriety, from = Math.max(0, n - q.fame); if (this.earnT < 0) { this.earnT = 0; this.payT.set('+0'); this.lvl.set(from); this.lv = Math.min(MAX_LEVEL, levelFor(from)); this.lvl.root.classList.remove('up'); this.earn.classList.add('on'); anim(this.earn, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 240, undefined, 'backwards', 500); }
    if (this.earnT > 2) return; this.earnT += dt; const k = Math.min(1, Math.max(0, (this.earnT - 0.7) / 1)), p = 1 - (1 - k) ** 3; this.payT.set('+' + commas(q.scrap * p)); const lv = this.lvl.set(from + q.fame * p); if (lv > this.lv) { this.lv = lv; punch(this.lvl.root, 1.25, 340); this.sound('star'); this.lvl.root.classList.add('up'); }
  }
  private shown2 = 0;
}
