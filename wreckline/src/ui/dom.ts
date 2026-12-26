/** Tiny DOM helpers. Rule for everything that runs per frame: write only when the value changed, and only transform/opacity/text. */
export type Kid = Node | string | null | undefined | false;

/** Names of buttons keep their capital inside a sentence, so that a hint and the button it talks about look the same. */
const BUTTON = /\b(turbo|drift|brake|bank|boom|lights|reset|gas|slow|detonate)\b(?! by| time| motion)/g;
/** Names of people, cars and weapons, which the game writes in capitals like everything else: they keep theirs inside a sentence ("KID STATIC WRECKED" becomes "Kid Static wrecked"). ui.ts hands them in. */
let NAMES: RegExp | null = null; const SPELL = new Map<string, string>();
export function proper(L: readonly string[]): void { for (const n of L) SPELL.set(n.toLowerCase(), title(n)); NAMES = new RegExp(`\\b(${[...SPELL.keys()].sort((a, b) => b.length - a.length).map((k) => k.replace(/[^\w ]/g, '\\$&')).join('|')})\\b`, 'g'); }
/**
 * The game and its data write short messages in capitals; on the screen they are ordinary sentences: "HOLD DRIFT, LET GO ON GO" becomes "Hold Drift, let go on Go". Keys keep their capital as well: "Hold S and A or D", "Let go of RT".
 * Anything with a small letter in it is somebody's name or already a sentence and stays as it is. Where capitals are the look (call-outs, small labels) CSS makes them.
 */
export function sentence(s: string): string {
  if (/[a-z]{2}/.test(s) || !/[A-Z]{2}/.test(s)) return s; if (/^(KM\/H|MPH)$/.test(s)) return s.toLowerCase();
  let t = s.toLowerCase().replace(BUTTON, (w) => w[0].toUpperCase() + w.slice(1)).replace(/\bthe Lights\b/g, 'the lights') /* those of the start */; if (NAMES) t = t.replace(NAMES, (n) => SPELL.get(n) ?? n);
  return t.replace(/\b(on|at) go\b/, '$1 Go').replace(/\b(tap|hold|press) fire\b/g, '$1 Fire').replace(/\b(hold|press|of|and|or) ([wsdxefhqr]|[lr][tb3]|a(?= or d\b))\b/g, (_, w: string, k: string) => `${w} ${k.toUpperCase()}`).replace(/(^|[.!?] +)(?!x\d)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()).replace(/\b(\d[\d.,]*)k\b/g, '$1K');
}
/** A name written in capitals in the data: "DUNE RAT" becomes "Dune Rat". */
export const title = (s: string): string => (/[a-z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s&(-])(?!x\d)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()));

/** The one word a racer goes by: "The Accountant" becomes "Accountant", "Nana Torque" becomes "Nana". */
export const nick = (s: string): string => title(s).replace(/^The /, '').split(' ')[0];

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  add(e, ...kids);
  return e;
}
export function add<T extends Element>(e: T, ...kids: Kid[]): T {
  for (const k of kids) if (k) e.append(typeof k === 'string' ? cased(e, k) : k);
  return e;
}
/** Keys are labels on real things and keep their own spelling. */
const cased = (e: Element, s: string): string => (e.tagName === 'KBD' ? key(s) : sentence(s));
/** ENTER, SPACE, ESC on a key cap. RB, L3 and single letters stay capitals. */
export const key = (s: string): string => (s.length > 2 && !/\d| /.test(s) ? s[0] + s.slice(1).toLowerCase() : s);
/** Parse trusted markup written in this repo (icons, logo). Never pass text that came from a save or the network. */
export function svg(markup: string, cls = ''): SVGSVGElement {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  const s = t.content.firstElementChild as SVGSVGElement;
  for (const c of cls.split(' ')) if (c) s.classList.add(c);
  s.setAttribute('aria-hidden', 'true');
  return s;
}
export interface BtnOpts { cls?: string; label?: string; icon?: SVGSVGElement; act: (e: Event) => void; aria?: string; back?: boolean }
export function btn(o: BtnOpts, ...kids: Kid[]): HTMLButtonElement {
  const b = el('button', o.cls ?? 'btn');
  b.type = 'button';
  if (o.icon) b.append(o.icon);
  if (o.label) b.append(el('span', 'lbl', o.label));
  add(b, ...kids);
  if (o.aria) b.setAttribute('aria-label', o.aria);
  b.addEventListener('click', o.act);
  return b;
}

