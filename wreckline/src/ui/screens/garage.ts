/** Garage: pick a car, spray it, light it, tune it. The car itself stands in the middle of the live 3D view and turns with a finger. */
import { CARS, GLOWS, MAX_UPGRADE, PAINTS, UPGRADE_LINES, buyPaint, buyUpgrade, carEarned, carHint, paintNumbers, paintOf, paintPrice, selectCar, upgradeEffect, upgradePrice, type Paint, type PaintSlot } from '../../tasks/economy';
import { liveries } from '../../modes/duel';
import { Txt, anim, btn, commas, el } from '../dom';
import { icon } from '../icons';
import { SHAKE } from './events';
import { LevelBadge, Purse, header, type Screen, type Shell } from './common';

type Tab = 'a' | 'b' | 'glow' | 'tune';
const TABS: [Tab, string][] = [['a', 'BODY'], ['b', 'STRIPE'], ['glow', 'GLOW'], ['tune', 'TUNE']];

export class Garage implements Screen {
  readonly root = el('section', 'scr s-garage'); private purse: Purse; private lvl = new LevelBadge(); private list = el('div', 'cars'); private pane = el('div', 'pane'); private tabs = el('div', 'tabs'); private tab_: Tab = 'a';
  private name: Txt; private blurb: Txt; private bars: { f: HTMLElement; g: HTMLElement }[] = []; private lock = el('div', 'g-lock pl'); private lockT: Txt; private go: HTMLButtonElement; private see = ''; private stage = el('div', 'g-stage'); private cap: Txt; private card: HTMLElement;
  constructor(private sh: Shell) {
    this.purse = new Purse(sh); const n = el('b', 'g-name'), b = el('span', 'g-blurb'), cap = el('div', 'pane-cap'), lk = el('span'); this.name = new Txt(n); this.blurb = new Txt(b); this.cap = new Txt(cap); this.lockT = new Txt(lk); this.lock.append(icon('lock'), lk);
    const st = el('div', 'g-stats'); for (const s of ['SPEED', 'LAUNCH', 'GRIP', 'WEIGHT']) { const f = el('i'), g = el('i', 'gh'); st.append(el('div', 'gs', el('span', '', s), el('div', 'bar', g, f))); this.bars.push({ f, g }); }
    for (const [id, t] of TABS) { const q = btn({ cls: 'tab nav', label: t, act: () => { sh.sound('tap'); this.setTab(id); } }); q.dataset.id = id; this.tabs.append(q); }
    this.go = btn({ cls: 'btn cta nav', label: 'DRIVE', icon: icon('play'), act: () => { if (sh.g.save.d.owned.includes(this.see) && this.built(this.see)) sh.play('roam'); else this.nope(); } });
    this.card = el('div', 'g-card', n, b, st, this.lock);
    this.root.append(this.stage, header(sh, 'GARAGE', this.lvl.root, this.purse.root), this.list, this.card, el('div', 'g-right', this.tabs, el('div', 'pane-w pl', cap, this.pane), this.go));
    // turn the car with a finger or the mouse
    let id = -1, x = 0; this.stage.addEventListener('pointerdown', (e) => { id = e.pointerId; x = e.clientX; try { this.stage.setPointerCapture(id); } catch { /* test event */ } });
    this.stage.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; sh.g.camera.look.yaw -= (e.clientX - x) * 0.011; x = e.clientX; }); const end = () => { id = -1; }; this.stage.addEventListener('pointerup', end); this.stage.addEventListener('pointercancel', end);
  }
  tab(d: -1 | 1): void { const i = TABS.findIndex((t) => t[0] === this.tab_), j = (i + d + TABS.length) % TABS.length; this.sh.sound('move'); this.setTab(TABS[j][0]); this.sh.refocus(); }
  enter(): void {
    const { g } = this.sh, d = g.save.d; this.purse.sync(); this.lvl.set(d.notoriety);
    g.camera.mode = 'garage'; Object.assign(g.camera.look, { yaw: 2.55, pitch: 0.13, dist: 7.9 });
    this.see = ''; this.view(d.car); this.setTab(this.tab_);
    [...this.list.children].forEach((e, i) => anim(e, [{ transform: 'translateX(-50px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, undefined, 'backwards', i * 24));
  }
  leave(): void { const { g } = this.sh; if (this.see !== g.save.d.car) this.mount(g.save.d.car); if (g.playing) return; /* DRIVE: the game has already set its own camera */ g.camera.mode = 'menu'; Object.assign(g.camera.look, { yaw: 0.7, pitch: 0.12, dist: 7.2 }); }
  update(dt: number): void { this.purse.update(dt); }

  /** A car whose model is not in the pack can be looked up but never put on the floor or saved as the player's car. */
  private built(id: string): boolean { const { g } = this.sh, d = g.vehicles.defs[id]; return !!d && (!g.assets?.has || g.assets.has(d.model)); }
  /** Put this car, in its colours, on the floor. */
  private mount(id: string): void { const { g } = this.sh; if (this.built(id)) g.vehicles.setPlayerCar(id, paintNumbers(g.save.d, id)); }
  private repaint(over?: Partial<Record<PaintSlot, string>>): void {
    const p = { ...paintOf(this.sh.g.save.d, this.see), ...over }, v = this.sh.g.vehicles.player, n = (h: string) => (h[0] === '#' ? parseInt(h.slice(1), 16) : 0); v.paint = n(p.a); v.paint2 = n(p.b); v.glow = n(p.glow);
  }
  private view(id: string): void {
    const { sh } = this, g = sh.g, d = g.save.d, def = g.vehicles.defs[id]; if (id === this.see) return; const first = !this.see; this.see = id;
    if (!first || g.vehicles.player.def.id !== id) this.mount(id);
    const has = this.built(id), own = has && d.owned.includes(id); if (own && d.car !== id) selectCar(g.save, id);
    this.name.set(def?.name ?? id.toUpperCase()); this.blurb.set(def?.blurb ?? ''); this.lock.classList.toggle('off', own); this.lockT.set(has ? carHint(d, id).toUpperCase() : 'STILL IN THE WORKSHOP'); this.go.classList.toggle('dim', !own);
    this.stats(); this.rows(); this.fill(); anim(this.card, [{ transform: 'translateY(18px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220);
  }
  private stats(): void {
    const s = this.sh.g.vehicles.defs[this.see]?.stats ?? { speed: 5, accel: 5, grip: 5, weight: 5 }, k = upgradeEffect(this.sh.g.save.d.upgrades[this.see]) as unknown as Record<string, number | undefined>, eng = k.topSpeed ?? k.engine ?? 1, base = [s.speed, s.accel, s.grip, s.weight], up = [s.speed * eng, s.accel * (k.accel ?? eng), s.grip, s.weight * (1 + ((k.armour ?? 1) - 1) * 0.35)];
    this.bars.forEach((b, i) => { b.g.style.transform = `scaleX(${Math.min(1, up[i] / 10).toFixed(3)})`; b.f.style.transform = `scaleX(${(base[i] / 10).toFixed(3)})`; });
  }
  private rows(): void {
    const d = this.sh.g.save.d;
    if (!this.list.children.length) for (const c of CARS) { const e = btn({ cls: 'carrow nav', act: () => { this.sh.sound('tap'); this.view(c.id); } }, el('i', 'carrow-b'), el('span', '', c.name), el('small')); e.dataset.id = c.id; e.addEventListener('foc', () => { if (this.root.classList.contains('open')) this.view(c.id); }); this.list.append(e); }
    CARS.forEach((c, i) => { const e = this.list.children[i] as HTMLElement, own = d.owned.includes(c.id), s = e.querySelector('small')!; e.classList.toggle('on', c.id === this.see); e.classList.toggle('locked', !own); e.classList.toggle('first', c.id === this.see); const t = own ? '' : carEarned(d, c) ? 'NEW' : `LV ${c.level}`; if (s.dataset.t !== t + own) { s.dataset.t = t + own; s.replaceChildren(own ? icon('check') : icon('lock'), t); } });
  }
  private setTab(t: Tab): void { this.tab_ = t; for (const e of this.tabs.children as unknown as HTMLElement[]) e.classList.toggle('on', e.dataset.id === t); this.fill(); }
  private nope(text = 'LOCKED', sub = this.lockT.value, e?: Element): void { this.sh.sound('no'); this.sh.note(text, sub, 'bad'); if (e) anim(e, SHAKE, 260); }

  private fill(): void {
    const { sh } = this, d = sh.g.save.d, own = d.owned.includes(this.see) && this.built(this.see), t = this.tab_; if (!this.see) return; this.pane.className = 'pane ' + (t === 'tune' ? 'p-tune' : 'p-paint');
    if (t === 'tune') {
      const u = d.upgrades[this.see] ?? { engine: 0, armour: 0, nitro: 0 }; this.cap.set(own ? 'Each step stays on this car.' : 'Earn the car first.');
      this.pane.replaceChildren(...UPGRADE_LINES.map((l) => {
        const lv = u[l.id], price = upgradePrice(lv), pips = el('span', 'pipsu'); for (let i = 0; i < MAX_UPGRADE; i++) pips.append(el('i', i < lv ? 'on' : ''));
        const e = btn({ cls: `up nav${price === null ? ' max' : own && d.scrap >= price ? '' : ' poor'}`, aria: `${l.name}, step ${lv} of ${MAX_UPGRADE}`, act: () => {
          if (price === null) return; if (!own) return this.nope(undefined, undefined, e);
          if (!buyUpgrade(sh.g.save, this.see, l.id)) return this.nope('NOT ENOUGH SCRAP', `${commas(price - d.scrap)} MORE NEEDED`, e);
          sh.sound('buy'); sh.g.haptics.pulse(0.6, 40); this.stats(); this.fill(); this.keep(l.id);
        } }, icon(l.id), el('div', 'up-t', el('b', '', l.name.toUpperCase()), pips), el('span', 'price', price === null ? 'MAX' : commas(price), price === null ? null : icon('scrap'))); e.dataset.id = l.id; e.addEventListener('foc', () => this.cap.set(l.blurb)); return e;
      })); return;
    }
    const slot = t as PaintSlot, L: readonly Paint[] = slot === 'glow' ? GLOWS : PAINTS, now = paintOf(d, this.see)[slot]; const say = (p: Paint) => { const c = paintPrice(d, this.see, slot, p.id); this.cap.set(p.level > d.level && c > 0 ? `${p.name}. Level ${p.level}.` : p.hex === now ? `${p.name}. On the car.` : c ? `${p.name}. ${c} scrap.` : `${p.name}. Free.`); };
    this.pane.replaceChildren(...L.map((p) => {
      const price = paintPrice(d, this.see, slot, p.id), locked = price > 0 && p.level > d.level, on = p.hex === now, e = btn({ cls: `sw-p nav${on ? ' on' : ''}${locked ? ' locked' : ''}${p.hex === 'none' ? ' none' : ''}`, aria: `${p.name}${locked ? ', locked' : price ? `, ${price} scrap` : ''}`, act: () => {
        say(p); this.repaint({ [slot]: p.hex }); if (on) return; if (!own) { this.nope(undefined, undefined, e); return this.repaint(); }
        if (locked) { this.nope('LOCKED', `${p.name.toUpperCase()} OPENS AT LEVEL ${p.level}`, e); return this.repaint(); }
        if (!buyPaint(sh.g.save, this.see, slot, p.id)) { this.nope('NOT ENOUGH SCRAP', `${commas(price - d.scrap)} MORE NEEDED`, e); return this.repaint(); }
        sh.sound(price ? 'buy' : 'tap'); sh.g.haptics.pulse(0.4, 25); this.repaint(); this.fill(); this.keep(p.id);
      } }, el('i'), locked ? icon('lock') : on ? icon('check') : null, price && !locked ? el('small', '', String(price)) : null); e.dataset.id = p.id; if (p.hex !== 'none') e.style.setProperty('--c', p.hex); e.addEventListener('foc', () => { say(p); this.repaint({ [slot]: p.hex }); }); e.addEventListener('unfoc', () => this.repaint()); return e;
    })); if (own) for (const w of liveries(d).filter((q) => q.car === this.see)) { const on = paintOf(d, this.see).a === w.a && paintOf(d, this.see).b === w.b, e = btn({ cls: 'sw-p won nav' + (on ? ' on' : ''), aria: w.name, act: () => { d.paint[this.see] = { a: w.a, b: w.b, glow: w.glow }; sh.g.save.touch(); sh.sound('buy'); sh.g.haptics.pulse(0.4, 25); this.repaint(); this.fill(); this.keep('won-' + w.id); } }, el('i'), icon(on ? 'check' : 'trophy')); e.dataset.id = 'won-' + w.id; e.style.setProperty('--c', `linear-gradient(105deg, ${w.a} 0 52%, ${w.b} 52% 72%, ${w.a} 72%)`); e.addEventListener('foc', () => { this.cap.set(`${w.name}. Won in duels.`); this.repaint({ a: w.a, b: w.b, glow: w.glow }); }); e.addEventListener('unfoc', () => this.repaint()); this.pane.append(e); }
    const cur = L.find((p) => p.hex === now); if (cur) say(cur);
  }
  /** After a purchase the list is rebuilt: put the focus back on the same thing. */
  private keep(id: string): void { const e = this.pane.querySelector<HTMLElement>(`[data-id="${id}"]`); if (e) { e.dispatchEvent(new CustomEvent('keep', { bubbles: true })); anim(e, [{ transform: 'scale(1.12)' }, { transform: 'none' }], 240); } }
}
