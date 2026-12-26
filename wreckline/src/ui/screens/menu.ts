/** Title, main menu and pause. Calm words over the live 3D view. */
import { CourseMap } from '../hud/mapview';
import { rectOf } from '../stage';
import type { ModeId } from '../../core/types';
import { CARS, eventOpen, newRules, type NewRules } from '../../tasks/economy';
import { ORDERS, clubOf } from '../../tasks/club';
import { eventById, EVENTS, rushFor } from '../../modes/events';
import type { CrashView, WeaponDef } from '../../core/contracts';
import { gearNews } from '../../weapons/gear';
import { Txt, anim, btn, clock, commas, el, ordinal, short, title } from '../dom';
import { loose, scoreNow } from '../points';
import { icon } from '../icons';
import { cameraIcon, canReplay, openPhoto } from './photo';
import { raceLook } from '../look';
import { lastOpen } from '../hud/crash';
import { logo } from '../logo';
import { raceEvents, siteCards } from '../places';
import type { Step } from '../next';
import { LevelBadge, Purse, roamLight, type Screen, type Shell } from './common';

declare const __VERSION__: string;
const version = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';

export class Title implements Screen {
  readonly root = el('section', 'scr s-title'); private logo = logo('wide', true); private cta: HTMLElement; private kb = el('kbd'); private when = el('span', '', 'Splinter Bay. '); /** What the big button starts, in small letters, and over it why: the next step (next.ts). */ private what: Txt; private why: Txt; private whyE = el('p', 'ti-why'); private news = el('div', 'ti-news pl off'); /** Lines for the card, kept until it is answered. */ private more: [string, string][] = [];
  constructor(private sh: Shell) {
    const w = el('small', 'play-w'); this.what = new Txt(w); { const t = el('span'); this.why = new Txt(t); this.whyE.append(icon('next'), t); } this.cta = btn({ cls: 'play nav first', act: () => sh.go(sh.step()), aria: 'Play' }, el('i', 'play-g'), el('div', '', el('span', 'play-t', 'PLAY'), w), icon('play'), this.kb);
    this.root.append(el('div', 'ti-in', this.logo, el('p', 'tagline', this.when, el('b', '', 'Everything must go.')), el('p', 'ti-hold only-turned', icon('flip'), el('span', '', 'Hold your phone sideways')) /* only in a page that stays upright (css) */),
      this.whyE, el('div', 'ti-row', this.cta, btn({ cls: 'btn nav', icon: icon('car'), label: 'ALL MODES', act: () => { sh.sound('tap'); sh.show('menu'); } })), el('small', 'ver', 'V' + version), this.news,
      btn({ cls: 'hd-b nav ti-flip only-turned', icon: icon('flip'), aria: 'Turn the picture the other way round', act: () => { sh.sound('tap'); const S = sh.g.settings; S.set({ hold: S.v.hold === 'left' ? 'right' : 'left' }); } }));
  }
  /** A save from the time of the old levels: everything the new table brings, told once and on one card. `W` = weapons that such a save has open already (weapons/gear.ts): on the same card, or on one of their own. */
  private rules(n: NewRules | null, W: readonly WeaponDef[]): void {
    if (!n) { this.card(W[0].icon, 'New for the roof of your cars', W.map((w) => title(w.name)).join(', '), [...W.map((w) => w.blurb), 'Choose it in the garage: Weapon']); return; }
    const L = [...(n.cars.length ? [`${n.cars.map(title).join(', ')}`] : []), [n.events ? `${n.events} new ${n.events > 1 ? 'events' : 'event'}` : '', n.paints ? `${n.paints} new ${n.paints > 1 ? 'paints' : 'paint'}` : '', n.scrap ? `${commas(n.scrap)} scrap` : ''].filter(Boolean).join(', '), ...(W.length ? [`${W.map((w) => title(w.name)).join(', ')} for the roof`] : [])].filter(Boolean);
    this.card('trophy', 'The club has new rules', `You are level ${n.level}. Here is what you get`, L);
  }
  /**
   * YOU DRIVE NOW: one card, once, for every save from the time when the car drove itself (save.d.drives, core/save.ts), with the four things the thumb has to know as pictures of the buttons, and the way back to how it was.
   * Everything else that such a save has to be told is a line on it. It has the screen to itself and stays until it is answered.
   */
  private hands(lines: [string, string][]): void {
    const sh = this.sh, dev = sh.g.input.device, k = dev === 'keyboard' ? ['W', 'W', 'SHIFT', 'F'] : dev === 'gamepad' ? ['RT', 'RT', 'X', 'LB'] : null, done = (): void => { sh.g.save.d.drives = 0; sh.g.save.touch(); this.more = []; this.news.classList.add('off'); this.root.classList.remove('hands'); };
    const cell = (i: number, cls: string, pic: string, big: string, small: string): HTMLElement => el('div', 'hn', el('span', 'hn-b ' + cls, k ? el('kbd', '', k[i]) : icon(pic), !k && cls === 'turbo' ? el('i', '', '2x') : null), el('b', '', big), el('span', '', small));
    this.news.className = 'ti-news pl big'; this.news.replaceChildren(el('div', 'hn-h', el('b', '', 'You drive now'), el('span', '', 'Nothing gives gas, brakes or steers for you any more.')),
      el('div', 'hn-r', cell(0, 'on', 'gas', k ? `Hold ${k[0]}` : 'Hold GAS', 'It goes'), cell(1, 'up', 'gas', 'Let go', 'The car rolls'), cell(2, 'turbo', 'flame', k ? `Hold ${k[2] === 'SHIFT' ? 'Shift' : k[2]}` : 'Tap twice and hold', 'Turbo'), cell(3, 'fire', 'rocket', k ? `Tap ${k[3]}` : 'Tap FIRE', 'Rockets')),
      ...lines.map(([ic, t]) => el('p', 'hn-l', icon(ic), el('span', '', t))), el('div', 'hn-f', el('span', '', 'Like it the old way?'), btn({ cls: 'btn nav', icon: icon('gear'), label: 'Automatic driving', act: () => { done(); sh.setting('autoDrive'); } }), btn({ cls: 'btn cta nav first', label: 'Got it', act: () => { sh.sound('star'); done(); sh.refocus(); } })));
    this.root.classList.add('hands');
  }
  private card(pic: string, small: string, big: string, L: readonly string[]): void {
    this.news.className = 'ti-news pl off'; this.news.replaceChildren(icon(pic), el('div', '', el('small', '', small), el('b', '', big), ...L.map((t) => el('span', '', t))), btn({ cls: 'btn nav', label: 'NICE', act: () => { this.sh.sound('star'); this.news.classList.add('off'); this.root.classList.remove('told'); this.sh.refocus(); } })); this.news.classList.remove('off'); this.root.classList.add('told');
  }
  enter(): void {
    { const g = this.sh.g; raceEvents(g); /* deals the ladder */ const n = newRules(g.save), W = gearNews(g.save), d = g.save.d; if (d.drives && g.settings.v.autoDrive) d.drives = 0; /* has found the switch already */
      if (d.drives) { const what = n ? [...n.cars.map(title), n.events ? `${n.events} new ${n.events > 1 ? 'events' : 'event'}` : '', n.paints ? `${n.paints} new ${n.paints > 1 ? 'paints' : 'paint'}` : '', n.scrap ? `${commas(n.scrap)} scrap` : ''].filter(Boolean).slice(0, 3).join(', ') : ''; this.more.push(...W.map((w): [string, string] => [w.icon, `New for the roof: ${title(w.name)}. ${w.blurb.split('. ')[0].replace(/\.$/, '')}. It waits in the garage.`]), ...(n ? [['trophy', `New club rules: you are level ${n.level}${what ? `, with ${what}` : ''}.`] as [string, string]] : [])); this.hands(this.more); } else if (n || W.length) this.rules(n, W); const s = this.sh.step(), new_ = !g.save.d.stats.runs; this.what.set(new_ ? '' : s.label); this.why.set(new_ ? '' : s.line); this.whyE.classList.toggle('off', new_); this.cta.setAttribute('aria-label', g.save.d.stats.runs ? `Play: ${s.label}` : 'Play'); }
    { const h = this.sh.g.sky?.w?.hour ?? 18.5; this.when.textContent = `Splinter Bay, ${h < 5 || h >= 21.5 ? 'midnight' : h < 11 ? 'morning' : h < 17 ? 'broad daylight' : 'last light'}. `; }
    const d = this.sh.g.input.device; this.kb.textContent = d === 'keyboard' ? 'Enter' : d === 'gamepad' ? 'A' : ''; this.kb.classList.toggle('off', d === 'touch');
    anim(this.logo, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 420, undefined, 'backwards');
    this.logo.querySelectorAll('.wl-streak').forEach((s) => anim(s, [{ opacity: 0 }, { opacity: 1 }], 500, 'linear', 'backwards', 420));   // the cut heats up last
    anim(this.cta, [{ transform: 'translateY(12px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240, undefined, 'backwards', 160);
  }
}

interface Item { id: string; name: string; sub: string; line: string; ic: string; mode?: ModeId; act: () => void }
/** On the button of the card: what a tap on the marked word does. */ const DOES: Record<string, string> = { race: 'Pick a race', crash: 'Pick a place', arena: 'Pick a fight', club: 'Open', garage: 'Open', settings: 'Open' };
export class Menu implements Screen {
  readonly root = el('section', 'scr s-menu'); private list = el('nav', 'words'); private purse: Purse; private lvl = new LevelBadge(); private tT: Txt; private tL: Txt; private tS: Txt; private icon = el('div', 'inf-i'); private info: HTMLElement; private items: { it: Item; e: HTMLElement }[] = []; private car: Txt; private tB = el('div', 'inf-s'); private at = ''; /** The marked word has a button of its own: the big white one is only the tip. */ private goT = el('span', 'lbl'); private goE: HTMLElement;
  /** What comes next, why and what it brings (next.ts): the big button beside the modes. */ private next!: Step; private nxT: Txt; private nxW: Txt;
  constructor(private sh: Shell) {
    this.purse = new Purse(sh);
    const events = (m: ModeId) => () => { sh.sound('tap'); sh.eventMode = m; sh.show('events'); }, L: Item[] = [
      { id: 'race', name: 'RACE', sub: 'CIRCUIT, SPRINT, SCRAMBLE, DUEL', line: 'Up to six rivals, the whole city, and a sign at the top that shows the way.', ic: 'flag', mode: 'race', act: events('race') },
      { id: 'crash', name: 'CRASH', sub: 'GUIDED CHAOS', line: 'Fourteen places that were asking for it. We show you where to aim.', ic: 'crash', act: () => { sh.sound('tap'); sh.show('crashsites'); } },
      { id: 'arena', name: 'ARENA', sub: 'MOST POINTS WINS', line: 'Three minutes in the Bowl. Damage is the whole point.', ic: 'arena', mode: 'arena', act: events('arena') },
      { id: 'rush', name: 'Midnight Rush', sub: 'TWO MINUTES', line: 'Two minutes. As much as you can bank.', ic: 'clock', act: () => sh.play('roam', 'rush') },
      { id: 'roam', name: 'Free roam', sub: 'NO PLAN', line: 'The whole bay, day and night. Jobs and rivals find you.', ic: 'roam', act: () => sh.play('roam', 'roam') },
      { id: 'club', name: 'Club list', sub: 'THREE ORDERS AT A TIME', line: '', ic: 'trophy', act: () => { sh.sound('tap'); sh.show('club'); } },
      { id: 'garage', name: 'GARAGE', sub: 'CARS, PAINT, UPGRADES', line: '', ic: 'car', act: () => { sh.sound('tap'); sh.show('garage'); } },
      { id: 'settings', name: 'SETTINGS', sub: 'CONTROLS, SOUND, COMFORT', line: 'Steering, sound, comfort and colour-blind palettes.', ic: 'gear', act: () => { sh.sound('tap'); sh.show('settings'); } },
    ];
    const low = el('div', 'words-low');
    for (const it of L) {
      const small = it.id === 'garage' || it.id === 'settings' || it.id === 'club', e = btn({ cls: 'word nav' + (small ? ' word-s' : '') + (it.id === 'race' ? ' first' : ''), act: it.act }, el('i', 'word-b'), el('span', 'word-t', it.name)); e.dataset.id = it.id;
      e.addEventListener('foc', () => this.pick(it)); this.items.push({ it, e }); (small ? low : this.list).append(e);
    }
    this.list.append(low); const a = el('b'), b = el('span'), c = el('small'), cn = el('b'); this.tT = new Txt(a); this.tL = new Txt(b); this.tS = new Txt(c); this.car = new Txt(cn);
    const nt = el('span', 'play-t'), nw = el('small', 'play-w'); this.nxT = new Txt(nt); this.nxW = new Txt(nw); this.goE = btn({ cls: 'btn nav inf-go', act: () => this.items.find((x) => x.it.id === this.at)?.it.act() }, this.goT, icon('play')); this.info = el('div', 'inf pl', this.icon, el('div', 'inf-t', c, a, b, el('div', 'inf-r', this.tB, this.goE)));
    this.root.append(el('div', 'mn-top', btn({ cls: 'mn-logo nav', aria: 'Title', act: () => { sh.sound('back'); sh.show('title'); } }, logo('wide')), el('div', 'mn-who', el('div', 'ride', icon('car'), cn), this.lvl.root, this.purse.root)), this.list, this.info, btn({ cls: 'play nav mn-next', act: () => sh.go(this.next) }, el('div', '', el('div', 'mn-tip', el('i', '', 'Our tip'), nw), nt), icon('play')));
  }
  private pick(it: Item): void {
    if (it.id === this.at) return; this.at = it.id; const d = this.sh.g.save.d;
    this.icon.replaceChildren(icon(it.ic)); this.tT.set(it.name); this.tS.set(it.sub); this.tB.replaceChildren(); this.goT.textContent = DOES[it.id] ?? 'Play'; this.goE.setAttribute('aria-label', `${it.name}: ${DOES[it.id] ?? 'Play'}`);
    if (it.id === 'garage') { this.tL.set(`${d.owned.length} of ${CARS.length} cars collected.`); }
    else if (it.id === 'club') { const c = clubOf(d); this.tL.set('Small jobs with a stamp for the wall. No dates, nothing runs out.'); this.tB.append(el('span', 'tagb', icon('trophy'), `${c.done.length} OF ${ORDERS.length} DONE`)); }
    else this.tL.set(it.line);
    if (it.mode) {
      const E = it.mode === 'race' ? raceEvents(this.sh.g) : EVENTS.filter((e) => e.mode === it.mode), got = E.reduce((n, e) => n + (d.events[e.id]?.stars ?? 0), 0), open = E.filter((e) => eventOpen(d, e.id)).length;
      this.tB.append(el('span', 'tagb', icon('star'), `${got}/${E.length * 3}`), el('span', 'tagb', icon('flag'), `${open} OF ${E.length} OPEN`));
    } else if (it.id === 'crash') { const S = siteCards(this.sh.g), n = S.length || 14; this.tB.append(el('span', 'tagb', icon('trophy'), `${S.filter((s) => s.medal === 3).length}/${n} GOLD`), el('span', 'tagb', icon('crash'), `${S.filter((s) => s.visited).length} VISITED`));
    } else if (it.id === 'rush') { const e = d.events.rush, best = e?.best ?? 0; this.tB.append(el('span', 'tagb', icon('star'), `${e?.stars ?? 0}/3`), el('span', 'tagb', icon('trophy'), best ? `YOUR BEST ${commas(best)}` : 'NO SCORE YET'));
    } else if (it.id === 'roam') this.tB.append(el('span', 'tagb', icon('hidden'), `${d.found.length} FOUND`));
    anim(this.info, [{ transform: 'translateY(6px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 180);
  }
  enter(): void {
    const d = this.sh.g.save.d; this.next = this.sh.step(); this.nxT.set(this.next.label); this.nxW.set(this.next.line); this.purse.sync(); this.lvl.set(d.notoriety); this.car.set(title(this.sh.g.vehicles.defs[d.car]?.name ?? d.car)); this.at = '';
    const R = this.items.find((x) => x.it.id === 'rush')!; R.it.name = rushFor(eventById('rush')!, d.stats.runs).name; R.e.querySelector('.word-t')!.textContent = R.it.name; /* the first two are by day */ const f = this.items.find((x) => x.e.classList.contains('foc')) ?? this.items[0]; this.pick(f.it);
    this.items.forEach((x, i) => anim(x.e, [{ transform: 'translateX(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, undefined, 'backwards', 20 + i * 22));
  }
  update(dt: number): void { this.purse.update(dt); }
}

type Ln = (a: string, b: string, cls?: string) => HTMLElement;
export class Pause implements Screen {
  /** In a crash only the bill counts: what it is, what the next medal needs, and which steps of the plan are done. */
  private bill(C: CrashView, line: Ln): HTMLElement[] {
    const i = C.medals.findIndex((m) => C.bill < m), L = [line('BILL SO FAR', '$' + commas(C.bill) + (C.mult > 1 ? `  x${C.mult}` : '')), line(i < 0 ? 'MEDAL' : `NEXT: ${['BRONZE', 'SILVER', 'GOLD'][i]}`, i < 0 ? 'GOLD' : '$' + commas(C.medals[i]), 'm' + (i < 0 ? 3 : i + 1))]; if (C.best) L.push(line('BEST BILL', '$' + commas(C.best)));
    if (C.plan.length) L.push(el('div', 'ps-plan', el('small', '', 'THE PLAN'), ...C.plan.map((p, i) => el('span', p.done ? 'done' : '', icon(p.done ? 'check' : 'next'), p.text, el('em', '', `+$${short(p.bonus)}${p.done ? '' : lastOpen(C.plan) === i ? ' +x2' : ' +x1'}`))))); return L;
  }
  /** A race: the whole course with everybody on it. A tap opens the big map. */ private course = new CourseMap(); private plan = el('button', 'ps-map', this.course.s.c);
  /** The last seconds again (src/replay). */ private film: HTMLElement;
  readonly root = el('section', 'scr s-pause'); private back: HTMLElement; private stats = el('div', 'pstats'); private keys = el('div', 'keys'); private light = el('div', 'ps-light'); private again: HTMLElement; private out: HTMLElement; private swap: HTMLElement; private job: HTMLElement; private sure = 0; private asked: HTMLElement | null = null; private side: HTMLElement; private sync: () => void;
  constructor(private sh: Shell) {
    const w = (name: string, ic: string, act: () => void, cls = '') => btn({ cls: 'word word-s nav ' + cls, act }, el('i', 'word-b'), el('span', 'word-t', name));
    const L = roamLight(sh, 'TIME OF DAY', ''); this.sync = L.sync; this.light.append(L.root); this.plan.type = 'button'; this.plan.setAttribute('aria-label', 'Map'); this.plan.addEventListener('click', () => { sh.sound('tap'); sh.show('map'); });
    this.root.append(el('div', 'ps-l', el('small', 'eyebrow', 'ENGINE OFF'), el('h1', 'ps-h', 'PAUSED'), el('nav', 'words',
      w('RESUME', 'play', () => { sh.sound('go'); sh.g.setPaused(false); }, 'first'), (this.again = w('RESTART', 'retry', () => this.restart())), (this.back = w('BACK TO ROAM', 'roam', () => { sh.sound('go'); (sh.g.modes as unknown as { driveOn?: () => void }).driveOn?.(); }, 'off')), (this.job = w('LEAVE JOB', 'close', () => sh.leaveJob(), 'off')), w('MAP', 'map', () => { sh.sound('tap'); sh.show('map'); }), (this.swap = w('GARAGE', 'car', () => { sh.sound('tap'); sh.show('garage'); }, 'off')), w('SETTINGS', 'gear', () => { sh.sound('tap'); sh.show('settings'); }), (this.out = w('QUIT', 'home', () => this.leaveRun())))), el('div', 'ps-cam', this.plan, (this.film = btn({ cls: 'btn nav', icon: icon('play'), label: 'REPLAY', act: () => { sh.sound('tap'); openPhoto(sh.g, 'replay'); } })), btn({ cls: 'btn nav', icon: cameraIcon(), label: 'PHOTO', act: () => { sh.sound('tap'); openPhoto(sh.g, 'still'); } })), (this.side = el('div', 'ps-r pl', this.stats, this.light, this.keys)));
  }
  /** Free roam has no RESTART: it would only throw the points away. After twenty seconds of a race the first tap asks. */
  private restart(): void {
    if (this.ask(this.again)) { this.calm(); this.sh.retry(); }
  }
  /** QUIT asks the same way, except in free roam: that one is only parked, and its sum comes first. */
  private leaveRun(): void { const v = this.sh.g.modes.view; if ((v.mode === 'roam' && v.timeLeft === null) || this.ask(this.out)) { this.calm(); this.sh.sound('back'); this.sh.quit(); } }
  /** True = go on: there is little to lose, or this was the second tap. */
  private ask(e: HTMLElement): boolean {
    const v = this.sh.g.modes.view; if (v.crash || v.mode === 'pileup' || v.timeUsed <= 20 || (this.sure && this.asked === e)) return true; this.calm();
    this.sh.sound('no'); this.asked = e; e.querySelector('.word-t')!.textContent = 'Sure?'; e.classList.add('sure'); this.sure = window.setTimeout(() => this.calm(), 3000); return false;
  }
  private calm(): void { clearTimeout(this.sure); this.sure = 0; this.asked = null; for (const [e, t] of [[this.again, 'Restart'], [this.out, 'Quit']] as const) { e.classList.remove('sure'); e.querySelector('.word-t')!.textContent = t; } }
  size(): void { const g = this.sh.g, race = !!g.modes.view.race; this.plan.classList.toggle('off', !race); if (!race) return; const r = rectOf(this.plan); if (r.width < 76 || r.height < 56) { this.plan.classList.add('off'); return; } /* no room between the words and the numbers: MAP shows it */ this.course.resize(Math.round(r.width), Math.round(r.height)); this.course.wake(); this.course.update(g, 0); }
  leave(): void { this.course.drop(); }
  /** Rings and lights on it move, slowly: that needs no sixty pictures. */ update(dt: number): void { if (this.sh.g.modes.view.race && !this.plan.classList.contains('off')) this.course.update(this.sh.g, dt); }
  /** What the buttons are for: only those that are on the screen in this mode, with what they are good for there. */
  private helps(crash: boolean): { rows: [string, string][]; touch: [string, string, string][] } {
    const g = this.sh.g, v = g.modes.view, dev = g.input.device, bowl = v.mode === 'arena', duel = v.race?.type === 'duel', lean = !!v.race && !raceLook.full, bank = !bowl && !lean, sign = !bowl, lights = !bowl && !v.race, bill = v.mode === 'pileup' || crash, K = (key: string, pad: string, what: string, on = true): [string, string] | null => (on ? [dev === 'keyboard' ? key : pad, what] : null);
    const rows = dev === 'touch' ? [] : [K('A D', 'L', 'STEER'), K('W S', 'RT LT', bowl ? 'GAS. BRAKE: RAM TAIL FIRST' : 'GAS, BRAKE'), K('SPACE', 'A', 'DRIFT'), K('SHIFT', 'X', 'TURBO'), K('F J', 'LB', duel ? 'NO WEAPONS IN A DUEL' : 'FIRE'), K('Q', 'Y', bill && dev === 'gamepad' ? 'BANK, END A CRASH' : 'BANK', bank), K('E', 'RB', 'PINK SIGN', sign), K('H', 'L3', 'LIGHTS', lights || (!bowl && !lean)), K('X', 'RB', 'DETONATE', bill && dev === 'keyboard'), K('ENTER', '', 'START, END A CRASH', bill && dev === 'keyboard'), K('R', 'VIEW', 'RESET THE CAR'), K('C', 'R3', 'CAMERA'), K('M', '', 'MAP', dev === 'keyboard'), v.race ? K('TAB', 'RIGHT', 'RACE MAP') : g.tasks.current && dev === 'keyboard' ? K('BACKSPACE', '', 'HOLD: LEAVE JOB') : K('G', 'RIGHT', 'DRIVE THERE', !bowl)].filter((q): q is [string, string] => !!q);
    const touch = dev !== 'touch' ? [] : ([...(g.settings.v.autoDrive ? [['flame', 'TURBO', 'Hold it to go faster']] : [['gas', 'GAS', bowl ? 'Hold it. Let go and it rolls' : 'Hold it. Let go before a corner'], ['flame', 'TURBO', 'Tap GAS twice and hold']]), bowl ? ['brake', 'BRAKE', 'Hold it: ram them tail first'] : null, v.race ? ['drift', 'DRIFT', 'Turn and tap it: fills the turbo'] : null, ['rocket', 'FIRE', duel ? 'No weapons in a duel' : 'Rockets, or your item'], bank ? ['bank', 'BANK', 'Puts your points in safety'] : null, sign ? ['burst', 'PINK SIGN', 'Something big falls down'] : null, bank ? ['diamond', 'CHARGES', 'Smash to fill, they pay the sign'] : null, lights ? ['lights', 'LIGHTS', 'Clear the road, call a rival'] : null] as ([string, string, string] | null)[]).filter((q): q is [string, string, string] => !!q);
    return { rows, touch };
  }
  enter(): void {
    this.film.classList.toggle('off', !canReplay(this.sh.g)); this.size();
    const g = this.sh.g, v = g.modes.view, C = v.crash, crash = C && C.phase !== 'cruise' && C.phase !== 'arrive' ? C : null, line = (a: string, b: string, cls = '') => el('div', 'ln ' + cls, el('span', '', a), el('b', '', b));
    const free = v.mode === 'roam' && v.timeLeft === null && !v.race && !crash; this.calm(); this.again.classList.toggle('off', free); this.job.classList.toggle('off', !g.tasks.current || !!crash); this.root.classList.toggle('ps-free', free); this.swap.classList.toggle('off', !this.sh.swapping);
    this.back.classList.toggle('off', !(g.modes as unknown as { roamWaiting?: boolean }).roamWaiting);
    this.stats.replaceChildren(el('h2', '', title(crash?.site?.name ?? v.title) || 'Free roam'), ...(crash ? this.bill(crash, line) : [line('SCORE', commas(scoreNow(g)))]));
    if (!crash && loose(g)) this.stats.append(line(g.score.chain.atRisk ? 'POINTS ARE SAFE' : 'NOT BANKED', '+' + commas(loose(g)), 'hot'));
    this.light.classList.toggle('off', v.mode !== 'roam' || v.timeLeft !== null); this.sync();
    if (v.racers > 1 && v.place > 0) this.stats.append(line('PLACE', v.place + ordinal(v.place) + ' OF ' + v.racers));
    if (v.laps > 1) this.stats.append(line('LAP', `${Math.max(1, v.lap)} OF ${v.laps}`));
    if (g.modes.goal && this.sh.canDrive) this.stats.append(line('GOING TO', title(g.modes.goal.name), 'wide'));
    if (!crash) this.stats.append(line(v.timeLeft !== null ? 'TIME LEFT' : 'TIME', clock(v.timeLeft ?? v.timeUsed)));
    this.root.classList.toggle('billed', !!crash); const dev = g.input.device, { rows, touch } = this.helps(!!crash);
    this.keys.replaceChildren(...rows.map(([k, t]) => el('span', '', el('kbd', '', k), t)), ...touch.map(([i, n, t]) => el('span', i, icon(i), el('b', '', n), el('em', '', t)))); this.keys.classList.toggle('touchy', dev === 'touch'); this.keys.classList.toggle('off', !!crash && dev === 'touch'); this.side.classList.remove('scrolls'); this.side.classList.toggle('scrolls', this.side.scrollHeight > this.root.clientHeight - 12);
    this.root.querySelectorAll('.word').forEach((e, i) => anim(e, [{ transform: 'translateX(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 180, undefined, 'backwards', i * 16));
  }
}
