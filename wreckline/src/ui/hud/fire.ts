/**
 * What FIRE would do right now: picture, colour, ring and name of the loaded thing. One look for two places: the pad under the thumb (touch.ts), and the slot beside the clock for keys and pads (hud.ts, with the key on it).
 * An item from the road is on top: its picture, a whole ring, and its name for a moment. Else the launcher on the roof (weapons/weapons.ts): a ring in as many parts as there are shots, the next one filling up; an orange rim when something is marked and a shot is ready; grey when it is empty.
 * Nothing at all (a duel, a crash): the button goes.
 */
import type { Game } from '../../core/contracts';
import { Flag, Txt, el, hex, punch, svg, title } from '../dom';
import { icon, powerIcon, powerKey } from '../icons';

/** Seconds a new thing says its name. */ const NEW = 2.6, /** Gap between two parts of the ring, out of 100. */ GAP = 5;
export class FireLook {
  private pic = el('div', 'pwr-i', icon('rocket')); private ring = svg(`<svg class="pwr-r" viewBox="0 0 64 64"><circle class="one" cx="32" cy="32" r="29.5" pathLength="100"/>${[0, 1, 2, 3].map(() => '<circle class="sb" cx="32" cy="32" r="29.5" pathLength="100"/><circle class="sf" cx="32" cy="32" r="29.5" pathLength="100"/>').join('')}</svg>`); private arc = this.ring.querySelector('.one')! as SVGElement; private back = [...this.ring.querySelectorAll<SVGElement>('.sb')]; private part = [...this.ring.querySelectorAll<SVGElement>('.sf')]; private name: Txt; private nameOn: Flag; private live: Flag; private full: Flag; private gun: Flag; private dry: Flag; private lock: Flag;
  /** What is loaded, '' = nothing; 'w:rockets' = the launcher. */ id = ''; private dash = -1; private fresh = 0; private max = 0; private fill = [-1, -1, -1, -1]; private had = 0;
  /** `word` = what the button says when it has nothing new to tell; '' = nothing, the name just goes. */
  constructor(readonly root: HTMLElement, private word = '') {
    const n = el('span', 'pwr-n'); root.append(this.ring, this.pic, n); this.name = new Txt(n); this.nameOn = new Flag(n, 'show'); this.live = new Flag(root, 'live'); this.full = new Flag(root, 'loaded'); this.gun = new Flag(root, 'gun'); this.dry = new Flag(root, 'dry'); this.lock = new Flag(root, 'aimed'); this.name.set(word); this.full.set(false);
  }
  /** True when something is loaded. `news` = it has just come. */ news = false;
  update(g: Game, dt: number): boolean {
    const P = g.vehicles.player, act = g.powerups.active(P), info = act?.info ?? g.powerups.held(P), W = info ? null : g.weapons?.look() ?? null, id = info ? info.id : W ? 'w:' + W.id : ''; this.news = false; this.full.set(!!id); this.gun.set(!!W); this.dry.set(!!W && W.shots < 1); this.lock.set(!!W && W.marked && W.shots > 0);
    if (id !== this.id) {
      const was = this.id; this.id = id; this.fresh = 0; this.dash = -1; this.max = 0; if (!id) { this.pic.replaceChildren(icon('rocket')); this.live.set(false); this.name.set(this.word); this.nameOn.set(false); this.set(0); return false; }
      this.root.style.setProperty('--c', hex((info ?? W!).color)); if (W) { this.pic.replaceChildren(icon(W.icon as never)); this.name.set(this.word); this.had = W.shots; if (was) punch(this.pic, 0.7, 220); } else { this.news = true; this.fresh = NEW; this.pic.replaceChildren(powerIcon(powerKey(info!.icon) !== 'generic' ? info!.icon : info!.id)); this.name.set(title(info!.name)); }
    }
    if (!id) return false; this.live.set(!!act); if (this.fresh > 0 && (this.fresh -= dt) <= 0 && this.word) this.name.set(this.word); this.nameOn.set(this.fresh > 0);
    if (!W) { this.set(act ? Math.round((100 * act.left) / Math.max(0.1, act.info.seconds)) : 100); return true; }
    if (W.max !== this.max) { this.max = W.max; this.fill.fill(-1); for (let i = 0; i < 4; i++) { const on = i < W.max, l = 100 / W.max; for (const e of [this.back[i], this.part[i]]) { e.style.display = on ? '' : 'none'; if (on) e.style.strokeDashoffset = String(-(i * l + GAP / 2)); } if (on) this.back[i].style.strokeDasharray = `${l - GAP} 200`; } }
    for (let i = 0; i < Math.min(4, W.max); i++) { const f = i < W.shots ? 100 : i === W.shots ? Math.min(98, Math.round(W.fill * 50) * 2) : 0; if (f === this.fill[i]) continue; this.fill[i] = f; this.part[i].style.strokeDasharray = `${((100 / W.max - GAP) * f) / 100} 200`; this.part[i].style.opacity = f === 100 ? '1' : '.45'; } if (W.shots > this.had) punch(this.pic, 1.18, 180); this.had = W.shots; return true;
  }
  private set(d: number): void { if (d === this.dash) return; this.dash = d; this.arc.style.strokeDasharray = `${d} 200`; }
}
