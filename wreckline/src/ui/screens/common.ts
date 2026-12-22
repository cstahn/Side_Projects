/** What every menu screen needs from the interface, plus shared pieces: header, scrap and level badges, sliders, switches, choices. */
import type { Game, Goal, ScreenId } from '../../core/contracts';
import type { Before } from '../points';
import type { ModeId } from '../../core/types';
import { levelProgress } from '../../tasks/economy';
import { lightAt } from '../../modes/events';
import { Txt, btn, commas, el, type Kid } from '../dom';
import { icon } from '../icons';

export type UiSound = 'move' | 'tap' | 'back' | 'buy' | 'no' | 'star' | 'count' | 'go' | 'open';
export interface Shell {
  readonly g: Game;
  show(s: ScreenId): void;
  back(): void;
  sound(n: UiSound): void;
  /** Start driving. Runs inside a tap, so it also unlocks sound and the tilt sensor. */
  play(mode: ModeId, eventId?: string): void;
  /** Go to a place in the open city: at once when you are driving, otherwise by starting a drive. */
  drive(to: Goal): void;
  /** False during a race and other runs that end by themselves. */ readonly canDrive: boolean;
  /** Best score and time from before this run. */ readonly before: Before;
  retry(): void;
  quit(): void;
  eventMode: ModeId;
  askTilt(): Promise<boolean>;
  calibrateTilt(): void;
  tiltState(): string;
  note(a: string, b?: string, tone?: 'good' | 'bad' | 'info'): void;
  refocus(): void;
}
export interface Screen {
  readonly root: HTMLElement;
  enter(): void;
  leave?(): void;
  update?(dt: number): void;
  tab?(d: -1 | 1): void;
}

export function header(sh: Shell, title: string, ...right: Kid[]): HTMLElement {
  return el('header', 'hd', btn({ cls: 'hd-b nav', icon: icon('back'), aria: 'Back', act: () => { sh.sound('back'); sh.back(); } }), el('h1', '', title), el('div', 'hd-r', ...right));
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
export function stars(n: number, of = 3): HTMLElement { const r = el('span', 'stars'); for (let i = 0; i < of; i++) r.append(icon('star', i < n ? 'on' : '')); r.setAttribute('aria-label', `${n} of ${of} stars`); return r; }

/** What the light is like: the sun, the low sun or the moon, for cards (no word) and lists. */
export const lightMark = (hour: number, word = true): HTMLElement => { const l = lightAt(hour), s = el('span', 'lit l-' + l, icon(l === 'morning' ? 'day' : l), word ? l.toUpperCase() : null); s.setAttribute('aria-label', l); return s; };
/** Free roam: which time of day. The same control in the pause menu and in the settings. */
export const roamLight = (sh: Shell, label = 'Free roam light', sub = 'Cycle: day and night take turns.'): Control => choice(sh, label, sub, [['day', 'DAY'], ['sunset', 'SUNSET'], ['night', 'NIGHT'], ['cycle', 'CYCLE']], () => sh.g.settings.v.roamLight, (v) => sh.g.settings.set({ roamLight: v }));

// ------------------------------------------------------------------ value controls
export interface Control { root: HTMLElement; sync(): void }
export function slider(sh: Shell, label: string, sub: string, get: () => number, set: (v: number) => void, lo: number, hi: number, show: (v: number) => string, done?: () => void): Control {
  const fill = el('i'), knob = el('b'), track = el('div', 'sl-t', fill, knob), val = el('em'), t = new Txt(val), root = el('div', 'row nav row-sl', el('div', 'row-l', el('span', '', label), el('small', '', sub)), track, val);
  root.dataset.adj = ''; root.setAttribute('role', 'slider'); root.setAttribute('aria-label', label);
  const sync = () => { const k = (get() - lo) / (hi - lo); fill.style.transform = `scaleX(${k.toFixed(3)})`; knob.style.left = `${(k * 100).toFixed(1)}%`; t.set(show(get())); root.setAttribute('aria-valuetext', show(get())); };
  const at = (e: PointerEvent) => { const r = track.getBoundingClientRect(), k = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), st = (hi - lo) / 20; set(Math.round((lo + k * (hi - lo)) / st) * st); sync(); };
  let id = -1; const grab = track;
  grab.addEventListener('pointerdown', (e) => { id = e.pointerId; try { grab.setPointerCapture(id); } catch { /* test event */ } at(e); });
  grab.addEventListener('pointermove', (e) => { if (e.pointerId === id) at(e); });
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
export function choice<T extends string>(sh: Shell, label: string, sub: string, opts: readonly (readonly [T, string])[], get: () => T, set: (v: T) => void): Control {
  const box = el('div', 'seg'), bs = opts.map(([v, n]) => { const b = btn({ cls: 'seg-b', label: n, act: (e) => { e.stopPropagation(); set(v); sync(); sh.sound('tap'); } }); b.tabIndex = -1; box.append(b); return b; });
  const root = el('div', 'row nav row-ch', el('div', 'row-l', el('span', '', label), el('small', '', sub)), box); root.dataset.adj = ''; root.setAttribute('role', 'group'); root.setAttribute('aria-label', label);
  const sync = () => bs.forEach((b, i) => { const on = opts[i][0] === get(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  const move = (d: number) => { const i = opts.findIndex((o) => o[0] === get()), j = Math.min(opts.length - 1, Math.max(0, i + d)); if (i !== j) { set(opts[j][0]); sync(); sh.sound('move'); } };
  root.addEventListener('adj', (e) => move((e as CustomEvent<number>).detail)); root.addEventListener('click', () => { const i = opts.findIndex((o) => o[0] === get()); set(opts[(i + 1) % opts.length][0]); sync(); sh.sound('tap'); });
  return { root, sync };
}
