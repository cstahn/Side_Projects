/** What every menu screen needs from the interface, plus shared pieces: header, scrap and level badges, sliders, switches, choices. */
import type { Game, Goal, ScreenId } from '../../core/contracts';
import type { Before } from '../points';
import { getIn, goodChoice, type CarCard } from '../fleet';
import type { ModeId } from '../../core/types';
import type { After, Step } from '../next';
import { levelProgress } from '../../tasks/economy';
import { lightAt } from '../../modes/events';
import { Txt, btn, commas, el, title, type Kid } from '../dom';
import { icon } from '../icons';
import { chooseGear, gearOf } from '../../weapons/gear';
import { WEAPONS } from '../../weapons/defs';
import { at, rectOf } from '../stage';

export type UiSound = 'move' | 'tap' | 'back' | 'buy' | 'no' | 'star' | 'count' | 'go' | 'open';
export interface RunGoal { car: string; text: string; scrap: number; last: boolean }
export interface Shell {
  readonly g: Game;
  show(s: ScreenId): void;
  back(): void;
  sound(n: UiSound): void;
  /** Start driving. Runs inside a tap, so it also unlocks sound and the tilt sensor. */
  play(mode: ModeId, eventId?: string): void;
  /** Go to a place in the open city: at once when you are driving, otherwise by starting a drive. */
  drive(to: Goal): void;
  /** Out of the side job that is running, and on with the drive. */ leaveJob(): void;
  /** Goals finished and vehicles won in the run that just ended. */ harvest(): { goals: RunGoal[]; won: CarCard[] };
  /** The garage, with this vehicle on the floor. */ showCar(id: string): void;
  /** The one clear next step (next.ts), for the title and the menu. */ step(): Step;
  /** The two buttons of the last run's results, and the line beside them (next.ts). */ after(): After;
  /** The settings, open at this switch. */ setting(id: string): void;
  /** Into a vehicle that was just won, and what that starts, in words. */ ride(id: string): { where: string; go(): void };
  /** The garage, open at what the scrap buys. */ shop(tab: string): void;
  /** Start it, in this vehicle if one is named. */ go(s: Step, car?: string): void;
  /** The garage was opened from the results: DRIVE goes on from there. */ fresh: boolean;
  /** Paused in free roam: the car can be changed on the spot. */ readonly swapping: boolean;
  /** False during a race and other runs that end by themselves. */ readonly canDrive: boolean;
  /** Best score and time from before this run. */ readonly before: Before;
  /** Everything the interface remembers about progress: best times, places seen on the map. */ forget(): void;
  retry(): void;
  quit(): void;
  eventMode: ModeId; /** The event page opens on this one, once. */ eventPick: string;
  askTilt(): Promise<boolean>;
  calibrateTilt(): void;
  tiltState(): string;
  note(a: string, b?: string, tone?: 'good' | 'bad' | 'info'): void;
  refocus(): void;
}
/** Left, top, right, bottom. */ export type Room = [number, number, number, number];
export interface Screen {
  readonly root: HTMLElement;
  /** Which part of the screen is free for the car, in CSS pixels. The camera fits the whole car into it (render/camera.ts). */ free?(): Room;
  enter(): void;
  leave?(): void;
  /** The stage has another size: the page was turned while this is open. */ size?(): void;
  update?(dt: number): void;
  tab?(d: -1 | 1): void;
}

