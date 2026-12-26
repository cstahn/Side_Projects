/** Garage: pick a vehicle, see what it is good at and how to win it, follow its three goals, spray it, light it, tune it. The car itself stands in the middle of the live 3D view and turns with a finger. */
import { DRIVERS, RIVAL_KEYS } from '../../rivals/drivers';
import { GLOWS, MAX_UPGRADE, PAINTS, UPGRADE_LINES, buyPaint, buyUpgrade, paintNumbers, paintOf, paintOpen, paintPrice, selectCar, upgradeEffect, upgradePrice, type Paint, type PaintSlot } from '../../tasks/economy';
import { liveries } from '../../modes/duel';
import { clubPaints } from '../../tasks/club';
import type { Step } from '../next';
import { chooseGear, gearOf, gearOpen, gearTask } from '../../weapons/gear';
import { WEAPONS } from '../../weapons/defs';
import { allDone, built, fleet, qty, share, type CarCard, type CarPaint } from '../fleet';
import { Txt, anim, btn, commas, el, hex, short, svg, title } from '../dom';
import { icon, powerIcon } from '../icons';
import { cameraIcon, openPhoto } from './photo';
import { SHAKE } from './events';
import { LevelBadge, Purse, header, type Room, type Screen, type Shell } from './common';
import { at, rectOf } from '../stage';

type Tab = 'goals' | 'a' | 'b' | 'glow' | 'tune' | /** What sits on the roof: not a tab but a line of its own over the car, because it is one choice for all of them, locked ones too. */ 'gear';
const TABS: [Tab, string][] = [['goals', 'GOALS'], ['a', 'BODY'], ['b', 'STRIPE'], ['glow', 'GLOW'], ['tune', 'TUNE']];

