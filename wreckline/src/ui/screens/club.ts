/** The club list: three open orders on the left, each with its bar, its pay and the run that gets it, and the wall of stamps on the right. Nothing here runs out. */
import { ORDERS, clubOf, clubPlates, orders, payText, swapOrder, type OpenOrder } from '../../tasks/club';
import { Txt, anim, btn, el, short, title } from '../dom';
import { icon } from '../icons';
import { orderStep } from '../next';
import { Purse, header, type Screen, type Shell } from './common';

/** Capitals on purpose: it is a number plate. */ const plate = (t: string): HTMLElement => { const e = el('i', 'npl'); e.textContent = t; return e; };
export class Club implements Screen {
  readonly root = el('section', 'scr s-club'); private purse: Purse; private list = el('div', 'cl-list'); private wall = el('div', 'cl-wall'); private plates = el('div', 'cl-plates'); private count: Txt; private cap: Txt;
  constructor(private sh: Shell) {
    this.purse = new Purse(sh); const n = el('span'), c = el('small', 'cl-cap'); this.count = new Txt(n); this.cap = new Txt(c);
    this.root.append(header(sh, 'THE CLUB LIST', el('span', 'tagb', icon('trophy'), n), this.purse.root), this.list, el('div', 'cl-right pl', this.wall, c, this.plates));
  }
  enter(): void { this.purse.sync(); this.fill(); }
  update(dt: number): void { this.purse.update(dt); }
  private fill(at = ''): void {
    const d = this.sh.g.save.d, L = orders(d), C = clubOf(d); this.count.set(`${C.done.length} OF ${ORDERS.length}`);
    this.list.replaceChildren(...(L.length ? L.map((o, i) => this.card(o, i === 0)) : [el('p', 'cl-all', 'Every order is done. The club has run out of ideas. You have not.')])); if (at) { const e = this.list.children[L.findIndex((o) => o.order.id === at)] as HTMLElement | undefined; if (e) anim(e, [{ transform: 'translateX(-16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260); }
    this.cap.set(C.done.length ? 'Tap a stamp to read it' : 'Every order leaves a stamp here');
    this.wall.replaceChildren(...ORDERS.map((o, i) => { const got = C.done.includes(o.id), e = btn({ cls: `cstamp${got ? ' got' : ''}`, aria: got ? o.text : 'Still empty', act: () => { this.sh.sound('move'); this.cap.set(got ? o.text : 'Still empty'); } }, got ? icon(o.stamp) : null); e.tabIndex = -1; e.style.setProperty('--a', `${((i * 37) % 17) - 8}deg`); return e; }));
    const P = clubPlates(d); this.plates.replaceChildren(...(P.length ? P.map((p) => btn({ cls: 'nplate nav' + (p === C.plate ? ' on' : ''), aria: `Plate ${p}`, act: () => { C.plate = p; this.sh.g.save.touch(); this.sh.sound('buy'); this.fill(); } }, plate(p))) : []));
  }
  private card(q: OpenOrder, big: boolean): HTMLElement {
    const { sh } = this, o = q.order, f = el('i'); f.style.transform = `scaleX(${Math.min(1, q.have / o.need).toFixed(3)})`;
    const step = orderStep(sh.g, o), swap = btn({ cls: 'cl-swap nav', icon: icon('retry'), aria: 'Another order', act: () => { const was = clubOf(sh.g.save.d).open.slice(); if (!swapOrder(sh.g.save.d, o.id)) return sh.sound('no'); sh.g.save.touch(); sh.sound('move'); this.fill(clubOf(sh.g.save.d).open.find((x) => !was.includes(x))); } });
    return el('div', 'order pl', el('span', 'cstamp got', icon(o.stamp)), el('div', 'or-t', el('b', '', o.text), el('div', 'key-b', el('div', 'bar', f), el('em', '', `${short(Math.floor(q.have))} / ${short(o.need)}`)), el('small', '', payText(o))), swap, btn({ cls: 'btn cta nav or-go' + (big ? ' first' : ''), act: () => sh.go(step) }, el('span', 'lbl', title(step.label))));
  }
}