export function header(sh: Shell, name: string, ...right: Kid[]): HTMLElement {
  return el('header', 'hd', btn({ cls: 'hd-b nav', icon: icon('back'), aria: 'Back', act: () => { sh.sound('back'); sh.back(); } }), el('h1', '', name), el('div', 'hd-r', ...right));
}
/** Scrap purse. Counts up or down when it changes. */
export class Purse {
  readonly root = el('div', 'purse', icon('scrap')); private t: Txt; private v = -1; private shown = 0;
  constructor(private sh: Shell) { const b = el('b'); this.root.append(b); this.t = new Txt(b); }
  sync(): void { this.shown = this.v = this.sh.g.save.d.scrap; this.t.set(commas(this.v)); }
  update(dt: number): void {
    const want = this.sh.g.save.d.scrap; if (this.shown === want) return;
    const d = want - this.shown; this.shown = Math.abs(d) < 1.5 ? want : this.shown + d * Math.min(1, dt * 9); this.t.set(commas(this.shown));
  }
}
/** Level number and the way to the next one. */
export class LevelBadge {
  readonly root = el('div', 'lvl'); private n: Txt; private bar = el('i'); private s: Txt;
  constructor() { const b = el('b'), s = el('span'); this.root.append(el('small', '', 'LEVEL'), b, el('div', 'lvl-r', el('div', 'bar', this.bar), s)); this.n = new Txt(b); this.s = new Txt(s); }
  set(notoriety: number): number { const p = levelProgress(notoriety); this.n.set(String(p.level)); this.bar.style.transform = `scaleX(${p.share.toFixed(3)})`; this.s.set(p.need ? `${commas(p.need - p.into)} TO GO` : 'TOP OF THE BILL'); return p.level; }
}
/** "GOOD CHOICE: TUSK": small, only when you own something better for this event than what you are in. One tap and you are in it. */
export class Adviser {
  readonly root: HTMLButtonElement; private t: Txt; private car = '';
  constructor(private sh: Shell) { const l = el('span', 'lbl'); this.t = new Txt(l); this.root = btn({ cls: 'btn nav advice off', icon: icon('car'), act: () => this.take() }, l); }
  set(event: string | null): void { const c = event ? goodChoice(this.sh.g, event) : null; this.car = c?.id ?? ''; this.root.classList.remove('taken'); this.root.classList.toggle('off', !c); if (c) this.t.set(`Good choice: ${title(c.name)}`); }
  private take(): void { const name = this.t.value.replace('Good choice: ', ''); if (!this.car || !getIn(this.sh.g, this.car)) return; this.car = ''; this.sh.sound('buy'); this.sh.g.haptics.pulse(0.4, 30); this.t.set(`You are in ${name}`); this.root.classList.add('taken'); }
}
export function stars(n: number, of = 3): HTMLElement { const r = el('span', 'stars'); for (let i = 0; i < of; i++) r.append(icon('star', i < n ? 'on' : '')); r.setAttribute('aria-label', `${n} of ${of} stars`); return r; }

/** What the light is like: the sun, the low sun or the moon, for cards (no word) and lists. */
export const lightMark = (hour: number, word = true): HTMLElement => { const l = lightAt(hour), s = el('span', 'lit l-' + l, icon(l === 'morning' ? 'day' : l), word ? l[0].toUpperCase() + l.slice(1) : null); s.setAttribute('aria-label', l); return s; };
/** Free roam: which time of day. The same control in the pause menu and in the settings. */
export const roamLight = (sh: Shell, label = 'Free roam light', sub = 'Cycle: day and night take turns.'): Control => choice(sh, label, sub, [['day', 'DAY'], ['sunset', 'SUNSET'], ['night', 'NIGHT'], ['cycle', 'CYCLE']], () => sh.g.settings.v.roamLight, (v) => sh.g.settings.set({ roamLight: v }));

/** A weapon that was just won: what it does, and one button that puts it on the roof, here and now. `cls` = the look of the cards around it. Null = no weapon has this name. */
export function gearCard(g: Game, name: string, small: string, cls: string, sound: (n: 'buy' | 'tap') => void): HTMLElement | null {
  const w = WEAPONS.find((q) => q.name === name.toUpperCase()); if (!w) return null; const on = (): boolean => gearOf(g.save.d).id === w.id, em = el('em', 'un-dr', on() ? 'On the roof' : 'Put it on'), e = btn({ cls: `${cls} gearc nav`, aria: `${title(w.name)}: put it on the roof`, act: () => { if (on() || !chooseGear(g.save, w.id)) { sound('tap'); return; } sound('buy'); g.haptics.pulse(0.5, 35); em.textContent = 'On the roof'; e.classList.add('worn'); } }, icon(w.icon as never), el('div', '', el('small', '', small), el('b', '', title(w.name)), el('span', '', w.blurb.split('. ')[0].replace(/\.$/, ''))), em); e.classList.toggle('worn', on()); return e;
}

