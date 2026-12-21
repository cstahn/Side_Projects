/** Tiny DOM helpers. Rule for everything that runs per frame: write only when the value changed, and only transform/opacity/text. */
export type Kid = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  add(e, ...kids);
  return e;
}
export function add<T extends Element>(e: T, ...kids: Kid[]): T {
  for (const k of kids) if (k) e.append(k);
  return e;
}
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
  constructor(e: Element) { this.n = document.createTextNode(''); e.append(this.n); }
  set(v: string): boolean { if (v === this.v) return false; this.v = v; this.n.nodeValue = v; return true; }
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
export function anim(e: Element, frames: Keyframe[], ms: number, easing = 'cubic-bezier(.2,.9,.25,1)', fill: FillMode = 'none', delay = 0): Animation | null {
  if (!e.animate) return null;
  return e.animate(frames, { duration: calm() ? Math.min(ms, 120) : ms, easing, fill, delay });
}
export const punch = (e: Element, k = 1.35, ms = 240) => anim(e, [{ transform: `scale(${k})` }, { transform: 'scale(1)' }], ms);