/** The ring that fills while a finger rests on a price. */ const ring = (): SVGSVGElement => svg('<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15"/></svg>', 'hold-r');
/** From where a car is seen first. */ const FACE = { yaw: 2.5, pitch: 0.085 };
export class Garage implements Screen {
  readonly root = el('section', 'scr s-garage'); private purse: Purse; private lvl = new LevelBadge(); private list = el('div', 'cars'); private pane = el('div', 'pane'); private tabs = el('div', 'tabs'); private tab_: Tab = 'goals'; private cars: CarCard[] = []; private count: Txt; private talent = el('div', 'g-tal'); private talN: Txt; private talL: Txt; private best: Txt; private bestE: HTMLElement; private cta: Txt;
  /** The plate from the club list (src/tasks/club.ts). */ private plate = el('i', 'g-plate off');
  private name: Txt; private blurb: Txt; private bars: { f: HTMLElement; g: HTMLElement }[] = []; private go: HTMLButtonElement; private see = ''; private stage = el('div', 'g-stage'); private cap: Txt; private card: HTMLElement; private right: HTMLElement;
  /** The line WEAPON over the car. */ private gear: HTMLButtonElement; private gearI = el('i', 'g-gear-i'); private gearN: Txt; private last: Tab = 'goals';
  constructor(private sh: Shell) {
    this.purse = new Purse(sh); const n = el('b', 'g-name'), b = el('span', 'g-blurb'), cap = el('div', 'pane-cap'), tn = el('b'), tl = el('span'), be = el('b'), ct = el('span'), go = el('span', 'lbl'); this.name = new Txt(n); this.blurb = new Txt(b); this.cap = new Txt(cap); this.talN = new Txt(tn); this.talL = new Txt(tl); this.best = new Txt(be); this.count = new Txt(ct); this.cta = new Txt(go); this.talent.append(el('small', '', 'TALENT'), tn, tl); this.bestE = el('div', 'g-best', icon('trophy'), el('small', '', 'BEST AT'), be);
    const st = el('div', 'g-stats'); for (const s of ['SPEED', 'LAUNCH', 'GRIP', 'WEIGHT']) { const f = el('i'), g = el('i', 'gh'); st.append(el('div', 'gs', el('span', '', s), el('div', 'bar', g, f))); this.bars.push({ f, g }); }
    for (const [id, t] of TABS) { const q = btn({ cls: 'tab nav', label: t, act: () => { sh.sound('tap'); this.setTab(id); } }); q.dataset.id = id; this.tabs.append(q); }
    this.go = btn({ cls: 'btn cta nav g-go', icon: icon('play'), act: () => { if (!this.own) return this.nope(); selectCar(sh.g.save, this.see); /* only here: looking around never changes your car */ if (this.swap) { sh.sound('go'); sh.g.setPaused(false); } else if (this.to) sh.go(this.to); } }, go);
    { const b = el('b'); this.gearN = new Txt(b); this.gear = btn({ cls: 'g-gear nav', act: () => { sh.sound('tap'); this.setTab(this.tab_ === 'gear' ? this.last : 'gear'); } }, this.gearI, el('small', '', 'WEAPON'), b, icon('next')); }
    this.card = el('div', 'g-card', el('div', 'g-top', el('div', '', n, this.plate), this.bestE), b, this.talent, st);
    this.root.append(this.stage, header(sh, 'GARAGE', btn({ cls: 'hd-b nav g-cam', icon: cameraIcon(), aria: 'Photo mode', act: () => { sh.sound('tap'); openPhoto(sh.g, 'still'); } }), el('span', 'tagb', icon('car'), ct), this.lvl.root, this.purse.root), this.list, this.gear, this.card, (this.right = el('div', 'g-right', this.tabs, el('div', 'pane-w pl', cap, this.pane), this.go)));
    // turn the car with a finger or the mouse
    let id = -1, x = 0; this.stage.addEventListener('pointerdown', (e) => { id = e.pointerId; x = at(e).x; this.still(); try { this.stage.setPointerCapture(id); } catch { /* test event */ } });
    this.stage.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const n = at(e).x; sh.g.camera.look.yaw -= (n - x) * 0.011; x = n; this.still(); }); const end = () => { id = -1; }; this.stage.addEventListener('pointerup', end); this.stage.addEventListener('pointercancel', end);
  }
  /** A finger is on the car: it does not turn by itself for a while. */ private still(): void { (this.sh.g.camera as unknown as { rest: number }).rest = 3; }
  tab(d: -1 | 1): void { if (this.tab_ === 'gear') { this.sh.sound('move'); this.setTab(this.last); this.sh.refocus(); return; } if (!this.own) return; const T = TABS.filter((t) => t[0] !== 'goals' || this.card_?.goals.length), i = T.findIndex((t) => t[0] === this.tab_), j = (i + d + T.length) % T.length; this.sh.sound('move'); this.setTab(T[j][0]); this.sh.refocus(); }
  private get card_(): CarCard | undefined { return this.cars.find((c) => c.id === this.see); }
  private get own(): boolean { return this.sh.g.save.d.owned.includes(this.see) && this.built(this.see); }
  /** Opened from a "new vehicle" card: show that one. */ show = ''; /** Opened to spend scrap: at this page. */ page = '';
  /** Where DRIVE leads, and it says so: into the next event, or into free roam. */ private to: Step | null = null; /** Out of the pause menu of free roam: the new car appears where the old one stands. */ private swap = false; private was: { id: string; pos: { x: number; y: number; z: number }; heading: number } | null = null;
  enter(): void {
    const { g } = this.sh, d = g.save.d; this.purse.sync(); this.lvl.set(d.notoriety);
    this.swap = this.sh.swapping; if (this.swap) { const v = g.vehicles.player, w = (g.modes as unknown as { roam?: { where(): { pos: { x: number; y: number; z: number }; heading: number } } }).roam?.where(); const at = w ?? { pos: { ...v.pos }, heading: Math.atan2(-v.fwd.x, -v.fwd.z) }, lies = v.wrecked || v.grounded < 3 || v.up.y < 0.8, s = lies ? g.world.resetPoint?.(at.pos, at.heading) : null; /* on its roof or in the air: beside it, on the road */ this.was = { id: v.def.id, pos: { ...(s?.pos ?? at.pos) }, heading: s?.heading ?? at.heading }; this.stand(); }
    { const S = this.sh.step(), roam: Step = { kind: 'level', line: '', label: 'Free Roam', mode: 'roam', event: 'roam' }, A = this.sh.fresh && this.sh.g.modes.result ? this.sh.after().big : null; this.to = A ? (A.kind === 'keep' ? roam : A) : S.kind === 'line' ? S : roam; this.sh.fresh = false; }
    (g as { stage?: () => void }).stage?.(); g.camera.mode = 'garage'; Object.assign(g.camera.look, FACE);
    { const p = d.club?.plate ?? ''; this.plate.textContent = p; this.plate.classList.toggle('off', !p); } this.cars = fleet(g); this.count.set(`${this.cars.filter((c) => c.owned).length} OF ${this.cars.length}`); this.see = ''; this.list.replaceChildren(); const want = this.show || d.car; this.show = ''; this.view(want); this.setTab((this.page || this.tab_) as Tab); this.page = ''; this.list.querySelector('.carrow.on')?.scrollIntoView({ block: 'center' });
    [...this.list.children].forEach((e, i) => anim(e, [{ transform: 'translateX(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, undefined, 'backwards', i * 14));
  }
  leave(): void { const { g } = this.sh; if (this.own && this.see && this.see !== g.save.d.car) { g.save.d.car = this.see; g.save.touch(); } /* looked at and owned: that is the one to drive, whichever button leads out */ if (this.see !== g.save.d.car) this.mount(g.save.d.car); if (this.was) { this.stand(12); this.was = null; (g.gfx.post as unknown as { fade: number }).fade = 1; g.camera.mode = 'chase'; g.camera.cut?.(); return; } /* a short dark cut: another car on the same street, with the same route and score */ if (g.playing) return; /* DRIVE: the game has already set its own camera */ g.camera.mode = 'menu'; Object.assign(g.camera.look, { yaw: 0.7, pitch: 0.12 }); }
  update(dt: number): void { this.purse.update(dt); }
  /** The car stands between the list and the panel, above its name: nothing on the page may cover it. */
  free(): Room { const L = rectOf(this.list), R = rectOf(this.right), N = rectOf(this.card), T = rectOf(this.gear), u = N.left - L.right; return [L.right + u * 0.4, T.bottom + 2, R.left - u * 0.4, N.top - 6]; }

  /** A car whose model is not in the pack can be looked up but never put on the floor or saved as the player's car. */
  private built(id: string): boolean { return built(this.sh.g, id); }
  /** A paint that is only being tried on. */ private tries = ''; private bought = '';
  /** Put this car, in its colours, on the floor. */
  private mount(id: string): void { const { g } = this.sh; if (this.built(id)) g.vehicles.setPlayerCar(id, paintNumbers(g.save.d, id)); this.stand(); }
  /** Out of the pause menu: whole and on its wheels, on the spot where the drive goes on. */ private stand(speed = 0): void { const w = this.was, V = this.sh.g.vehicles as unknown as { player: unknown; place?(v: unknown, p: object, h: number, s: number, fix: boolean): void }; if (w) V.place?.(V.player, w.pos, w.heading, speed, true); }
  private repaint(over?: Partial<Record<PaintSlot, string>>): void {
    const p = { ...paintOf(this.sh.g.save.d, this.see), ...over }, v = this.sh.g.vehicles.player, n = (h: string) => (h[0] === '#' ? parseInt(h.slice(1), 16) : 0); v.paint = n(p.a); v.paint2 = n(p.b); v.glow = n(p.glow);
  }
  private view(id: string): void {
    const { sh } = this, g = sh.g, d = g.save.d, def = g.vehicles.defs[id]; if (id === this.see) return; const first = !this.see; this.see = id; this.tries = ''; Object.assign(g.camera, { turn: 0 }); Object.assign(g.camera.look, FACE); /* every car shows its face first */ if (this.tab_ === 'gear') this.setTab(this.last);
    if (!first || g.vehicles.player.def.id !== id) this.mount(id);
    const own = this.own, c = this.card_;
    this.name.set(title(def?.name ?? c?.name ?? id)); this.blurb.set(def?.blurb || c?.blurb || ''); this.root.classList.toggle('shut', !own); this.cta.set(!own ? 'LOCKED' : this.swap ? (this.was?.id === id ? 'Back to the street' : 'Take this one') : `Drive: ${this.to?.label === 'Retry' ? 'Once More' : this.to?.label ?? 'Free Roam'}`); this.go.querySelector('.ic')?.replaceWith(icon(own ? 'play' : 'lock')); this.go.classList.toggle('dim', !own);
    this.talent.classList.toggle('off', !c?.talent); if (c?.talent) { this.talN.set(title(c.talent.name)); this.talL.set(c.talent.line); } this.bestE.classList.toggle('off', !c?.best); this.best.set(c?.best ?? '');
    (this.tabs.querySelector('[data-id=goals]') as HTMLElement).classList.toggle('off', !c?.goals.length); if (this.tab_ === 'goals' && !c?.goals.length) this.setTab('a');
    this.stats(); this.rows(); this.fill(); if (!first) this.list.querySelector('.carrow.on')?.scrollIntoView({ block: 'nearest' }); anim(this.card, [{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220);
  }
  /** Money is spent by a finger that rests on it until the ring is full (0.5 s), everywhere the same. A tap spends nothing: it shows. Keys and pad buy at once. */
  private hold(e: HTMLElement, act: () => void, can = true): void { let t = 0; const stop = () => { clearTimeout(t); t = 0; e.classList.remove('held'); }; e.append(ring()); e.addEventListener('pointerdown', () => { stop(); if (can) e.classList.add('held'); t = window.setTimeout(() => { stop(); act(); }, can ? 500 : 250); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave'] as const) e.addEventListener(n, stop); }
  /** What the next step brings, in numbers. */
  private gain(id: string, lv: number): (HTMLElement | string)[] {
    const g = this.sh.g, mph = g.settings.v.units === 'mph', H = (g.vehicles.defs[this.see] as unknown as { handling?: { topSpeed?: number } })?.handling, at = (n: number): string => { const k = upgradeEffect({ [id]: n })[id as 'engine']; return id === 'engine' && H?.topSpeed ? String(Math.round(H.topSpeed * k * (mph ? 2.23694 : 3.6))) : Math.round(k * 100) + ''; };
    const name = id === 'engine' ? 'TOP SPEED' : id === 'armour' ? 'TOUGHNESS' : 'TURBO LASTS', unit = id === 'engine' && H?.topSpeed ? (mph ? ' MPH' : ' KM/H') : '%'; return lv >= MAX_UPGRADE ? [`${name} ${at(lv)}${unit}`] : [`${name} ${at(lv)} `, el('i', '', '>'), ` ${at(lv + 1)}${unit}`];
  }
  private stats(): void {
    const s = this.sh.g.vehicles.defs[this.see]?.stats ?? { speed: 5, accel: 5, grip: 5, weight: 5 }, k = upgradeEffect(this.sh.g.save.d.upgrades[this.see]) as unknown as Record<string, number | undefined>, eng = k.topSpeed ?? k.engine ?? 1, base = [s.speed, s.accel, s.grip, s.weight], up = [s.speed * eng, s.accel * (k.accel ?? eng), s.grip, s.weight * (1 + ((k.armour ?? 1) - 1) * 0.35)];
    this.bars.forEach((b, i) => { b.g.style.transform = `scaleX(${Math.min(1, up[i] / 10).toFixed(3)})`; b.f.style.transform = `scaleX(${(base[i] / 10).toFixed(3)})`; });
  }
  private rows(): void {
    const d = this.sh.g.save.d;
    if (!this.list.children.length) for (const c of this.cars) { const e = btn({ cls: 'carrow nav', act: () => { this.sh.sound('tap'); this.view(c.id); } }, el('i', 'carrow-b'), el('span', '', title(c.name)), el('small'), el('i', 'carrow-p')); e.dataset.id = c.id; e.addEventListener('foc', () => { if (this.root.classList.contains('open') && document.getElementById('ui')?.classList.contains('keys')) this.view(c.id); });   /* only arrow keys and the pad choose by moving. A press must not scroll the list under the finger: the row that was pressed is the one you get */ this.list.append(e); }
    // owned: three lamps for its goals, a trophy when all are done. Locked: a lock, and how close it is as a line underneath
    this.cars.forEach((c, i) => {
      const e = this.list.children[i] as HTMLElement, own = d.owned.includes(c.id), full = allDone(c), n = c.goals.filter((q) => q.done).length, k = own ? 0 : share(c, d.level), s = e.querySelector('small')!, t = `${own} ${full} ${n}`; e.classList.toggle('on', c.id === this.see); e.classList.toggle('locked', !own); e.classList.toggle('full', full); e.classList.toggle('first', c.id === this.see); (e.lastElementChild as HTMLElement).style.transform = `scaleX(${k.toFixed(3)})`;
      e.setAttribute('aria-label', `${c.name}, ${own ? (full ? 'all goals done' : `${n} of ${c.goals.length} goals`) : `locked, ${Math.round(k * 100)} percent`}`); if (s.dataset.t === t) return; s.dataset.t = t; s.replaceChildren(...(full ? [icon('trophy')] : own ? (c.goals.length ? c.goals.map((q) => el('i', q.done ? 'lamp on' : 'lamp')) : [icon('check')]) : [icon('lock')]));
    });
  }
  /** What it takes, in one line. */ private how(): string { const c = this.card_; return !this.built(this.see) ? 'STILL IN THE WORKSHOP' : !c ? '' : `${c.unlock && c.unlock.text && !/^reach level/i.test(c.unlock.text) ? c.unlock.text + ' or r' : 'R'}each level ${c.level}`; }
  private setTab(t: Tab): void { if (t === 'gear' && this.tab_ !== 'gear') this.last = this.tab_; this.tab_ = t; this.arms(); if (this.tries) { this.tries = ''; this.repaint(); } for (const e of this.tabs.children as unknown as HTMLElement[]) e.classList.toggle('on', e.dataset.id === t); this.fill(); }
  private nope(text = 'LOCKED', sub = this.how(), e?: Element): void { this.sh.sound('no'); this.sh.note(text, sub, 'bad'); if (e) anim(e, SHAKE, 260); }

  private fill(): void {
    const { sh } = this, d = sh.g.save.d, own = d.owned.includes(this.see) && this.built(this.see), t = this.tab_; if (!this.see) return; this.pane.className = 'pane ' + (t === 'tune' ? 'p-tune' : 'p-paint'); this.root.classList.toggle('geared', t === 'gear');
    if (t === 'gear') { this.pane.className = 'pane p-gear'; this.cap.set('For all your cars'); this.pane.replaceChildren(...this.weapons()); return; }
    const c = this.card_; if (!own) { this.pane.className = 'pane p-key'; this.cap.set(''); this.pane.replaceChildren(...this.key(c)); return; }
    if (t === 'goals') { this.pane.className = 'pane p-goals'; this.cap.set(''); this.pane.replaceChildren(...this.goals(c)); return; }
    if (t === 'tune') {
      const u = d.upgrades[this.see] ?? { engine: 0, armour: 0, nitro: 0 }; this.cap.set(own ? (UPGRADE_LINES.some((l) => { const p = upgradePrice(u[l.id]); return p !== null && p <= d.scrap; }) ? 'Hold to buy. Green: you can afford it' : 'Hold to buy. It stays on this car') : 'Earn the car first.');
      this.pane.replaceChildren(...UPGRADE_LINES.map((l) => {
        const buy = (): void => {
          if (price === null) return; if (!own) return this.nope(undefined, undefined, e);
          if (!buyUpgrade(sh.g.save, this.see, l.id)) return this.nope('NOT ENOUGH SCRAP', `${commas(price - d.scrap)} MORE NEEDED`, e);
          sh.sound('buy'); sh.g.haptics.pulse(0.6, 40); this.stats(); this.fill(); this.keep(l.id);
        };
        const lv = u[l.id], price = upgradePrice(lv), pips = el('span', 'pipsu'); for (let i = 0; i < MAX_UPGRADE; i++) pips.append(el('i', i < lv ? 'on' : ''));
        const e = btn({ cls: `upg nav${price === null ? ' max' : own && d.scrap >= price ? ' can' : ' poor'}`, aria: `${l.name}, step ${lv} of ${MAX_UPGRADE}. Hold to buy`, act: (ev) => { if ((ev as MouseEvent).detail === 0) buy(); } }, icon(l.id), el('div', 'up-t', el('b', '', title(l.name)), el('span', 'up-v', ...this.gain(l.id, lv)), pips), el('span', 'price', price === null ? 'MAX' : commas(price), price === null ? null : icon('scrap'))); e.dataset.id = l.id; e.addEventListener('foc', () => this.cap.set(`${l.blurb} ${price === null ? 'All steps bought' : own && price > d.scrap ? `${commas(price - d.scrap)} scrap short` : 'Hold to buy'}`)); this.hold(e, buy, price !== null && own && d.scrap >= price); return e;
      })); return;
    }
    const slot = t as PaintSlot, L: readonly Paint[] = slot === 'glow' ? GLOWS : PAINTS, now = paintOf(d, this.see)[slot]; const say = (p: Paint) => { const c = paintPrice(d, this.see, slot, p.id); this.cap.set(c > 0 && !paintOpen(d, p) ? `${p.name}. Level ${p.level}` : p.hex === now ? `${p.name}. On the car` : c > d.scrap ? `${p.name}. ${c - d.scrap} scrap short` : c ? `${p.name}. Hold to buy` : `${p.name}. Free`); };
    this.pane.replaceChildren(...L.map((p) => {
      const price = paintPrice(d, this.see, slot, p.id), locked = price > 0 && !paintOpen(d, p), on = p.hex === now, buy = (): void => { if (on) return; this.tries = ''; if (!own) return this.nope(undefined, undefined, e); if (locked) return this.nope('LOCKED', `${title(p.name)} opens at level ${p.level}`, e); if (!buyPaint(sh.g.save, this.see, slot, p.id)) return this.nope('NOT ENOUGH SCRAP', `${commas(price - d.scrap)} MORE NEEDED`, e); sh.sound(price ? 'buy' : 'tap'); sh.g.haptics.pulse(0.5, 35); this.bought = p.id; this.repaint(); this.fill(); this.keep(p.id); }, e: HTMLElement = btn({ cls: `sw-p nav${on ? ' on' : ''}${!locked && !on && price > 0 ? (price <= d.scrap ? ' can' : ' poor') : ''}${locked ? ' locked' : ''}${p.hex === 'none' ? ' none' : ''}`, aria: `${p.name}${locked ? ', locked' : price ? `, ${price} scrap` : ''}`, act: (_ev) => {
        if ((_ev as MouseEvent).detail === 0) return buy(); say(p); this.repaint({ [slot]: p.hex }); this.tries = p.id; for (const x of this.pane.children) x.classList.toggle('try', (x as HTMLElement).dataset.id === p.id); if (!price && own) return buy(); /* what is free goes on at once, everything else is only tried on */ sh.sound('tap');
      } }, el('i'), locked ? icon('lock') : on ? icon('check') : null, price && !locked ? el('small', '', String(price)) : null); e.dataset.id = p.id; if (price) this.hold(e, buy, own && !locked && !on && price <= d.scrap); if (p.hex !== 'none') e.style.setProperty('--c', p.hex); e.addEventListener('foc', () => { say(p); this.repaint({ [slot]: p.hex }); }); e.addEventListener('unfoc', () => { if (!this.tries) this.repaint(); }); return e;
    })); if (own && slot === 'a') for (const w of clubPaints(d)) this.pane.append(this.special({ ...w, id: 'club-' + w.id, earned: true }, 'From the club list.')); if (own) for (const w of liveries(d, this.see)) { const on = paintOf(d, this.see).a === w.a && paintOf(d, this.see).b === w.b, e = btn({ cls: 'sw-p won nav' + (on ? ' on' : ''), aria: w.name, act: () => { d.paint[this.see] = { a: w.a, b: w.b, glow: w.glow }; sh.g.save.touch(); sh.sound('buy'); sh.g.haptics.pulse(0.4, 25); this.repaint(); this.fill(); this.keep('won-' + w.id); } }, el('i'), icon(on ? 'check' : 'trophy')); e.dataset.id = 'won-' + w.id; e.style.setProperty('--c', `linear-gradient(105deg, ${w.a} 0 52%, ${w.b} 52% 72%, ${w.a} 72%)`); e.addEventListener('foc', () => { this.cap.set(`${w.name}. Won in duels.`); this.repaint({ a: w.a, b: w.b, glow: w.glow }); }); e.addEventListener('unfoc', () => this.repaint()); this.pane.append(e); }
    if (own && c?.paint?.earned && slot === 'a') this.pane.prepend(this.special(c.paint));
    const cur = L.find((p) => p.hex === now); if (cur && this.bought === cur.id) say(cur); else this.cap.set('Tap: try it on. Hold: buy it'); this.bought = '';
  }
  /** The line over the car: what it carries. */
  private arms(): void { const w = gearOf(this.sh.g.save.d); this.gearN.set(title(w.name)); if (this.gearI.dataset.id !== w.id) { this.gearI.dataset.id = w.id; this.gearI.replaceChildren(powerIcon(w.icon)); this.gearI.style.setProperty('--c', hex(w.color)); } this.gear.classList.toggle('on', this.tab_ === 'gear'); this.gear.setAttribute('aria-label', `Weapon: ${title(w.name)}. Change it`); }
  /** All of them: picture, name, what it does; the locked ones with what opens them. A tap puts it on the roof, nothing is ever paid. */
  private weapons(): HTMLElement[] {
    const { sh } = this, d = sh.g.save.d, now = gearOf(d).id; return WEAPONS.map((w) => {
      const open = gearOpen(d, w.id), on = w.id === now, t = open ? null : gearTask(d, w), pic = el('i', 'wpn-i', powerIcon(w.icon)); pic.style.setProperty('--c', hex(w.color)); const bar = el('i'); if (t) bar.style.transform = `scaleX(${(t.have / t.need).toFixed(3)})`;
      const e = btn({ cls: `wpn nav${on ? ' on' : ''}${open ? '' : ' locked'}`, aria: `${title(w.name)}. ${w.blurb} ${on ? 'On the roof' : open ? 'Put it on the roof' : `Locked: reach level ${w.level}${t ? ` or ${t.text.toLowerCase()}, ${t.have} of ${t.need}` : ''}`}`, act: () => {
        if (!chooseGear(sh.g.save, w.id)) return this.nope('LOCKED', `Reach level ${w.level}${t ? `, or ${t.text[0].toLowerCase()}${t.text.slice(1)}` : ''}`, e); if (on) { sh.sound('tap'); return; } sh.sound('buy'); sh.g.haptics.pulse(0.5, 35); this.arms(); this.fill(); this.keep(w.id); } },
        pic, el('div', 'wpn-t', el('b', '', title(w.name)), el('span', '', w.blurb.split('. ')[0].replace(/\.$/, '') + '. ', el('i', 'more', w.blurb.split('. ').slice(1).join('. '))), t ? el('span', 'wpn-k', `${t.text}, or level ${w.level}`) : open ? null : el('span', 'wpn-k', `Reach level ${w.level}`), t ? el('div', 'key-b', el('div', 'bar', bar), el('b', '', `${t.have} / ${t.need}`)) : null), icon(on ? 'check' : open ? 'next' : 'lock', 'wpn-s')); e.dataset.id = w.id; return e;
    });
  }
  /** Locked: the task with its bar, and the level that opens it as well. */
  private key(c?: CarCard): HTMLElement[] {
    const lv = this.sh.g.save.d.level, bar = (k: number) => { const i = el('i'); i.style.transform = `scaleX(${Math.min(1, k).toFixed(3)})`; return el('div', 'bar', i); }; if (!c || !this.built(this.see)) return [el('p', 'key-t', 'STILL IN THE WORKSHOP')];
    const u = c.unlock && !/^reach level/i.test(c.unlock.text) ? c.unlock : null, L: HTMLElement[] = [el('small', 'eyebrow', 'HOW TO GET IT')];
    if (u) { L.push(el('p', 'key-t', u.text)); if (u.need > 1) L.push(el('div', 'key-b', bar(u.have / u.need), el('b', '', `${qty(u.have, u.need)} / ${qty(u.need, u.need)}`))); }
    L.push(el('p', u ? 'key-o' : 'key-t', `${u ? 'Or reach' : 'Reach'} level ${c.level}`), el('div', 'key-b', bar(lv / c.level), el('b', '', `${lv} / ${c.level}`))); const K = RIVAL_KEYS.find((k) => DRIVERS[k].car === c.id); if (K) L.push(el('p', 'key-o', `Or win three duels against ${DRIVERS[K].name}`)); return L;
  }
  private goals(c?: CarCard): HTMLElement[] {
    if (!c) return []; const p = c.paint;
    return c.goals.map((q, i) => {
      const f = el('i'), last = i === c.goals.length - 1; f.style.transform = `scaleX(${Math.min(1, q.have / Math.max(1, q.need)).toFixed(3)})`; const sw = el('i', 'goal-p'); if (last && p) sw.style.background = `linear-gradient(105deg, ${p.a} 0 58%, ${p.b} 58%)`;
      return el('div', 'goal' + (q.done ? ' done' : ''), el('span', 'goal-n', q.done ? icon('check') : String(i + 1)), el('div', 'goal-t', el('b', '', q.text), el('div', 'key-b', el('div', 'bar', f), el('em', '', q.done ? 'DONE' : Number.isInteger(q.need) ? `${short(q.have)} / ${short(q.need)}` : `${qty(q.have, q.need)} / ${qty(q.need, q.need)}`))), el('span', 'goal-r', ...(q.scrap ? [icon('scrap'), commas(q.scrap)] : p ? [sw, 'PAINT'] : [])));
    });
  }
  /** The paint for all three goals: both colours and the glow at once. */
  private special(p: CarPaint, why = 'All three goals.'): HTMLElement {
    const { sh } = this, d = sh.g.save.d, on = paintOf(d, this.see).a === p.a && paintOf(d, this.see).b === p.b, e = btn({ cls: 'sw-p won nav' + (on ? ' on' : ''), aria: p.name, act: () => { d.paint[this.see] = { a: p.a, b: p.b, glow: p.glow }; sh.g.save.touch(); sh.sound('buy'); sh.g.haptics.pulse(0.4, 25); this.repaint(); this.fill(); this.keep(p.id); } }, el('i'), icon(on ? 'check' : 'trophy')); e.dataset.id = p.id;
    e.style.setProperty('--c', `linear-gradient(105deg, ${p.a} 0 52%, ${p.b} 52% 72%, ${p.a} 72%)`); e.addEventListener('foc', () => { this.cap.set(`${p.name}. ${why}`); this.repaint({ a: p.a, b: p.b, glow: p.glow }); }); e.addEventListener('unfoc', () => this.repaint()); return e;
  }
  /** After a purchase the list is rebuilt: put the focus back on the same thing. */
  private keep(id: string): void { const e = this.pane.querySelector<HTMLElement>(`[data-id="${id}"]`); if (e) { e.dispatchEvent(new CustomEvent('keep', { bubbles: true })); anim(e, [{ transform: 'scale(1.06)' }, { transform: 'none' }], 200); } }
}
