/** Crash Mode: all fourteen sites with medals and best bills, the city map next to them, and the way in: drive there yourself, or jump. */
import { Txt, anim, btn, commas, el, short, title } from '../dom';
import { icon } from '../icons';
import { DISTRICT } from '../palette';
import { siteCards, type SiteCard } from '../places';
import { siteById } from '../../modes/crash/list';
import { BigMap } from '../hud/mapview';
import { SHAKE } from './events';
import { Adviser, header, lightMark, type Screen, type Shell } from './common';
import { rectOf } from '../stage';

const PLACE: Record<string, string> = { ring: 'The Write-Off' }, place = (d: string) => DISTRICT[d]?.name ?? PLACE[d] ?? d;
export class Sites implements Screen {
  readonly root = el('section', 'scr s-sites'); private list = el('div', 'si-list'); private more = el('div', 'si-more', icon('down')); private rows = new Map<string, HTMLElement>(); private map = new BigMap(null, true); private box = el('div', 'si-map'); private cards: SiteCard[] = []; private at: SiteCard | null = null; private w = 0; private h = 0;
  private nm: Txt; private di: Txt; private bl: Txt; private st: Txt; private be: Txt; private meds: { e: HTMLElement; t: Txt }[] = []; private go: HTMLButtonElement; private far!: HTMLElement; private goT: Txt; private goI = el('span', 'si-gi'); private tally: Txt; private lit = el('span');
  private good: Adviser;
  constructor(private sh: Shell) {
    this.good = new Adviser(sh);
    const a = el('b'), b = el('small'), c = el('p'), d = el('span'), e = el('b'), t = el('span'); this.nm = new Txt(a); this.di = new Txt(b); this.bl = new Txt(c); this.st = new Txt(d); this.be = new Txt(e); this.tally = new Txt(t);
    const med = el('div', 'cr-meds'); for (let i = 1; i < 4; i++) { const q = el('span'), m = el('div', 'cr-med m' + i, icon('trophy'), q); med.append(m); this.meds.push({ e: m, t: new Txt(q) }); }
    const gl = el('span', 'play-t'); this.goT = new Txt(gl); this.go = btn({ cls: 'play nav first si-drive', act: () => this.start() }, el('i', 'play-g'), gl, this.goI);
    const drive = (this.far = btn({ cls: 'btn nav si-go', icon: icon('roam'), label: 'DRIVE THERE', aria: 'Drive there', act: () => this.drive() }));
    this.box.append(this.map.s.c); this.root.append(header(sh, 'Crash', el('span', 'si-say', 'Cause the biggest pile-up you can.'), this.good.root, el('div', 'tagb', icon('trophy'), t)), this.list, this.more, el('div', 'si-right', this.box, el('div', 'si-card pl', el('div', 'si-h', el('div', '', el('div', 'si-dl', b, this.lit), a), el('div', 'si-best', el('small', '', 'BEST BILL'), e)), c, el('div', 'si-star', icon('star'), d), med), el('div', 'si-foot', drive, this.go)));
  }
  enter(): void {
    const g = this.sh.g; this.cards = siteCards(g); this.map.sites = this.cards; this.size(); this.map.open(g); const gold = this.cards.filter((c) => c.medal === 3).length; this.tally.set(`${gold} OF ${this.cards.length} GOLD`);
    this.rows.clear(); this.list.replaceChildren(); let last = '';
    for (const c of this.cards) {
      if (c.district !== last) { last = c.district; const h = el('small', 'si-d', place(c.district)); h.style.setProperty('--c', DISTRICT[c.district]?.neon ?? '#ff8a2e'); this.list.append(h); }
      const e = btn({ cls: 'si-row nav' + (c.open ? '' : ' locked'), act: (ev) => { this.pick(c); if ((ev as MouseEvent).detail === 0) this.start(); else this.sh.sound('tap'); } }, el('i', 'carrow-b'), el('span', 'si-m m' + c.medal, icon(c.open ? 'trophy' : 'lock')), el('span', 'si-n', title(c.name)), el('em', '', c.best ? '$' + short(c.best) : c.visited ? '' : 'NEW')); e.dataset.id = c.id; e.addEventListener('foc', () => this.pick(c)); this.rows.set(c.id, e); this.list.append(e);
    }
    this.pick(this.at && this.cards.find((c) => c.id === this.at!.id) || this.cards.find((c) => c.open && c.medal < 3 && c.ready) || this.cards[0] || null);
  }
  private pick(c: SiteCard | null): void {
    if (!c || c === this.at) { if (!c) this.nm.set('NO SITES YET'); return; } this.at = c; for (const [id, e] of this.rows) e.classList.toggle('on', id === c.id);
    this.nm.set(title(c.name)); this.di.set(place(c.district)); this.lit.replaceChildren(lightMark(siteById(c.id)?.hour ?? 0)); this.bl.set(c.blurb); this.st.set(c.star); this.be.set(c.best ? '$' + commas(c.best) : 'NONE YET'); this.meds.forEach((m, i) => { m.t.set(c.medals[i] ? '$' + short(c.medals[i]) : '?'); m.e.classList.toggle('on', c.medal > i); });
    this.good.set(c.open && c.ready ? c.event : null); const jump = c.open && c.ready; this.goT.set(!c.ready || !c.pos ? 'NOT BUILT YET' : !c.open ? `LEVEL ${c.level}` : 'JUMP THERE'); this.goI.replaceChildren(icon(jump ? 'play' : 'lock')); this.far.classList.toggle('gone', !jump); this.go.classList.toggle('shut', !jump); this.map.picked = c.pos ? { kind: 'site', id: c.id, pos: c.pos } : null; if (c.pos) this.map.go(c.pos, 1.7);
  }
  private start(): void { const c = this.at; if (!c) return; if (c.open && c.ready) this.sh.play('pileup', c.event); else this.drive(); }
  /** Through the open city, with the arrow on the chosen site. */
  private drive(): void {
    const c = this.at, sh = this.sh; if (!c) { sh.play('pileup', 'crash'); return; } if (c.open && c.ready && c.pos) { const to = { kind: 'site' as const, id: c.id, name: c.name, pos: c.pos }; if (sh.canDrive) sh.drive(to); else { sh.g.modes.setGoal?.(to); sh.play('pileup', 'crash'); } return; }
    sh.sound('no'); sh.note('LOCKED', !c.ready ? 'THIS SITE IS STILL BEING BUILT' : `LEVEL ${c.level}, OR MORE MEDALS`, 'bad'); anim(this.go, SHAKE, 260);
  }
  size(): void { const r = rectOf(this.box); this.w = r.width; this.h = r.height; }
  update(dt: number): void { this.more.classList.toggle('off', this.list.scrollTop + this.list.clientHeight > this.list.scrollHeight - 8); this.map.update(this.sh.g, this.w, this.h, dt); }
}