/** Text that is only written when it changed. */
export class Txt {
  private n: Text; private v = '';
  constructor(private e: Element) { this.n = document.createTextNode(''); e.append(this.n); }
  /** `value` keeps what was set; what is shown is written the way sentence() says. */
  set(v: string): boolean { if (v === this.v) return false; this.v = v; this.n.nodeValue = cased(this.e, v); return true; }
  get value(): string { return this.v; }
}
/** Class switch that is only written when it changed. */
export class Flag {
  private v: boolean | null = null;
  constructor(private e: Element, private name: string) {}
  set(v: boolean): boolean { if (v === this.v) return false; const first = this.v === null; this.v = v; this.e.classList.toggle(this.name, v); return !first || v; }
  get on(): boolean { return !!this.v; }
}
/** scaleX bar in 1/500 steps. */
export class Bar {
  private v = -1;
  constructor(private e: HTMLElement) {}
  set(x: number): void {
    const q = Math.round((x < 0 ? 0 : x > 1 ? 1 : x) * 500);
    if (q !== this.v) { this.v = q; this.e.style.transform = `scaleX(${q / 500})`; }
  }
}
/** A fixed-width number: each digit has its own cell, so rolling numbers never shake or move their neighbours. */
export class Digits {
  readonly root: HTMLElement;
  private cells: { e: HTMLElement; n: Text; v: string; c: string }[] = [];
  private last = '';
  constructor(cls: string, private max = 11) {
    this.root = el('span', 'digits ' + cls);
    for (let i = 0; i < max; i++) {
      const e = el('i', 'off'), n = document.createTextNode('');
      e.append(n); this.root.append(e); this.cells.push({ e, n, v: '', c: 'off' });
    }
  }
  set(s: string): boolean {
    if (s === this.last) return false;
    this.last = s;
    const pad = this.max - s.length;
    for (let i = 0; i < this.max; i++) {
      const c = this.cells[i], ch = i < pad ? '' : s[i - pad], k = ch === '' ? 'off' : ch === ',' || ch === '.' ? 'sep' : '';
      if (ch !== c.v) { c.v = ch; c.n.nodeValue = ch; }
      if (k !== c.c) { c.c = k; c.e.className = k; }
    }
    return true;
  }
}

export function commas(n: number): string {
  n = Math.round(n);
  const neg = n < 0; let s = String(Math.abs(n)), o = '';
  while (s.length > 3) { o = ',' + s.slice(-3) + o; s = s.slice(0, -3); }
  return (neg ? '-' : '') + s + o;
}
/** Short number for tight places: 940, 12.4K, 1.25M */
export function short(n: number): string {
  if (n < 10000) return commas(n);
  if (n < 1e6) return (n / 1e3).toFixed(n < 1e5 ? 1 : 0).replace(/\.0$/, '') + 'K';
  return (n / 1e6).toFixed(n < 1e7 ? 2 : 1).replace(/\.?0+$/, '') + 'M';
}
export function clock(s: number, tenths = false): string {
  if (!(s > 0)) s = 0;
  const m = Math.floor(s / 60), r = s - m * 60, w = Math.floor(r);
  return m + ':' + (w < 10 ? '0' : '') + w + (tenths ? '.' + Math.floor((r - w) * 10) : '');
}
export const ordinal = (n: number): string => (n % 100 > 10 && n % 100 < 14 ? 'TH' : (['TH', 'ST', 'ND', 'RD'][n % 10] ?? 'TH'));
export const hex = (n: number): string => '#' + (n & 0xffffff).toString(16).padStart(6, '0');

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** One-shot compositor animation. Restarts cleanly when called again. */
export function anim(e: Element, frames: Keyframe[], ms: number, easing = 'cubic-bezier(.2,.8,.2,1)', fill: FillMode = 'none', delay = 0): Animation | null {
  if (!e.animate) return null;
  return e.animate(frames, { duration: calm() ? Math.min(ms, 120) : ms, easing, fill, delay });
}
export const punch = (e: Element, k = 1.35, ms = 240) => anim(e, [{ transform: `scale(${k})` }, { transform: 'scale(1)' }], ms);
/**
 * A till: every digit is a strip of 0 to 9 that rolls past a window, the next one is dragged along when the one below passes nine.
 * Only transforms are written while it runs; a column appears once, when the number gets longer.
 */
export class Till {
  readonly root: HTMLElement;
  private cols: { box: HTMLElement; strip: HTMLElement; y: number; on: boolean }[] = []; private seps: { e: HTMLElement; on: boolean }[] = []; private v = -1; private wide = false;
  constructor(cls: string, private max = 10, sign = '$') {
    this.root = el('span', 'till ' + cls); const parts: HTMLElement[] = [];
    for (let i = 0; i < max; i++) {
      const strip = el('span', 'till-c'); for (let d = 0; d <= 10; d++) strip.append(el('i', '', String(d % 10)));
      const box = el('i', 'till-b off', strip); parts.push(box); this.cols.push({ box, strip, y: -1, on: false });
      if (i % 3 === 2 && i < max - 1) { const e = el('i', 'till-p off', ','); parts.push(e); this.seps.push({ e, on: false }); }
    }
    this.root.append(el('i', 'till-s', sign), ...parts.reverse()); this.set(0);
  }
  /** Fractions roll: set(1234.5) shows the last digit half way between 4 and 5. */
  set(n: number): void {
    n = Math.max(0, n); if (Math.abs(n - this.v) < 0.02) return; this.v = n;
    let whole = Math.floor(n), carry = Math.min(1, Math.max(0, (n - whole - 0.66) / 0.34)); /* rests on a digit, then clicks over */ const len = Math.max(1, String(whole).length); if (len > 7 !== this.wide) { this.wide = len > 7; this.root.classList.toggle('wide', this.wide); }
    for (let i = 0; i < this.max; i++) {
      const c = this.cols[i], d = whole % 10, on = i < len; whole = Math.floor(whole / 10);
      if (on !== c.on) { c.on = on; c.box.classList.toggle('off', !on); if (i % 3 === 0 && i > 0) { const s = this.seps[i / 3 - 1]; if (s && s.on !== on) { s.on = on; s.e.classList.toggle('off', !on); } } }
      const y = Math.round((d + carry) * 50) / 50; if (on && y !== c.y) { c.y = y; c.strip.style.transform = `translateY(${((-y * 100) / 11).toFixed(2)}%)`; }
      carry = d === 9 ? carry : 0;
    }
  }
}
