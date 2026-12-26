/**
 * What FIRE would do right now: picture, colour, ring and name of the loaded thing. One look for two places: the pad under the thumb (touch.ts), and the slot
 * beside the clock for keys and pads (hud.ts, with the key on it). Until the weapons are built that is the item from the road; nothing loaded = a grey button.
 */
import type { Game } from '../../core/contracts';
import { Flag, Txt, el, hex, svg, title } from '../dom';
import { icon, powerIcon, powerKey } from '../icons';

/** Seconds a new thing says its name. */ const NEW = 2.6;
export class FireLook {
  private pic = el('div', 'pwr-i', icon('rocket')); private ring = svg('<svg class="pwr-r" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29.5" pathLength="100"/></svg>'); private arc = this.ring.querySelector('circle')!; private name: Txt; private nameOn: Flag; private live: Flag; private full: Flag;
  /** What is loaded, '' = nothing. */ id = ''; private dash = -1; private fresh = 0;
  /** `word` = what the button says when it has nothing new to tell; '' = nothing, the name just goes. */
  constructor(readonly root: HTMLElement, private word = '') {
    const n = el('span', 'pwr-n'); root.append(this.ring, this.pic, n); this.name = new Txt(n); this.nameOn = new Flag(n, 'show'); this.live = new Flag(root, 'live'); this.full = new Flag(root, 'loaded'); this.name.set(word); this.full.set(false);
  }
  /** True when something is loaded. `news` = it has just come. */ news = false;
  update(g: Game, dt: number): boolean {
    const P = g.vehicles.player, act = g.powerups.active(P), info = act?.info ?? g.powerups.held(P); this.news = false; this.full.set(!!info);
    if (!info) { if (this.id) { this.id = ''; this.fresh = 0; this.pic.replaceChildren(icon('rocket')); this.live.set(false); this.name.set(this.word); this.nameOn.set(false); this.dash = -1; this.arc.style.strokeDasharray = '0 200'; } return false; }
    if (info.id !== this.id) { this.id = info.id; this.news = true; this.fresh = NEW; this.pic.replaceChildren(powerIcon(powerKey(info.icon) !== 'generic' ? info.icon : info.id)); this.name.set(title(info.name)); this.root.style.setProperty('--c', hex(info.color)); }
    this.live.set(!!act); if (this.fresh > 0 && (this.fresh -= dt) <= 0 && this.word) this.name.set(this.word); this.nameOn.set(this.fresh > 0);
    const d = act ? Math.round((100 * act.left) / Math.max(0.1, act.info.seconds)) : 100; if (d !== this.dash) { this.dash = d; this.arc.style.strokeDasharray = `${d} 200`; } return true;
  }
}
