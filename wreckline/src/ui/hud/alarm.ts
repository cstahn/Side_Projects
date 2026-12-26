/**
 * ALARM: a rocket is coming. The loudest plate on the screen, at the lower edge between the thumbs: under the car, so it lies on no lane and on no sign, and the eye is there already. The arrow points to where it comes from, seen from the driver's seat.
 * The words stand in core terms in weapons/foes.ts; two are enough here. When it is shaken off the same place says so, small and green, for a second.
 */
import type { Game } from '../../core/contracts';
import type { V3 } from '../../core/types';
import { Flag, Txt, anim, el, svg } from '../dom';

export class Alarm {
  private arrow = svg('<svg class="al-a" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18.5"/><path d="M20 6.5 31 20h-6.6v12h-8.8V20H9z"/></svg>'); private a = el('b'); private b = el('span'); readonly root = el('div', 'alarm', this.arrow, el('div', 'al-t', this.a, this.b)); private on = new Flag(this.root, 'on'); private ok = new Flag(this.root, 'ok'); private aT = new Txt(this.a); private bT = new Txt(this.b); private deg = 1e9; private left = 0;
  hide(): void { this.on.set(false); this.left = 0; }
  /** Something has lost you. */ relief(text: string): void { this.left = 1.1; this.ok.set(true); this.aT.set(text); this.bT.set(''); if (this.on.set(true)) anim(this.root, [{ opacity: 0 }, { opacity: 1 }], 120); }
  /** Every picture. `live` = a run is on and nothing stands in front of it. */
  update(g: Game, dt: number, live: boolean): void {
    const W = g.weapons as { warning?: string; from?: V3 | null } | undefined, P = g.vehicles.player, from = live && W?.warning && !P.wrecked ? W.from : null;
    if (!from) { if ((this.left -= dt) <= 0 || !live) this.hide(); return; }
    this.left = 0; if (this.ok.on || !this.on.on) { this.ok.set(false); this.aT.set('ROCKET!'); this.bT.set('SWERVE'); this.on.set(true); this.deg = 1e9; anim(this.root, [{ transform: 'scale(1.25)' }, { transform: 'none' }], 180); }
    const x = from.x - P.pos.x, z = from.z - P.pos.z, d = Math.round((Math.atan2(-x * P.fwd.z + z * P.fwd.x, x * P.fwd.x + z * P.fwd.z) * 180) / Math.PI / 5) * 5; if (d !== this.deg) { this.deg = d; this.arrow.style.transform = `rotate(${d}deg)`; }
  }
}