// ------------------------------------------------------------------ value controls
export interface Control { root: HTMLElement; sync(): void }
export function slider(sh: Shell, label: string, sub: string, get: () => number, set: (v: number) => void, lo: number, hi: number, show: (v: number) => string, done?: () => void): Control {
  const fill = el('i'), knob = el('b'), track = el('div', 'sl-t', fill, knob), val = el('em'), t = new Txt(val), root = el('div', 'row nav row-sl', el('div', 'row-l', el('span', '', label), el('small', '', sub)), track, val);
  root.dataset.adj = ''; root.setAttribute('role', 'slider'); root.setAttribute('aria-label', label);
  const sync = () => { const k = (get() - lo) / (hi - lo); fill.style.transform = `scaleX(${k.toFixed(3)})`; knob.style.left = `${(k * 100).toFixed(1)}%`; t.set(show(get())); root.setAttribute('aria-valuetext', show(get())); };
  const to = (e: PointerEvent) => { const r = rectOf(track), k = Math.min(1, Math.max(0, (at(e).x - r.left) / r.width)), st = (hi - lo) / 20; set(Math.round((lo + k * (hi - lo)) / st) * st); sync(); };
  let id = -1; const grab = track;
  grab.addEventListener('pointerdown', (e) => { id = e.pointerId; try { grab.setPointerCapture(id); } catch { /* test event */ } to(e); });
  grab.addEventListener('pointermove', (e) => { if (e.pointerId === id) to(e); });
  const end = (e: PointerEvent) => { if (e.pointerId === id) { id = -1; sh.sound('tap'); done?.(); } }; grab.addEventListener('pointerup', end); grab.addEventListener('pointercancel', end);
  root.addEventListener('adj', (e) => { set(Math.min(hi, Math.max(lo, get() + ((hi - lo) / 20) * (e as CustomEvent<number>).detail))); sync(); sh.sound('move'); done?.(); });
  return { root, sync };
}
export function toggle(sh: Shell, label: string, sub: string, get: () => boolean, set: (v: boolean) => void): Control {
  const word = el('em'), t = new Txt(word), root = btn({ cls: 'row nav row-tg', act: () => { set(!get()); sync(); sh.sound('tap'); } }, el('div', 'row-l', el('span', '', label), el('small', '', sub)), el('div', 'sw', el('i')), word);
  root.dataset.adj = ''; root.setAttribute('role', 'switch');
  const sync = () => { root.classList.toggle('on', get()); root.setAttribute('aria-checked', String(get())); t.set(get() ? 'ON' : 'OFF'); };
  root.addEventListener('adj', (e) => { const v = (e as CustomEvent<number>).detail > 0; if (v !== get()) { set(v); sync(); sh.sound('tap'); } });
  return { root, sync };
}
/** A row that acts only after it was held down for `ms`: with a finger, the mouse, ENTER or the pad. Letting go early undoes it. */
export function holdRow(label: string, sub: string, word: string, ms: number, begin: () => void, act: () => void): HTMLElement {
  const fill = el('i'), root = btn({ cls: 'row nav row-bt danger row-hold', act: (e) => { if ((e as MouseEvent).detail === 0) start(true); } }, el('div', 'row-l', el('span', '', label), el('small', '', sub)), el('div', 'hold', fill, icon('trash'), el('b', '', word))); let t0 = 0, timer = 0;
  const stop = () => { clearInterval(timer); timer = 0; root.classList.remove('held'); fill.style.transform = 'scaleX(0)'; for (const n of ENDS) window.removeEventListener(n, stop, true); window.removeEventListener('keyup', stop, true); };
  const pad = () => !!navigator.getGamepads?.().find((q) => q && q.connected && q.mapping === 'standard')?.buttons[0]?.pressed;
  const start = (key = false) => {
    if (timer) return; const byPad = key && pad(); t0 = performance.now(); begin(); root.classList.add('held'); if (key) window.addEventListener('keyup', stop, true); else for (const n of ENDS) window.addEventListener(n, stop, true);
    timer = window.setInterval(() => { if ((byPad && !pad()) || !root.getClientRects().length) { stop(); return; } const k = (performance.now() - t0) / ms; fill.style.transform = `scaleX(${Math.min(1, k).toFixed(3)})`; if (k >= 1) { stop(); act(); } }, 30);
  };
  root.addEventListener('pointerdown', () => start()); root.addEventListener('pointerleave', () => { if (timer) stop(); }); return root;
}
const ENDS = ['pointerup', 'pointercancel', 'blur'] as const;
export function choice<T extends string>(sh: Shell, label: string, sub: string, opts: readonly (readonly [T, string])[], get: () => T, set: (v: T) => void): Control {
  const box = el('div', 'seg'), bs = opts.map(([v, n]) => { const b = btn({ cls: 'seg-b', label: n, act: (e) => { e.stopPropagation(); set(v); sync(); sh.sound('tap'); } }); b.tabIndex = -1; box.append(b); return b; });
  const root = el('div', 'row nav row-ch', el('div', 'row-l', el('span', '', label), el('small', '', sub)), box); root.dataset.adj = ''; root.setAttribute('role', 'group'); root.setAttribute('aria-label', label);
  const sync = () => bs.forEach((b, i) => { const on = opts[i][0] === get(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  const move = (d: number) => { const i = opts.findIndex((o) => o[0] === get()), j = Math.min(opts.length - 1, Math.max(0, i + d)); if (i !== j) { set(opts[j][0]); sync(); sh.sound('move'); } };
  root.addEventListener('adj', (e) => move((e as CustomEvent<number>).detail)); root.addEventListener('click', () => { const i = opts.findIndex((o) => o[0] === get()); set(opts[(i + 1) % opts.length][0]); sync(); sh.sound('tap'); });
  return { root, sync };
}
