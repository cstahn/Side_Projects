/**
 * What FIRE would do right now: picture, colour, ring and name of the loaded thing. One look for two places: the pad under the thumb (touch.ts), and the slot beside the clock for keys and pads (hud.ts, with the key on it).
 * onTop() has the same order as powerups.ts use(): a running item that takes the next press itself (the iron ball is let go), then an item from the road: its picture, a whole ring, and its name for as long as it is loaded. Else the launcher on the roof
 * (weapons/weapons.ts), also while an item is running, because the next press is a rocket: a ring in as many parts as there are shots, the next one filling up; an orange rim when something is marked and a shot is ready; grey when it is empty.
 * What has just come is grey while it cannot be used yet, a third of a second, and its ring fills; a tap in that moment is kept (powerups.ts).
 * What is running beside that has a thin ring of its own outside, which runs out, and a small picture on the rim.
 * Nothing at all (a duel, a crash): the button goes.
 */
import type { Game, PowerupInfo, WeaponLook } from '../../core/contracts';
import { TAKES } from '../../powerups/defs';
import { Flag, Txt, el, hex, punch, svg, title } from '../dom';
import { icon, powerIcon, powerKey } from '../icons';

/** Gap between two parts of the ring, out of 100. */ const GAP = 5;
interface Run { info: PowerupInfo; left: number }
/** `item`: loaded, or running and waiting for the press (`word` says what it does then). `gun`: else the launcher. `run`: an item that is only running. */
export interface Top { item: PowerupInfo | null; word: string; gun: WeaponLook | null; run: Run | null; /** Seconds left of what is on top, when it runs. */ left: number }
const T: Top = { item: null, word: '', gun: null, run: null, left: -1 };
export function onTop(g: Game): Top {
  const P = g.vehicles.player, act = g.powerups.active?.(P) ?? null, held = g.powerups.held(P), takes = act && TAKES[act.info.id]; T.word = takes || ''; T.item = takes ? act!.info : held; T.left = takes ? act!.left : -1; T.gun = T.item ? null : g.weapons?.look() ?? null; T.run = act && !takes ? act : null;
  if (!T.item && !T.gun && T.run) { T.item = T.run.info; T.left = T.run.left; T.run = null; } /* no launcher here: then the button shows what runs */ return T;
}
export class FireLook {
  private pic = el('div', 'pwr-i', icon('rocket')); private ring = svg(`<svg class="pwr-r" viewBox="0 0 64 64"><circle class="run" cx="32" cy="32" r="34.6" pathLength="100"/><circle class="one" cx="32" cy="32" r="29.5" pathLength="100"/>${[0, 1, 2, 3].map(() => '<circle class="sb" cx="32" cy="32" r="29.5" pathLength="100"/><circle class="sf" cx="32" cy="32" r="29.5" pathLength="100"/>').join('')}</svg>`); private arc = this.ring.querySelector('.one')! as SVGElement; private back = [...this.ring.querySelectorAll<SVGElement>('.sb')]; private part = [...this.ring.querySelectorAll<SVGElement>('.sf')]; private name: Txt; private nameOn: Flag; private live: Flag; private full: Flag; private gun: Flag; private dry: Flag; private lock: Flag; /** Just loaded and not ready yet (powerups.ts fresh()): grey, and its ring fills. */ private soon: Flag;
  /** The item that runs while the rockets have the button. */ private runArc = this.ring.querySelector('.run')! as SVGElement; private badge = el('i', 'pwr-b'); private runs: Flag; private runId = ''; private runQ = -1;
  /** What is loaded, '' = nothing; 'w:rockets' = the launcher. */ id = ''; private dash = -1; private max = 0; private fill = [-1, -1, -1, -1]; private had = 0;
  /** `word` = what the button says when the launcher has it; '' = nothing. */
  constructor(readonly root: HTMLElement, private word = '') {
    const n = el('span', 'pwr-n'); root.append(this.ring, this.pic, n, this.badge); this.name = new Txt(n); this.nameOn = new Flag(n, 'show'); this.live = new Flag(root, 'live'); this.full = new Flag(root, 'loaded'); this.gun = new Flag(root, 'gun'); this.dry = new Flag(root, 'dry'); this.lock = new Flag(root, 'aimed'); this.soon = new Flag(root, 'soon'); this.runs = new Flag(root, 'runs'); this.name.set(word); this.full.set(false);
  }
  /** True when something is loaded. */
  update(g: Game): boolean {
    const Q = onTop(g), info = Q.item, W = Q.gun, act = Q.left >= 0, id = info ? info.id + Q.word : W ? 'w:' + W.id : ''; this.full.set(!!id); this.gun.set(!!W); this.dry.set(!!W && W.shots < 1); this.lock.set(!!W && W.marked && W.shots > 0); this.beside(id ? Q.run : null); const ready = info && !act ? (g.powerups as { fresh?(v: unknown): number }).fresh?.(g.vehicles.player) ?? 1 : 1; this.soon.set(ready < 1);
    if (id !== this.id) {
      const was = this.id; this.id = id; this.dash = -1; this.max = 0; this.nameOn.set(!!info); if (!id) { this.pic.replaceChildren(icon('rocket')); this.live.set(false); this.name.set(this.word); this.set(0); return false; }
      this.root.style.setProperty('--c', hex((info ?? W!).color)); if (W) { this.pic.replaceChildren(icon(W.icon as never)); this.name.set(this.word); this.had = W.shots; if (was) punch(this.pic, 0.7, 220); } else { this.pic.replaceChildren(powerIcon(powerKey(info!.icon) !== 'generic' ? info!.icon : info!.id)); this.name.set(Q.word || title(info!.name)); }
    }
    if (!id) return false; this.live.set(act);
    if (!W) { this.set(act ? Math.round((100 * Q.left) / Math.max(0.1, info!.seconds)) : Math.round(100 * ready)); return true; }
    if (W.max !== this.max) { this.max = W.max; this.fill.fill(-1); for (let i = 0; i < 4; i++) { const on = i < W.max, l = 100 / W.max; for (const e of [this.back[i], this.part[i]]) { e.style.display = on ? '' : 'none'; if (on) e.style.strokeDashoffset = String(-(i * l + GAP / 2)); } if (on) this.back[i].style.strokeDasharray = `${l - GAP} 200`; } }
    for (let i = 0; i < Math.min(4, W.max); i++) { const f = i < W.shots ? 100 : i === W.shots ? Math.min(98, Math.round(W.fill * 50) * 2) : 0; if (f === this.fill[i]) continue; this.fill[i] = f; this.part[i].style.strokeDasharray = `${((100 / W.max - GAP) * f) / 100} 200`; this.part[i].style.opacity = f === 100 ? '1' : '.45'; } if (W.shots > this.had) punch(this.pic, 1.18, 180); this.had = W.shots; return true;
  }
  /** What runs beside the rockets: ring and small picture. */
  private beside(R: Run | null): void {
    const id = R?.info.id ?? ''; if (id !== this.runId) { this.runId = id; this.runQ = -1; this.runs.set(!!R); if (R) { this.badge.style.setProperty('--c', hex(R.info.color)); this.runArc.style.stroke = hex(R.info.color); this.badge.replaceChildren(powerIcon(powerKey(R.info.icon) !== 'generic' ? R.info.icon : id)); } }
    if (R) { const q = Math.round((100 * R.left) / Math.max(0.1, R.info.seconds)); if (q !== this.runQ) { this.runQ = q; this.runArc.style.strokeDasharray = `${q} 200`; } }
  }
  private set(d: number): void { if (d === this.dash) return; this.dash = d; this.arc.style.strokeDasharray = `${d} 200`; }
}
