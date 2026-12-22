/** Title, main menu and pause. Big slanted words over the live 3D view. */
import type { ModeId } from '../../core/types';
import { CARS, eventOpen } from '../../tasks/economy';
import { EVENTS } from '../../modes/events';
import { Txt, anim, btn, clock, commas, el, ordinal } from '../dom';
import { icon } from '../icons';
import { logo, vinyl } from '../logo';
import { raceEvents, siteCards } from '../places';
import { LevelBadge, Purse, type Screen, type Shell } from './common';

declare const __VERSION__: string;
const version = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';

export class Title implements Screen {
  readonly root = el('section', 'scr s-title'); private logo = logo('wide', true); private cta: HTMLElement; private kb = el('kbd');
  constructor(private sh: Shell) {
    this.cta = btn({ cls: 'play nav first', act: () => sh.play('roam'), aria: 'Play' }, el('i', 'play-g'), el('span', 'play-t', 'PLAY'), icon('play'), this.kb);
    this.root.append(el('div', 'ti-in', this.logo, el('p', 'tagline', 'SPLINTER BAY, MIDNIGHT. ', el('b', '', 'EVERYTHING MUST GO.'))),
      el('div', 'ti-row', this.cta, btn({ cls: 'btn nav', icon: icon('car'), label: 'ALL MODES', act: () => { sh.sound('tap'); sh.show('menu'); } })), el('small', 'ver', 'V' + version));
  }
  enter(): void {
    const d = this.sh.g.input.device; this.kb.textContent = d === 'keyboard' ? 'ENTER' : d === 'gamepad' ? 'A' : ''; this.kb.classList.toggle('off', d === 'touch');
    anim(this.logo, [{ transform: 'translateX(-16%) skewX(-22deg)', opacity: 0 }, { transform: 'translateX(1.5%) skewX(3deg)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], 620, 'cubic-bezier(.15,.9,.3,1)', 'backwards');
    const st = this.logo.querySelectorAll('.wl-streak'); st.forEach((s) => anim(s, [{ transform: 'scaleX(0)', opacity: 0 }, { transform: 'scaleX(0)', opacity: 1, offset: 0.4 }, { transform: 'scaleX(1)', opacity: 1 }], 900, 'cubic-bezier(.1,.8,.2,1)', 'backwards'));
    anim(this.cta, [{ transform: 'translateY(60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 380, undefined, 'backwards', 260);
  }
}

interface Item { id: string; name: string; sub: string; line: string; ic: string; mode?: ModeId; act: () => void }
export class Menu implements Screen {
  readonly root = el('section', 'scr s-menu'); private list = el('nav', 'words'); private purse: Purse; private lvl = new LevelBadge(); private tT: Txt; private tL: Txt; private tS: Txt; private icon = el('div', 'inf-i'); private info: HTMLElement; private items: { it: Item; e: HTMLElement }[] = []; private car: Txt; private tB = el('div', 'inf-s'); private at = '';
  constructor(private sh: Shell) {
    this.purse = new Purse(sh);
    const events = (m: ModeId) => () => { sh.sound('tap'); sh.eventMode = m; sh.show('events'); }, L: Item[] = [
      { id: 'race', name: 'RACE', sub: 'CIRCUIT, SPRINT, SCRAMBLE, DUEL', line: 'Six rivals, the whole city, and nobody tells you which way to go.', ic: 'flag', mode: 'race', act: events('race') },
      { id: 'crash', name: 'CRASH', sub: 'GUIDED CHAOS', line: 'Fourteen places that were asking for it. We show you where to aim.', ic: 'crash', act: () => { sh.sound('tap'); sh.show('crashsites'); } },
      { id: 'arena', name: 'ARENA', sub: 'LAST ONE RUNNING', line: 'Three minutes in the Bowl. Damage is the whole point.', ic: 'arena', mode: 'arena', act: events('arena') },
      { id: 'roam', name: 'FREE ROAM', sub: 'NO PLAN', line: 'The whole bay, all night. Jobs and rivals find you.', ic: 'roam', act: events('roam') },
      { id: 'garage', name: 'GARAGE', sub: 'CARS, PAINT, UPGRADES', line: '', ic: 'car', act: () => { sh.sound('tap'); sh.show('garage'); } },
      { id: 'settings', name: 'SETTINGS', sub: 'CONTROLS, SOUND, COMFORT', line: 'Steering, sound, comfort and colour-blind palettes.', ic: 'gear', act: () => { sh.sound('tap'); sh.show('settings'); } },
    ];
    for (const it of L) {
      const e = btn({ cls: 'word nav' + (it.id === 'race' ? ' first' : ''), act: it.act }, el('i', 'word-b'), el('span', 'word-t', it.name)); e.dataset.id = it.id;
      e.addEventListener('foc', () => this.pick(it)); this.items.push({ it, e }); this.list.append(e);
    }
    const a = el('b'), b = el('span'), c = el('small'), cn = el('b'); this.tT = new Txt(a); this.tL = new Txt(b); this.tS = new Txt(c); this.car = new Txt(cn);
    this.info = el('div', 'inf pl', this.icon, el('div', 'inf-t', c, a, b, this.tB));
    this.root.append(vinyl(), el('div', 'mn-top', btn({ cls: 'mn-logo nav', aria: 'Title', act: () => { sh.sound('back'); sh.show('title'); } }, logo('wide')), el('div', 'mn-who', el('div', 'ride', icon('car'), cn), this.lvl.root, this.purse.root)), this.list, this.info);
  }
  private pick(it: Item): void {
    if (it.id === this.at) return; this.at = it.id; const d = this.sh.g.save.d;
    this.icon.replaceChildren(icon(it.ic)); this.tT.set(it.name); this.tS.set(it.sub); this.tB.replaceChildren();
    if (it.id === 'garage') { this.tL.set(`${d.owned.length} of ${CARS.length} cars collected.`); }
    else this.tL.set(it.line);
    if (it.mode) {
      const E = it.mode === 'race' ? raceEvents(this.sh.g) : EVENTS.filter((e) => e.mode === it.mode), got = E.reduce((n, e) => n + (d.events[e.id]?.stars ?? 0), 0), open = E.filter((e) => eventOpen(d, e.id)).length;
      this.tB.append(el('span', 'tagb', icon('star'), `${got}/${E.length * 3}`), el('span', 'tagb', icon('flag'), `${open} OF ${E.length} OPEN`));
    } else if (it.id === 'crash') { const S = siteCards(this.sh.g), n = S.length || 14; this.tB.append(el('span', 'tagb', icon('trophy'), `${S.filter((s) => s.medal === 3).length}/${n} GOLD`), el('span', 'tagb', icon('crash'), `${S.filter((s) => s.visited).length} VISITED`));
    } else if (it.id === 'roam') this.tB.append(el('span', 'tagb', icon('hidden'), `${d.found.length} FOUND`));
    anim(this.info, [{ transform: 'translateX(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200);
  }
  enter(): void {
    const d = this.sh.g.save.d; this.purse.sync(); this.lvl.set(d.notoriety); this.car.set(this.sh.g.vehicles.defs[d.car]?.name ?? d.car.toUpperCase()); this.at = '';
    const f = this.items.find((x) => x.e.classList.contains('foc')) ?? this.items[0]; this.pick(f.it);
    this.items.forEach((x, i) => anim(x.e, [{ transform: 'translateX(-60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260, undefined, 'backwards', 30 + i * 32));
  }
  update(dt: number): void { this.purse.update(dt); }
}

export class Pause implements Screen {
  readonly root = el('section', 'scr s-pause'); private stats = el('div', 'pstats'); private keys = el('div', 'keys');
  constructor(private sh: Shell) {
    const w = (name: string, ic: string, act: () => void, cls = '') => btn({ cls: 'word word-s nav ' + cls, act }, el('i', 'word-b'), el('span', 'word-t', name));
    this.root.append(vinyl(), el('div', 'ps-l', el('small', 'eyebrow', 'ENGINE OFF'), el('h1', 'ps-h', 'PAUSED'), el('nav', 'words',
      w('RESUME', 'play', () => { sh.sound('go'); sh.g.setPaused(false); }, 'first'), w('RESTART', 'retry', () => sh.retry()), w('MAP', 'map', () => { sh.sound('tap'); sh.show('map'); }), w('SETTINGS', 'gear', () => { sh.sound('tap'); sh.show('settings'); }), w('QUIT', 'home', () => { sh.sound('back'); sh.quit(); }))), el('div', 'ps-r pl', this.stats, this.keys));
  }
  enter(): void {
    const g = this.sh.g, v = g.modes.view, c = g.score.chain, line = (a: string, b: string, cls = '') => el('div', 'ln ' + cls, el('span', '', a), el('b', '', b));
    this.stats.replaceChildren(el('h2', '', v.title.toUpperCase() || 'FREE ROAM'), line('BANKED', commas(g.score.total)));
    if (c.active) this.stats.append(line('NOT BANKED', commas(c.pot * c.mult), 'hot'));
    if (v.racers > 1 && v.place > 0) this.stats.append(line('PLACE', v.place + ordinal(v.place) + ' OF ' + v.racers));
    if (v.laps > 1) this.stats.append(line('LAP', `${Math.max(1, v.lap)} OF ${v.laps}`));
    this.stats.append(line(v.timeLeft !== null ? 'TIME LEFT' : 'TIME', clock(v.timeLeft ?? v.timeUsed)));
    const dev = g.input.device, rows: [string, string][] = dev === 'keyboard' ? [['A D', 'STEER'], ['W S', 'GAS, BRAKE'], ['SPACE', 'DRIFT'], ['SHIFT', 'BOOST'], ['Q', 'BANK'], ['E', 'SET PIECE'], ['F', 'ITEM'], ['H', 'LIGHTS'], ['X', 'DETONATE'], ['R', 'RESET'], ['C', 'CAMERA'], ['M', 'MAP'], ['TAB', 'RACE MAP']]
      : dev === 'gamepad' ? [['L', 'STEER'], ['RT LT', 'GAS, BRAKE'], ['A', 'DRIFT'], ['X', 'BOOST'], ['Y', 'BANK'], ['RB', 'SET PIECE'], ['LB', 'ITEM'], ['L3', 'LIGHTS'], ['R3', 'CAMERA'], ['VIEW', 'RESET'], ['RIGHT', 'RACE MAP']] : [];
    this.keys.replaceChildren(...rows.map(([k, t]) => el('span', '', el('kbd', '', k), t))); this.keys.classList.toggle('off', !rows.length);
    this.root.querySelectorAll('.word').forEach((e, i) => anim(e, [{ transform: 'translateX(-40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, undefined, 'backwards', i * 22));
  }
}
